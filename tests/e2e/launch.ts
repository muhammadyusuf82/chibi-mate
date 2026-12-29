import { _electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const newProfile = () => mkdtempSync(join(tmpdir(), 'mate-e2e-'))

export async function launch(profile = newProfile(), env: Record<string, string> = {}) {
  const app = await _electron.launch({
    args: ['.'],
    env: { ...(process.env as Record<string, string>), MATE_TEST: '1', MATE_USER_DATA: profile, ...env }
  })
  return { app, companion: await pageNamed(app, 'companion') }
}

export async function pageNamed(app: ElectronApplication, name: string): Promise<Page> {
  const match = (p: Page) => p.url().includes(`/${name}/`)
  const open = app.windows().find(match)
  return open ?? app.waitForEvent('window', { predicate: async p => (await p.waitForLoadState(), match(p)) })
}
