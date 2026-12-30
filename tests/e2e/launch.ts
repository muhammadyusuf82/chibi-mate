import { _electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_SETTINGS } from '../../src/main/store'

export const newProfile = () => mkdtempSync(join(tmpdir(), 'mate-e2e-'))

export async function launch(profile = newProfile(), env: Record<string, string> = {}, flags: string[] = []) {
  // tests must not talk through the speakers
  const settings = join(profile, 'settings.json')
  if (!existsSync(settings) && !env.MATE_FIRST_RUN) writeFileSync(settings, JSON.stringify({ ...DEFAULT_SETTINGS, quiet: true, look: '3d' }))
  const app = await _electron.launch({
    args: [...flags, '.'],
    env: { ...(process.env as Record<string, string>), MATE_TEST: '1', MATE_USER_DATA: profile, ...(!env.MATE_FIRST_RUN && { MATE_TEST_KEY: '1' }), ...env }
  })
  return { app, companion: await pageNamed(app, 'companion') }
}

export async function pageNamed(app: ElectronApplication, name: string): Promise<Page> {
  const match = (p: Page) => p.url().includes(`/${name}/`)
  const open = app.windows().find(match)
  return open ?? app.waitForEvent('window', { predicate: async p => (await p.waitForLoadState(), match(p)) })
}

/** The companion window as the desktop compositor sees it: BGRA pixels with real alpha. */
export async function snapshot(app: ElectronApplication) {
  const shot = () => app.evaluate(async ({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('/companion/'))!
    if (!w.isVisible()) return null
    try {
      const image = await w.webContents.capturePage()
      return { ...image.getSize(), data: image.toBitmap().toString('base64') }
    } catch { return null } // no frame yet
  })
  for (let i = 0; i < 50; i++) {
    const s = await shot()
    if (s && s.width > 0) return { width: s.width, height: s.height, data: Buffer.from(s.data, 'base64') }
    await new Promise(r => setTimeout(r, 100))
  }
  throw new Error('the companion window never painted')
}
