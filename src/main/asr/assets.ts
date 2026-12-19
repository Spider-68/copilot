import { createHash } from 'node:crypto'
import { chmodSync, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { extract } from 'tar'
import type { FetchFn } from '../providers/adapter'

export type AsrBackend = 'cpu' | 'cuda'

export interface ModelAsset {
  name: string
  file: string
  sizeMb: number
  sha256: string
  label: string
}

// I measured these hashes in spike S2 (FINDINGS.md); a mismatch means a corrupted or substituted download.
export const MODELS: Record<string, ModelAsset> = {
  base: {
    name: 'base',
    file: 'ggml-base.bin',
    sizeMb: 148,
    sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe',
    label: 'Base — быстрая, для CPU'
  },
  small: {
    name: 'small',
    file: 'ggml-small.bin',
    sizeMb: 488,
    sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b',
    label: 'Small — точнее, медленнее на CPU'
  },
  turbo: {
    name: 'turbo',
    file: 'ggml-large-v3-turbo-q5_0.bin',
    sizeMb: 574,
    sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2',
    label: 'Large v3 Turbo — лучшая точность, нужна NVIDIA'
  }
}

const RELEASE = 'b5454'
const CUDA_ASSET = 'whisper-linux-cuda-x64.tar.gz'
const CPU_BINARIES = {
  x64: {
    url: `https://github.com/ggml-org/whisper.cpp/releases/download/${RELEASE}/whisper-bin-ubuntu-x64.tar.gz`,
    sha256: 'a72becf15d7917f990f6313867a52638b82b7f9ef237fb0c980dac56a135781c',
    sizeMb: 10,
    label: 'whisper.cpp (Linux CPU)'
  },
  arm64: {
    url: `https://github.com/ggml-org/whisper.cpp/releases/download/${RELEASE}/whisper-bin-ubuntu-arm64.tar.gz`,
    sha256: '6b95ebfc60447df48e70ef00a73bdc3f41679ed2d01ef465827206a2ff325149',
    sizeMb: 5,
    label: 'whisper.cpp (Linux CPU)'
  }
} as const

export interface Progress {
  name: string
  received: number
  total: number
}

export class AsrAssets {
  constructor(
    private root: string,
    private fetch: FetchFn,
    private appVersion: string
  ) {
    mkdirSync(join(root, 'models'), { recursive: true })
  }

  modelPath(name: string): string {
    return join(this.root, 'models', MODELS[name]?.file ?? `ggml-${name}.bin`)
  }

  hasModel(name: string): boolean {
    return existsSync(this.modelPath(name))
  }

  serverPath(backend: AsrBackend): string | null {
    const dir = join(this.root, backend)
    if (!existsSync(dir)) return null
    const found = findFile(dir, 'whisper-server')
    return found
  }

  async downloadModel(name: string, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<void> {
    const m = MODELS[name]
    if (!m) throw new Error(`Неизвестная модель ${name}`)
    const url = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${m.file}`
    const tmp = this.modelPath(name) + '.part'
    const sha = await this.download(url, tmp, m.label, onProgress, signal)
    if (sha !== m.sha256) {
      rmSync(tmp, { force: true })
      throw new Error(`Контрольная сумма модели не совпала (${sha.slice(0, 12)}…) — файл удалён`)
    }
    renameSync(tmp, this.modelPath(name))
  }

  async downloadBinary(backend: AsrBackend, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<void> {
    const b = backend === 'cpu' ? this.cpuBinary() : await this.cudaBinary()
    const archive = join(this.root, `${backend}.tar.gz.part`)
    const sha = await this.download(b.url, archive, b.label, onProgress, signal)
    if (sha !== b.sha256) {
      rmSync(archive, { force: true })
      throw new Error(`Контрольная сумма архива не совпала (${sha.slice(0, 12)}…) — файл удалён`)
    }
    const dir = join(this.root, backend)
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    try {
      await extract({ file: archive, cwd: dir })
    } finally {
      rmSync(archive, { force: true })
    }
    const server = this.serverPath(backend)
    if (!server) throw new Error('В архиве Linux-сборки нет исполняемого файла whisper-server')
    chmodSync(server, 0o755)
  }

  private cpuBinary(): { url: string; sha256: string; sizeMb: number; label: string } {
    if (process.arch !== 'x64' && process.arch !== 'arm64') throw new Error(`Linux ASR не поддерживает архитектуру ${process.arch}`)
    return CPU_BINARIES[process.arch]
  }

  private async cudaBinary(): Promise<{ url: string; sha256: string; sizeMb: number; label: string }> {
    if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('CUDA-движок whisper.cpp доступен только для Linux x64')
    const version = this.appVersion.replace(/^v/, '')
    const response = await this.fetch(`https://api.github.com/repos/Spider-68/copilot/releases/tags/v${version}`, {
      headers: { Accept: 'application/vnd.github+json' }
    })
    if (!response.ok) throw new Error(`CUDA-движок не опубликован для версии ${version} (HTTP ${response.status})`)
    const release = (await response.json()) as { assets?: unknown }
    if (!Array.isArray(release.assets)) throw new Error('GitHub Release не содержит список файлов CUDA-сборки')
    const asset = release.assets.find(
      (item): item is { name: string; digest: string; browser_download_url: string } =>
        !!item &&
        typeof item === 'object' &&
        'name' in item &&
        'digest' in item &&
        'browser_download_url' in item &&
        typeof item.name === 'string' &&
        typeof item.digest === 'string' &&
        typeof item.browser_download_url === 'string' &&
        item.name === CUDA_ASSET
    )
    const expectedUrl = `https://github.com/Spider-68/copilot/releases/download/v${version}/${CUDA_ASSET}`
    const sha256 = asset?.digest.match(/^sha256:([a-f0-9]{64})$/i)?.[1]
    if (!asset || asset.browser_download_url !== expectedUrl || !sha256) {
      throw new Error(`В GitHub Release v${version} нет проверяемой Linux CUDA-сборки`)
    }
    return { url: expectedUrl, sha256, sizeMb: 300, label: 'whisper.cpp (Linux NVIDIA CUDA)' }
  }

  private async download(url: string, dest: string, name: string, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<string> {
    const res = await this.fetch(url, { signal, redirect: 'follow' })
    if (!res.ok || !res.body) throw new Error(`Загрузка не удалась: HTTP ${res.status}`)
    const total = Number(res.headers.get('content-length') ?? 0)
    const hash = createHash('sha256')
    const out = createWriteStream(dest)
    let received = 0
    let lastEmit = 0
    try {
      const reader = res.body.getReader()
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        hash.update(value)
        received += value.length
        if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()))
        if (Date.now() - lastEmit > 250) {
          lastEmit = Date.now()
          onProgress({ name, received, total })
        }
      }
    } catch (e) {
      out.destroy()
      rmSync(dest, { force: true })
      throw e
    }
    await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())))
    onProgress({ name, received, total: total || received })
    return hash.digest('hex')
  }
}

function findFile(dir: string, name: string): string | null {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (entry.toLowerCase() === name) return p
    if (statSync(p).isDirectory()) {
      const r = findFile(p, name)
      if (r) return r
    }
  }
  return null
}
