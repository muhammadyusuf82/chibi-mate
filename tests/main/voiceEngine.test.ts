import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createVoice } from '../../src/main/speech/voiceEngine'
import { SUPERTONIC } from '../../src/main/speech/model'

const MODEL = resolve('models/voice')
describe.skipIf(!SUPERTONIC.files.every(f => existsSync(join(MODEL, f))))('голос (нужна папка models/voice)', () => {
  test('произносит русскую и английскую фразу разными голосами', () => {
    const voice = createVoice(MODEL)
    for (const [text, lang, sid] of [['Привет!', 'ru', 1], ['Hello!', 'en', 8]] as const) {
      const { pcm, rate } = voice.say({ text, lang, sid, speed: 1.05 })
      expect(rate).toBe(44_100)
      expect(pcm.length / rate).toBeGreaterThan(0.5)
      expect(pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeGreaterThan(0.05)
    }
  }, 60_000)
})
