import { desktopCapturer, app, screen, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { MediaAct, SystemAct } from '../core/intents'
import type { PcPort } from '../core/deeds'
import type { Permission } from '../shared/settings'
import { findApp, scanStartMenu, scanStoreApps, type AppEntry } from './apps'
import { mediaScript, sumScript } from './scripts'
import { firstVideo, searchPage, videoPage, videoSearchPage } from './youtube'

const APPS_TTL = 60_000
const WINDOWS = process.env.SystemRoot ?? 'C:\\Windows'

/** Runs one of our own scripts; nothing that was said or found on the internet is ever a part of one. */
export const runScript = (script: string, timeout = 15_000) =>
  promisify(execFile)(join(WINDOWS, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout })

/** The computer, as far as the character can reach it. */
export class Pc implements PcPort {
  #allowed: (p: Permission) => boolean
  #apps: { list: AppEntry[]; at: number } | null = null
  #sums: Promise<unknown> = Promise.resolve()

  constructor(allowed: (p: Permission) => boolean) {
    this.#allowed = allowed
  }

  allowed(p: Permission): boolean { return this.#allowed(p) }

  async openApp(name: string): Promise<'opened' | 'not-found'> {
    if (!this.#apps || Date.now() - this.#apps.at > APPS_TTL) {
      const programs = 'Microsoft\\Windows\\Start Menu\\Programs'
      const dirs = [process.env.ProgramData, process.env.APPDATA].flatMap(d => (d ? [join(d, programs)] : []))
      const lists = await Promise.all([scanStartMenu(dirs), scanStoreApps()])
      this.#apps = { list: lists.flat(), at: Date.now() }
    }
    const found = findApp(name, this.#apps.list)
    if (!found) return 'not-found'
    if (found.path.startsWith('shell:')) {
      spawn(join(WINDOWS, 'explorer.exe'), [found.path], { detached: true, stdio: 'ignore' }).unref()
      return 'opened'
    }
    return (await shell.openPath(found.path)) === '' ? 'opened' : 'not-found'
  }

  openSite(host: string): Promise<void> { return shell.openExternal(new URL(`https://${host}/`).href) }

  async playVideo(query: string): Promise<'playing' | 'results'> {
    const id = await firstVideo(query, fetch)
    await shell.openExternal(id ? videoPage(id) : videoSearchPage(query))
    return id ? 'playing' : 'results'
  }

  searchWeb(query: string): Promise<void> { return shell.openExternal(searchPage(query)) }

  showSum(keys: string[]): void {
    // one after the other: two sums typed at once would make a third
    this.#sums = this.#sums.then(() => runScript(sumScript(keys), 20_000)).catch(e => console.error('Calculator:', e))
  }

  async media(act: MediaAct): Promise<void> { await runScript(mediaScript(act)) }

  async system(act: SystemAct): Promise<void> {
    if (act === 'desktop') await runScript('(New-Object -ComObject Shell.Application).MinimizeAll()')
    else if (act === 'lock') spawn(join(WINDOWS, 'System32', 'rundll32.exe'), ['user32.dll,LockWorkStation'], { detached: true, stdio: 'ignore' }).unref()
    else await screenshot()
  }
}

async function screenshot(): Promise<void> {
  const { id, size, scaleFactor } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const thumbnailSize = { width: Math.round(size.width * scaleFactor), height: Math.round(size.height * scaleFactor) }
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize })
  const image = (sources.find(s => s.display_id === String(id)) ?? sources[0])?.thumbnail
  if (!image || image.isEmpty()) throw new Error('No picture of the screen')
  const folder = join(app.getPath('pictures'), 'Mate')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, `${new Date().toLocaleString('sv-SE').replaceAll(':', '-')}.png`), image.toPNG())
}
