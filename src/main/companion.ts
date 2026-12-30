import { app, ipcMain, powerMonitor, screen, shell, type BrowserWindow, type IpcMainEvent } from 'electron'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { z } from 'zod'
import { AnswerCache } from '../core/answerCache'
import { Brain, type AiPort, type BrainEvent } from '../core/brain'
import { initialMood, moodLevel, type MoodState } from '../core/mood'
import { reply, type ReplyKey } from '../core/replies'
import { tokenize } from '../core/text'
import { BUTTONS, GESTURES, ZONES, type CompanionEvent, type GestureEvent, type Zone } from '../shared/bridge'
import { CH } from '../shared/ipc'
import type { CharacterCue, Lang, MoodLevel } from '../shared/types'
import { findApp, scanStartMenu, scanStoreApps, type AppEntry } from './apps'
import { Behaviour } from './behaviour'
import { rescue, stepMotion, type Motion, slide } from './motion'
import type { Hearing, VoiceService } from './speech/service'
import { Speaker } from './speech/speaker'
import { JsonStore, type Preferences } from './store'
import { Timers } from './timers'
import type { Provider } from '../shared/models'
import { choiceOf, whoIs, type Who } from '../shared/characters'
import type { Look } from '../shared/settings'
import type { Cast } from './cast'
import { COMPANION_SIZE, createCompanionWindow, setClickThrough, TEST_MODE, showLook } from './window'

const moment = z.number().nullable()
const moodSchema: z.ZodType<MoodState> = z.object({
  politeness: z.number().min(-100).max(100), updatedAt: z.number(), fatigue: z.number().min(0),
  lastThanksAt: moment, lastPraiseAt: moment, lastPetAt: moment
})
const cacheSchema = z.array(z.object({ key: z.string(), answer: z.string(), at: z.number() }))
const pcmSchema = z.instanceof(Float32Array).refine(a => a.length <= 32 * 16_000).nullable()

const MOVING_MS = 33
const RESTING_MS = 500
const APPS_TTL = 60_000

export interface CompanionDeps {
  dataDir: string
  prefs: Preferences
  ai: AiPort
  hasKey: (p: Provider) => boolean
  cast: Cast
  speech: Hearing
  voice: VoiceService
  openMenu: (win: BrowserWindow) => void
  openSettings: () => void
}

/** The character: its window, its body on the desktop, its brain and everything it is told. */
export class Companion {
  readonly window: BrowserWindow
  #d: CompanionDeps
  /** What the window shows now, see showLook. */
  #page: string
  #speaker: Speaker
  #brain: Brain
  #cache: AnswerCache
  #moodStore: JsonStore<MoodState>
  #cacheStore: JsonStore<z.infer<typeof cacheSchema>>
  #savedMood: MoodState
  #timers = new Timers(late => this.#announce(late ? 'timerLate' : 'timerDone'), Date.now)
  #behaviour = new Behaviour(Math.random, Date.now())
  #apps: { list: AppEntry[]; at: number } | null = null
  #lang: Lang = app.getLocale().startsWith('ru') ? 'ru' : 'en'

  #motion: Motion
  #posture: 'idle' | 'sit' | 'sleep' = 'idle'
  #grab: { dx: number; dy: number } | null = null
  #loop: NodeJS.Timeout | undefined
  #steppedAt = Date.now()
  #shown = { body: '', level: '' }
  /** The press whose recording we are waiting for; null when nobody is talking to us. */
  #press: number | null = null
  #holding = false
  #crashes: number[] = []

  constructor(d: CompanionDeps) {
    this.#d = d
    this.#page = this.#wantedPage()
    this.window = createCompanionWindow(this.#page)
    this.#speaker = new Speaker(d.voice)
    this.#moodStore = new JsonStore(join(d.dataDir, 'mood.json'), moodSchema, initialMood(Date.now()))
    this.#cacheStore = new JsonStore(join(d.dataDir, 'cache.json'), cacheSchema, [])
    this.#cache = new AnswerCache(this.#cacheStore.read())
    this.#savedMood = this.#moodStore.read()
    this.#brain = new Brain({
      ai: d.ai, cache: this.#cache, mood: this.#savedMood, now: Date.now, random: Math.random,
      emit: e => this.#onBrain(e),
      actions: {
        startTimer: ms => this.#timers.start(ms),
        cancelTimers: () => this.#timers.cancelAll(),
        openApp: name => this.#openApp(name),
        getModel: () => d.prefs.get().model,
        setModel: model => d.prefs.set({ model }),
        hasKey: d.hasKey,
        getPersona: () => d.cast.persona(this.who)
      }
    })

    const area = screen.getPrimaryDisplay().workArea
    this.#motion = {
      mode: 'stand', vy: 0, targetX: null,
      x: Math.round(area.x + area.width * 0.8 - COMPANION_SIZE.width / 2), y: area.y + area.height - COMPANION_SIZE.height
    }
    this.#place()
    this.#listen()
    const follow = () => {
      this.#sendPrefs()
      if (this.#wantedPage() === this.#page) return
      this.#page = this.#wantedPage()
      this.#brain.interrupt()
      this.#wake()
      showLook(this.window, this.#page)
    }
    d.prefs.onChange(follow)
    d.cast.onChange(follow)
    this.#step()
    setInterval(() => this.#timers.check(), 1000)
    powerMonitor.on('resume', () => this.#timers.check())
    const onDisplays = () => {
      this.#motion = rescue(this.#motion, screen.getAllDisplays().map(s => s.workArea), COMPANION_SIZE)
      this.#step()
    }
    screen.on('display-removed', onDisplays)
    screen.on('display-metrics-changed', onDisplays)
  }

  get who(): Who { return whoIs(this.#d.prefs.get(), this.#d.cast.present()) }
  get mood(): MoodLevel { return this.#level() }

  get visible(): boolean { return this.window.isVisible() }

  setVisible(on: boolean): void {
    if (on === this.visible) return
    // a hidden page keeps drawing unless it is throttled
    this.window.webContents.setBackgroundThrottling(!on)
    if (on) this.window.showInactive()
    else {
      this.#press = null
      this.#brain.interrupt()
      this.#send({ type: 'stop' })
      this.window.hide()
    }
    this.#step()
  }

  // ---- what the page tells us

  #listen(): void {
    const on = (channel: string, handler: (...args: unknown[]) => void) =>
      ipcMain.on(channel, (e: IpcMainEvent, ...args: unknown[]) => { if (e.sender === this.window.webContents) handler(...args) })

    on(CH.ready, () => {
      // a page that starts anew knows nothing about a drag, a press or the cursor
      if (this.#grab) this.#release()
      this.#press = null
      this.#holding = false
      setClickThrough(this.window, true)
      this.#shown = { body: '', level: '' }
      this.#sendPrefs()
      this.#refresh()
    })
    on(CH.hit, over => setClickThrough(this.window, z.boolean().parse(over) === false))
    on(CH.gesture, (e, zone, press) => this.#onGesture(z.enum(GESTURES).parse(e), z.enum(ZONES).parse(zone), z.number().parse(press)))
    on(CH.speech, (pcm, press) => void this.#onSpeech(pcmSchema.parse(pcm), z.number().parse(press)))
    on(CH.reload, () => this.window.webContents.reload())
    this.window.webContents.on('render-process-gone', (_, { reason }) => {
      const now = Date.now()
      this.#crashes = [...this.#crashes.filter(t => now - t < 60_000), now]
      console.error('The companion page has stopped:', reason)
      if (this.#crashes.length <= 3) this.window.webContents.reload()
    })
    ipcMain.handle(CH.voice, (e, text: unknown, lang: unknown, laugh: unknown) => {
      if (e.sender !== this.window.webContents) throw new Error('Not the companion window')
      return this.#speaker.say(z.string().max(5000).parse(text), z.enum(['ru', 'en']).parse(lang), { voice: this.#d.cast.persona(this.who).voice, mood: this.#level(), laugh: z.boolean().parse(laugh) })
    })
    on(CH.menu, () => this.#d.openMenu(this.window))
    on(CH.button, button => {
      const { prefs, cast, openSettings } = this.#d
      switch (z.enum(BUTTONS).parse(button)) {
        case 'settings': return openSettings()
        case 'quiet': return prefs.set({ quiet: !prefs.get().quiet })
        case 'next': {
          const all = cast.cards().map(c => c.who)
          return prefs.set(choiceOf(all[(all.indexOf(this.who) + 1) % all.length]!))
        }
      }
    })
    if (TEST_MODE) on(CH.say, text => void this.#hear(z.string().parse(text)))
  }

  #onGesture(e: GestureEvent, zone: Zone, press: number): void {
    this.#wake()
    if (e === 'talkStart') {
      this.#press = press
      this.#holding = true
      this.#brain.interrupt()
      this.#send({ type: 'listening' })
      for (const m of [this.#d.speech, this.#d.voice]) if (m.state.phase === 'ready') m.process.warm()
    } else if (e === 'talkEnd') {
      this.#holding = false
    } else if (e === 'dragStart') {
      const cursor = screen.getCursorScreenPoint()
      this.#grab = { dx: cursor.x - this.#motion.x, dy: cursor.y - this.#motion.y }
      this.#motion = { ...this.#motion, mode: 'held', targetX: null, vy: 0 }
    } else if (e === 'dragEnd') {
      this.#release()
    } else if (e === 'click' && zone === 'head') {
      this.#brain.pet()
      this.#save()
    } else if (e === 'click') {
      const level = this.#level()
      this.#send({ type: 'cue', cue: level === 'offended' || level === 'grumpy' ? 'refuse' : 'happy' })
    }
    this.#step()
  }

  #release(): void {
    this.#grab = null
    this.#motion = { ...this.#motion, mode: 'fall' }
  }

  async #onSpeech(pcm: Float32Array | null, press: number): Promise<void> {
    if (press !== this.#press) return
    if (!pcm) return this.#say('noMic')
    const { state, process } = this.#d.speech
    if (state.phase !== 'ready') {
      void this.#d.speech.prepare()
      return this.#say('speechNotReady')
    }
    let text: string
    try {
      text = await process.ask(pcm)
    } catch (e) {
      console.error('Speech:', e)
      if (press === this.#press) this.#say('speechFailed')
      return
    }
    if (press !== this.#press) return // hidden, or the user is already saying something else
    if (tokenize(text).length === 0) return this.#say('notHeard')
    await this.#hear(text)
  }

  async #hear(text: string): Promise<void> {
    this.#wake()
    this.#step()
    try {
      await this.#brain.hear(text)
    } catch (e) {
      console.error('Brain:', e)
      this.#say('failed')
    }
    this.#save()
    this.#refresh()
  }

  // ---- what we tell the page

  #onBrain(e: BrainEvent): void {
    if (e.type === 'cue' && e.cue === 'sleep') {
      this.#behaviour.fallAsleep()
      this.#posture = 'sleep'
      return this.#refresh()
    }
    if (e.type === 'done') this.#lang = e.lang
    this.#behaviour.touch(Date.now()) // no strolls in the middle of a conversation
    this.#send(e)
    this.#save()
    this.#refresh()
  }

  #announce(key: ReplyKey): void {
    this.setVisible(true)
    this.#wake()
    this.#step()
    this.#send({ type: 'announce', text: reply(key, this.#lang, this.#level(), Math.random), lang: this.#lang })
  }

  #say(key: ReplyKey): void {
    this.#send({ type: 'done', text: reply(key, this.#lang, this.#level(), Math.random), lang: this.#lang, source: 'local', key })
  }

  #sendPrefs(): void {
    const { quiet, micDeviceId } = this.#d.prefs.get()
    this.#send({ type: 'prefs', quiet, micDeviceId })
  }

  /** Mood and body, whenever they differ from what the page shows. */
  #refresh(): void {
    const level = this.#level()
    if (level !== this.#shown.level) {
      this.#shown.level = level
      this.#send({ type: 'mood', level })
    }
    const { mode, targetX, x } = this.#motion
    const cue: CharacterCue = mode === 'stand' ? this.#posture : mode
    const heading = mode === 'walk' && targetX !== null ? (targetX > x ? 1 : -1) : 0
    if (`${cue}${heading}` !== this.#shown.body) {
      this.#shown.body = `${cue}${heading}`
      this.#send({ type: 'body', cue, heading })
    }
  }

  #send(e: CompanionEvent): void {
    if (!this.window.isDestroyed()) this.window.webContents.send(CH.event, e)
  }

  // ---- the body

  #wake(): void {
    this.#behaviour.touch(Date.now())
    this.#posture = 'idle'
    if (this.#motion.mode === 'walk') this.#motion = { ...this.#motion, mode: 'stand', targetX: null }
  }

  #step = (): void => {
    clearTimeout(this.#loop)
    if (this.window.isDestroyed()) return
    const now = Date.now()
    const dt = Math.min(50, now - this.#steppedAt)
    this.#steppedAt = now

    if (this.#grab) {
      const cursor = screen.getCursorScreenPoint()
      const x = cursor.x - this.#grab.dx
      this.#motion = this.#look === '2d'
        ? slide(x, screen.getDisplayNearestPoint(cursor).workArea, COMPANION_SIZE)
        : { ...this.#motion, x, y: cursor.y - this.#grab.dy }
    } else {
      if (this.visible && !this.#holding && this.#motion.mode === 'stand') this.#followImpulse(now)
      this.#motion = stepMotion(this.#motion, this.#area(), COMPANION_SIZE, dt)
    }
    this.#place()
    this.#refresh()
    this.#loop = setTimeout(this.#step, this.#motion.mode === 'stand' ? RESTING_MS : MOVING_MS)
  }

  #followImpulse(now: number): void {
    const impulse = this.#behaviour.tick(now, this.#level(), this.#look === '3d')
    if (!impulse) return
    if (impulse.kind === 'wave') this.#send({ type: 'cue', cue: 'wave' })
    else if (impulse.kind === 'walk') {
      const area = this.#area()
      this.#posture = 'idle'
      this.#motion = { ...this.#motion, mode: 'walk', targetX: area.x + impulse.to * (area.width - COMPANION_SIZE.width) }
    } else this.#posture = impulse.kind === 'stand' ? 'idle' : impulse.kind
  }

  #area() {
    const { width, height } = COMPANION_SIZE
    const { x, y } = this.#motion
    return screen.getDisplayNearestPoint({ x: Math.round(x + width / 2), y: Math.round(y + height / 2) }).workArea
  }

  #place(): void {
    const x = Math.round(this.#motion.x), y = Math.round(this.#motion.y)
    const at = this.window.getBounds()
    // the size is repeated every time: with fractional scaling the window would slowly grow otherwise
    if (at.x !== x || at.y !== y) this.window.setBounds({ x, y, ...COMPANION_SIZE })
  }

  // ---- helpers

  get #look(): Look { return this.#page === '3d' ? '3d' : '2d' }

  #wantedPage(): string {
    const { who } = this
    return who === '3d' ? '3d' : `2d&who=${who}&v=${this.#d.cast.version(who)}`
  }

  #level(): MoodLevel { return moodLevel(this.#brain.mood, Date.now()) }

  #save(): void {
    if (this.#brain.mood !== this.#savedMood) {
      this.#savedMood = this.#brain.mood
      this.#moodStore.write(this.#savedMood)
    }
    const entries = this.#cache.toJSON()
    if (entries.length !== this.#cachedCount || entries.at(-1)?.at !== this.#cachedAt) {
      this.#cachedCount = entries.length
      this.#cachedAt = entries.at(-1)?.at
      this.#cacheStore.write(entries)
    }
  }
  #cachedCount = 0
  #cachedAt: number | undefined

  async #openApp(name: string): Promise<'opened' | 'not-found'> {
    if (!this.#apps || Date.now() - this.#apps.at > APPS_TTL) {
      const programs = 'Microsoft\\Windows\\Start Menu\\Programs'
      const dirs = [process.env.ProgramData, process.env.APPDATA].flatMap(d => (d ? [join(d, programs)] : []))
      const lists = await Promise.all([scanStartMenu(dirs), scanStoreApps()])
      this.#apps = { list: lists.flat(), at: Date.now() }
    }
    const found = findApp(name, this.#apps.list)
    if (!found) return 'not-found'
    if (found.path.startsWith('shell:')) {
      spawn(join(process.env.SystemRoot ?? 'C:\\Windows', 'explorer.exe'), [found.path], { detached: true, stdio: 'ignore' }).unref()
      return 'opened'
    }
    return (await shell.openPath(found.path)) === '' ? 'opened' : 'not-found'
  }
}
