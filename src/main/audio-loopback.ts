import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const SOURCE_NAME = 'system_monitor_loopback'
const SOURCE_DESCRIPTION = 'Monitor_Loopback'

export type PactlRunner = (args: string[]) => Promise<string>

async function runPactl(args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync('pactl', args, { encoding: 'utf8', timeout: 5000 })
    return stdout.trim()
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e))
    const code = 'code' in err && typeof err.code === 'string' ? err.code : ''
    const stderr = 'stderr' in err && typeof err.stderr === 'string' ? err.stderr.trim() : ''
    if (code === 'ENOENT') throw new Error('Не найден pactl. Для Loopback нужен PulseAudio или PipeWire с pactl.')
    throw new Error(`pactl ${args[0]} завершился с ошибкой: ${stderr || err.message}`)
  }
}

function findNamedModule(output: string): { id: string; args: string } | null {
  for (const line of output.split('\n')) {
    const [id, name, ...rest] = line.trim().split(/\s+/)
    const args = rest.join(' ')
    if (name === 'module-remap-source' && args.split(/\s+/).includes(`source_name=${SOURCE_NAME}`)) return { id, args }
  }
  return null
}

export class AudioLoopback {
  private ownedModuleId: string | null = null
  private pending: Promise<string> | null = null

  constructor(
    private readonly run: PactlRunner = async (args) => runPactl(args),
    private readonly platform: NodeJS.Platform = process.platform
  ) {}

  get hasOwnedModule(): boolean {
    return this.ownedModuleId !== null || this.pending !== null
  }

  ensure(): Promise<string> {
    if (this.platform !== 'linux') return Promise.reject(new Error('Автоматический Monitor/Loopback поддерживается только в Linux.'))
    if (!this.pending) {
      this.pending = this.ensureForDefaultSink().finally(() => {
        this.pending = null
      })
    }
    return this.pending
  }

  async dispose(): Promise<void> {
    if (this.pending) await this.pending.catch(() => {})
    if (!this.ownedModuleId) return
    const id = this.ownedModuleId
    await this.run(['unload-module', id])
    this.ownedModuleId = null
  }

  private async ensureForDefaultSink(): Promise<string> {
    const sink = (await this.run(['get-default-sink'])).trim()
    if (!sink) throw new Error('pactl не вернул активное устройство вывода.')
    const existing = findNamedModule(await this.run(['list', 'short', 'modules']))
    if (existing) {
      if (existing.args.split(/\s+/).includes(`master=${sink}.monitor`)) {
        if (existing.id !== this.ownedModuleId) this.ownedModuleId = null
        return SOURCE_NAME
      }
      await this.run(['unload-module', existing.id])
      if (existing.id === this.ownedModuleId) this.ownedModuleId = null
    } else {
      this.ownedModuleId = null
    }

    const id = (await this.run([
      'load-module',
      'module-remap-source',
      `master=${sink}.monitor`,
      `source_name=${SOURCE_NAME}`,
      `source_properties=device.description=${SOURCE_DESCRIPTION}`
    ])).trim()
    if (!/^\d+$/.test(id)) throw new Error(`pactl загрузил Loopback, но вернул некорректный ID модуля: ${id || '(пусто)'}`)
    this.ownedModuleId = id
    return SOURCE_NAME
  }
}
