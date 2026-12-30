import { createEngine } from './engine'
import { serve } from './serve'

// Runs as an Electron utility process: the model blocks its thread and takes 340 MB, so it lives apart.
const engine = createEngine(process.argv[2]!)
serve((pcm: Float32Array) => engine.transcribe(pcm))
