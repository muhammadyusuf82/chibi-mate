import { expect, test, type ElectronApplication } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_SETTINGS } from '../../src/main/store'
import { CUES } from '../../src/shared/types'
import { launch, newProfile, snapshot } from './launch'

for (const figure of ['robot', 'boy', 'girl'] as const) test(`чиби виден целиком, фон прозрачный, пропорции чиби: ${figure}`, async () => {
  const profile = newProfile()
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ ...DEFAULT_SETTINGS, quiet: true, look: '3d', figure }))
  const { app, companion } = await launch(profile)
  expect(companion.url()).toContain(`who=${figure}`)
  const canvas = companion.locator('canvas[data-ready]')
  await expect(canvas).toBeAttached({ timeout: 15_000 })
  await companion.waitForTimeout(600)
  const { width, height, data } = await snapshot(app)
  const headRatio = Number(await canvas.getAttribute('data-head-ratio'))
  const scale = await companion.evaluate(() => devicePixelRatio)
  await app.close()

  const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3]!
  let top = height, bottom = 0, left = width, right = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (alpha(x, y) > 128) {
    top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x)
  }
  expect(alpha(2, 2)).toBe(0)
  expect((bottom - top) / scale).toBeGreaterThan(180)
  expect((bottom - top) / scale).toBeLessThan(220)
  expect(height - bottom, 'стоит на нижнем краю').toBeLessThan(12 * scale)
  expect(left).toBeGreaterThan(0)
  expect(right).toBeLessThan(width - 1)
  expect(headRatio).toBeGreaterThan(figure === 'robot' ? 1.9 : 2.3)
  expect(headRatio).toBeLessThan(3.2)
})

test('снимки всех поз', async () => {
  mkdirSync('test-results/cues', { recursive: true })
  const { app, companion } = await launch()
  await expect(companion.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
  await companion.evaluate(() => (window as any).__mateFreeze()) // the poses are ours now
  for (const cue of CUES) {
    await companion.evaluate(c => (window as any).__mateScene.setCue(c), cue)
    await companion.waitForTimeout(700)
    await companion.screenshot({ path: `test-results/cues/${cue}.png` })
  }
  await app.close()
})

test('первое наведение мыши не подвешивает персонажа', async () => {
  const { app, companion } = await launch()
  await expect(companion.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
  const { zone, ms } = await companion.evaluate(() => {
    const t = performance.now()
    return { zone: (window as any).__mateScene.hit(160, 270), ms: performance.now() - t }
  })
  await app.close()
  expect(zone).toBe('body')
  expect(ms).toBeLessThan(200)
})

const opaque = async (app: ElectronApplication) => {
  const { data } = await snapshot(app)
  let n = 0
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 128) n++
  return n
}
test('видеокарта забрала графику: персонаж возвращается сам', async () => {
  const { app, companion } = await launch()
  const canvas = companion.locator('canvas[data-ready]')
  await expect(canvas).toBeAttached({ timeout: 15_000 })
  await companion.evaluate(() => document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
  await expect.poll(() => opaque(app), { timeout: 3000 }).toBe(0)
  await expect.poll(() => opaque(app), { timeout: 15_000 }).toBeGreaterThan(10_000)
  await app.close()
})
test('на экране с другим масштабом картинка остаётся чёткой', async () => {
  const { app, companion } = await launch()
  await expect(companion.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
  await app.evaluate(async ({ BrowserWindow }) => {
    const { debugger: d } = BrowserWindow.getAllWindows()[0]!.webContents
    d.attach()
    await d.sendCommand('Emulation.setDeviceMetricsOverride', { width: 320, height: 360, deviceScaleFactor: 3, mobile: false })
  })
  await expect.poll(() => companion.evaluate(() => [devicePixelRatio, document.querySelector('canvas')!.width])).toEqual([3, 960])
  await app.close()
})
