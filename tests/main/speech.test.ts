import { createHash } from 'node:crypto'
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createEngine } from '../../src/main/speech/engine'
import { ensureModel, GIGA_AM, isInstalled, type ModelSource } from '../../src/main/speech/model'

const MODEL = resolve('models/speech')
const MODEL_FILES = GIGA_AM.files
const wav = (name: string) => {
  const b = readFileSync(resolve('tests/fixtures', name))
  const data = b.subarray(b.indexOf('data') + 8)
  return Float32Array.from({ length: Math.floor(data.length / 2) }, (_, i) => data.readInt16LE(i * 2) / 32768)
}

describe.skipIf(!existsSync(join(MODEL, 'tokens.txt')))('распознавание (нужна папка models/speech)', () => {
  let engine: ReturnType<typeof createEngine>
  beforeAll(() => { engine = createEngine(MODEL) }, 30_000)

  test('русский', () => expect(engine.transcribe(wav('ru.wav'))).toMatch(/таймер.*пожалуйста/i))
  test('английский', () => expect(engine.transcribe(wav('en.wav'))).toMatch(/calculator/i))
  test('тишина, слабый шум и обрывок ничего не дают', () => {
    expect(engine.transcribe(new Float32Array(32_000))).toBe('')
    expect(engine.transcribe(Float32Array.from({ length: 32_000 }, () => (Math.random() - 0.5) * 0.008))).toBe('')
    expect(engine.transcribe(wav('ru.wav').subarray(16_000, 16_000 + 4_700))).toBe('')
  })
  test('папка с кириллицей и пробелом', async () => {
    const dir = resolve('models', 'Иван Петров')
    mkdirSync(dir, { recursive: true })
    try {
      for (const f of MODEL_FILES) if (!existsSync(join(dir, f))) linkSync(join(MODEL, f), join(dir, f))
      expect(createEngine(dir).transcribe(wav('ru.wav'))).toMatch(/таймер/i)
    } finally {
      await rm(dir, { recursive: true, force: true }) // rmSync of Node 24.12 silently skips Cyrillic paths
    }
  }, 30_000)
})

describe('загрузка модели', () => {
  const TAR = join(process.env.SystemRoot!, 'System32', 'tar.exe')
  const tmp = () => mkdtempSync(join(tmpdir(), 'mate модель '))
  let archive: Buffer
  let server: Server
  let source: ModelSource
  let ranges: (string | undefined)[]
  let cutAt: number | null

  beforeAll(async () => {
    const d = tmp()
    mkdirSync(join(d, 'pack'))
    for (const f of MODEL_FILES) writeFileSync(join(d, 'pack', f), f.repeat(5000))
    execFileSync(TAR, ['-cjf', join(d, 'a.tar.bz2'), '-C', d, 'pack'])
    archive = readFileSync(join(d, 'a.tar.bz2'))
    server = createServer((req, res) => {
      ranges.push(req.headers.range)
      const from = Number(/bytes=(\d+)-/.exec(req.headers.range ?? '')?.[1] ?? 0)
      res.writeHead(from ? 206 : 200, { 'content-length': archive.length - from })
      if (cutAt !== null) { res.write(archive.subarray(from, cutAt)); setTimeout(() => res.destroy(), 30) }
      else res.end(archive.subarray(from))
    })
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  })
  afterAll(() => { server.close() })
  beforeEach(() => {
    ranges = []; cutAt = null
    source = {
      url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/a.tar.bz2`, bytes: archive.length,
      sha256: createHash('sha256').update(archive).digest('hex'), folder: 'pack', files: MODEL_FILES, diskBytes: 1000
    }
  })
  const never = new AbortController().signal

  test('скачивает, проверяет, распаковывает и убирает за собой', async () => {
    const dir = join(tmp(), 'speech')
    const progress: string[] = []
    expect(isInstalled(dir, MODEL_FILES)).toBe(false)
    await ensureModel(dir, source, p => progress.push(p.phase), never)
    expect(isInstalled(dir, MODEL_FILES)).toBe(true)
    expect(readdirSync(dir).sort()).toEqual([...MODEL_FILES].sort())
    expect(readdirSync(join(dir, '..'))).toEqual(['speech'])
    expect(new Set(progress)).toEqual(new Set(['download', 'unpack']))
    await ensureModel(dir, source, () => {}, never)
    expect(ranges).toHaveLength(1)
  })
  test('продолжает с того же байта после обрыва', async () => {
    const dir = join(tmp(), 'speech')
    cutAt = 100
    await expect(ensureModel(dir, source, () => {}, never)).rejects.toThrow()
    cutAt = null
    await ensureModel(dir, source, () => {}, never)
    expect(ranges[1]).toBe('bytes=100-')
    expect(isInstalled(dir, MODEL_FILES)).toBe(true)
  })
  test('неверная контрольная сумма: файл удалён, следующая попытка с нуля', async () => {
    const dir = join(tmp(), 'speech')
    await expect(ensureModel(dir, { ...source, sha256: '0'.repeat(64) }, () => {}, never)).rejects.toThrow(/checksum/)
    expect(readdirSync(join(dir, '..'))).toEqual([])
    await ensureModel(dir, source, () => {}, never)
    expect(ranges).toEqual([undefined, undefined])
  })
  test('мало места: понятная ошибка до загрузки', async () => {
    await expect(ensureModel(join(tmp(), 'speech'), { ...source, diskBytes: 1e18 }, () => {}, never)).rejects.toThrow(/space/)
    expect(ranges).toEqual([])
  })
})
