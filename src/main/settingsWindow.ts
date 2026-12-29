import { BrowserWindow, ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { SETTINGS_CH as CH } from '../shared/ipc'
import type { SettingsView } from '../shared/settings'
import type { UsageMeter } from './claude'
import { APP_ORIGIN } from './protocol'
import type { KeyVault } from './secrets'
import type { SpeechService } from './speech/service'
import { settingsSchema, type Preferences } from './store'
import { lockNavigation } from './window'

/** The only page this window can open in the browser. */
const CONSOLE_URL = 'https://platform.claude.com/settings/keys'
const PROGRESS_MS = 250

export interface SettingsDeps { prefs: Preferences; vault: KeyVault; usage: UsageMeter; speech: SpeechService; icon: string }

export class SettingsWindow {
  #d: SettingsDeps
  #win: BrowserWindow | null = null
  #notify: NodeJS.Timeout | undefined

  constructor(d: SettingsDeps) {
    this.#d = d
    const ours = (e: IpcMainEvent | IpcMainInvokeEvent) => {
      if (e.sender !== this.#win?.webContents) throw new Error('Not the settings window')
    }
    const { prefs, vault, usage, speech } = d
    ipcMain.handle(CH.get, (e): SettingsView => {
      ours(e)
      return { ...prefs.get(), hasKey: vault.has(), tokensToday: usage.today(), speech: speech.state }
    })
    ipcMain.handle(CH.set, (e, change: unknown) => { ours(e); prefs.set(settingsSchema.partial().strict().parse(change)) })
    ipcMain.handle(CH.saveKey, (e, key: unknown) => { ours(e); return vault.save(z.string().max(500).parse(key)) })
    ipcMain.handle(CH.clearKey, e => { ours(e); vault.clear() })
    ipcMain.on(CH.retrySpeech, e => { ours(e); void speech.prepare() })
    ipcMain.on(CH.openConsole, e => { ours(e); void shell.openExternal(CONSOLE_URL) })
    prefs.onChange(() => this.#changed())
    speech.onChange(() => this.#changed())
  }

  open(): void {
    if (this.#win) return this.#win.show()
    const win = this.#win = new BrowserWindow({
      width: 520, height: 760, minWidth: 420, minHeight: 480,
      show: false, title: 'Mate: настройки', icon: this.#d.icon, autoHideMenuBar: true, backgroundColor: '#fbf6ee',
      webPreferences: { preload: join(__dirname, '../preload/settings.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
    })
    win.removeMenu()
    lockNavigation(win)
    win.once('ready-to-show', () => win.show())
    win.on('closed', () => { this.#win = null })
    void win.loadURL(`${APP_ORIGIN}/settings/index.html`)
  }

  /** Download progress arrives with every packet; the page needs it a few times a second. */
  #changed(): void {
    this.#notify ??= setTimeout(() => {
      this.#notify = undefined
      this.#win?.webContents.send(CH.changed)
    }, PROGRESS_MS)
  }
}
