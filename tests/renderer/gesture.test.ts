import { Gesture } from '../../src/renderer/companion/gesture'
import type { GestureEvent } from '../../src/shared/bridge'

const run = (f: (g: Gesture) => void) => { const e: GestureEvent[] = []; f(new Gesture(x => e.push(x))); return e }
test('клик', () => expect(run(g => { g.down(0, 0, 0); g.up(200) })).toEqual(['click']))
test('голос', () => expect(run(g => { g.down(0, 0, 0); g.tick(350); g.up(2000) })).toEqual(['talkStart', 'talkEnd']))
test('перенос', () => expect(run(g => { g.down(0, 0, 0); g.move(6, 0, 100); g.tick(400); g.up(900) })).toEqual(['dragStart', 'dragEnd']))
test('дрожание руки не мешает говорить', () =>
  expect(run(g => { g.down(0, 0, 0); g.move(5, 0, 100); g.tick(350); g.move(40, 0, 900); g.up(1500) })).toEqual(['talkStart', 'talkEnd']))
test('без нажатия ничего не происходит', () => expect(run(g => { g.move(50, 50, 10); g.tick(1000); g.up(1100) })).toEqual([]))
test('два клика подряд', () => expect(run(g => { g.down(0, 0, 0); g.up(100); g.down(0, 0, 200); g.up(300) })).toEqual(['click', 'click']))
