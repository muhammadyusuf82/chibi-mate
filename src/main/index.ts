import { app, safeStorage, session } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { AiPort } from '../core/brain'
import type { PcPort } from '../core/deeds'
import type { Provider } from '../shared/models'
import { Assistant } from './ai/assistant'
import { UsageMeter, usageSchema } from './ai/usage'
import { Companion } from './companion'
import { buildMenu, createTray, type MenuDeps } from './menu'
import { APP_ORIGIN, registerScheme, serveApp } from './protocol'
import { KEY_SHAPES, KeyVault } from './secrets'
import { SettingsWindow } from './settingsWindow'
import { createHearing, createVoiceService } from './speech/service'
import { DEFAULT_SETTINGS, JsonStore, Preferences, settingsFileSchema } from './store'
import { Pc } from './pc'
import { TEST_MODE } from './window'
import { Cast } from './cast'

if (!app.isPackaged && process.env.MATE_USER_DATA) app.setPath('userData', process.env.MATE_USER_DATA)

registerScheme()
// after a few graphics failures Chromium would refuse 3D to the page until a restart
app.disableDomainBlockingFor3DAPIs()

if (!app.requestSingleInstanceLock()) app.quit()
else void app.whenReady().then(start)

function start(): void {
  const resources = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const dataDir = app.getPath('userData')
  const cast = new Cast(join(resources, 'stickers'), dataDir)
  serveApp(join(__dirname, '../renderer'), resources, cast.dir)

  const settingsFile = join(dataDir, 'settings.json')
  const firstRun = !existsSync(settingsFile)
  const prefs = new Preferences(new JsonStore(settingsFile, settingsFileSchema, DEFAULT_SETTINGS))
  const vault = (p: Provider) => new KeyVault(join(dataDir, `${p}.key`), safeStorage, KEY_SHAPES[p])
  const vaults = { claude: vault('claude'), openai: vault('openai'), gemini: vault('gemini') }
  const usage = new UsageMeter(new JsonStore(join(dataDir, 'usage.json'), usageSchema, { day: '', tokens: 0 }), Date.now)
  const speech = createHearing((!app.isPackaged && process.env.MATE_SPEECH_MODEL) || join(dataDir, 'speech'))
  const voice = createVoiceService((!app.isPackaged && process.env.MATE_VOICE_MODEL) || join(dataDir, 'voice'))
  const ai: AiPort = TEST_MODE ? cannedAi : new Assistant({ getKey: p => vaults[p].load(), getSettings: () => prefs.get(), usage })

  const pc: PcPort = TEST_MODE ? new StillPc(p => prefs.get().allow[p]) : new Pc(p => prefs.get().allow[p])

  const settings = new SettingsWindow({ prefs, vaults, cast, onScreen: () => ({ who: companion.who, mood: companion.mood }), usage, speech, voice, icon: join(resources, 'tray.png') })
  const menu: MenuDeps = { companion: () => companion, cast, prefs, openSettings: () => settings.open(), quit: () => app.quit() }
  const companion = new Companion({ dataDir, prefs, ai, pc, speech, voice, hasKey: p => vaults[p].has() || (TEST_MODE && !!process.env.MATE_TEST_KEY), cast, openSettings: () => settings.open(), openMenu: win => buildMenu(menu).popup({ window: win }) })
  allowOnlyMicrophone(companion)
  const tray = createTray(join(resources, 'tray.png'), menu)

  if (!TEST_MODE) void speech.prepare().then(() => voice.prepare()) // one after the other: listening matters more
  if (firstRun) {
    prefs.set({}) // written down, so the next start is not the first
    settings.open()
  }
  app.on('second-instance', () => companion.setVisible(true))
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => { speech.dispose(); voice.dispose(); tray.destroy() })
}

/** The companion may listen; nobody may do anything else. */
function allowOnlyMicrophone(companion: Companion): void {
  session.defaultSession.setPermissionRequestHandler((wc, permission, done, details) => {
    const { mediaTypes = [] } = details as { mediaTypes?: string[] }
    done(wc === companion.window.webContents && permission === 'media' && mediaTypes.length === 1 && mediaTypes[0] === 'audio')
  })
  session.defaultSession.setPermissionCheckHandler((_, permission, origin, details) =>
    permission === 'media' && details.mediaType !== 'video' && origin.startsWith(APP_ORIGIN))
}

/** Test mode: no network and no key; repeats what it heard. */
const cannedAi: AiPort = {
  async ask(r, onText, signal) {
    const text = process.env.MATE_TEST_AI ?? `Тестовый ответ: ${r.text}`
    const pause = Number(process.env.MATE_TEST_AI_PAUSE ?? 0)
    for (const piece of pause ? text.split(/(?<= )/) : [text]) {
      if (pause) await new Promise(done => setTimeout(done, pause))
      if (signal.aborted) break
      onText(piece)
    }
    return { ok: true, text }
  }
}

/** Test mode: writes down what it was asked to do instead of touching the computer. */
class StillPc extends Pc {
  #note(...what: unknown[]): void { console.log('pc:', JSON.stringify(what)) }
  override async openApp(name: string) { this.#note('openApp', name); return 'opened' as const }
  override async openSite(host: string) { this.#note('openSite', host) }
  override async playVideo(query: string) { this.#note('playVideo', query); return 'playing' as const }
  override async searchWeb(query: string) { this.#note('searchWeb', query) }
  override showSum(keys: string[]) { this.#note('showSum', keys) }
  override async media(act: unknown) { this.#note('media', act) }
  override async system(act: unknown) { this.#note('system', act) }
}
