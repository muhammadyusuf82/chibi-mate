import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, newProfile, pageNamed } from './launch'

test('делает на компьютере только то, что разрешено', async () => {
  const profile = newProfile()
  const { app, companion } = await launch(profile, { MATE_FIRST_RUN: '1' })
  const done: string[] = []
  app.on('console', m => { if (m.text().startsWith('pc:')) done.push(m.text().slice(4)) })
  const settings = await pageNamed(app, 'settings')
  await settings.getByRole('tab', { name: 'Доступ' }).click()
  await expect(settings.getByRole('switch')).toHaveCount(5)
  await expect(settings.getByRole('switch', { name: 'Окна и экран' })).not.toBeChecked()
  await settings.getByRole('switch', { name: 'Программы' }).focus()
  await settings.screenshot({ path: 'test-results/access.png', fullPage: true })

  const say = (text: string) => companion.evaluate(t => window.mate.say!(t), text)
  const bubble = companion.getByRole('status')
  await say('Открой ютуб и включи Rihanna Diamonds')
  await expect.poll(() => done).toContainEqual(expect.stringMatching(/^\["playVideo","rihanna diamonds"\]$/i))
  await say('сколько будет 25 умножить на 4')
  await expect(bubble).toContainText('100')
  expect(done.at(-1)).toBe('["showSum",["2","5","*","4","="]]')
  await say('сделай скриншот')
  await expect(bubble).toContainText('Доступ')

  await settings.getByRole('switch', { name: 'Окна и экран' }).check()
  await settings.getByRole('switch', { name: 'Сайты и видео' }).uncheck()
  await expect.poll(() => JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')).allow).toEqual({ programs: true, sites: false, media: true, internet: true, system: true })
  await say('сделай скриншот')
  await expect.poll(() => done.at(-1)).toBe('["system","screenshot"]')
  const before = done.length
  await say('Открой ютуб и включи Rihanna Diamonds')
  await expect(bubble).toContainText('Доступ')
  expect(done).toHaveLength(before)
  await app.close()
})

test('без ключа на вопрос отвечает браузер', async () => {
  const { app, companion } = await launch(undefined, { MATE_TEST_KEY: '' })
  const done: string[] = []
  app.on('console', m => { if (m.text().startsWith('pc:')) done.push(m.text().slice(4)) })
  await companion.evaluate(() => window.mate.say!('Какая оценка у GTA 6?'))
  await expect.poll(() => done).toEqual([expect.stringContaining('searchWeb')])
  await app.close()
})
