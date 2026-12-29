import workletUrl from './recorder.worklet.js?url'

const RATE = 16_000
const MAX_SAMPLES = 30 * RATE
/** People let go of the button a little before the last word is over. */
const TAIL_MS = 200

export interface Recording {
  /** The microphone is on. */
  opened: Promise<unknown>
  /** Closes the microphone. Rejects if it could not be opened. */
  stop(): Promise<Float32Array>
}

export function record(deviceId: string | null): Recording {
  const blocks: Float32Array[] = []
  let samples = 0
  const opened = open(deviceId, block => {
    if (samples < MAX_SAMPLES) { blocks.push(block); samples += block.length }
    else void opened.then(close => close())
  })
  opened.catch(() => {}) // reported by stop()
  return {
    opened,
    async stop() {
      const close = await opened
      await new Promise(r => setTimeout(r, TAIL_MS))
      close()
      const pcm = new Float32Array(samples)
      let at = 0
      for (const b of blocks) { pcm.set(b, at); at += b.length }
      return pcm
    }
  }
}

async function open(deviceId: string | null, onBlock: (b: Float32Array) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // "ideal": a microphone that was unplugged falls back to the default one
    audio: { ...(deviceId && { deviceId: { ideal: deviceId } }), channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  })
  const context = new AudioContext({ sampleRate: RATE })
  const close = () => {
    for (const t of stream.getTracks()) t.stop()
    if (context.state !== 'closed') void context.close()
  }
  try {
    await context.audioWorklet.addModule(workletUrl)
    const node = new AudioWorkletNode(context, 'recorder', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    node.port.onmessage = e => onBlock(e.data as Float32Array)
    context.createMediaStreamSource(stream).connect(node)
    return close
  } catch (e) {
    close()
    throw e
  }
}
