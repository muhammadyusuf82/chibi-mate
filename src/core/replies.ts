import type { Lang, MoodLevel } from '../shared/types'

type Tone = 'warm' | 'normal' | 'dry'
type Variants = { normal: string[]; warm?: string[]; dry?: string[] }
type Entry = Record<Lang, Variants>

/** Three variants per tone. System messages keep one tone: a missing tone falls back to `normal`. */
const entry = (ru: Variants, en: Variants): Entry => ({ ru, en })

export const REPLIES = {
  time: entry(
    { normal: ['Сейчас {time}.', 'На часах {time}.', '{time}.'], warm: ['Уже {time}! Как летит время.', 'Сейчас {time}, всё успеем!', 'Смотрю на часы… {time}!'], dry: ['{time}.', '{time}. Часы, между прочим, внизу экрана.', 'Ну, {time}.'] },
    { normal: ["It's {time}.", 'The clock says {time}.', '{time}.'], warm: ["It's {time} already!", "It's {time}, plenty of time!", 'Let me look… {time}!'], dry: ['{time}.', '{time}. There is a clock on your screen, you know.', 'Fine. {time}.'] }),
  name: entry(
    { normal: ['Меня зовут {name}.', '{name}. Приятно познакомиться!', 'Можешь звать меня {name}.'], dry: ['{name}.', '{name}. Запомни.', 'Зови меня {name}.'] },
    { normal: ['My name is {name}.', '{name}. Nice to meet you!', 'You can call me {name}.'], dry: ['{name}.', '{name}. Remember it.', 'Call me {name}.'] }),
  date: entry(
    { normal: ['Сегодня {date}.', '{date}.', 'По календарю {date}.'] },
    { normal: ['Today is {date}.', '{date}.', 'The calendar says {date}.'] }),
  timer: entry(
    { normal: ['Ставлю таймер на {duration}.', 'Таймер на {duration} пошёл.', 'Хорошо, засекаю {duration}.'], warm: ['Есть! Засекаю {duration}.', 'Таймер на {duration} уже тикает!', 'С радостью! {duration}, поехали.'], dry: ['Таймер на {duration}.', 'Ладно. {duration}.', 'Засекаю {duration}. Не благодари.'] },
    { normal: ['Timer set for {duration}.', 'Okay, {duration} on the clock.', 'Counting down {duration}.'], warm: ['You got it! {duration}, starting now.', '{duration}, tick tock!', 'Happy to! Timer set for {duration}.'], dry: ['{duration}. Set.', 'Fine. {duration}.', "Timer's on. {duration}."] }),
  timerNeedsDuration: entry(
    { normal: ['На сколько поставить? Могу до 24 часов.', 'Скажи время, например «таймер на пять минут».', 'А на сколько минут?'] },
    { normal: ['For how long? I can do up to 24 hours.', 'Tell me the time, like "timer for five minutes".', 'How many minutes?'] }),
  timerDone: entry(
    { normal: ['Время вышло!', 'Динь-динь! Таймер закончился.', 'Готово, время!'] },
    { normal: ["Time's up!", 'Ding ding! The timer is done.', "That's it, time!"] }),
  timerLate: entry(
    { normal: ['Таймер закончился, пока компьютер спал.', 'Таймер уже давно вышел, компьютер спал.', 'Опоздание не моё: компьютер спал, а таймер вышел.'] },
    { normal: ['The timer ran out while the computer was asleep.', 'That timer ended a while ago, the computer was asleep.', "Late, but not my fault: the computer slept through the timer."] }),
  timerCancelled: entry(
    { normal: ['Таймер отменён.', 'Всё, больше не тикает.', 'Убираю таймер.'] },
    { normal: ['Timer cancelled.', 'No more ticking.', 'Timer gone.'] }),
  noTimers: entry(
    { normal: ['Таймеров и так нет.', 'Нечего отменять.', 'Ни один таймер не идёт.'] },
    { normal: ['There are no timers.', 'Nothing to cancel.', 'No timer is running.'] }),
  opened: entry(
    { normal: ['Открываю: {name}.', 'Запускаю {name}.', 'Готово, {name} открывается.'], warm: ['Лечу открывать {name}!', 'Пожалуйста, {name}!', 'Раз, два, и {name} открывается!'], dry: ['{name}. Держи.', 'Открываю {name}.', 'Ладно, {name}.'] },
    { normal: ['Opening {name}.', 'Starting {name}.', '{name}, coming up.'], warm: ['On it! Opening {name}!', 'Here you go, {name}!', 'One, two, and {name} is opening!'], dry: ['{name}. There.', 'Opening {name}.', 'Fine, {name}.'] }),
  appNotFound: entry(
    { normal: ['Не вижу «{name}» в меню «Пуск».', 'Программа «{name}» не нашлась.', '«{name}»? Такой программы здесь нет.'] },
    { normal: ['I can\'t find "{name}" in the Start menu.', 'No program called "{name}" here.', '"{name}"? I don\'t see that one.'] }),
  playing: entry(
    { normal: ['Включаю: {name}.', 'Ставлю {name}. Приятного просмотра!', '{name}, поехали!'], warm: ['Отличный выбор! Включаю {name}!', 'О, {name}! Уже включаю!', 'Для тебя: {name}!'], dry: ['{name}. Слушай.', 'Включаю {name}.', 'Ладно, {name}.'] },
    { normal: ['Playing {name}.', '{name}, enjoy!', 'Here comes {name}.'], warm: ['Great choice! Playing {name}!', 'Ooh, {name}! On it!', 'For you: {name}!'], dry: ['{name}. There.', 'Playing {name}.', 'Fine, {name}.'] }),
  videosFound: entry(
    { normal: ['Вот что нашлось: {name}. Выбирай.', 'Открываю поиск видео: {name}.', 'Сам выбрать не смог, вот результаты: {name}.'] },
    { normal: ['Here is what I found: {name}. Take your pick.', 'Opening the video search: {name}.', "I couldn't pick one, here are the results: {name}."] }),
  searchOpened: entry(
    { normal: ['Ищу в интернете: {name}.', 'Открываю поиск: {name}.', 'Вот что пишут в интернете: {name}.'] },
    { normal: ['Searching the internet: {name}.', 'Opening the search: {name}.', 'Here is what the internet says: {name}.'] }),
  searchInstead: entry(
    { normal: ['Сам отвечу, когда будет ключ {provider}. А пока открываю поиск.', 'Без ключа {provider} могу только поискать. Открываю.', 'Открываю поиск. С ключом {provider} я бы ответил голосом.'] },
    { normal: ['With a {provider} key I would answer myself. For now I open the search.', 'Without a {provider} key I can only search. Opening it.', 'Opening the search. A {provider} key would let me tell you the answer.'] }),
  calculated: entry(
    { normal: ['Получается {result}.', 'Будет {result}.', 'Ответ: {result}.'], warm: ['Легко! {result}.', 'Посчитано: {result}!', 'Ровно {result}, обращайся!'], dry: ['{result}.', 'Ну, {result}.', '{result}. Калькулятор, кстати, перед тобой.'] },
    { normal: ['That makes {result}.', "It's {result}.", 'The answer is {result}.'], warm: ['Easy! {result}.', 'Done: {result}!', 'Exactly {result}!'], dry: ['{result}.', 'Well, {result}.', '{result}. The calculator is right there, you know.'] }),
  calculatedRoughly: entry(
    { normal: ['Примерно {result}.', 'Получается около {result}.', 'Если округлить, {result}.'] },
    { normal: ['About {result}.', 'Roughly {result}.', 'Rounded, {result}.'] }),
  calcImpossible: entry(
    { normal: ['Такое не считается.', 'У этого примера нет ответа.', 'Калькулятор тут бессилен, и я тоже.'] },
    { normal: ["That can't be calculated.", 'This one has no answer.', 'Neither the calculator nor I can do that.'] }),
  mediaDone: entry(
    { normal: ['Готово.', 'Сделано.', 'Есть.'] },
    { normal: ['Done.', 'There you go.', 'Okay.'] }),
  volumeSet: entry(
    { normal: ['Громкость {count} процентов.', 'Ставлю громкость на {count} процентов.', 'Теперь {count} процентов.'] },
    { normal: ['Volume at {count} percent.', 'Setting the volume to {count} percent.', 'Now it is {count} percent.'] }),
  desktop: entry(
    { normal: ['Сворачиваю всё.', 'Чистый стол!', 'Готово, вот рабочий стол.'] },
    { normal: ['Minimising everything.', 'A clean desk!', 'Here is your desktop.'] }),
  lock: entry(
    { normal: ['Запираю. До скорого!', 'Блокирую компьютер.', 'Закрываю на замок.'] },
    { normal: ['Locking up. See you!', 'Locking the computer.', 'Under lock and key.'] }),
  screenshot: entry(
    { normal: ['Снимок сохранён в папке «Изображения».', 'Щёлк! Скриншот в «Изображениях».', 'Есть снимок, ищи его в «Изображениях», папка Mate.'] },
    { normal: ['The screenshot is in your Pictures folder.', 'Click! Saved to Pictures.', 'Got it. Look in Pictures, folder Mate.'] }),
  notAllowed: entry(
    { normal: ['Мне не разрешено {what}. Включить можно в настройках, вкладка «Доступ».', 'Доступа нет: нельзя {what}. Это меняется в настройках, вкладка «Доступ».', 'Хочу помочь, но {what} мне нельзя. Загляни в настройки, вкладка «Доступ».'] },
    { normal: ['I am not allowed to {what}. You can switch it on in settings, tab «Доступ».', 'No permission to {what}. See settings, tab «Доступ».', 'I would, but I may not {what}. Settings, tab «Доступ».'] }),
  deedFailed: entry(
    { normal: ['Не получилось. Попробуй ещё раз.', 'Что-то помешало, не вышло.', 'Не вышло. Повтори, пожалуйста.'] },
    { normal: ["That didn't work. Try again.", 'Something got in the way.', 'No luck. Say it again, please.'] }),
  whichModel: entry(
    { normal: ['Сейчас за меня думает {model}.', 'Моя модель {model}.', 'Работаю на {model}.'] },
    { normal: ['I am thinking with {model}.', 'My model is {model}.', 'Running on {model}.'] }),
  modelSwitched: entry(
    { normal: ['Теперь думаю на {model}.', 'Переключаюсь на {model}.', 'Готово, теперь {model}.'], dry: ['{model}. Доволен?', 'Ладно, {model}.', 'Теперь {model}.'] },
    { normal: ['Now thinking with {model}.', 'Switched to {model}.', 'Done, {model} it is.'], dry: ['{model}. Happy?', 'Fine, {model}.', '{model} now.'] }),
  modelOptions: entry(
    { normal: ['Сейчас {model}. Есть {models}. Ещё могу перейти на {others}. На что переключиться?', 'Выбирай: {models}. Или другой AI: {others}. Сейчас {model}.', 'Стоит {model}. Могу на {models}, а могу и на {others}.'] },
    { normal: ['Now it is {model}. There is {models}. I can also move to {others}. Which one?', 'Pick one: {models}. Or another AI: {others}. Now it is {model}.', 'Right now it is {model}. I can use {models}, or {others}.'] }),
  modelNeedsKey: entry(
    { normal: ['Теперь {model}, но ключа {provider} ещё нет. Добавь его в настройках.', 'Переключаюсь на {model}. Для ответов нужен ключ {provider}, он вставляется в настройках.', 'Готово, {model}. Только без ключа {provider} думать не получится: правая кнопка, настройки.'] },
    { normal: ['Now it is {model}, but there is no {provider} key yet. Add it in settings.', 'Switched to {model}. To answer I need a {provider} key, see settings.', 'Done, {model}. I still need a {provider} key, though: right click, settings.'] }),
  greet: entry(
    { normal: ['Привет!', 'Привет-привет.', 'О, привет!'], warm: ['Привет! Как же хорошо, что ты здесь!', 'Ура, привет!', 'Приветик! Чем займёмся?'], dry: ['Привет.', 'Ага, привет.', 'А, это ты.'] },
    { normal: ['Hi!', 'Hello there.', 'Oh, hi!'], warm: ["Hi! I'm so glad you're here!", 'Yay, hello!', 'Hey hey! What are we doing today?'], dry: ['Hi.', 'Yeah, hi.', "Oh. It's you."] }),
  bye: entry(
    { normal: ['Пока!', 'До встречи.', 'Увидимся!'], warm: ['Пока-пока! Буду скучать.', 'До встречи, возвращайся скорее!', 'Увидимся! Хорошего дня!'], dry: ['Пока.', 'Ну пока.', 'Иди-иди.'] },
    { normal: ['Bye!', 'See you.', 'Until next time!'], warm: ["Bye-bye! I'll miss you.", 'See you, come back soon!', 'Bye! Have a lovely day!'], dry: ['Bye.', 'Yeah, bye.', 'Off you go.'] }),
  wake: entry(
    { normal: ['Я не сплю!', 'А? Что? Я здесь.', 'Доброе утро!'] },
    { normal: ["I'm awake!", "Huh? What? I'm here.", 'Good morning!'] }),
  sleep: entry(
    { normal: ['Хорошо, вздремну.', 'Спокойной ночи…', 'Хр-р-р…'] },
    { normal: ["Okay, I'll take a nap.", 'Good night…', 'Zzz…'] }),
  howAreYou: entry(
    { normal: ['Нормально. А у тебя?', 'Всё спокойно, сижу, смотрю на окна.', 'Неплохо, спасибо, что спрашиваешь.'], warm: ['Отлично! С тобой приятно иметь дело.', 'Прекрасно! Хочется танцевать.', 'Лучше всех! Ты сегодня просто чудо.'], dry: ['Бывало и лучше.', 'Мне нагрубили. Вот как.', 'Дуюсь. Извинения принимаются.'] },
    { normal: ['Fine. And you?', 'All quiet, just watching your windows.', 'Not bad, thanks for asking.'], warm: ["Great! You're a joy to be around.", 'Wonderful! I feel like dancing.', "Best ever! You're being so nice today."], dry: ["I've been better.", 'Someone was rude to me. So, that.', "I'm sulking. Apologies accepted."] }),
  thanks: entry(
    { normal: ['Пожалуйста!', 'Не за что.', 'Обращайся.'], warm: ['Для тебя с удовольствием!', 'Всегда пожалуйста!', 'Ой, приятно! Обращайся.'], dry: ['Угу.', 'Ладно, приятно слышать.', 'Уже лучше.'] },
    { normal: ["You're welcome!", 'No problem.', 'Anytime.'], warm: ['My pleasure!', "Always! You're so kind.", 'Aww, anytime!'], dry: ['Mhm.', 'Okay, that was nice to hear.', "That's better."] }),
  praise: entry(
    { normal: ['Спасибо!', 'Стараюсь.', 'Приятно слышать!'], warm: ['Ой, сейчас покраснею!', 'И ты чудо!', 'Хи-хи, спасибо!'], dry: ['Лесть? Ну… продолжай.', 'Хм. Спасибо.', 'Допустим.'] },
    { normal: ['Thank you!', 'I try.', 'Nice to hear!'], warm: ["Stop it, I'm blushing!", "You're wonderful too!", 'Hehe, thanks!'], dry: ['Flattery? Well… go on.', 'Hm. Thanks.', 'If you say so.'] }),
  apology: entry(
    { normal: ['Всё в порядке.', 'Ничего страшного.', 'Забыли.'], warm: ['Да ты что, всё хорошо!', 'Мир! Мы же друзья.', 'Не переживай!'], dry: ['Ладно… почти прощаю.', 'Принято. Но я ещё немного подуюсь.', 'Хорошо. Постарайся так больше не делать.'] },
    { normal: ["It's okay.", 'No harm done.', 'Forgotten.'], warm: ["Oh, it's all fine!", "Peace! We're friends.", "Don't worry about it!"], dry: ['Okay… almost forgiven.', "Accepted. I'll sulk a little longer, though.", 'Fine. Please don\'t do it again.'] }),
  dance: entry(
    { normal: ['Музыку!', 'Смотри, как могу!', 'И раз, и два!'], warm: ['Танцуем!', 'Ура, моя любимая часть!', 'Давай вместе!'], dry: ['Только один раз.', 'Ладно, уговорил кто-то вежливый.', 'Смотри и не смейся.'] },
    { normal: ['Music!', 'Watch this!', 'And one, and two!'], warm: ["Let's dance!", 'Yay, my favourite part!', 'Dance with me!'], dry: ['Just this once.', 'Fine, since you asked nicely.', "Watch, and don't laugh."] }),
  joke: entry(
    { normal: ['Почему программист путает Хэллоуин и Рождество? Потому что 31 oct равно 25 dec.', 'Колобок повесился. Шутка старая, зато без токенов.', 'Оптимист видит стакан наполовину полным, программист видит, что стакан вдвое больше нужного.', 'Мой любимый спорт — бег курсора за мной.'] },
    { normal: ['Why do programmers mix up Halloween and Christmas? Because 31 oct equals 25 dec.', 'There are 10 kinds of people: those who know binary and those who do not.', 'I would tell you a UDP joke, but you might not get it.', 'My favourite sport is running away from your cursor.'] }),
  chat: entry(
    { normal: ['Давай! Расскажи, чем занимаешься?', 'Я за. Что нового?', 'О чём поговорим?'], warm: ['Ура! Рассказывай всё по порядку!', 'Как раз хотелось поболтать! Как прошёл день?', 'С тобой всегда! О чём думаешь?'] },
    { normal: ["Sure! What are you working on?", "I'm in. What's new?", 'What shall we talk about?'], warm: ['Yay! Tell me everything!', 'I was hoping you would ask! How was your day?', "With you, always! What's on your mind?"] }),
  help: entry(
    { normal: ['Скажу время, поставлю таймер, открою программу или сайт, включу видео, посчитаю, сделаю громче. А на сложное отвечу с помощью AI.', 'Умею таймеры, программы, музыку на ютубе, расчёты, танцы и шутки. Ещё можно спросить что угодно.', 'Попроси таймер, программу, песню или шутку. Или просто задай вопрос.'] },
    { normal: ['I tell the time, set timers, open programs and sites, play videos, calculate and change the volume. For hard questions I ask an AI.', 'Timers, programs, music on YouTube, sums, dances and jokes. You can also ask me anything.', 'Ask me for a timer, a program, a song or a joke. Or just ask a question.'] }),
  listening: entry(
    { normal: ['Да? Что сделать?', 'Слушаю.', 'Слушаю внимательно.'] },
    { normal: ['Yes? What can I do?', "I'm listening.", 'Go on.'] }),
  insulted: entry(
    { normal: ['Эй! Это обидно.', 'За что?..', 'Не надо так со мной.'], dry: ['Всё, я с тобой не разговариваю.', 'Очень красиво. Жду извинений.', 'Хм!'] },
    { normal: ['Hey! That hurts.', 'What was that for?..', "Please don't talk to me like that."], dry: ["That's it, I'm not talking to you.", "Lovely. I'll wait for an apology.", 'Hmph!'] }),
  swearing: entry(
    { normal: ['Ой, какие слова!', 'Можно помягче?', 'Уши вянут.'] },
    { normal: ['Whoa, language!', 'A bit softer, please?', 'My poor ears.'] }),
  refuse: entry(
    { normal: ['Не хочу.', 'Что-то нет настроения.', 'А волшебное слово?'] },
    { normal: ["I don't feel like it.", 'Not in the mood.', "What's the magic word?"] }),
  refuseOffended: entry(
    { normal: ['Нет. Сначала извинись.', 'После таких слов? Нет.', 'Я дуюсь. Не сейчас.'] },
    { normal: ['No. Apologise first.', 'After what you said? No.', "I'm sulking. Not now."] }),
  notHeard: entry(
    { normal: ['Не слышно, повтори?', 'Ничего не слышно. Держи кнопку, пока говоришь.', 'Можно ещё раз?'] },
    { normal: ["I didn't catch that. Again?", 'I heard nothing. Hold the button while you talk.', 'Once more, please?'] }),
  noMic: entry(
    { normal: ['Микрофон не найден или к нему нет доступа.', 'Нет доступа к микрофону. Проверь настройки Windows.', 'Микрофон молчит. Проверь, подключён ли он.'] },
    { normal: ['No microphone found, or no access to it.', "I can't use the microphone. Check Windows settings.", 'The microphone is silent. Is it connected?'] }),
  speechNotReady: entry(
    { normal: ['Ещё учусь слышать: загрузка речи не закончена.', 'Подожди немного, модель речи загружается.', 'Пока не слышу: загружаю модель речи. Ход виден в настройках.'] },
    { normal: ['Still learning to hear: the speech download is not finished.', 'One moment, the speech model is loading.', "I can't hear yet: the speech model is downloading. See settings."] }),
  speechFailed: entry(
    { normal: ['Слух отказал: возможно, не хватает памяти. Попробуй ещё раз.', 'Не получилось разобрать речь. Закрой что-нибудь тяжёлое и повтори.', 'Модель речи не запустилась. Повтори чуть позже.'] },
    { normal: ['My hearing failed, maybe the memory is full. Try again.', "I couldn't process the speech. Close something heavy and repeat.", 'The speech model did not start. Try again a bit later.'] }),
  'no-key': entry(
    { normal: ['Тут нужен {provider}. Добавь API-ключ в настройках.', 'Сложный вопрос. Вставь ключ {provider} в настройках, и отвечу.', 'Для таких вопросов нужен ключ {provider}: правая кнопка, настройки.'] },
    { normal: ['I need {provider} for that. Add an API key in settings.', 'Tough one. Put a {provider} key in settings and I will answer.', 'Questions like that need a {provider} key: right click, settings.'] }),
  'bad-key': entry(
    { normal: ['{provider} не принимает ключ. Проверь его в настройках.', 'Ключ {provider} не подходит. Вставь его заново в настройках.', 'С ключом {provider} что-то не так, загляни в настройки.'] },
    { normal: ['{provider} rejected the key. Check it in settings.', "The {provider} key doesn't work. Paste it again in settings.", 'Something is wrong with the {provider} key, see settings.'] }),
  'no-credit': entry(
    { normal: ['На счёте {provider} закончились деньги.', '{provider} просит пополнить баланс.', 'Баланс {provider} пуст, пополни его на сайте.'] },
    { normal: ['The {provider} account is out of credit.', '{provider} asks to top up the balance.', 'The {provider} balance is empty, top it up on the site.'] }),
  'rate-limit': entry(
    { normal: ['Слишком много вопросов сразу. Подожди минутку.', '{provider} просит передышку. Попробуй чуть позже.', 'Не так быстро! Спроси ещё раз через минуту.'] },
    { normal: ['Too many questions at once. Give it a minute.', '{provider} needs a breather. Try again shortly.', 'Not so fast! Ask again in a minute.'] }),
  quota: entry(
    { normal: ['Дневная норма {provider} закончилась. Продолжим завтра или на другой модели.', 'На сегодня {provider} больше не отвечает: кончилась дневная норма ключа.', 'Ключ {provider} выбрал свою дневную норму. Можно сменить модель.'] },
    { normal: ['The daily quota of {provider} is used up. Tomorrow, or with another model.', '{provider} is done for today: the key has reached its daily quota.', 'The {provider} key has spent its daily quota. Try another model.'] }),
  'no-model': entry(
    { normal: ['Модель {model} с этим ключом недоступна. Скажи «смени модель».', '{model} этому ключу не положена. Попробуй другую модель.', 'С этим ключом {model} не работает, выбери модель попроще.'] },
    { normal: ['{model} is not available with this key. Say "change the model".', 'This key does not include {model}. Try another model.', '{model} does not work with this key, pick a simpler one.'] }),
  region: entry(
    { normal: ['{provider} не работает в этой стране.', '{provider} говорит, что эта страна не поддерживается.', 'Отсюда {provider} недоступен. Попробуй другой AI в настройках.'] },
    { normal: ['{provider} does not work in this country.', '{provider} says this country is not supported.', '{provider} is not available from here. Try another AI in settings.'] }),
  offline: entry(
    { normal: ['Интернет пропал, не могу додумать.', 'Нет связи. Проверь интернет и спроси ещё раз.', 'Без интернета на это не отвечу.'] },
    { normal: ['The internet is gone, I lost my thought.', 'No connection. Check the internet and ask again.', "I can't answer that without the internet."] }),
  refused: entry(
    { normal: ['На это отвечать не буду.', 'Давай о чём-нибудь другом.', 'С этим не помогу.'] },
    { normal: ["I won't answer that one.", "Let's talk about something else.", "I can't help with that."] }),
  'daily-limit': entry(
    { normal: ['Дневной лимит токенов закончился. Его можно поднять в настройках.', 'На сегодня думать хватит: лимит. Он в настройках.', 'Лимит на день исчерпан, но таймеры и программы работают.'] },
    { normal: ["Today's token limit is used up. You can raise it in settings.", 'Enough thinking for today: the limit is reached. See settings.', 'The daily limit is spent, but timers and programs still work.'] }),
  failed: entry(
    { normal: ['Мысль потерялась. Спроси ещё раз?', '{provider} не отвечает. Попробуй ещё раз.', 'Что-то пошло не так, повтори вопрос.'] },
    { normal: ['I lost my thought. Ask again?', '{provider} did not answer. Try again.', 'Something went wrong, please repeat.'] })
} satisfies Record<string, Entry>

export type ReplyKey = keyof typeof REPLIES

const toneOf = (level: MoodLevel): Tone =>
  level === 'joyful' ? 'warm' : level === 'grumpy' || level === 'offended' ? 'dry' : 'normal'

export function reply(key: ReplyKey, lang: Lang, level: MoodLevel, random: () => number, vars: Record<string, string> = {}): string {
  const tones: Variants = REPLIES[key][lang]
  const variants = tones[toneOf(level)] ?? tones.normal
  const text = variants[Math.floor(random() * variants.length)]!
  return text.replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? '')
}
