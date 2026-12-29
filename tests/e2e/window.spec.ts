import { expect, test } from '@playwright/test'
import { launch } from './launch'

test('окно прозрачное, поверх всех, без фокуса и с изоляцией', async () => {
  const { app } = await launch()
  const { size, alpha, ...s } = await app.evaluate(async ({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('/companion/'))!
    const p = (w.webContents as any).getLastWebPreferences()
    const bitmap = (await w.webContents.capturePage()).toBitmap()
    return {
      alpha: bitmap[3], size: w.getSize(), top: w.isAlwaysOnTop(), focusable: w.isFocusable(),
      iso: p.contextIsolation, sandbox: p.sandbox, node: p.nodeIntegration
    }
  })
  await app.close()
  expect(s).toEqual({ top: true, focusable: false, iso: true, sandbox: true, node: false })
  expect(alpha, 'угол окна прозрачный').toBe(0)
  // fractional display scaling may round the size by a pixel
  expect(Math.abs(size[0]! - 320)).toBeLessThanOrEqual(1)
  expect(Math.abs(size[1]! - 360)).toBeLessThanOrEqual(1)
})

test('страница не может уйти на другой адрес или открыть окно', async () => {
  const { app, companion } = await launch()
  const before = companion.url()
  const opened = await companion.evaluate(() => window.open('https://example.com') === null)
  await companion.evaluate(() => { location.href = 'https://example.com' })
  await companion.waitForTimeout(500)
  const after = companion.url()
  await app.close()
  expect(opened).toBe(true)
  expect(after).toBe(before)
})
