import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Cast } from '../../src/main/cast'
import { SLOTS, whoIs, type Slots } from '../../src/shared/characters'

const webp = (n = 0) => new Uint8Array(Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'), Buffer.from([n])]))
const slots = (o: Partial<Slots> = {}): Slots => ({ ...(Object.fromEntries(SLOTS.map(s => [s, []])) as unknown as Slots), calm: [0], ...o })
const draft = (o = {}) => ({ name: 'Барон', pictures: [webp(1), webp(2)], slots: slots({ sad: [1] }), ...o })
function setup() {
  const root = mkdtempSync(join(tmpdir(), 'mate-cast-'))
  mkdirSync(join(root, 'stickers', 'horns'), { recursive: true })
  const open = () => new Cast(join(root, 'stickers'), root)
  return { root, open, cast: open() }
}

test('новый персонаж остаётся после перезапуска вместе с характером', () => {
  const { cast, open } = setup()
  const id = cast.save(null, draft())
  cast.setProfile(id, { about: 'Любит чай', voice: 6 })
  const again = open()
  expect(again.present()).toEqual(['horns', id])
  expect(again.persona(id)).toEqual({ name: { ru: 'Барон', en: 'Барон' }, about: 'Любит чай', voice: 6, temper: 'normal' })
  expect(again.cards().map(c => [c.name, c.own])).toEqual([['Мейт', false], ['Дань Хэн', false], ['Барон', true], ['Макс', false], ['Мия', false]])
})
test('правка заменяет картинки, но не характер', () => {
  const { cast, root } = setup()
  const id = cast.save(null, draft())
  cast.setProfile(id, { temper: 'touchy' })
  expect(cast.save(id, draft({ name: 'Граф', pictures: [webp(3)], slots: slots() }))).toBe(id)
  expect(cast.persona(id)).toMatchObject({ name: { ru: 'Граф' }, temper: 'touchy' })
  expect(readdirSync(join(root, 'characters'))).toEqual([id])
  expect(readdirSync(join(root, 'characters', id)).sort()).toEqual(['0.webp', 'character.json'])
})
test('удалённый исчезает с диска, на экран выходит другой', () => {
  const { cast, root } = setup()
  const id = cast.save(null, draft())
  cast.setProfile(id, { about: 'x' })
  cast.remove(id)
  expect(existsSync(join(root, 'characters', id))).toBe(false)
  expect(whoIs({ look: '2d', character: id, figure: 'boy' }, cast.present())).toBe('horns')
  expect(whoIs({ look: '2d', character: id, figure: 'boy' }, [])).toBe('3d-boy')
  expect(whoIs({ look: '3d', character: id, figure: 'girl' }, [])).toBe('3d')
  expect(cast.persona(id).about).toBe('')
})
test('характер есть и у встроенных, и у 3D', () => {
  const { cast, open } = setup()
  cast.setProfile('horns', { about: 'Молчун' }); cast.setProfile('3d', { voice: 4 })
  expect(open().persona('horns')).toMatchObject({ about: 'Молчун', voice: 8, name: { ru: 'Дань Хэн' } })
  expect(open().persona('3d').voice).toBe(4)
})
test.each([
  ['без имени', { name: '  ' }], ['имя из знаков', { name: '!!!' }], ['без картинок', { pictures: [] }], ['не webp', { pictures: [new Uint8Array([1, 2, 3])] }],
  ['картинка, которой нет', { slots: slots({ sad: [9] }) }], ['слишком большая', { pictures: [new Uint8Array(Buffer.concat([webp(), Buffer.alloc(2_000_001)]))] }]
])('не принимает: %s', (_, bad) => {
  const { cast, root } = setup()
  expect(() => cast.save(null, draft(bad))).toThrow()
  expect(existsSync(join(root, 'characters'))).toBe(false)
})
test('повреждённый персонаж не мешает остальным, прерванная правка возвращает старое', () => {
  const { cast, open, root } = setup()
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const a = cast.save(null, draft()), b = cast.save(null, draft()), c = cast.save(null, draft())
  writeFileSync(join(root, 'characters', a, 'character.json'), '{oops')
  rmSync(join(root, 'characters', b, '1.webp'))
  renameSync(join(root, 'characters', c), join(root, 'characters', `${c}.old`))
  expect(open().present()).toEqual(['horns', c])
  expect(existsSync(join(root, 'characters', a))).toBe(true)
  quiet.mockRestore()
})
