import { createRequire } from 'node:module'
import { join } from 'node:path'

interface Stream { acceptWaveform(w: { sampleRate: number; samples: Float32Array }): void }
interface OfflineRecognizer { createStream(): Stream; decode(s: Stream): void; getResult(s: Stream): { text: string } }
interface Sherpa { OfflineRecognizer: new (config: object) => OfflineRecognizer }

export const SAMPLE_RATE = 16_000
const MIN_SAMPLES = 0.3 * SAMPLE_RATE
const SILENCE_RMS = 0.005

const rms = (pcm: Float32Array) => Math.sqrt(pcm.reduce((sum, v) => sum + v * v, 0) / pcm.length)

/** Loads the model into this process (about 340 MB). Speech in, text out; '' when nobody spoke. */
export function createEngine(modelDir: string) {
  const { OfflineRecognizer } = createRequire(__filename)('sherpa-onnx-node') as Sherpa
  const at = (f: string) => join(modelDir, f)
  const recognizer = new OfflineRecognizer({
    featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: at('encoder.int8.onnx'), decoder: at('decoder.onnx'), joiner: at('joiner.onnx') },
      tokens: at('tokens.txt'),
      modelType: 'nemo_transducer',
      numThreads: 4,
      provider: 'cpu'
    }
  })
  return {
    transcribe(pcm: Float32Array): string {
      if (pcm.length < MIN_SAMPLES || rms(pcm) < SILENCE_RMS) return ''
      const stream = recognizer.createStream()
      stream.acceptWaveform({ sampleRate: SAMPLE_RATE, samples: pcm })
      recognizer.decode(stream)
      return recognizer.getResult(stream).text.trim()
    }
  }
}
