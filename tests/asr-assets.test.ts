import { createHash } from 'node:crypto'
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { create as createTar } from 'tar'
import { describe, expect, it } from 'vitest'
import { AsrAssets } from '../src/main/asr/assets'
import type { FetchFn } from '../src/main/providers/adapter'

const releaseUrl = 'https://api.github.com/repos/Spider-68/copilot/releases/tags/v0.2.0'
const cudaUrl = 'https://github.com/Spider-68/copilot/releases/download/v0.2.0/whisper-linux-cuda-x64.tar.gz'
const cudaAssetName = 'whisper-linux-cuda-x64.tar.gz'

async function createCudaArchive(root: string): Promise<{ bytes: Uint8Array; sha256: string }> {
  const stage = join(root, 'stage')
  mkdirSync(stage)
  const server = join(stage, 'whisper-server')
  writeFileSync(server, '#!/bin/sh\nexit 0\n')
  chmodSync(server, 0o755)
  const archive = join(root, cudaAssetName)
  await createTar({ cwd: stage, file: archive, gzip: true }, ['whisper-server'])
  const bytes = new Uint8Array(readFileSync(archive))
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') }
}

function cudaFetch(bytes: Uint8Array, digest: string): FetchFn {
  return async (input) => {
    if (String(input) === releaseUrl) {
      return new Response(
        JSON.stringify({
          assets: [{ name: cudaAssetName, digest: `sha256:${digest}`, browser_download_url: cudaUrl }]
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    }
    if (String(input) === cudaUrl) {
      const body = new ArrayBuffer(bytes.byteLength)
      new Uint8Array(body).set(bytes)
      return new Response(body, { status: 200 })
    }
    throw new Error(`Unexpected request: ${String(input)}`)
  }
}

describe('Linux CUDA sidecar installation', () => {
  it.skipIf(process.platform === 'linux')('does not try to download a Linux CUDA asset on another platform', async () => {
    const root = mkdtempSync(join(tmpdir(), 'copilot-cuda-platform-'))
    const assets = new AsrAssets(join(root, 'asr'), async () => {
      throw new Error('CUDA download should not be attempted')
    }, '0.2.0')
    try {
      await expect(assets.downloadBinary('cuda', () => {})).rejects.toThrow(/только для Linux x64/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it.skipIf(process.platform !== 'linux' || process.arch !== 'x64')('downloads, verifies, extracts and marks the server executable', async () => {
    const root = mkdtempSync(join(tmpdir(), 'copilot-cuda-install-'))
    try {
      const { bytes, sha256 } = await createCudaArchive(root)
      const assets = new AsrAssets(join(root, 'asr'), cudaFetch(bytes, sha256), '0.2.0')
      const progress: { received: number; total: number }[] = []

      await assets.downloadBinary('cuda', (p) => progress.push({ received: p.received, total: p.total }))

      const server = assets.serverPath('cuda')
      expect(server).toBe(join(root, 'asr', 'cuda', 'whisper-server'))
      expect(readFileSync(server!, 'utf8')).toContain('#!/bin/sh')
      expect(statSync(server!).mode & 0o111).not.toBe(0)
      expect(progress.at(-1)).toEqual({ received: bytes.length, total: bytes.length })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it.skipIf(process.platform !== 'linux' || process.arch !== 'x64')('rejects a CUDA archive with a mismatched release digest before extraction', async () => {
    const root = mkdtempSync(join(tmpdir(), 'copilot-cuda-digest-'))
    try {
      const { bytes } = await createCudaArchive(root)
      const assets = new AsrAssets(join(root, 'asr'), cudaFetch(bytes, '0'.repeat(64)), '0.2.0')

      await expect(assets.downloadBinary('cuda', () => {})).rejects.toThrow(/Контрольная сумма архива/)
      expect(assets.serverPath('cuda')).toBeNull()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
