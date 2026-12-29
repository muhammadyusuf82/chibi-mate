import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findApp, parseStoreApps, scanStartMenu, scanStoreApps } from '../../src/main/apps'

const apps = ['Google Chrome', 'Visual Studio Code', 'Visual Studio 2026', 'Telegram', 'Uninstall Telegram', 'Калькулятор', 'Удалить Steam']
  .map(name => ({ name, path: name }))

test.each([
  ['chrome', 'Google Chrome'], ['хром', 'Google Chrome'], ['гугл хром', 'Google Chrome'], ['телеграм', 'Telegram'], ['телеграмм', 'Telegram'],
  ['visual studio code', 'Visual Studio Code'], ['vs code', 'Visual Studio Code'], ['visual studio', 'Visual Studio 2026'],
  ['калькулятор', 'Калькулятор'], ['calculator', 'Калькулятор']
])('%s', (q, name) => expect(findApp(q, apps)?.name).toBe(name))

test.each(['uninstall telegram', 'удалить steam', 'steam', '..\\..\\cmd', 'фывапр', '', 'studio 2030'])(
  'не находит: %s', q => expect(findApp(q, apps)).toBeNull())

test('читает ярлыки из вложенных папок и пропускает отсутствующие', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mate-apps-'))
  mkdirSync(join(dir, 'Папка'))
  writeFileSync(join(dir, 'One.lnk'), ''); writeFileSync(join(dir, 'Папка', 'Два.lnk'), ''); writeFileSync(join(dir, 'readme.txt'), '')
  const found = await scanStartMenu([dir, join(dir, 'missing')])
  expect(found.map(a => a.name).sort()).toEqual(['One', 'Два'])
  expect(found.find(a => a.name === 'Два')!.path).toBe(join(dir, 'Папка', 'Два.lnk'))
})

test('список приложений Магазина разбирается, чужие строки отброшены', () => {
  const ok = { name: 'Calculator', path: 'shell:AppsFolder\\Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' }
  const item = { Name: 'Calculator', AppID: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' }
  expect(parseStoreApps(JSON.stringify([item, { Name: 'x', AppID: 'C:\\evil.exe" /c' }, { Name: 5 }]))).toEqual([ok])
  expect(parseStoreApps(JSON.stringify(item)), 'одна запись приходит без массива').toEqual([ok])
  expect(parseStoreApps('')).toEqual([])
  expect(parseStoreApps('oops')).toEqual([])
})
test('калькулятор есть в Windows', async () => {
  expect(findApp('калькулятор', await scanStoreApps())?.path).toMatch(/^shell:AppsFolder\\Microsoft\.WindowsCalculator/)
}, 20_000)
