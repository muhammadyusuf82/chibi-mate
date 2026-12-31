import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_SETTINGS, JsonStore, settingsFileSchema } from '../../src/main/store'

const ALLOW = { programs: true, sites: true, media: true, internet: true, system: false }
const dir = () => mkdtempSync(join(tmpdir(), 'mate-store-'))
const open = (path: string) => new JsonStore(path, settingsFileSchema, DEFAULT_SETTINGS)

test('значения по умолчанию', () =>
  expect(open(join(dir(), 's.json')).read()).toEqual({ model: 'claude-haiku-5-5', quiet: false, dailyTokenLimit: 200_000, micDeviceId: null, look: '3d', character: 'hat', figure: 'robot', metRobot: true, allow: ALLOW }))
test('настройки прошлой версии сохраняются, новое поле получает значение по умолчанию', () => {
  const path = join(dir(), 's.json')
  writeFileSync(path, JSON.stringify({ model: 'gpt-6-luna', quiet: true, dailyTokenLimit: 5, micDeviceId: 'x' }))
  expect(open(path).read()).toEqual({ model: 'gpt-6-luna', quiet: true, dailyTokenLimit: 5, micDeviceId: 'x', look: '3d', character: 'hat', figure: 'robot', metRobot: true, allow: ALLOW })
})
test('новый главный персонаж показывается один раз, потом решает пользователь', () => {
  const path = join(dir(), 's.json')
  const { metRobot: _, ...old } = { ...DEFAULT_SETTINGS, look: '2d' as const, character: 'green' as const, figure: 'girl' as const }
  writeFileSync(path, JSON.stringify(old))
  expect(open(path).read()).toMatchObject({ look: '3d', figure: 'robot', character: 'green' })
  open(path).write({ ...open(path).read(), look: '2d' })
  expect(open(path).read()).toMatchObject({ look: '2d', character: 'green' })
})
test('появилось новое разрешение: остальные остаются, как решил пользователь', () => {
  const path = join(dir(), 's.json')
  writeFileSync(path, JSON.stringify({ ...DEFAULT_SETTINGS, allow: { programs: false, system: true } }))
  expect(open(path).read().allow).toEqual({ ...ALLOW, programs: false, system: true })
})
test('сохраняет и читает заново', () => {
  const path = join(dir(), 'nested', 's.json')
  open(path).write({ ...DEFAULT_SETTINGS, quiet: true, model: 'claude-opus-5-6' })
  expect(open(path).read()).toMatchObject({ quiet: true, model: 'claude-opus-5-6' })
})
test.each(['{oops', '{"model":"gpt"}', ''])('битый файл не теряется и не ломает запуск: %s', text => {
  const d = dir(), path = join(d, 's.json')
  writeFileSync(path, text)
  expect(open(path).read()).toEqual(DEFAULT_SETTINGS)
  expect(readFileSync(path + '.broken', 'utf8')).toBe(text)
  expect(existsSync(path)).toBe(false)
})
test('после записи не остаётся временных файлов', () => {
  const d = dir()
  open(join(d, 's.json')).write(DEFAULT_SETTINGS)
  expect(readdirSync(d)).toEqual(['s.json'])
})

test('файл занят другой программой: приложение не падает, следующая запись проходит', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const path = join(dir(), 's.json')
  mkdirSync(path) // nothing can be renamed over a folder
  expect(() => open(path).write(DEFAULT_SETTINGS)).not.toThrow()
  expect(open(path).read()).toEqual(DEFAULT_SETTINGS)
  expect(log).toHaveBeenCalled()
  log.mockRestore()
})
