import { expect, test } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, newProfile, pageNamed } from './launch'

const KEY = 'sk-ant-api03-test_key-1234567890'

/** A profile that has never been started. */
async function firstRun(tab: string | null = 'Ум') {
  const profile = newProfile()
  const started = await launch(profile, { MATE_FIRST_RUN: '1' })
  const settings = await pageNamed(started.app, 'settings')
  if (tab) await settings.getByRole('tab', { name: tab }).click()
  return { ...started, profile, settings }
}

test('первый запуск: настройки открываются сами, но только один раз', async () => {
  const { app, profile, settings } = await firstRun(null)
  await expect(settings.getByRole('heading', { level: 1 })).toHaveText(/Пом-Пом|Мейт/)
  await settings.getByRole('tab', { name: 'Ум' }).click()
  await expect(settings.getByText('Без ключа')).toContainText('таймер')
  await app.close()

  const again = await launch(profile)
  await again.companion.waitForTimeout(1000)
  expect(again.app.windows()).toHaveLength(1)
  await again.app.close()
})

test('ключ: проверка формата, шифрование, обратно не отдаётся', async () => {
  const { app, profile, settings } = await firstRun()
  const field = settings.getByLabel('API-ключ Claude')
  await field.fill('hello')
  await settings.getByRole('button', { name: 'Сохранить' }).click()
  await expect(settings.getByRole('alert')).toContainText('sk-ant-')

  await field.fill(KEY)
  await settings.getByRole('button', { name: 'Сохранить' }).click()
  await expect(settings.getByText('Ключ сохранён')).toBeVisible()
  expect(await settings.content()).not.toContain(KEY)
  expect(JSON.stringify(await settings.evaluate(() => window.settings.get()))).not.toContain('sk-ant')
  const file = join(profile, 'claude.key')
  expect(readFileSync(file).includes('sk-ant')).toBe(false)

  await settings.getByRole('button', { name: 'Удалить ключ' }).click()
  await expect(field).toBeVisible()
  expect(existsSync(file)).toBe(false)
  await app.close()
})

test('модель, лимит и тихий режим сохраняются, цены подписаны', async () => {
  const { app, profile, settings } = await firstRun()
  await expect(settings.getByRole('radio', { name: /Haiku 5\.5/ })).toBeChecked()
  for (const price of ['$0,10', '$0,50', '$2', '$10', '$4', '$20']) await expect(settings.getByRole('group', { name: 'Модель Claude' })).toContainText(price)
  await expect(settings.getByText('30 дней')).toBeVisible()

  await settings.getByRole('radio', { name: /Opus 5\.6/ }).check()
  await settings.getByLabel(/Дневной лимит/).fill('50000')
  await settings.getByLabel(/Дневной лимит/).blur()
  await settings.getByRole('tab', { name: 'Звук' }).click()
  await settings.getByLabel('Тихий режим').check()
  await expect.poll(() => JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')))
    .toMatchObject({ model: 'claude-opus-5-6', dailyTokenLimit: 50_000, quiet: true })
  await app.close()
})

test('ключ GPT: своё поле, свой файл, и первый ключ сразу включает GPT', async () => {
  const { app, profile, settings } = await firstRun()
  await settings.getByText('GPT', { exact: true }).click()
  const field = settings.getByLabel('API-ключ GPT')
  await field.fill(KEY) // a Claude key in the wrong field
  await settings.getByRole('button', { name: 'Сохранить' }).click()
  await expect(settings.getByRole('alert')).toContainText('sk-proj-')

  await field.fill('sk-proj-test_1234567890abcdef')
  await settings.getByRole('button', { name: 'Сохранить' }).click()
  await expect(settings.getByText('Ключ сохранён')).toBeVisible()
  await expect(settings.getByRole('radio', { name: /GPT-6 Luna/ })).toBeChecked()
  expect(await settings.evaluate(() => window.settings.get())).toMatchObject({ model: 'gpt-6-luna', keys: { claude: false, openai: true, gemini: false } })
  expect(readFileSync(join(profile, 'openai.key')).includes('sk-proj')).toBe(false)
  expect(existsSync(join(profile, 'claude.key'))).toBe(false)
  await app.close()
})

test('ключ Gemini не сбивает уже работающий Claude', async () => {
  const { app, profile, settings } = await firstRun()
  await settings.getByLabel('API-ключ Claude').fill(KEY)
  await settings.getByRole('button', { name: 'Сохранить' }).click()
  await expect(settings.getByText('Ключ сохранён')).toBeVisible()
  await settings.getByText('Gemini', { exact: true }).click()
  await expect(settings.getByText('бесплатный ключ')).toBeVisible()
  await settings.getByLabel('API-ключ Gemini').fill('AQ.test-1234567890abcdef')
  await settings.getByRole('button', { name: 'Сохранить' }).click()
  await expect.poll(() => existsSync(join(profile, 'gemini.key'))).toBe(true)
  expect(await settings.evaluate(() => window.settings.get())).toMatchObject({ model: 'claude-haiku-5-5', keys: { claude: true, openai: false, gemini: true } })
  await settings.getByRole('radio', { name: /Helium/ }).check()
  await expect.poll(() => JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')).model).toBe('gemini-helium')
  await app.close()
})

test('переход на Gemini голосом открывает его в настройках', async () => {
  const { app, companion, settings } = await firstRun()
  await expect(companion.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
  await companion.evaluate(() => window.mate.say!('Переключись на Джимини.'))
  await expect(settings.getByRole('radio', { name: /Flash-Lite/ })).toBeChecked()
  await expect(companion.getByRole('status')).toContainText(/ключ/)
  await app.close()
})

test('смена модели голосом видна в открытых настройках', async () => {
  const { app, companion, settings } = await firstRun()
  await expect(companion.locator('canvas[data-ready]')).toBeAttached({ timeout: 15_000 })
  await companion.evaluate(() => window.mate.say!('переключись на сонет'))
  await expect(settings.getByRole('radio', { name: /Sonnet 5\.6/ })).toBeChecked()
  await app.close()
})

test('окно настроек не принимает чужие значения и адреса', async () => {
  const { app, settings } = await firstRun()
  const refused = await settings.evaluate(async () => {
    const bad = [{ model: 'gpt' }, { dailyTokenLimit: -1 }, { evil: true }]
    return Promise.all(bad.map(b => window.settings.set(b as any).then(() => false, () => true)))
  })
  expect(refused).toEqual([true, true, true])
  expect(await settings.evaluate(() => window.settings.saveKey('evil' as any, 'sk-ant-123456789').then(() => false, () => true))).toBe(true)
  expect(await settings.evaluate(() => 'mate' in window)).toBe(false)
  await app.close()
})
