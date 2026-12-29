import { REPLIES } from '../../src/core/replies'
import { pickSticker, STICKERS } from '../../src/renderer/companion/stickers'
import { CUES, type MoodLevel } from '../../src/shared/types'

const pick = (o: Partial<Parameters<typeof pickSticker>[0]>) => pickSticker({ cue: 'idle', mood: 'neutral', reply: null, variant: 0, ...o })

test.each([
  [{ cue: 'listen' }, 'question'], [{ cue: 'think' }, 'search'], [{ cue: 'talk' }, 'teach'], [{ cue: 'wave' }, 'wave'],
  [{ cue: 'refuse' }, 'pout'], [{ cue: 'hurt' }, 'cry'], [{ cue: 'dance' }, 'sing'], [{ cue: 'held' }, 'shock'], [{ cue: 'sit' }, 'snack'],
  [{ cue: 'happy', variant: 0 }, 'love'], [{ cue: 'happy', variant: 1 }, 'like'],
  [{ mood: 'neutral' }, 'calm'], [{ mood: 'grumpy' }, 'angry'], [{ mood: 'offended', cue: 'sit' }, 'angry'],
  [{ cue: 'talk', reply: 'timer' }, 'done'], [{ cue: 'talk', reply: 'timerDone' }, 'party'], [{ cue: 'talk', reply: 'notHeard' }, 'question'],
  [{ cue: 'talk', reply: 'offline' }, 'tears'], [{ cue: 'happy', reply: 'thanks' }, 'love'], [{ cue: 'idle', reply: 'refuseOffended' }, 'angry']
] as const)('%j → %s', (o, want) => expect(pick(o)).toBe(want))
test('пока держат, слушает или думает, прошлый ответ не важен', () => {
  expect(pick({ cue: 'held', reply: 'timer' })).toBe('shock')
  expect(pick({ cue: 'listen', reply: 'timer' })).toBe('question')
  expect(pick({ cue: 'think', reply: 'timer' })).toBe('search')
})
test('стикер есть для любого сочетания, и каждый из 16 где-то показывается', () => {
  const seen = new Set<string>()
  for (const cue of CUES) for (const mood of ['joyful', 'friendly', 'neutral', 'grumpy', 'offended'] as MoodLevel[])
    for (const reply of [null, ...Object.keys(REPLIES)] as any[]) for (const variant of [0, 1]) seen.add(pick({ cue, mood, reply, variant }))
  expect([...seen].sort()).toEqual([...STICKERS].sort())
  expect(STICKERS).toHaveLength(16)
})
