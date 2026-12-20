import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { dirname } from 'node:path'
import type { Lang } from '@shared/types'
import type { FetchFn } from '../providers/adapter'
import type { AsrBackend } from './assets'

export interface WhisperResult {
  text: string
  lang: string | null
  langProb: number | null
  noSpeech: number
  avgLogprob: number
  ms: number
}

// Whisper's well-known hallucinations on silence/noise, seen in RU/UA/EN subtitles it was trained on.
const HALLUCINATIONS = [
  /^(продолжение следует|субтитры (сделал|создавал|делал)|редактор субтитров|спасибо за просмотр|подписывайтесь)/i,
  /^(thank you( so much)? for watching|thanks for watching|please subscribe|subtitles by)/i,
  /^(дякую за перегляд|субтитри)/i,
  /^[.\s…♪]*$/
]

// On music/noise whisper emits non-speech annotations in brackets/parens/asterisks or musical notes,
// e.g. "[музыка]", "[тревожная музыка]", "(applause)", "[BLANK_AUDIO]", "♪♪". Real speech almost never
// carries them, so I strip them out.
const TAG = /[[({（【][^\])}）】]*[\])}）】]|\*[^*]+\*|[♪♫🎶🎵]+/gu

export function stripTags(text: string): string {
  return text.replace(TAG, ' ').replace(/\s+/g, ' ').trim()
}

export function isHallucination(text: string): boolean {
  const t = text.trim().replace(/^[\s.,!-]+/, '')
  if (!t) return true
  // Nothing but bracketed non-speech tags ("[музыка]") is not speech.
  if (!stripTags(t)) return true
  return HALLUCINATIONS.some((r) => r.test(t))
}

function norm(w: string): string {
  return w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function lev(a: string, b: string): number {
  const n = b.length
  if (!a.length) return n
  if (!n) return a.length
  const d = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]
    d[0] = i
    for (let j = 1; j <= n; j++) {
      const tmp = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return d[n]
}

// The vocabulary used to go into whisper's prompt, but whisper.cpp regurgitates the prompt on noise —
// that is where phantom "Docker"/"Kubernetes" came from. Instead I fix the spelling/casing of a known
// term the model ALREADY produced; a fuzzy match can only rewrite a word that was recognized, never
// insert one that was not spoken. Short terms match on casing only, to avoid "reacts" → "React".
export function applyVocabulary(text: string, vocab: string[]): string {
  const terms = vocab.map((t) => ({ canon: t, key: norm(t) })).filter((t) => t.key.length >= 3)
  if (!terms.length) return text
  return text.replace(/\p{L}[\p{L}\p{N}]*/gu, (word) => {
    const k = norm(word)
    if (k.length < 3) return word
    for (const t of terms) {
      if (k === t.key) return t.canon
      if (t.key.length >= 6 && Math.abs(k.length - t.key.length) <= 2) {
        const d = lev(k, t.key)
        if (d > 0 && d <= Math.floor(t.key.length * 0.2)) return t.canon
      }
    }
    return word
  })
}

export function encodeWav(pcm: Int16Array, sampleRate = 16000): Buffer {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + data.length, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(sampleRate, 24)
  h.writeUInt32LE(sampleRate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.unref()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port
      s.close(() => resolve(port))
    })
  })
}

export interface SidecarOptions {
  serverPath: string
  modelPath: string
  backend: AsrBackend
  threads: number
  onExit?: (code: number | null, signal: NodeJS.Signals | null) => void
  onLog?: (line: string) => void
}

export function whisperServerArgs(opts: Pick<SidecarOptions, 'modelPath' | 'backend' | 'threads'>, port: number): string[] {
  return [
    '-m',
    opts.modelPath,
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '-t',
    String(opts.threads),
    ...(opts.backend === 'cuda' ? ['-dev', '0'] : [])
  ]
}

// Maps a whisper-server startup crash to an actionable hint.
export function diagnoseWhisperFailure(exitCode: number | null, lines: string[]): string | null {
  const text = lines.join('\n').toLowerCase()
  if (/illegal instruction|invalid opcode|unsupported instruction/.test(text) || exitCode === 132)
    return 'процессор не поддерживает необходимые инструкции — whisper.cpp не может запуститься'
  const cudaFailure = lines.some((line) => {
    const lower = line.toLowerCase()
    return (
      (/(cuda|cublas|nvidia|cudart)/.test(lower) &&
        /(error|fail|out of memory|insufficient|unavailable|not found|not ready|unsupported)/.test(lower)) ||
      /no cuda-capable|cublas[_ ]status/.test(lower)
    )
  })
  if (cudaFailure)
    return 'ошибка CUDA/видеокарты — обновите драйвер NVIDIA или выберите CPU-движок в «Настройки → Распознавание»'
  if (/failed to load model|invalid model|unknown (model )?architecture|bad magic|wrong magic|ggml.*(?:corrupt|invalid|failed)|corrupt/.test(text))
    return 'файл модели повреждён или несовместим — удалите и скачайте модель заново'
  if (/address already in use|eaddrinuse|bind.*fail/.test(text)) return 'порт занят другим процессом — закройте лишние копии и попробуйте снова'
  if (/permission denied|access denied|отказано в доступе/.test(text))
    return 'недостаточно прав для запуска движка распознавания'
  return null
}

export class WhisperSidecar {
  private proc: ChildProcess | null = null
  private port = 0
  private stopping = false
  private exitCode: number | null = null
  private exitSignal: NodeJS.Signals | null = null
  // Last stdout/stderr lines, kept so a startup crash can be explained instead of just "завершился при запуске".
  private tail: string[] = []

  constructor(
    private opts: SidecarOptions,
    private fetch: FetchFn
  ) {}

  get running(): boolean {
    return !!this.proc && this.proc.exitCode === null
  }

  get recentOutput(): string[] {
    return this.tail
  }

  async start(): Promise<void> {
    this.port = await freePort()
    this.stopping = false
    this.exitCode = null
    this.exitSignal = null
    this.tail = []
    const args = whisperServerArgs(this.opts, this.port)
    const dir = dirname(this.opts.serverPath)
    this.proc = spawn(this.opts.serverPath, args, {
      cwd: dir,
      env: { ...process.env, LD_LIBRARY_PATH: [dir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const onData = (b: Buffer) => {
      for (const line of b.toString('utf8').split('\n')) {
        const t = line.trim()
        if (!t) continue
        this.opts.onLog?.(t.slice(0, 300))
        this.tail.push(t.slice(0, 200))
      }
      if (this.tail.length > 24) this.tail.splice(0, this.tail.length - 24)
    }
    this.proc.stdout?.on('data', onData)
    this.proc.stderr?.on('data', onData)
    this.proc.on('exit', (code, signal) => {
      this.exitCode = code
      this.exitSignal = signal
      this.proc = null
      if (!this.stopping) this.opts.onExit?.(code, signal)
    })
    const deadline = Date.now() + 60_000
    while (Date.now() < deadline) {
      if (!this.running) throw new Error(this.startupError('whisper-server завершился при запуске'))
      try {
        const r = await this.fetch(`http://127.0.0.1:${this.port}/`, { signal: AbortSignal.timeout(1000) })
        if (r.status < 500) return
      } catch {
        // server not up yet — keep polling
      }
      await new Promise((r) => setTimeout(r, 200))
    }
    throw new Error(this.startupError('whisper-server не ответил за 60 с'))
  }

  private startupError(base: string): string {
    const hint = diagnoseWhisperFailure(this.exitCode, this.tail)
    const termination =
      this.exitCode != null ? ` (код ${this.exitCode})` : this.exitSignal ? ` (сигнал ${this.exitSignal})` : ''
    const failures = this.tail.filter((line) =>
      /error|fail|fatal|out of memory|insufficient|no cuda-capable|segmentation fault|illegal instruction/i.test(line)
    )
    const output = (failures.length ? failures : this.tail).slice(-4)
    const out = output.length ? ` — вывод: ${output.join(' | ')}` : ''
    return `${base}${termination}${hint ? `. ${hint}` : ''}${out}`
  }

  stop(): void {
    this.stopping = true
    this.proc?.kill()
    this.proc = null
  }

  async transcribe(pcm: Int16Array, language: 'auto' | Lang, prompt: string, signal?: AbortSignal): Promise<WhisperResult> {
    const t0 = Date.now()
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(encodeWav(pcm))], { type: 'audio/wav' }), 'audio.wav')
    form.append('response_format', 'verbose_json')
    form.append('language', language)
    form.append('temperature', '0')
    if (prompt) form.append('prompt', prompt)
    const res = await this.fetch(`http://127.0.0.1:${this.port}/inference`, { method: 'POST', body: form, signal })
    if (!res.ok) throw new Error(`whisper HTTP ${res.status}`)
    const j = (await res.json()) as {
      text?: string
      detected_language?: string
      language?: string
      detected_language_probability?: number
      segments?: { text?: string; avg_logprob?: number; no_speech_prob?: number }[]
    }
    const segs = j.segments ?? []
    const noSpeech = segs.length ? Math.min(...segs.map((s) => s.no_speech_prob ?? 0)) : 0
    const avgLogprob = segs.length ? segs.reduce((n, s) => n + (s.avg_logprob ?? 0), 0) / segs.length : 0
    return {
      text: (j.text ?? '').replace(/\s+/g, ' ').trim(),
      lang: j.detected_language ?? j.language ?? null,
      langProb: j.detected_language_probability ?? null,
      noSpeech,
      avgLogprob,
      ms: Date.now() - t0
    }
  }
}
