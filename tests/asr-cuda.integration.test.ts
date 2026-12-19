import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FetchFn } from '../src/main/providers/adapter'
import { WhisperSidecar } from '../src/main/asr/whisper'

const serverPath = process.env.COPILOT_CUDA_SERVER
const modelPath = process.env.COPILOT_CUDA_MODEL
const enabled = process.platform === 'linux' && !!serverPath && !!modelPath
const fetcher: FetchFn = (input, init) => globalThis.fetch(input, init)

describe.skipIf(!enabled)('Linux NVIDIA CUDA inference', () => {
  const logs: string[] = []
  let sidecar: WhisperSidecar

  beforeAll(async () => {
    if (!serverPath || !modelPath) throw new Error('Set COPILOT_CUDA_SERVER and COPILOT_CUDA_MODEL')
    if (!existsSync(serverPath)) throw new Error(`CUDA server not found: ${serverPath}`)
    if (!existsSync(modelPath)) throw new Error(`Whisper model not found: ${modelPath}`)
    const devices = execFileSync('nvidia-smi', ['-L'], { encoding: 'utf8' })
    expect(devices).toMatch(/^GPU \d+:/m)

    sidecar = new WhisperSidecar(
      {
        serverPath,
        modelPath,
        backend: 'cuda',
        threads: 2,
        onLog: (line) => logs.push(line)
      },
      fetcher
    )
    await sidecar.start()
  }, 120_000)

  afterAll(() => sidecar?.stop())

  it(
    'initializes a CUDA device and completes inference through the local server',
    async () => {
      const result = await sidecar.transcribe(new Int16Array(16_000), 'en', '', AbortSignal.timeout(120_000))

      expect(logs.join('\n')).toMatch(/CUDA/i)
      expect(result.text).toEqual(expect.any(String))
      expect(result.ms).toBeGreaterThan(0)
    },
    180_000
  )
})
