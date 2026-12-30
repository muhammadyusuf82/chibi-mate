import type { ReplyKey } from '../../core/replies'
import type { CompanionEvent } from '../../shared/bridge'
import type { CharacterCue, Lang } from '../../shared/types'

export interface TalkVoice {
  readonly talking: boolean
  speak(text: string, lang: Lang, laugh?: boolean): void
  feed(delta: string): void
  finish(): void
  /** Forget the unfinished sentence, keep saying the rest. */
  drop(): void
  stop(): void
}
export interface TalkBody { play(cue: CharacterCue, now: number): void; settle(): void; react(key: ReplyKey | null): void; stop(): void }

const bubbleTime = (text: string) => Math.max(4000, 60 * text.length)

/** The order of a conversation: what is in the bubble, what is being said, and what must wait or be ignored. */
export class Talk {
  #voice: TalkVoice
  #body: TalkBody
  #show: (text: string | null) => void
  #quiet = false
  #recording = false
  /** Presses the main process has not confirmed yet; until it does, whatever arrives belongs to the past. */
  #unconfirmed = 0
  #waiting: { text: string; lang: Lang }[] = []
  /** A timer that rang: stays in front of whatever else is said. */
  #notice = ''
  #text = ''
  #streaming = false
  #until = Infinity

  constructor(voice: TalkVoice, body: TalkBody, show: (text: string | null) => void) {
    this.#voice = voice
    this.#body = body
    this.#show = show
  }

  startRecording(): void {
    this.#recording = true
    this.#unconfirmed++
    this.#reset()
  }

  stopRecording(now: number): void {
    this.#recording = false
    for (const a of this.#waiting.splice(0)) this.#announce(a.text, a.lang, now)
  }

  handle(e: CompanionEvent, now: number): void {
    switch (e.type) {
      case 'listening':
        this.#unconfirmed = Math.max(0, this.#unconfirmed - 1)
        return
      case 'stop':
        this.#reset()
        return this.#body.stop()
      case 'prefs':
        this.#quiet = e.quiet
        if (e.quiet) this.#voice.stop()
        return
      case 'announce':
        if (this.#recording) this.#waiting.push(e)
        else this.#announce(e.text, e.lang, now)
        return
      case 'cue': case 'text': case 'done':
        if (this.#unconfirmed === 0) this.#onAnswer(e, now)
    }
  }

  tick(now: number): void {
    if (now > this.#until && !this.#voice.talking) this.#clear()
  }

  #onAnswer(e: Extract<CompanionEvent, { type: 'cue' | 'text' | 'done' }>, now: number): void {
    if (e.type === 'cue') return this.#body.play(e.cue, now)
    if (e.type === 'text') {
      if (!this.#streaming) { this.#begin(); this.#body.react(null) }
      this.#streaming = true
      this.#text += e.delta
      this.#until = Infinity
      if (!this.#quiet) this.#voice.feed(e.delta)
      return this.#render()
    }
    this.#body.settle()
    this.#body.react(e.key ?? null)
    if (e.source === 'ai' && this.#streaming) {
      if (!this.#quiet) this.#voice.finish()
    } else {
      this.#begin()
      if (!this.#quiet) this.#voice.speak(e.text, e.lang, e.key === 'joke')
    }
    this.#streaming = false
    this.#text = e.text
    this.#render()
    this.#until = now + bubbleTime(this.#notice + this.#text)
  }

  /** Something new is said instead of the previous answer, but never instead of a timer. */
  #begin(): void {
    this.#text = ''
    if (this.#notice) this.#voice.drop()
    else this.#voice.stop()
  }

  #announce(text: string, lang: Lang, now: number): void {
    this.#notice = text
    this.#body.play('wave', now)
    this.#body.react('timerDone')
    if (!this.#quiet) this.#voice.speak(text, lang)
    this.#render()
    if (!this.#streaming) this.#until = now + bubbleTime(this.#notice + this.#text)
  }

  #reset(): void {
    this.#voice.stop()
    this.#clear()
  }

  #clear(): void {
    this.#text = this.#notice = ''
    this.#streaming = false
    this.#until = Infinity
    this.#body.react(null)
    this.#show(null)
  }

  #render(): void {
    this.#show([this.#notice, this.#text].filter(Boolean).join(' '))
  }
}
