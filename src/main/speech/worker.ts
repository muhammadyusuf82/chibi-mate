import { createEngine } from './engine'
import type { Reply } from './recognizer'

// Runs as an Electron utility process: the model blocks its thread and takes 340 MB, so it lives apart.
const engine = createEngine(process.argv[2]!)

process.parentPort.on('message', ({ data }: { data: { id: number; pcm: Float32Array } }) => {
  let reply: Reply
  try {
    reply = { id: data.id, text: engine.transcribe(data.pcm) }
  } catch (e) {
    reply = { id: data.id, error: String(e) }
  }
  process.parentPort.postMessage(reply)
})
