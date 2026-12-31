import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_SETTINGS } from '../../src/main/store'
import { launch, newProfile, pageNamed, snapshot } from './launch'

test.skip(!existsSync('resources/stickers/hat/calm.webp') || !existsSync('resources/stickers/horns/guard.webp') || !existsSync('resources/stickers/green/guard.webp'), 'нужны картинки в resources/stickers')

async function flat(character = 'hat') {
  const profile = newProfile()
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ ...DEFAULT_SETTINGS, quiet: true, look: '2d', character }))
  const started = await launch(profile)
  await expect(started.companion.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
  return { ...started, profile }
}
const shows = (p: Page, sticker: string) => expect(p.locator('canvas')).toHaveAttribute('data-sticker', sticker, { timeout: 9000 })
const say = (p: Page, text: string) => p.evaluate(t => window.mate.say!(t), text)
const place = (app: ElectronApplication) => app.evaluate(({ BrowserWindow, screen }) => {
  const b = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('/companion/'))!.getBounds()
  const a = screen.getDisplayMatching(b).workArea
  return { x: b.x, gap: a.y + a.height - b.y - b.height }
})

test('стикер виден, фон прозрачный, меняется по разговору', async () => {
  const { app, companion } = await flat()
  await shows(companion, 'calm')
  // the first snapshot may be taken before the compositor has the picture
  await expect.poll(async () => {
    const { width, height, data } = await snapshot(app)
    expect(data[3]).toBe(0)
    let solid = 0
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 128) solid++
    return solid / (width * height)
  }).toBeGreaterThan(0.08)
  for (const [text, sticker] of [
    ['привет', 'wave'], ['таймер на 5 минут', 'done'], ['спасибо', 'love'], ['станцуй', 'sing'], ['почему небо голубое', 'teach'], ['ты дурак', 'cry'], ['спи', 'sleep']
  ] as const) {
    await say(companion, text)
    if (sticker === 'teach') await expect(companion.getByRole('status')).toContainText('Тестовый ответ')
    else await shows(companion, sticker)
  }
  await companion.screenshot({ path: 'test-results/sticker-sleep.png' })
  await app.close()
})

test('тянется только по горизонтали и остаётся там, где отпустили', async () => {
  const { app, companion } = await flat()
  const before = await place(app)
  // the main process follows the real cursor, so the cursor is replaced and the hand is not needed
  await app.evaluate(({ screen }) => { const p = screen.getCursorScreenPoint(); (globalThis as any).cursor = p; screen.getCursorScreenPoint = () => (globalThis as any).cursor })
  await companion.evaluate(() => window.mate.gesture('dragStart', 'body', 0))
  await app.evaluate(() => { const g = globalThis as any; g.cursor = { x: g.cursor.x - 200, y: g.cursor.y - 150 } })
  await expect.poll(async () => (await place(app)).x).toBe(before.x - 200)
  expect((await place(app)).gap).toBe(before.gap)
  await shows(companion, 'shock')
  await companion.evaluate(() => window.mate.gesture('dragEnd', 'body', 0))
  await companion.waitForTimeout(700)
  expect(await place(app)).toEqual({ x: before.x - 200, gap: before.gap })
  await app.close()
})

test('мышь: стикер ловит клик, пустое место пропускает; вид меняется в настройках', async () => {
  const { app, companion, profile } = await flat()
  const canvas = companion.locator('canvas')
  await companion.mouse.move(160, 300)
  await expect(canvas).toHaveAttribute('data-over', 'true')
  await companion.mouse.click(160, 240)
  await expect(canvas).toHaveAttribute('data-sticker', /love|like/)
  await companion.mouse.move(20, 200)
  await expect(canvas).toHaveAttribute('data-over', 'false')
  await app.close()

  const again = await launch(newProfile(), { MATE_FIRST_RUN: '1' })
  const settings = await pageNamed(again.app, 'settings')
  await expect(settings.getByRole('radio', { name: 'Мейт' })).toBeChecked()
  expect(again.companion.url()).toContain('who=robot')
  await settings.getByRole('radio', { name: 'Пом-Пом' }).check({ force: true })
  await expect.poll(() => again.companion.url()).toContain('look=2d')
  await settings.getByRole('radio', { name: 'Макс' }).check({ force: true })
  await expect.poll(() => again.companion.url()).toContain('who=boy')
  await expect(again.companion.locator('canvas[data-head-ratio]')).toBeAttached({ timeout: 15_000 })
  await again.app.close()
  expect(JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')).look).toBe('2d')
})

test('второй персонаж выбирается в настройках и меняет картинки по разговору', async () => {
  const first = await launch(newProfile(), { MATE_FIRST_RUN: '1' })
  const settings = await pageNamed(first.app, 'settings')
  await settings.getByRole('radio', { name: 'Дань Хэн' }).check({ force: true })
  await expect.poll(() => first.companion.url()).toContain('who=horns')
  await first.app.close()

  const horns = await flat('horns')
  const pictured = (file: string) => expect(horns.companion.locator('canvas')).toHaveAttribute('data-picture', file, { timeout: 9000 })
  await pictured('guard')
  await horns.companion.screenshot({ path: 'test-results/horns-guard.png' })
  for (const [text, sticker, file] of [['привет', 'wave', 'victory'], ['ты дурак', 'cry', 'dots'], ['спи', 'sleep', 'doze']] as const) {
    await say(horns.companion, text)
    await shows(horns.companion, sticker)
    await pictured(file)
  }
  await horns.companion.screenshot({ path: 'test-results/horns-sleep.png' })
  await horns.app.close()
})


test('третий персонаж выбирается в настройках и меняет картинки по разговору', async () => {
  const first = await launch(newProfile(), { MATE_FIRST_RUN: '1' })
  const settings = await pageNamed(first.app, 'settings')
  await settings.getByRole('radio', { name: 'Анакса' }).check({ force: true })
  await expect.poll(() => first.companion.url()).toContain('who=green')
  await first.app.close()

  const green = await flat('green')
  const pictured = (file: string) => expect(green.companion.locator('canvas')).toHaveAttribute('data-picture', file, { timeout: 9000 })
  await pictured('guard')
  await green.companion.screenshot({ path: 'test-results/green-guard.png' })
  for (const [text, sticker, file] of [['привет', 'wave', 'flame'], ['ты дурак', 'cry', 'alert'], ['спи', 'sleep', 'cosy']] as const) {
    await say(green.companion, text)
    await shows(green.companion, sticker)
    await pictured(file)
  }
  await green.companion.screenshot({ path: 'test-results/green-sleep.png' })
  await green.app.close()
})
