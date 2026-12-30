import { BrowserWindow, ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { SETTINGS_CH as CH } from '../shared/ipc'
import type { SettingsView } from '../shared/settings'
import { modelAfterKey, providerOf, PROVIDERS, type Provider } from '../shared/models'
import type { UsageMeter } from './ai/usage'
import { APP_ORIGIN } from './protocol'
import type { KeyVault } from './secrets'
import type { Hearing, VoiceService } from './speech/service'
import { settingsSchema, type Preferences } from './store'
import { lockNavigation } from './window'
import type { Character } from '../shared/settings'

/** The only pages this window can open in the browser. */
const CONSOLES: Record<Provider, string> = {
  claude: 'https://platform.claude.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey'
}
const provider = z.enum(PROVIDERS)
const PROGRESS_MS = 250

export interface SettingsDeps { prefs: Preferences; vaults: Record<Provider, KeyVault>; characters: Character[]; usage: UsageMeter; speech: Hearing; voice: VoiceService; icon: string }

export class SettingsWindow {
  #d: SettingsDeps
  #win: BrowserWindow | null = null
  #notify: NodeJS.Timeout | undefined

  constructor(d: SettingsDeps) {
    this.#d = d
    const ours = (e: IpcMainEvent | IpcMainInvokeEvent) => {
      if (e.sender !== this.#win?.webContents) throw new Error('Not the settings window')
    }
    const { prefs, vaults, usage, speech, voice } = d
    ipcMain.handle(CH.get, (e): SettingsView => {
      ours(e)
      const keys = { claude: vaults.claude.has(), openai: vaults.openai.has(), gemini: vaults.gemini.has() }
      return { ...prefs.get(), keys, characters: d.characters, tokensToday: usage.today(), speech: speech.state, voice: voice.state }
    })
    ipcMain.handle(CH.set, (e, change: unknown) => { ours(e); prefs.set(settingsSchema.partial().strict().parse(change)) })
    ipcMain.handle(CH.saveKey, (e, to: unknown, key: unknown) => {
      ours(e)
      const p = provider.parse(to)
      const result = vaults[p].save(z.string().max(500).parse(key))
      const { model } = prefs.get()
      if (result === 'saved') prefs.set({ model: modelAfterKey(model, p, vaults[providerOf(model)].has()) })
      return result
    })
    ipcMain.handle(CH.clearKey, (e, of: unknown) => { ours(e); vaults[provider.parse(of)].clear() })
    ipcMain.on(CH.retrySpeech, e => { ours(e); void speech.prepare().then(() => voice.prepare()) })
    ipcMain.on(CH.openConsole, (e, of: unknown) => { ours(e); void shell.openExternal(CONSOLES[provider.parse(of)]) })
    prefs.onChange(() => this.#changed())
    for (const m of [speech, voice]) m.onChange(() => this.#changed())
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
