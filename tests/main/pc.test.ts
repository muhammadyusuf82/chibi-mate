import { mediaScript, sumScript } from '../../src/main/scripts'
import { firstVideo, searchPage, videoSearchPage } from '../../src/main/youtube'

const page = (html: string, status = 200) => (async () => new Response(html, { status })) as unknown as typeof fetch

test('берёт первое видео, а не рекламу и не shorts', async () => {
  const html = '{"adSlotRenderer":{"videoId":"AAAAAAAAAAA"}},{"reelItemRenderer":{"videoId":"BBBBBBBBBBB"}},{"videoRenderer":{"videoId":"lWA2pjMjpBs","x":1}},{"videoRenderer":{"videoId":"CCCCCCCCCCC"}}'
  expect(await firstVideo('Rihanna', page(html))).toBe('lWA2pjMjpBs')
})
test.each([['страница о куки', page('<html>consent</html>')], ['ошибка', page('"videoRenderer":{"videoId":"lWA2pjMjpBs"', 500)], ['нет сети', (async () => { throw new TypeError('x') }) as unknown as typeof fetch], ['чужой код', page('"videoRenderer":{"videoId":"\\"&x=1"')]])(
  'показывает поиск, если видео не найти: %s', async (_, get) => expect(await firstVideo('x', get)).toBeNull())
test('слова пользователя не ломают адрес', () => {
  expect(new URL(videoSearchPage('a&b=c#d')).searchParams.get('search_query')).toBe('a&b=c#d')
  expect(new URL(searchPage('кот & пёс?')).searchParams.get('q')).toBe('кот & пёс?')
})
test('громкость ставится от нуля и не выходит за края', () => {
  expect(mediaScript(30)).toMatch(/1\.\.50 .*174.*; 1\.\.15 .*175/)
  expect(mediaScript(0)).not.toContain('175')
  expect(mediaScript(9999)).toContain('1..50 | ForEach-Object { $s.SendKeys([string][char]175)')
})
test('в сценарий калькулятора попадают только его кнопки', () => {
  expect(sumScript(['2', '+', '2', '='])).toContain("'num2Button','plusButton','num2Button','equalButton'")
  expect(() => sumScript(["'; calc; '"])).toThrow()
})
