import type { ModelId, Provider } from '../shared/models'
import { calculate, type Sum } from './calc'
import { isAboutTime, isNumber, isUnit, markDecimals, parseDuration } from './duration'
import { dropName, isOnlySocial, readPoliteness, stripDecoration, stripSocial } from './politeness'
import { siteOf } from './sites'
import { tokenize } from './text'

type Simple =
  | 'time' | 'date' | 'greet' | 'bye' | 'howAreYou' | 'thanks' | 'praise' | 'apology' | 'dance' | 'joke' | 'chat'
  | 'sleep' | 'wake' | 'help' | 'cancelTimer' | 'timerNeedsDuration' | 'whichModel' | 'name'

/** 30 is a volume in percent. */
export type MediaAct = 'pause' | 'next' | 'previous' | 'up' | 'down' | 'mute' | number
export type SystemAct = 'desktop' | 'lock' | 'screenshot'

export type Intent =
  | { kind: Simple }
  | { kind: 'timer'; ms: number }
  | { kind: 'openApp'; name: string }
  | { kind: 'switchModel'; model: ModelId | null }
  | { kind: 'switchProvider'; provider: Provider }
  | { kind: 'play'; query: string }
  | { kind: 'search'; query: string }
  | { kind: 'media'; act: MediaAct }
  | { kind: 'system'; act: SystemAct }
  | ({ kind: 'calc' } & Sum)

export const isWhim = (i: Intent) => i.kind === 'dance' || i.kind === 'joke' || i.kind === 'chat'

const MAX_TIMER = 24 * 3_600_000

/** Each pattern must cover the whole phrase: extra words mean it is a real question for the AI. */
const SIMPLE: [Simple, RegExp][] = [
  ['time', /^(который( сейчас)? час|сколько( сейчас)? врем(ени|я)|время|what time (it is|is it)|(what is|whats) the time|the time)( сейчас| now| right now)?$/],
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
  ['openai', /\b(chat ?|чат )?(g ?p ?t|j ?p ?t|g ?b ?t)[\dp]*\b|(?<!\S)(чат ?)?(гпт|жпт|джип[ия]т[иье]|джи пи ти)(?!\S)|\bopen ?ai\b/],
  ['gemini', /\bgemini\b|(?<!\S)(дж|г)[еи]м[еи]н[иь](?!\S)/],
  ['claude', /\b(claude|cloud)\b|(?<!\S)(клод|клот|клауд)а?(?!\S)/]
]
const MODEL_WORDS: [ModelId, RegExp][] = [
  ['claude-haiku-5-5', /^(хайку|хайко|хаику|haiku)$/],
  ['claude-sonnet-5-6', /^(сонн?ет|сонн?эт|sonn?et)$/],
  ['claude-opus-5-6', /^(опус[еу]?|opus)$/]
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
const list = (words: string) => new Set(words.split(' '))
const SWITCH_VERBS = list(
  'переключись переключи переключиться переключить переключился переключимся смени сменить поменяй поменять измени включи включить используй использовать перейди перейти перейдем поставь поставить выбери выбрать сделай думай работай возьми ' +
  'switch change use set go move make pick choose select put turn think run using')
/** With "I want…" and "let's…" the verb may be missing: "давай на GPT". */
const SWITCH_LINKS = list('мне меня свою твою твоя себе себя тебя модель модели модел ai ии нейросеть на с со чат ' + 'it me on to the a your you my own over with as from model modal models ai chat brain assistant and')
const TIMER = /^(?:(?:поставь|поставить|заведи|запусти|включи|засеки|установи|set|start)(?: мне| me)? )?(?:(?:a |the )?(?:таймер|timer)|(?:a )?timer)(?: (?:на|через|for))?(?: (.+))?$/
/** "Set a 5 minute timer". */
const TIMER_LAST = /^(?:set|start)(?: me)?(?: an?)? (.+) timer$/
const TIMER_ORDER = /^(?:поставь|поставить|заведи|запусти|включи|засеки|установи|напомни|set|start|remind) /
const DAYTIME = new Set('утра дня вечера ночи am pm oclock'.split(' '))
const REMIND = /^(?:засеки|напомни(?: мне)? через|remind me in|(?=\S+ (?:minute|second|hour) timer))(?: (.+?))?(?: timer)?$/
const OPEN = /^(?:открой|открыть|запусти|запустить|open(?: up)?|launch|start|run)(?: мне| the| my)?(?: (?:сайт|приложение|программу|website|site|app|program))? (.+?)(?: (?:сайт|app|website|site|program|for me|в браузере|in (?:the|my) browser))?$/
/** These verbs open web pages only: "зайди на ютуб". */
const VISIT = /^(?:зайди|зайти|перейди|перейти|сходи|go|navigate) (?:на|в|to)(?: the)?(?: сайт| website| site)? (.+)$/
const HELLO = /^(?:привет|здравствуй|хай|hi|hello) (?=\S)/

/** What people say around an order. The order itself still has to match as a whole. */
const LEAD = new RegExp(`^(?:${[
  '(?:ты )?(?:можешь|сможешь|не мог бы|мог бы|не могла бы|могла бы)(?: ты)?', '(?:can|could|would|will) you', '(?:я )?(?:хочу|хотел бы|хотела бы|прошу) чтобы ты', 'сделай так чтобы(?: ты)?',
  '(?:i want|i need|id like|i would like) you to', 'do you know', 'go ahead and', 'а', 'и', 'так', 'тогда', 'теперь', 'просто', 'and', 'so', 'then', 'ok', 'okay', 'now', 'just'
].join('|')}) (?=\\S)`)
/** These speak of a wish of one's own: enough for an order, but "I want to sleep" does not send anybody to bed. */
const WISH = /^(?:я )?(?:хочу|хотел бы|хотела бы|можно|давай|нужно|надо|мне нужно|мне надо|мне нужен|мне нужна|i want to|i want|i need to|i need|id like to|id like|i would like to|i would like|lets|let us|can we|can i|could we) (?=\S)/
const TAIL = / (?:now|right now|instead|for me|then|if you can|сейчас|теперь|для меня|тогда|если можешь|вместо этого)$/

const YOUTUBE = /(?<!\S)(?:you ?tube|u tube|ю ?туб[еа]?|ютюб[еа]?)(?!\S)/g
const START_PLAYING = '(?:включи|включить|поставь|поставить|запусти|найди|найти|покажи|посмотреть|послушать|play|put(?: on)?|turn on|start|find|search(?: for)?|watch|show(?: me)?|listen to)'
const PLAYED = '(?:песню|песня|музыку|трек|клип|видео(?= про| с| о)?|видос|(?:the |a )?(?:song|track|music video|clip)(?: called)?)'
const PLAY: RegExp[] = [
  new RegExp(`^(?:открой|открыть|запусти|зайди на|включи|open(?: up)?|launch|go to|start) youtube (?:(?:и|and|then) )*(?:мне )?${START_PLAYING}(?: мне| me| the)?(?: там| there)? (.+)$`),
  new RegExp(`^${START_PLAYING}(?: мне| me)? (.+) (?:на|в|on|in|from) youtube$`),
  new RegExp(`^${START_PLAYING}(?: мне| me)? (?:на|в|on|in) youtube (.+)$`),
  new RegExp(`^(?:включи|включить|поставь|поставить|послушать|play|put on|listen to)(?: мне| me)? ${PLAYED} (.+)$`),
  /^play(?: me)?(?: some)? (?!with |a |the )(.+)(?<! with (?:me|you|us))$/
]
/** The noun is a part of the search when it says what kind of video is wanted. */
const PLAYED_FIRST = new RegExp(`^${PLAYED.replace('|видео(?= про| с| о)?', '')} (?=\\S)`)
const SEARCH = /^(?:загугли|погугли|google|look up|(?:найди|поищи|посмотри|узнай)(?: мне)? (?:в (?:интернете|гугле|сети|google)|онлайн)|search (?:the (?:web|internet)|online|google)(?: for)?|search for|(?:find|check) (?:online|on the internet)) (.+)$/

const MEDIA: [MediaAct, RegExp][] = [
  ['pause', /^(?:пауза|(?:поставь|сними) (?:на паузу|с паузы)|(?:останови|продолжи|выключи) (?:музыку|песню|видео|трек|воспроизведение)|(?:включи|поставь) музыку|(?:pause|unpause|resume|stop|continue)(?: the)? (?:music|song|video|track|playback)|pause(?: it)?|unpause|resume|play(?: some| the)? music)$/],
  ['next', /^(?:(?:включи |поставь |переключи на )?следующ(?:ая|ую|ий|ее)(?: песн[яю]| трек| видео)?|переключи (?:песню|трек)|(?:play |skip to )?(?:the )?next(?: song| track| video| one)?|skip(?: this| the)?(?: song| track| video| one)?)$/],
  ['previous', /^(?:(?:включи |поставь |верни )?(?:предыдущ|прошл)(?:ая|ую|ий|ее|ый|ое)(?: песн[яю]| трек| видео)|(?:play |go back to )?(?:the )?(?:previous|last) (?:song|track|video|one))$/],
  ['up', /^(?:(?:сделай |поставь )?(?:звук |музыку )?(?:погромче|громче)|(?:прибавь|увеличь|подними)(?: громкость| звук)?|(?:turn|make)(?: it| the (?:volume|sound|music))? (?:up|louder)|turn up the (?:volume|sound|music)|(?:volume|sound) up|(?:increase|raise) the volume|louder)$/],
  ['down', /^(?:(?:сделай |поставь )?(?:звук |музыку )?(?:потише|тише)|(?:убавь|уменьши|снизь)(?: громкость| звук)?|(?:turn|make)(?: it| the (?:volume|sound|music))? (?:down|quieter)|turn down the (?:volume|sound|music)|(?:volume|sound) down|(?:decrease|lower) the volume|quieter)$/],
  ['mute', /^(?:(?:выключи|убери|отключи|включи|верни) звук|без звука|(?:mute|unmute)(?: it| the (?:sound|volume|computer))?|turn (?:off|on) the sound)$/]
]
const VOLUME = /^(?:(?:поставь|сделай|установи|set|turn|make|put)(?: the)? )?(?:громкость|звук|volume|sound)(?: level)?(?: на| to| at)? (.+?)(?: процент(?:а|ов)?| percent)?$/
const SYSTEM: [SystemAct, RegExp][] = [
  ['desktop', /^(?:(?:сверни|спрячь|убери) (?:все )?(?:окна|всё|все)|(?:покажи|открой) рабочий стол|(?:show|go to)(?: me)?(?: the| my)? desktop|(?:minimi[sz]e|hide) (?:all(?: the| my)? windows|everything|all))$/],
  ['lock', /^(?:(?:заблокируй|блокируй) (?:мой )?(?:компьютер|экран|комп|пк|windows)|lock(?: the| my)? (?:computer|pc|screen|laptop|windows))$/],
  ['screenshot', /^(?:(?:сделай|сними)(?: мне)? (?:скриншот|скрин|снимок экрана)(?: экрана)?|(?:take|make)(?: me)?(?: a)? (?:screenshot|screen shot)(?: of (?:the|my) screen)?|screenshot|скриншот)$/]
]

export function matchIntent(s: string, own?: string[]): Intent | null {
  if (isOnlySocial(s, own)) {
    const p = readPoliteness(s)
    if (p.has('insult') || p.has('swear')) return null
    for (const kind of ['apology', 'thanks', 'praise'] as const) if (p.has(kind)) return { kind }
    return null
  }
  const sum = calculate(withoutName(s, own))
  if (sum) return { kind: 'calc', ...sum }
  // "Sorry" may be the name of the song, so nothing but "please" is taken away here
  const play = matchPlay(dropName(stripDecoration(tokenize(s)), own).join(' '))
  if (play) return play
  const all = stripSocial(tokenize(markDecimals(s))).join(' ')
  const said = dropName(all.split(' '), own).join(' ')
  const asked = match(said) ?? (HELLO.test(said) ? match(dropName(said.replace(HELLO, '').split(' '), own).join(' ')) : null)
  return asked ?? (said === all ? null : match(all)) // "открой Mate": here the name was needed
}

/** The sum needs its signs, so the name is cut out of the text itself. */
function withoutName(s: string, own: string[] = []): string {
  const names = [...own, 'мейт', 'mate'].map(n => n.replace(/[^\p{L}\p{N} ]/gu, '').replaceAll(' ', '[\\s-]+')).filter(Boolean)
  return s.replace(new RegExp(`^\\s*(?:${names.join('|')})(?![\\p{L}\\p{N}])[\\s,.!]*`, 'iu'), '')
}

/** The phrase as said, and then with less and less of what is merely said around the order. */
function* readings(said: string): Generator<{ p: string; wished: boolean }> {
  let p = said.replace(YOUTUBE, 'youtube'), wished = false
  yield { p, wished }
  for (let i = 0; i < 6; i++) {
    let next = p.replace(LEAD, '')
    if (next === p && WISH.test(p)) { next = p.replace(WISH, ''); wished = true }
    if (next === p) next = p.replace(TAIL, '')
    if (next === p) return
    yield { p: p = next, wished }
  }
}

function match(said: string): Intent | null {
  if (!said) return null
  for (const { p, wished } of readings(said)) {
    const simple = wished ? undefined : SIMPLE.find(([, re]) => re.test(p))
    if (simple) return { kind: simple[0] }
    const order = matchModel(p, wished) ?? matchTimer(p) ?? matchControls(p) ?? matchOpen(p)
    if (order) return order
  }
  return null
}

function matchPlay(said: string): Intent | null {
  for (const { p } of readings(said)) {
    if (MEDIA.some(([, re]) => re.test(p))) return null
    for (const re of PLAY) {
      const query = re.exec(p)?.[1]?.replace(PLAYED_FIRST, '')
      if (query && query !== 'youtube' && !/^(?:music|game|таймер|timer)(?!\S)/.test(query)) return { kind: 'play', query }
    }
  }
  return null
}

function matchControls(p: string): Intent | null {
  const media = MEDIA.find(([, re]) => re.test(p))
  if (media) return { kind: 'media', act: media[0] }
  const level = VOLUME.exec(p)?.[1]
  const percent = level === undefined ? null : calculate(`${level} + 0`)?.value ?? null
  if (percent !== null && percent >= 0 && percent <= 100) return { kind: 'media', act: Math.round(percent) }
  const system = SYSTEM.find(([, re]) => re.test(p))
  if (system) return { kind: 'system', act: system[0] }
  const query = SEARCH.exec(p)?.[1]
  return query ? { kind: 'search', query } : null
}

/** Any wording will do, as long as nothing is left over that is not about switching. */
function matchModel(p: string, wished: boolean): Intent | null {
  // "from Gemini to GPT": the first one is where we are
  let said = p.replace(/^(.*?)(?:from|с|со) (?:\S+ ){1,2}?(?=(?:to|на) )/, '$1')
  let provider: Provider | undefined
  for (const [id, re] of PROVIDER_WORDS) if (re.test(said)) { provider ??= id; said = said.replace(re, ' ') }
  const words = said.trim().split(/\s+/).filter(Boolean)
  const aboutModels = words.some(w => /^(модел|model|modal)/.test(w))
  if (!wished && !aboutModels && !words.some(w => SWITCH_VERBS.has(w))) return null
  const name = words.filter(w => !SWITCH_VERBS.has(w) && !SWITCH_LINKS.has(w) && !isNumber(w)).join(' ')
  const ordered = wished || words.some(w => SWITCH_VERBS.has(w))
  if (!name) return provider ? { kind: 'switchProvider', provider } : aboutModels && ordered ? { kind: 'switchModel', model: null } : null
  const known = provider || aboutModels || words.includes('на') || words.includes('to') ? [...MODEL_WORDS, ...COMMON_MODEL_WORDS] : MODEL_WORDS
  const model = known.find(([, re]) => re.test(name))?.[0]
  return model ? { kind: 'switchModel', model } : null
}

function matchTimer(p: string): Intent | null {
  const m = TIMER.exec(p) ?? TIMER_LAST.exec(p) ?? REMIND.exec(p)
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
  const page = VISIT.exec(p)?.[1]
  if (page && siteOf(page)) return { kind: 'openApp', name: page }
  const name = OPEN.exec(p)?.[1]
  return name && name.split(' ').length <= 4 ? { kind: 'openApp', name } : null
}
