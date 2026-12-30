import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { Clip } from '../../shared/bridge'
import type { VoiceOrder } from './speaker'

interface OfflineTts { generate(o: object): { samples: Float32Array; sampleRate: number } }
interface Sherpa { OfflineTts: new (config: object) => OfflineTts; GenerationConfig: new (o: object) => object }

/** More steps sound cleaner and take longer; with 5 the recogniser began to mishear words. */
const STEPS = 8
/** More threads turned out slower. */
const THREADS = 4

/** Loads the voice model into this process. Text in, sound out. */
export function createVoice(modelDir: string) {
  const { OfflineTts, GenerationConfig } = createRequire(__filename)('sherpa-onnx-node') as Sherpa
  const at = (f: string) => join(modelDir, f)
  const tts = new OfflineTts({
    model: {
      supertonic: {
        durationPredictor: at('duration_predictor.int8.onnx'), textEncoder: at('text_encoder.int8.onnx'),
        vectorEstimator: at('vector_estimator.int8.onnx'), vocoder: at('vocoder.int8.onnx'),
        ttsJson: at('tts.json'), unicodeIndexer: at('unicode_indexer.bin'), voiceStyle: at('voice.bin')
      },
      numThreads: THREADS,
      provider: 'cpu'
    },
    maxNumSentences: 1
  })
  return {
    say({ text, lang, sid, speed }: VoiceOrder): Clip {
      // Electron does not allow memory that belongs to somebody else, hence no external buffer
      const a = tts.generate({ text, enableExternalBuffer: false, generationConfig: new GenerationConfig({ sid, speed, numSteps: STEPS, extra: { lang } }) })
      return { pcm: a.samples, rate: a.sampleRate }
    }
  }
}
