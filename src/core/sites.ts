import { tokenize } from './text'

/** Pages people ask for by name. */
const SITES: [host: string, names: string][] = [
  ['www.youtube.com', 'youtube|ютуб|ютюб'], ['music.youtube.com', 'youtube music|ютуб музыка|ютуб мьюзик'], ['www.google.com', 'google|гугл'], ['mail.google.com', 'gmail|джимейл|гмейл|гугл почта|google mail'],
  ['maps.google.com', 'google maps|гугл карты|карты|maps'], ['translate.google.com', 'google translate|гугл переводчик|переводчик|translator'], ['drive.google.com', 'google drive|гугл диск'],
  ['calendar.google.com', 'google calendar|гугл календарь'], ['docs.google.com', 'google docs|гугл документы'], ['www.wikipedia.org', 'wikipedia|википедия|википедию|вики'], ['github.com', 'github|гитхаб'],
  ['chatgpt.com', 'chatgpt|chat gpt|чат гпт|чат gpt'], ['claude.ai', 'claude|клод'], ['gemini.google.com', 'gemini|джемини'],
  ['web.telegram.org', 'telegram web|телеграм веб'], ['web.whatsapp.com', 'whatsapp|ватсап|вотсап|whatsapp web'], ['www.instagram.com', 'instagram|инстаграм|инстаграмм|инста|инсту'],
  ['www.facebook.com', 'facebook|фейсбук'], ['x.com', 'twitter|твиттер|икс'], ['www.tiktok.com', 'tiktok|tik tok|тикток|тик ток'], ['www.reddit.com', 'reddit|реддит'], ['www.linkedin.com', 'linkedin|линкедин'],
  ['www.pinterest.com', 'pinterest|пинтерест'], ['www.twitch.tv', 'twitch|твич'], ['www.netflix.com', 'netflix|нетфликс'], ['open.spotify.com', 'spotify|спотифай'], ['vk.com', 'vk|вк|вконтакте'],
  ['ya.ru', 'yandex|яндекс'], ['music.yandex.ru', 'yandex music|яндекс музыка|яндекс музыку'], ['www.kinopoisk.ru', 'kinopoisk|кинопоиск'], ['www.amazon.com', 'amazon|амазон'], ['stackoverflow.com', 'stack overflow|stackoverflow'],
  ['store.steampowered.com', 'steam|стим'], ['discord.com', 'discord|дискорд'], ['www.figma.com', 'figma|фигма|фигму'], ['www.canva.com', 'canva|канва|канву'], ['www.imdb.com', 'imdb']
]
const BY_NAME = new Map(SITES.flatMap(([host, names]) => names.split('|').map(n => [n, host] as const)))
const ENDINGS = 'com|org|net|io|ru|uz|kz|ua|by|dev|app|ai|me|tv|co|uk|de|fr|info|edu|gov|gg|su|рф'
const ADDRESS = new RegExp(`^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.){1,4}(?:${ENDINGS})$`)

/** "ютуб", "github com", "docs.python.org" → the host to open; null when it does not look like a site. */
export function siteOf(name: string): string | null {
  const words = tokenize(name.replace(/^\s*https?:\/\//i, '').replace(/[/?#].*$/, ''))
  if (name.includes('@')) return null
  const known = BY_NAME.get(words.join(' '))
  if (known) return known
  const typed = name.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '')
  if (ADDRESS.test(typed)) return typed
  // the matcher sees words without punctuation, and people say "github dot com"
  const spoken = words.filter(w => w !== 'dot' && w !== 'точка').join('.')
  return words.length <= 4 && ADDRESS.test(spoken) ? spoken : null
}
