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
import type { MoodLevel } from '../shared/types'
import { choiceOf, VOICES, type Who } from '../shared/characters'
import { ownIdSchema, profileSchema, whoSchema, type Cast } from './cast'
import { Speaker } from './speech/speaker'

/** The only pages this window can open in the browser. */
const CONSOLES: Record<Provider, string> = {
  claude: 'https://platform.claude.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey'
}
const provider = z.enum(PROVIDERS)
const PROGRESS_MS = 250

export interface SettingsDeps { prefs: Preferences; vaults: Record<Provider, KeyVault>; cast: Cast; onScreen: () => { who: Who; mood: MoodLevel }; usage: UsageMeter; speech: Hearing; voice: VoiceService; icon: string }

export class SettingsWindow {
  #d: SettingsDeps
  #win: BrowserWindow | null = null
  #notify: NodeJS.Timeout | undefined

  constructor(d: SettingsDeps) {
    this.#d = d
    const ours = (e: IpcMainEvent | IpcMainInvokeEvent) => {
      if (e.sender !== this.#win?.webContents) throw new Error('Not the settings window')
    }
    const { prefs, vaults, cast, usage, speech, voice } = d
    const speaker = new Speaker(voice)
    ipcMain.handle(CH.get, (e): SettingsView => {
      ours(e)
      const keys = { claude: vaults.claude.has(), openai: vaults.openai.has(), gemini: vaults.gemini.has() }
      return { ...prefs.get(), keys, ...d.onScreen(), cast: cast.cards(), tokensToday: usage.today(), speech: speech.state, voice: voice.state }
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
    ipcMain.handle(CH.setProfile, (e, who: unknown, change: unknown) => { ours(e); cast.setProfile(whoSchema.parse(who), profileSchema.partial().strict().parse(change)) })
    ipcMain.handle(CH.saveCharacter, (e, id: unknown, draft: unknown) => {
      ours(e)
      const who = cast.save(ownIdSchema.nullable().parse(id), draft)
      prefs.set(choiceOf(who))
      return who
    })
    ipcMain.handle(CH.removeCharacter, (e, id: unknown) => { ours(e); cast.remove(ownIdSchema.parse(id)) })
    ipcMain.handle(CH.tryVoice, (e, n: unknown) => {
      ours(e)
      return speaker.say('Привет! Вот так я звучу.', 'ru', { voice: z.number().int().min(0).max(VOICES - 1).parse(n), mood: 'friendly' })
    })
    cast.onChange(() => this.#changed())
    prefs.onChange(() => this.#changed())
    for (const m of [speech, voice]) m.onChange(() => this.#changed())
  }

  open(): void {
    if (this.#win) return this.#win.show()
    const win = this.#win = new BrowserWindow({
      width: 640, height: 800, minWidth: 460, minHeight: 480,
      show: false, title: 'Mate: настройки', icon: this.#d.icon, autoHideMenuBar: true, backgroundColor: '#fff6ec',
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
