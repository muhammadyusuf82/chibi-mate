import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { launch, newProfile, pageNamed } from './launch'

const say = (page: Page, text: string) => page.evaluate(t => window.mate.say!(t), text)
const ready = (page: Page) => expect(page.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
/** Something on the chest of the figure, in page pixels. */
const CHEST = { x: 160, y: 270 }
const click = async (app: ElectronApplication, button: 'left' | 'right', { x, y } = CHEST) => app.evaluate(({ BrowserWindow }, p) => {
  const wc = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('/companion/'))!.webContents
  wc.sendInputEvent({ type: 'mouseMove', x: p.x, y: p.y })
  wc.sendInputEvent({ type: 'mouseDown', x: p.x, y: p.y, button: p.button, clickCount: 1 })
  wc.sendInputEvent({ type: 'mouseUp', x: p.x, y: p.y, button: p.button, clickCount: 1 })
}, { x, y, button })

test('простой вопрос: облачко со временем', async () => {
  const { app, companion } = await launch()
  await ready(companion)
  await say(companion, 'который час')
  await expect(companion.getByRole('status')).toContainText(/\d\d:\d\d/)
  await app.close()
})

test('обида сохраняется после перезапуска', async () => {
  const profile = newProfile()
  const first = await launch(profile)
  await ready(first.companion)
  for (let i = 0; i < 5; i++) await say(first.companion, 'ты дурак')
  await expect(first.companion.locator('canvas')).toHaveAttribute('data-mood', 'offended')
  await first.app.close()
  expect(JSON.parse(readFileSync(join(profile, 'mood.json'), 'utf8')).politeness).toBeLessThan(-50)

  const second = await launch(profile)
  await ready(second.companion)
  await expect(second.companion.locator('canvas')).toHaveAttribute('data-mood', 'offended')
  await second.app.close()
})

test('ответ AI показан как текст и попадает в кеш', async () => {
  const profile = newProfile()
  const evil = '<img src=x onerror=alert(1)>'
  const { app, companion } = await launch(profile, { MATE_TEST_AI: evil })
  await ready(companion)
  await say(companion, 'почему небо синее')
  await expect(companion.getByRole('status')).toHaveText(evil)
  expect(await companion.locator('img').count()).toBe(0)
  await app.close()
  expect(readFileSync(join(profile, 'cache.json'), 'utf8')).toContain('onerror')
})

test('смена модели командой сохраняется', async () => {
  const profile = newProfile()
  const { app, companion } = await launch(profile)
  await ready(companion)
  await say(companion, 'переключись на опус')
  await expect(companion.getByRole('status')).toContainText(/Opus/)
  await app.close()
  expect(JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')).model).toBe('claude-opus-5-6')
})

test('мышь: над пустотой пропускает, над персонажем ловит', async () => {
  const { app, companion } = await launch()
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('/companion/'))!
    const real = w.setIgnoreMouseEvents.bind(w)
    w.setIgnoreMouseEvents = (ignore, options) => { (globalThis as any).ignores = ignore; real(ignore, options) }
  })
  const ignores = () => app.evaluate(() => (globalThis as any).ignores)
  await ready(companion)
  await companion.mouse.move(CHEST.x, CHEST.y)
  await expect.poll(ignores).toBe(false)
  await companion.mouse.move(10, 10)
  await expect.poll(ignores).toBe(true)
  await app.close()
})

test('меню по правой кнопке', async () => {
  const { app, companion } = await launch()
  await ready(companion)
  await app.evaluate(({ Menu }) => {
    Menu.prototype.popup = function (this: Electron.Menu) { (globalThis as any).menu = this; (globalThis as any).shown = this.items.map(i => i.label) }
  })
  await click(app, 'right')
  await expect.poll(() => app.evaluate(() => (globalThis as any).shown?.filter(Boolean))).toEqual(['Персонаж', 'Настройки и характер', 'Тихий режим', 'Скрыть', 'Выход'])

  // hidden, it still keeps its promises: a timer brings it back
  const visible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible())
  await say(companion, 'поставь таймер на 2 секунды')
  await app.evaluate(() => (globalThis as any).menu.items.find((i: Electron.MenuItem) => i.label === 'Скрыть').click())
  expect(await visible()).toBe(false)
  await expect.poll(visible, { timeout: 6000 }).toBe(true)
  await app.close()
})

const MODEL = resolve('models/speech')
test('нажал, сказал, отпустил: слышит голос из микрофона', async () => {
  test.skip(!existsSync(join(MODEL, 'tokens.txt')), 'нужна папка models/speech')
  const { app, companion } = await launch(newProfile(), { MATE_SPEECH_MODEL: MODEL }, [
    '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${resolve('tests/fixtures/ru.wav')}`
  ])
  await ready(companion)
  await companion.mouse.move(CHEST.x, CHEST.y)
  await companion.mouse.down()
  await companion.waitForTimeout(4500) // the recording lasts 4.2 s and then starts over
  await companion.mouse.up()
  await expect(companion.getByRole('status')).toContainText(/5 мин|пять мин/i, { timeout: 10_000 })
  await app.close()
})

test('скрыли посреди ответа: замолкает и возвращается спокойным', async () => {
  const { app, companion } = await launch(newProfile(), { MATE_TEST_AI: 'Это очень длинный ответ, который приходит по словам и ещё не закончился', MATE_TEST_AI_PAUSE: '400' })
  await ready(companion)
  await say(companion, 'почему небо синее')
  const bubble = companion.getByRole('status')
  await expect(bubble).toContainText('очень')
  const visible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible())
  await app.evaluate(({ Menu }) => {
    Menu.prototype.popup = function (this: Electron.Menu) { this.items.find(i => i.label === 'Скрыть')!.click() }
  })
  await click(app, 'right')
  await expect.poll(visible).toBe(false)
  await companion.waitForTimeout(900)
  await app.evaluate(({ app }) => { app.emit('second-instance') })
  expect(await visible()).toBe(true)
  await companion.waitForTimeout(300)
  await expect(bubble).toHaveCount(0)
  await app.close()
})

test('таймер посреди ответа виден вместе с ответом', async () => {
  const { app, companion } = await launch(newProfile(), { MATE_TEST_AI: 'раз два три четыре пять шесть семь восемь', MATE_TEST_AI_PAUSE: '400' })
  await ready(companion)
  await say(companion, 'поставь таймер на 2 секунды')
  await companion.waitForTimeout(800)
  await say(companion, 'почему небо синее')
  await expect(companion.getByRole('status')).toContainText(/(врем|таймер).* раз два три/i, { timeout: 8000 })
  await app.close()
})

test('процесс страницы упал: персонаж возвращается сам', async () => {
  const { app } = await launch()
  await ready(await pageNamed(app, 'companion'))
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.forcefullyCrashRenderer())
  await expect.poll(() => app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript('document.querySelector("canvas")?.hasAttribute("data-ready")').catch(() => false)), { timeout: 15_000 }).toBe(true)
  await app.close()
})
