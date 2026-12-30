import { expect, test } from '@playwright/test'
import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DEFAULT_SETTINGS } from '../../src/main/store'
import { launch, newProfile, pageNamed } from './launch'

const MODEL = resolve('models/voice')

test('отвечает своим голосом, а не голосом Windows', async () => {
  test.skip(!existsSync(join(MODEL, 'voice.bin')) || !existsSync('resources/stickers/horns/guard.webp'), 'нужны models/voice и картинки')
  const profile = newProfile()
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ ...DEFAULT_SETTINGS, quiet: false, look: '2d', character: 'horns' }))
  const { app, companion } = await launch(profile, { MATE_VOICE_MODEL: MODEL }, ['--mute-audio'])
  await expect(companion.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
  await companion.evaluate(() => {
    const w = window as any
    w.heard = []; w.native = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) { w.heard.push(this.buffer!.duration); return start.apply(this, a) }
    speechSynthesis.speak = () => { w.native++ }
  })
  await companion.evaluate(() => window.mate.say!('как тебя зовут'))
  await expect(companion.getByRole('status')).toContainText('Дань Хэн')
  await expect.poll(() => companion.evaluate(() => (window as any).heard.length), { timeout: 20_000 }).toBeGreaterThan(0)
  expect(await companion.evaluate(() => (window as any).heard[0])).toBeGreaterThan(0.5)
  expect(await companion.evaluate(() => (window as any).native)).toBe(0)
  await expect(companion.getByRole('status')).toBeHidden({ timeout: 15_000 }) // the phrase ends and the bubble goes away
  await app.close()
})

test('пока голос не скачан, говорит Windows', async () => {
  const { app, companion } = await launch()
  expect(await companion.evaluate(() => window.mate.voice('Привет', 'ru', false))).toBeNull()
  await app.close()
})

test('голос можно послушать в настройках', async () => {
  test.skip(!existsSync(join(MODEL, 'voice.bin')), 'нужны models/voice')
  const { app } = await launch(newProfile(), { MATE_VOICE_MODEL: MODEL, MATE_FIRST_RUN: '1' }, ['--mute-audio'])
  const page = await pageNamed(app, 'settings')
  await page.evaluate(() => {
    const w = window as any, start = AudioBufferSourceNode.prototype.start
    w.heard = []
    AudioBufferSourceNode.prototype.start = function (...a) { w.heard.push(this.buffer!.duration); return start.apply(this, a) }
  })
  await page.getByRole('button', { name: 'Послушать' }).click()
  await expect.poll(() => page.evaluate(() => (window as any).heard[0]), { timeout: 20_000 }).toBeGreaterThan(0.8)
  await app.close()
})
