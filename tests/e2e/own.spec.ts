import { expect, test, type Page } from '@playwright/test'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, newProfile, pageNamed } from './launch'

const shot = (p: Page, name: string) => p.screenshot({ path: `test-results/${name}.png` })
/** Three round faces on white paper, drawn by the page itself. */
const drawSheet = async (p: Page) => Buffer.from(await p.evaluate(() => {
  const c = Object.assign(document.createElement('canvas'), { width: 900, height: 320 }), x = c.getContext('2d')!
  x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 320)
  for (const [i, colour] of ['#d9793b', '#3f8f86', '#7a5cc0'].entries()) {
    const cx = 150 + i * 300
    x.fillStyle = '#222'; x.beginPath(); x.arc(cx, 170, 120, 0, 7); x.fill()
    x.fillStyle = colour; x.beginPath(); x.arc(cx, 170, 110, 0, 7); x.fill()
    x.fillStyle = '#222'; for (const d of [-40, 40]) { x.beginPath(); x.arc(cx + d, 150, 14, 0, 7); x.fill() }
  }
  return c.toDataURL('image/png').split(',')[1]!
}), 'base64')

test('свой персонаж: лист режется сам, поселяется на стол, меняется и удаляется', async () => {
  const profile = newProfile()
  const { app, companion } = await launch(profile, { MATE_FIRST_RUN: '1' })
  const page = await pageNamed(app, 'settings')
  const problems: string[] = []
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await page.getByTestId('files').setInputFiles({ name: 'sheet.png', mimeType: 'image/png', buffer: await drawSheet(page) })
  await expect(page.getByRole('button', { name: /Подправить/ })).toHaveCount(3)
  await expect(page.getByText('наугад')).toBeVisible()

  // the sad one is the third picture, not the guessed calm one
  await page.getByText('Грустит', { exact: true }).click()
  await page.getByRole('button', { name: 'Картинка 3', exact: true }).click()
  await shot(page, 'editor')
  await page.getByRole('button', { name: 'Поселить' }).click()
  await expect(page.getByRole('alert')).toContainText('имя')
  await page.getByLabel('Имя персонажа').fill('Барон Мурр')
  await page.getByRole('button', { name: 'Поселить' }).click()

  await expect(page.getByRole('heading', { name: 'Барон Мурр', exact: true })).toBeVisible()
  await expect.poll(() => companion.url()).toMatch(/who=u-[0-9a-f]{8}/)
  const canvas = companion.locator('canvas')
  await expect(canvas).toHaveAttribute('data-picture', '0', { timeout: 15_000 })
  const say = (text: string) => companion.evaluate(t => window.mate.say!(t), text)
  await say('Барон Мурр, как тебя зовут?')
  await expect(companion.getByRole('status')).toContainText('Барон Мурр')
  await say('ты дурак')
  await expect(canvas).toHaveAttribute('data-picture', '2')

  await page.getByRole('button', { name: 'Имя и картинки' }).click()
  await expect(page.getByRole('button', { name: /Подправить/ })).toHaveCount(3)
  await page.getByRole('button', { name: 'Подправить картинку 1' }).click()
  await page.getByAltText('Картинка для правки').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click()
  await page.getByRole('button', { name: 'Убрать картинку 2' }).click()
  await page.getByTestId('files').setInputFiles({ name: 'more.png', mimeType: 'image/png', buffer: await drawSheet(page) })
  await expect(page.getByRole('button', { name: /Подправить/ })).toHaveCount(5) // added to the old ones, which keep their moods
  await page.getByLabel('Имя персонажа').fill('Граф')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Граф', exact: true })).toBeVisible()
  const folder = join(profile, 'characters')
  const [id] = readdirSync(folder)
  expect(JSON.parse(readFileSync(join(folder, id!, 'character.json'), 'utf8'))).toMatchObject({ name: 'Граф', count: 5, slots: { calm: [0], sad: [1] } })
  await expect(canvas).toHaveAttribute('data-ready', '', { timeout: 15_000 })

  await page.getByRole('button', { name: 'Удалить', exact: true }).click()
  await page.getByRole('button', { name: /навсегда/ }).click()
  await expect(page.getByRole('heading', { name: 'Граф', exact: true })).toBeHidden()
  await expect.poll(() => readdirSync(folder)).toEqual([])
  expect(problems).toEqual([])
  await app.close()
})

test('характер: описание, обидчивость и голос сохраняются у каждого свои', async () => {
  const profile = newProfile()
  const { app } = await launch(profile, { MATE_FIRST_RUN: '1' })
  const page = await pageNamed(app, 'settings')
  await page.getByRole('radio', { name: /Мейт/ }).check({ force: true })
  const about = page.getByLabel(/Опиши/)
  await about.fill('Гордый страж, любит чай')
  await page.getByRole('radio', { name: /Анакса|Дань Хэн|Пом-Пом/ }).first().check({ force: true }).catch(() => {}) // the pictures may be missing
  await page.getByRole('radio', { name: /Мейт/ }).check({ force: true })
  await expect(about).toHaveValue('Гордый страж, любит чай') // although the pause was not over
  await page.getByText('Обидчивый', { exact: true }).click()
  await page.getByLabel('Голос персонажа').selectOption('6')
  await expect.poll(() => JSON.parse(readFileSync(join(profile, 'profiles.json'), 'utf8'))['3d-robot']).toEqual({ about: 'Гордый страж, любит чай', temper: 'touchy', voice: 6 })
  await shot(page, 'nature')
  await page.getByRole('button', { name: 'Заботливый' }).click()
  await expect(about).toHaveValue(/Мягкий/)
  await app.close()
})

test('кнопки возле персонажа появляются под мышкой и работают; пока думает, видны точки', async () => {
  const { app, companion } = await launch(newProfile(), { MATE_TEST_AI_PAUSE: '1500' })
  const canvas = companion.locator('canvas')
  await expect(canvas).toHaveAttribute('data-ready', '', { timeout: 15_000 })
  const hud = companion.locator('.hud')
  await expect(hud).toHaveAttribute('data-shown', 'false')
  await companion.mouse.move(160, 290)
  await expect(hud).toHaveAttribute('data-shown', 'true')
  await shot(companion, 'hud')
  const quiet = companion.getByRole('button', { name: 'Включить голос' })
  const at = (await quiet.boundingBox())!
  // longer than the buttons linger; the real cursor is elsewhere and Windows reminds the page of it, so this one keeps moving
  for (let i = 0; i < 12; i++) { await companion.mouse.move(at.x + 14 + i % 2, at.y + 16); await companion.waitForTimeout(90) }
  await expect(canvas).toHaveAttribute('data-over', 'true')
  await quiet.click()
  await expect(companion.getByRole('button', { name: 'Выключить голос' })).toBeAttached()
  await companion.getByRole('button', { name: 'Выключить голос' }).click()
  await companion.mouse.move(20, 200)
  await expect(hud).toHaveAttribute('data-shown', 'false')

  await companion.evaluate(() => window.mate.say!('почему небо голубое'))
  await expect(companion.getByLabel('Думаю')).toBeVisible()
  await shot(companion, 'thinking')
  await expect(companion.getByRole('status')).toContainText('Тестовый')
  await expect(companion.getByLabel('Думаю')).toBeHidden()

  await expect(async () => {
    await companion.mouse.move(160, 290)
    await companion.getByRole('button', { name: 'Настройки' }).click({ timeout: 500 })
  }).toPass()
  await expect((await pageNamed(app, 'settings')).getByRole('tab', { name: 'Персонаж' })).toBeVisible()
  await app.close()
})

test('чужие данные о персонаже не принимаются, лишние файлы не отдаются', async () => {
  const profile = newProfile()
  writeFileSync(join(profile, 'secret.webp'), 'x')
  const { app } = await launch(profile, { MATE_FIRST_RUN: '1' })
  const page = await pageNamed(app, 'settings')
  const refused = await page.evaluate(async () => {
    const w = window.settings as any
    const tries = [w.saveCharacter('../evil', {}), w.saveCharacter(null, { name: 'x', pictures: [], slots: {} }), w.setProfile('evil', {}), w.setProfile('3d', { voice: 99 }), w.removeCharacter('..')]
    return Promise.all(tries.map((t: Promise<unknown>) => t.then(() => false, () => true)))
  })
  expect(refused).toEqual([true, true, true, true, true])
  expect(await page.evaluate(async () => (await fetch('/own/u-00000000/..%2f..%2fsecret.webp')).status)).toBe(404)
  await app.close()
})
