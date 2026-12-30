import { z } from 'zod'
import { MODELS, type ModelId } from '../shared/models'
import { calculate } from './calc'
import type { Deed, Outcome } from './deeds'

/** What the AI may ask the application to do, in the shape all three services understand. */
export interface ToolSpec { name: string; description: string; parameters: Record<string, unknown> }
export interface Toolbox {
  specs: ToolSpec[]
  /** The service's own internet search may be used. */
  web: boolean
  /** Does it and says how it went. Never throws: a bad request is an answer too. */
  use(name: string, args: unknown): Promise<string>
}

export interface ToolHands {
  perform(d: Deed): Promise<Outcome>
  startTimer(ms: number): void
  cancelTimers(): number
  switchModel(m: ModelId): string
}

const text = (max: number, about: string) => z.string().min(1).max(max).describe(about)
const tool = <T extends z.ZodObject>(description: string, schema: T, run: (a: z.infer<T>, h: ToolHands) => Promise<string> | string) => ({ description, schema, run })
const modelNames = MODELS.map(m => m.name) as [string, ...string[]]

const say = ({ key, vars, ok }: Outcome): string =>
  key === 'notAllowed' ? `Not done: the user has not allowed you to ${vars.what}. They can switch it on in the settings, on the tab called «Доступ».`
  : key === 'appNotFound' ? `Not done: there is no program called "${vars.name}" on this computer.`
  : key === 'videosFound' ? 'The search results are open in the browser; no video was started.'
  : key === 'calcImpossible' ? 'This has no answer.'
  : vars.result ? `The result is ${vars.result}${key === 'calculatedRoughly' ? ' (rounded)' : ''}.`
  : ok ? 'Done.' : 'Not done: something went wrong.'

const TOOLS = {
  open_program: tool('Opens a program installed on the computer, or a well-known website by its name.', z.object({ name: text(80, 'Name of the program or website, for example "calculator", "telegram", "youtube"') }),
    async ({ name }, h) => say(await h.perform({ kind: 'openApp', name }))),
  open_website: tool('Opens the front page of a website in the browser.', z.object({ address: text(120, 'Only the domain, for example "wikipedia.org"') }),
    async ({ address }, h) => say(await h.perform({ kind: 'openApp', name: address }))),
  play_on_youtube: tool('Finds a video or a song on YouTube and starts it in the browser. Use it whenever the user wants to listen to or watch something.', z.object({ query: text(150, 'What to look for, for example "Rihanna Diamonds"') }),
    async ({ query }, h) => say(await h.perform({ kind: 'play', query }))),
  show_search_results: tool('Opens a page of search results in the browser. Only when the user wants to look at the results; to answer a question, search yourself.', z.object({ query: text(200, 'What to search for') }),
    async ({ query }, h) => say(await h.perform({ kind: 'search', query }))),
  calculate: tool('Does arithmetic and shows it on the Windows calculator. Use it for every calculation instead of working it out yourself.', z.object({ expression: text(200, 'Digits and + - * / ^ ( ) % sqrt, for example "(12.5 + 3) * 4"') }),
    async ({ expression }, h) => { const sum = calculate(expression); return sum ? say(await h.perform({ kind: 'calc', ...sum })) : 'Not done: this is not an expression.' }),
  control_playback: tool('Controls the music or video that is playing, and the loudness.', z.object({ action: z.enum(['pause', 'next', 'previous', 'up', 'down', 'mute']).describe('"pause" also continues; "up" and "down" change the volume; "mute" also unmutes') }),
    async ({ action }, h) => say(await h.perform({ kind: 'media', act: action }))),
  set_volume: tool('Sets the loudness of the computer.', z.object({ percent: z.number().int().min(0).max(100) }),
    async ({ percent }, h) => say(await h.perform({ kind: 'media', act: percent }))),
  control_screen: tool('Shows the desktop by minimising all windows, locks the computer, or saves a screenshot to the Pictures folder.', z.object({ action: z.enum(['desktop', 'lock', 'screenshot']) }),
    async ({ action }, h) => say(await h.perform({ kind: 'system', act: action }))),
  set_timer: tool('Starts a timer. The application speaks up when it is over.', z.object({ seconds: z.number().int().min(1).max(86_400) }),
    ({ seconds }, h) => { h.startTimer(seconds * 1000); return 'Done.' }),
  cancel_timers: tool('Cancels all timers.', z.object({}), (_, h) => (h.cancelTimers() > 0 ? 'Done.' : 'There were no timers.')),
  switch_model: tool('Switches the AI that does the thinking. Without a wish for a particular model take the first one of the family: Haiku for Claude, Luna for GPT, Flash-Lite for Gemini.', z.object({ model: z.enum(modelNames) }),
    ({ model }, h) => h.switchModel(MODELS.find(m => m.name === model)!.id))
}

const SPECS: ToolSpec[] = Object.entries(TOOLS).map(([name, { description, schema }]) => {
  // lengths are checked here; not every service accepts them in its strict mode
  const { $schema: _, ...parameters } = JSON.parse(JSON.stringify(z.toJSONSchema(schema), (k, v) => (k === 'minLength' || k === 'maxLength' ? undefined : v)))
  return { name, description, parameters }
})

/** `onUse` hears of every request, so that an answer which did something is not repeated from the cache. */
export const toolbox = (hands: ToolHands, web: boolean, onUse: () => void): Toolbox => ({
  specs: SPECS, web,
  async use(name, args) {
    onUse()
    const t = Object.hasOwn(TOOLS, name) ? TOOLS[name as keyof typeof TOOLS] as ReturnType<typeof tool> : undefined
    const parsed = t?.schema.safeParse(args)
    if (!t || !parsed?.success) return `Not done: ${t ? 'wrong arguments' : 'there is no such tool'}.`
    try {
      return await t.run(parsed.data as never, hands)
    } catch (e) {
      console.error('Tool:', name, e)
      return 'Not done: something went wrong.'
    }
  }
})
