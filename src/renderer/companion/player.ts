import type { Clip } from '../../shared/bridge'

let context: AudioContext | null = null
let playing = 0

/** Plays a sound through the default speakers; returns the way to stop it. */
export function playClip({ pcm, rate }: Clip, onEnd: () => void): () => void {
  context ??= new AudioContext()
  const ctx = context
  void ctx.resume()
  playing++
  const buffer = ctx.createBuffer(1, pcm.length, rate)
  buffer.copyToChannel(new Float32Array(pcm), 0)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  source.onended = () => {
    if (--playing === 0) void ctx.suspend() // an open sound device costs battery
    onEnd()
  }
  source.start()
  return () => source.stop()
}
