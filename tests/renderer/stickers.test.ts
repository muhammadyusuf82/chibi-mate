import { existsSync } from 'node:fs'
import { REPLIES } from '../../src/core/replies'
import { FEELINGS, pickSticker, SHEETS } from '../../src/renderer/companion/stickers'
import { CHARACTERS } from '../../src/shared/settings'
import { CUES, type MoodLevel } from '../../src/shared/types'

const pick = (o: Partial<Parameters<typeof pickSticker>[0]>) => pickSticker({ cue: 'idle', mood: 'neutral', reply: null, variant: 0, ...o })

test.each([
  [{ cue: 'listen' }, 'question'], [{ cue: 'think' }, 'search'], [{ cue: 'talk' }, 'teach'], [{ cue: 'wave' }, 'wave'],
  [{ cue: 'refuse' }, 'pout'], [{ cue: 'hurt' }, 'cry'], [{ cue: 'dance' }, 'sing'], [{ cue: 'held' }, 'shock'], [{ cue: 'sit' }, 'snack'],
  [{ cue: 'happy', variant: 0 }, 'love'], [{ cue: 'happy', variant: 1 }, 'like'],
  [{ cue: 'sleep' }, 'sleep'], [{ cue: 'sleep', reply: 'timerDone' }, 'party'],
  [{ mood: 'neutral' }, 'calm'], [{ mood: 'grumpy' }, 'angry'], [{ mood: 'offended', cue: 'sit' }, 'angry'],
  [{ cue: 'talk', reply: 'timer' }, 'done'], [{ cue: 'talk', reply: 'timerDone' }, 'party'], [{ cue: 'talk', reply: 'notHeard' }, 'question'],
  [{ cue: 'talk', reply: 'offline' }, 'tears'], [{ cue: 'happy', reply: 'thanks' }, 'love'], [{ cue: 'idle', reply: 'refuseOffended' }, 'angry']
] as const)('%j → %s', (o, want) => expect(pick(o)).toBe(want))
test('пока держат, слушает или думает, прошлый ответ не важен', () => {
  expect(pick({ cue: 'held', reply: 'timer' })).toBe('shock')
  expect(pick({ cue: 'listen', reply: 'timer' })).toBe('question')
  expect(pick({ cue: 'think', reply: 'timer' })).toBe('search')
})
test('любое сочетание даёт известное состояние, и каждое из них достижимо', () => {
  const seen = new Set<string>()
  for (const cue of CUES) for (const mood of ['joyful', 'friendly', 'neutral', 'grumpy', 'offended'] as MoodLevel[])
    for (const reply of [null, ...Object.keys(REPLIES)] as any[]) for (const variant of [0, 1]) seen.add(pick({ cue, mood, reply, variant }))
  expect([...seen].sort()).toEqual([...FEELINGS].sort())
})

test.each(CHARACTERS)('%s: у каждого состояния есть картинка из своего набора, и лишних нет', c => {
  const used = new Set(FEELINGS.map(f => SHEETS[c].picture[f]))
  expect([...used].sort()).toEqual([...SHEETS[c].files].sort())
})
test('первый персонаж показывает все 16 стикеров, спит на картинке со слезами', () => {
  expect(SHEETS.hat.files).toHaveLength(16)
  expect(SHEETS.hat.picture.sleep).toBe('cry')
})
test.each([
  ['calm', 'guard'], ['angry', 'guard'], ['question', 'question'], ['search', 'dots'], ['shock', 'dots'], ['cry', 'dots'], ['pout', 'dots'],
  ['wave', 'victory'], ['love', 'victory'], ['teach', 'victory'], ['done', 'victory'], ['snack', 'doze'], ['sleep', 'doze']
] as const)('с рожками: %s → %s', (feeling, file) => expect(SHEETS.horns.picture[feeling]).toBe(file))
test.each([
  ['calm', 'guard'], ['angry', 'guard'], ['shock', 'alert'], ['cry', 'alert'], ['pout', 'alert'], ['tears', 'alert'], ['question', 'hood'],
  ['wave', 'flame'], ['love', 'flame'], ['sing', 'flame'], ['search', 'flask'], ['teach', 'flask'], ['snack', 'cosy'], ['sleep', 'cosy']
] as const)('с зелёными волосами: %s → %s', (feeling, file) => expect(SHEETS.green.picture[feeling]).toBe(file))
test.each(CHARACTERS)('%s: картинки лежат на месте (если они вообще есть)', c => {
  if (!existsSync(`resources/stickers/${c}`)) return
  expect(SHEETS[c].files.filter(f => !existsSync(`resources/stickers/${c}/${f}.webp`))).toEqual([])
})
