import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, open, rename, rm, stat, statfs } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

export const MODEL_FILES = ['encoder.int8.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt'] as const

export interface ModelSource { url: string; sha256: string; bytes: number; folder: string; diskBytes: number }
export interface ModelProgress { phase: 'download' | 'unpack'; done: number; total: number }

const NAME = 'sherpa-onnx-nemo-transducer-punct-giga-am-v4-ru-en-2026-11-28'
/** GigaAM v4, Russian and English, MIT licence. */
export const GIGA_AM: ModelSource = {
  url: `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${NAME}.tar.bz2`,
  sha256: 'e4221f872c942dd8b552df3c855eb7a7a01ab11893a0aceae7578bef2b5b2b23',
  bytes: 166_999_918,
  folder: NAME,
  diskBytes: 420_000_000
}

export const isInstalled = (dir: string) => MODEL_FILES.every(f => existsSync(join(dir, f)))

/** Downloads (resuming where it stopped), verifies and unpacks the speech model into `dir`. */
export async function ensureModel(
  dir: string, onProgress: (p: ModelProgress) => void, signal: AbortSignal, source: ModelSource = GIGA_AM
): Promise<string> {
  if (isInstalled(dir)) return dir
  const part = `${dir}.part`
  const unpacked = `${dir}.unpacked`
  await mkdir(dirname(dir), { recursive: true })

  const disk = await statfs(dirname(dir))
  const have = await sizeOf(part)
  if (disk.bavail * disk.bsize < source.diskBytes - have) throw new Error('Not enough disk space for the speech model')

  await download(source, part, onProgress, signal)
  if (await sha256(part, signal) !== source.sha256) {
    await rm(part, { force: true })
    throw new Error('Speech model checksum mismatch')
  }

  onProgress({ phase: 'unpack', done: 0, total: 1 })
  await rm(unpacked, { recursive: true, force: true })
  await mkdir(unpacked)
  // the tar that ships with Windows; other tars on PATH mistake "C:" for a host name
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  await promisify(execFile)(tar, ['-xjf', part, '-C', unpacked, ...MODEL_FILES.map(f => `${source.folder}/${f}`)], { signal, windowsHide: true })
  await rm(dir, { recursive: true, force: true })
  await rename(join(unpacked, source.folder), dir)
  await rm(unpacked, { recursive: true, force: true })
  await rm(part, { force: true })
  onProgress({ phase: 'unpack', done: 1, total: 1 })
  return dir
}

const sizeOf = (path: string) => stat(path).then(s => s.size, () => 0)

async function download(source: ModelSource, part: string, onProgress: (p: ModelProgress) => void, signal: AbortSignal): Promise<void> {
  let have = await sizeOf(part)
  if (have > source.bytes) { await rm(part); have = 0 }
  if (have === source.bytes) return
  const response = await fetch(source.url, { signal, headers: have ? { range: `bytes=${have}-` } : {} })
  if (!response.ok || !response.body) throw new Error(`Speech model download failed: ${response.status}`)
  if (response.status !== 206) have = 0

  const file = await open(part, have ? 'a' : 'w')
  try {
    for await (const chunk of response.body) {
      await file.write(chunk)
      have += chunk.length
      onProgress({ phase: 'download', done: have, total: source.bytes })
    }
  } finally {
    await file.close()
  }
  if (have !== source.bytes) throw new Error('Speech model download was cut short')
}

async function sha256(path: string, signal: AbortSignal): Promise<string> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(path), hash, { signal })
  return hash.digest('hex')
}
