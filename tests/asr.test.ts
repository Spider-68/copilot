import { describe, expect, it } from 'vitest'
import { applyVocabulary, diagnoseWhisperFailure, isHallucination, stripTags, whisperServerArgs } from '../src/main/asr/whisper'

const VOCAB = ['PostgreSQL', 'FastAPI', 'Kubernetes', 'Docker', 'React', 'TypeScript']

describe('non-speech tag handling', () => {
  it('treats bracketed/music-only output as not speech', () => {
    expect(isHallucination('[ТРЕВОЖНАЯ МУЗЫКА]')).toBe(true)
    expect(isHallucination('[музыка]')).toBe(true)
    expect(isHallucination('(applause)')).toBe(true)
    expect(isHallucination('[BLANK_AUDIO]')).toBe(true)
    expect(isHallucination('♪♪♪')).toBe(true)
    expect(isHallucination('  ...  ')).toBe(true)
  })

  it('keeps real speech that merely contains a tag', () => {
    expect(isHallucination('[музыка] привет, как дела')).toBe(false)
    expect(stripTags('[музыка] привет, как дела')).toBe('привет, как дела')
    expect(stripTags('расскажи про REST (и gRPC)')).toBe('расскажи про REST')
    expect(stripTags('обычная фраза без тегов')).toBe('обычная фраза без тегов')
  })

  it('still catches the known subtitle hallucinations', () => {
    expect(isHallucination('Спасибо за просмотр')).toBe(true)
    expect(isHallucination('Thanks for watching')).toBe(true)
  })
})

describe('vocabulary normalization (never invents a term)', () => {
  it('fixes casing of a term the model already produced', () => {
    expect(applyVocabulary('мы используем kubernetes и docker', VOCAB)).toBe('мы используем Kubernetes и Docker')
    expect(applyVocabulary('пишем на typescript', VOCAB)).toBe('пишем на TypeScript')
  })

  it('fixes a small typo in a long term', () => {
    expect(applyVocabulary('подняли kubernets', VOCAB)).toBe('подняли Kubernetes')
  })

  it('never inserts a term that was not spoken', () => {
    const plain = 'расскажи о себе и своём опыте'
    expect(applyVocabulary(plain, VOCAB)).toBe(plain)
  })

  it('does not mangle an ordinary word near a short term', () => {
    // "React" is short → casing-only match, so the real word "reacts" is left alone.
    expect(applyVocabulary('он reacts на изменения', VOCAB)).toBe('он reacts на изменения')
  })
})

describe('whisper-server crash diagnosis', () => {
  it('spots an unsupported CPU (missing required instructions)', () => {
    expect(diagnoseWhisperFailure(1, ['Illegal instruction'])).toMatch(/инструкц/)
  })

  it('spots CUDA, corrupt model, busy port and permission errors', () => {
    expect(diagnoseWhisperFailure(1, ['CUDA error: out of memory'])).toMatch(/CUDA/)
    expect(diagnoseWhisperFailure(1, ['CUDA driver version is insufficient for CUDA runtime version'])).toMatch(/CUDA/)
    expect(diagnoseWhisperFailure(1, ['failed to load model from file'])).toMatch(/модел/)
    expect(diagnoseWhisperFailure(1, ['error: bind: address already in use'])).toMatch(/порт занят/)
    expect(diagnoseWhisperFailure(1, ['permission denied'])).toMatch(/прав/)
  })

  it('does not classify normal CUDA or AMX status messages as GPU failures', () => {
    expect(diagnoseWhisperFailure(1, ['ggml_cuda_init: found 1 CUDA devices', 'AMX is not ready to be used!'])).toBeNull()
  })

  it('returns null for a clean/unknown exit', () => {
    expect(diagnoseWhisperFailure(0, ['server listening on 127.0.0.1'])).toBeNull()
    expect(diagnoseWhisperFailure(null, [])).toBeNull()
  })
})

describe('whisper-server backend arguments', () => {
  const common = { modelPath: 'model.bin', threads: 4 }

  it('selects the default GPU for CUDA without changing CPU arguments', () => {
    const cpuArgs = whisperServerArgs({ ...common, backend: 'cpu' }, 1234)
    const cudaArgs = whisperServerArgs({ ...common, backend: 'cuda' }, 1234)

    expect(cpuArgs).not.toContain('-dev')
    expect(cudaArgs.slice(-2)).toEqual(['-dev', '0'])
    expect(cudaArgs.slice(0, -2)).toEqual(cpuArgs)
  })
})
