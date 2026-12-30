/**
 * Word lists for politeness. `stems` match from the start of a word only;
 * `words` match whole words; `phrases` match consecutive words.
 */
export interface WordList {
  words: string[]
  stems?: string[]
}

const list = (s: string) => s.trim().split(/\s+/)
const phrases = (s: string) => s.trim().split(/\s*\n\s*/)

export const PLEASE = phrases(`
  пожалуйста
  пожалуста
  плиз
  будь добр
  будь добра
  будьте добры
  будь так добр
  будь другом
  если не сложно
  если не трудно
  прошу тебя
  please
  pls
  would you kindly
  if you dont mind
`)

export const THANKS = phrases(`
  большое тебе спасибо
  спасибо тебе большое
  большое спасибо
  огромное спасибо
  спасибо большое
  спасибо огромное
  спасибо тебе
  спасибо
  спасибочки
  благодарю тебя
  благодарю
  thank you very much
  thank you so much
  thanks a lot
  many thanks
  thank you
  thanks
  thx
`)

export const PRAISE = phrases(`
  ты такой молодец
  ты такая молодец
  ты просто молодец
  ты молодец
  молодец
  молодчина
  умница
  умничка
  красавчик
  ты лучший
  ты лучшая
  ты самый лучший
  ты самая лучшая
  ты классный
  ты классная
  ты крутой
  ты крутая
  ты милый
  ты милая
  ты такой милый
  ты такая милая
  ты умный
  ты умная
  ты мне нравишься
  я тебя люблю
  я люблю тебя
  люблю тебя
  отличная работа
  хорошая работа
  так держать
  good job
  great job
  nice work
  well done
  good boy
  good girl
  youre the best
  you are the best
  youre awesome
  you are awesome
  youre amazing
  you are amazing
  youre great
  you are great
  youre so cute
  you are so cute
  youre cute
  you are cute
  youre smart
  you are smart
  i love you
  love you
`)

export const APOLOGY = phrases(`
  прошу прощения
  извини меня
  прости меня
  извини
  извините
  извиняюсь
  прости
  простите
  виноват
  виновата
  мне жаль
  мне очень жаль
  i am sorry
  im sorry
  im so sorry
  sorry
  i apologize
  my bad
  forgive me
`)

/** Rude whoever it is aimed at. */
export const SWEAR: WordList = {
  words: list(`
    хули хер хера хером херу бля блять блядь сука суки суку сучка жопа жопу жопе жопой нахер похер
    crap bastard bastards cunt
  `),
  stems: list(`
    хрен херн херов хуй хуе хуя хуи нахуй похуй похуи охуе охуи пизд спизд распизд отпизд
    еба ебу еби ебл ебн заеб наеб выеб уеб отъеб долбоеб долбаеб проеб бляд
    говн дерьм мудак мудач мудил гандон гондон пидор пидар
    fuck motherfuck shit bullshit bitch asshole dumbass
  `)
}

/** Swear words that name a person: said about the listener they are an insult, not just strong language. */
export const NAME_CALLING: WordList = {
  words: list('сука сучка говно дерьмо хуй хуесос уебок bastard cunt shit'),
  stems: list('мудак мудил гандон гондон пидор пидар долбоеб долбаеб bitch asshole dumbass motherfucker')
}

/** Rude only when aimed at someone. */
export const INSULT: WordList = {
  words: list(`
    дура дуру дуры дуре лох лоха чмо козел козлина осел баран тормоз гад свинья тварь урод уродина уродка
    глупый глупая глупое тупой тупая тупое тупица бесполезный бесполезная бесполезное никчемный никчемная
    жалкий жалкая железяка дебильный дебильная
    stupid idiot dumb moron useless loser jerk trash garbage pathetic ugly retard retarded worthless
  `),
  stems: list('дурак дурач идиот дебил кретин придур болван бестолоч ничтожеств мразь отстой ублюд сволоч гнида скотин')
}

/** Rude orders: an insult wherever they appear. */
export const RUDE_ORDERS = phrases(`
  пошел ты
  пошла ты
  пошел вон
  пошла вон
  пошел к черту
  иди к черту
  иди нахуй
  иди на хуй
  иди в жопу
  пошел нахуй
  пошел на хуй
  закрой рот
  закрой пасть
  ненавижу тебя
  я тебя ненавижу
  shut up
  shut the fuck up
  fuck you
  fuck off
  screw you
  get lost
  go to hell
  piss off
  i hate you
  you suck
`)
/** Whole words: "отвалился интернет" and "завалил экзамен" are nobody's fault. */
export const RUDE_ORDER_WORDS = new Set(list(`
  заткнись заткнитесь затыкнись затыкнитесь отвали отвалите отвянь отвяньте проваливай проваливайте сдохни сдохните отстань отстаньте
`))

export const FILLERS = phrases(`
  ну
  вот
  эй
  слушай
  короче
  типа
  блин
  кстати
  скажи мне
  скажи
  подскажи
  hey
  um
  uh
  well
  tell me
`)

/** A lone call or a sound the recogniser made of noise; there is nothing to think about. */
export const CALLS = new Set(list('м мм ммм хм гм э ээ эм а о ой эй алло m mm hm hmm eh oh ah uh um hey yo'))

export const ADDRESS = new Set(list('ты you youre'))
/** May stand between "you" and the insult without changing who it is about. */
export const LINKS = new Set(list(`
  такой такая такое просто очень реально же и есть самый самая полный полная совсем какой какая как настоящий еще
  are re a an so such just really the is fucking very little absolute complete
`))
export const NEGATIONS = new Set(list('не ни not isnt arent never aint'))
/** "Я не говорю, что ты дурак": the insult is denied from a distance. */
export const DENIALS = phrases(`
  не говорю
  не говорил
  не говорила
  не сказал
  не сказала
  не думаю
  не считаю
  dont think
  didnt say
  dont mean
  never said
  not saying
`)

/** What the characters are called, with the spellings the speech recogniser may produce. */
export const NAMES = phrases(`
  mate
  мейт
  мэйт
  мате
  пом пом
  помпом
  pom pom
  pompom
  дань хэн
  дан хэн
  дань хен
  дан хен
  даньхэн
  данхэн
  даньхен
  данхен
  dan heng
  danheng
  dan hang
  анакса
  анаксо
  анекса
  анаксы
  anaxa
`)
