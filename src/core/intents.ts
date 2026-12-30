import type { ModelId, Provider } from '../shared/models'
import { isAboutTime, isNumber, isUnit, markDecimals, parseDuration } from './duration'
import { dropName, isOnlySocial, readPoliteness, stripSocial } from './politeness'
import { tokenize } from './text'

type Simple =
  | 'time' | 'date' | 'greet' | 'bye' | 'howAreYou' | 'thanks' | 'praise' | 'apology' | 'dance' | 'joke' | 'chat'
  | 'sleep' | 'wake' | 'help' | 'cancelTimer' | 'timerNeedsDuration' | 'whichModel' | 'name'

export type Intent =
  | { kind: Simple }
  | { kind: 'timer'; ms: number }
  | { kind: 'openApp'; name: string }
  | { kind: 'switchModel'; model: ModelId | null }
  | { kind: 'switchProvider'; provider: Provider }

export const isWhim = (i: Intent) => i.kind === 'dance' || i.kind === 'joke' || i.kind === 'chat'

const MAX_TIMER = 24 * 3_600_000

/** Each pattern must cover the whole phrase: extra words mean it is a real question for the AI. */
const SIMPLE: [Simple, RegExp][] = [
  ['time', /^(который( сейчас)? час|сколько( сейчас)? врем(ени|я)|время|what time is it|whats the time|the time)( сейчас| now| right now)?$/],
  ['date', /^((какое|какой|какая)( сегодня| сейчас)? (число|день|дата)( недели)?( сегодня| сейчас)?|whats?( is)? (the date|todays date|the day)( today)?|what (day|date) is (it|today)( today)?)$/],
  ['howAreYou', /^(как( у тебя| твои)? дела|как( ты| поживаешь| настроение)|как ты( себя)?( чувствуешь| поживаешь)?|how are you( doing)?|hows it going)( сегодня| today)?$/],
  ['greet', /^(привет|приветик|здравствуй|здравствуйте|хай|доброе утро|добрый (день|вечер)|hi|hello|good (morning|afternoon|evening))( there)?$/],
  ['bye', /^(пока|до свидания|до встречи|увидимся|спокойной ночи|пока пока|bye|bye bye|goodbye|good night|see you( later)?)$/],
  ['dance', /^((станцуй|потанцуй|танцуй|станцевать|потанцевать)( для меня| мне| что нибудь)?|давай танцевать|dance( for me)?|do a dance)$/],
  ['joke', /^((расскажи|рассказать|давай)( мне)? (шутку|анекдот)|пошути|рассмеши меня|tell( me)? a joke|a joke|joke|make me laugh)$/],
  ['chat', /^(давай( просто)? (поболтаем|поговорим)|поболтаем|поболтай со мной|поговори со мной|мне скучно|lets (chat|talk)|talk to me|chat with me|im bored)$/],
  ['sleep', /^((иди|ложись) спать|спи|поспи|усни|go to sleep|sleep|take a nap)$/],
  ['wake', /^(проснись|просыпайся|подъем|вставай|wake up)$/],
  ['help', /^(помощь|помоги|что ты( еще)? умеешь( делать)?|что умеешь|что ты можешь( делать)?|help|what can you do)$/],
  ['name', /^(как тебя зовут|как тебя звать|(какое )?твое имя|whats your name|what is your name)$/],
  ['cancelTimer', /^((отмени|останови|выключи|сбрось|убери|отменить|остановить|выключить) (все )?таймеры?|(cancel|stop) (the |all |my )?(timers?))$/],
  ['whichModel', /^(какая( у тебя)?( сейчас)?( ai)? модель( сейчас| у тебя| стоит)?|(на )?какой модели ты( сейчас)?( работаешь)?|(what|which) model are you( using| running)?( now)?|whats your model)$/]
]

/** With the spellings the speech recogniser really produces: "Джипяти", "клот", "Soul", "flashlight". */
const PROVIDER_WORDS: [Provider, RegExp][] = [
  ['openai', /\b(chat ?)?gpt[\dp]*\b|(?<!\S)(чат ?)?(гпт|жпт|джип[ия]т[иье]|джи пи ти)(?!\S)|\bopen ?ai\b/],
  ['gemini', /\bgemini\b|(?<!\S)(дж|г)[еи]м[еи]н[иь](?!\S)/],
  ['claude', /\b(claude|cloud)\b|(?<!\S)(клод|клот|клауд)а?(?!\S)/]
]
const MODEL_WORDS: [ModelId, RegExp][] = [
  ['claude-haiku-5-5', /^(хайку|хайко|хаику|haiku)$/],
  ['claude-sonnet-5-6', /^(сонн?ет|сонн?эт|sonn?et)$/],
  ['claude-opus-5-6', /^(опусе?|opus)$/]
]
/** These names are ordinary words too, so they count only after "на", "to" or the name of the AI. */
const COMMON_MODEL_WORDS: [ModelId, RegExp][] = [
  ['gpt-6-luna', /^(лун[ау]|luna)$/],
  ['gpt-6.2-sol', /^(соль?|sol|soul)$/],
  ['gpt-6.3-astra', /^(астр[ауо]|astr[ao])$/],
  ['gemini-3.5-flash-lite', /^((flash|фл[еэ]ш) ?(lite|light|лайт)?)$/],
  ['gemini-helium', /^(гели[йя]|хелиум|helium)$/],
  ['gemini-4-carbon', /^(карб[оа]н|carbon)$/]
]
const SWITCH = /^(?:переключись|переключи|переключиться|переключить|смени|сменить|поменяй|поменять|измени|включи|используй|перейди|switch|change|use|set)((?: \S+)*)$/
const SWITCH_LINKS = new Set('мне свою твою себе модель модели ai на to the your model'.split(' '))

const TIMER = /^(?:(?:поставь|поставить|заведи|запусти|включи|засеки|установи|set|start)(?: мне| me)? )?(?:(?:a |the )?(?:таймер|timer)|(?:a )?timer)(?: (?:на|через|for))?(?: (.+))?$/
const TIMER_ORDER = /^(?:поставь|поставить|заведи|запусти|включи|засеки|установи|напомни|set|start|remind) /
const DAYTIME = new Set('утра дня вечера ночи am pm oclock'.split(' '))
const REMIND = /^(?:засеки|напомни(?: мне)? через|remind me in|(?=\S+ (?:minute|second|hour) timer))(?: (.+?))?(?: timer)?$/
const OPEN = /^(?:открой|открыть|запусти|запустить|open|launch|start|run)(?: мне| the)? (.+)$/
const MODAL = /^(?:(?:ты )?(?:можешь|сможешь|не мог бы|мог бы|не могла бы|могла бы)(?: ты)?|(?:can|could|would|will) you) /
const HELLO = /^(?:привет|здравствуй|хай|hi|hello) (?=\S)/

export function matchIntent(s: string, own?: string[]): Intent | null {
  if (isOnlySocial(s, own)) {
    const p = readPoliteness(s)
    if (p.has('insult') || p.has('swear')) return null
    for (const kind of ['apology', 'thanks', 'praise'] as const) if (p.has(kind)) return { kind }
    return null
  }
  const all = stripSocial(tokenize(markDecimals(s))).join(' ')
  const said = dropName(all.split(' '), own).join(' ')
  const asked = match(said) ?? (HELLO.test(said) ? match(dropName(said.replace(HELLO, '').split(' '), own).join(' ')) : null)
  return asked ?? (said === all ? null : match(all)) // "открой Mate": here the name was needed
}

function match(said: string): Intent | null {
  const p = said.replace(MODAL, '')
  if (!p) return null
  const simple = SIMPLE.find(([, re]) => re.test(p) || re.test(said))
  if (simple) return { kind: simple[0] }
  return matchModel(p) ?? matchTimer(p) ?? matchOpen(p)
}

function matchModel(p: string): Intent | null {
  let said = SWITCH.exec(p)?.[1]
  if (!said) return null
  let provider: Provider | undefined
  for (const [id, re] of PROVIDER_WORDS) if (re.test(said)) { provider ??= id; said = said.replace(re, ' ') }
  const words = said.trim().split(/\s+/)
  const aboutModels = words.some(w => /^(модел|model)/.test(w))
  const name = words.filter(w => w && !SWITCH_LINKS.has(w) && !isNumber(w)).join(' ')
  if (!name) return provider ? { kind: 'switchProvider', provider } : aboutModels ? { kind: 'switchModel', model: null } : null
  const known = provider || aboutModels || words.includes('на') || words.includes('to') ? [...MODEL_WORDS, ...COMMON_MODEL_WORDS] : MODEL_WORDS
  const model = known.find(([, re]) => re.test(name))?.[0]
  return model ? { kind: 'switchModel', model } : null
}

function matchTimer(p: string): Intent | null {
  const m = TIMER.exec(p) ?? REMIND.exec(p)
  if (!m) return null
  const tokens = m[1]?.split(' ') ?? []
  if (tokens.length === 0) return { kind: 'timerNeedsDuration' }
  let ms = parseDuration(tokens)
  if (ms === null && TIMER_ORDER.test(p) && tokens.some(isUnit)) {
    // after a clear order the rest may be cut off or beside the point: "поставь таймер на 5 минут, пожа";
    // but if it says something about time, asking again is better than a wrong timer
    const end = tokens.findLastIndex(isUnit) + 1
    const tail = tokens.slice(end)
    if (!tail.some(w => isNumber(w) || DAYTIME.has(w))) ms = parseDuration(tokens.slice(0, end))
    if (ms === null) return { kind: 'timerNeedsDuration' }
  }
  if (ms === null) return tokens.every(isAboutTime) ? { kind: 'timerNeedsDuration' } : null
  return ms >= 1000 && ms <= MAX_TIMER ? { kind: 'timer', ms } : { kind: 'timerNeedsDuration' }
}

function matchOpen(p: string): Intent | null {
  const name = OPEN.exec(p)?.[1]
  return name && name.split(' ').length <= 4 ? { kind: 'openApp', name } : null
}
