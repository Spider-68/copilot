import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'linux' || process.arch !== 'x64') {
  console.error('CUDA integration tests require Linux x64.')
  process.exit(1)
}

for (const name of ['COPILOT_CUDA_SERVER', 'COPILOT_CUDA_MODEL']) {
  const path = process.env[name]
  if (!path || !existsSync(path)) {
    console.error(`${name} must point to an existing file.`)
    process.exit(1)
  }
}

const gpuCheck = spawnSync('nvidia-smi', ['-L'], { encoding: 'utf8' })
if (gpuCheck.error) throw gpuCheck.error
if (gpuCheck.stdout) process.stdout.write(gpuCheck.stdout)
if (gpuCheck.status !== 0 || !/^GPU \d+:/m.test(gpuCheck.stdout)) {
  console.error('nvidia-smi failed; a working NVIDIA driver and GPU are required.')
  process.exit(1)
}

const vitest = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url))
const result = spawnSync(process.execPath, [vitest, 'run', 'tests/asr-cuda.integration.test.ts'], { stdio: 'inherit' })
if (result.error) throw result.error
process.exit(result.status ?? 1)
