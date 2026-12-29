import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KEY_SHAPES, KeyVault } from '../../src/main/secrets'

const crypto = (available = true) => ({
  isEncryptionAvailable: () => available,
  encryptString: (s: string) => Buffer.from([...Buffer.from(s)].map(b => b ^ 0x5a)),
  decryptString: (b: Buffer) => {
    const s = Buffer.from([...b].map(x => x ^ 0x5a)).toString()
    if (!s.startsWith('sk-')) throw new Error('cannot decrypt')
    return s
  }
})
const path = () => join(mkdtempSync(join(tmpdir(), 'mate-key-')), 'key.bin')

test('ключ хранится зашифрованным и без лишних пробелов', () => {
  const p = path(), v = new KeyVault(p, crypto(), KEY_SHAPES.claude)
  expect(v.save(' sk-ant-abcdef123456 \n')).toBe('saved')
  expect(readFileSync(p).includes('abcdef')).toBe(false)
  expect(new KeyVault(p, crypto(), KEY_SHAPES.claude).load()).toBe('sk-ant-abcdef123456')
  expect(v.has()).toBe(true)
  v.clear()
  expect([v.has(), v.load(), existsSync(p)]).toEqual([false, null, false])
})
test.each(['hello', '', 'sk-ant-', 'sk-ant-ab cd', 'sk-ant-абв123456'])('не похоже на ключ: "%s"', k =>
  expect(new KeyVault(path(), crypto(), KEY_SHAPES.claude).save(k)).toBe('invalid'))
test('без шифрования ничего не пишет', () => {
  const p = path()
  expect(new KeyVault(p, crypto(false), KEY_SHAPES.claude).save('sk-ant-abcdef123456')).toBe('unavailable')
  expect(existsSync(p)).toBe(false)
})
test('чужой или битый файл — ключа нет', () => {
  const p = path()
  writeFileSync(p, 'garbage')
  const v = new KeyVault(p, crypto(), KEY_SHAPES.claude)
  expect([v.load(), v.has()]).toEqual([null, false])
})

test.each([
  ['claude', 'sk-ant-api03-abcdef123456', true], ['claude', 'sk-proj-abcdef1234567890abcdef', false],
  ['openai', 'sk-proj-abcdef_1234567890-abcdef', true], ['openai', 'sk-abcdef1234567890abcdef', true], ['openai', 'sk-ant-api03-abcdef1234567890', false],
  ['gemini', 'AIzaSyA-abcdef_1234567890abcdef123456', true], ['gemini', 'AQ.Ab8RN6abcdef-1234567890_abcdef', true],
  ['gemini', 'sk-proj-abcdef1234567890abcdef123456', false], ['gemini', 'hello', false], ['gemini', 'AIza with spaces 1234567890 abcdef', false]
] as const)('ключ %s "%s" подходит: %s', (provider, key, ok) => expect(KEY_SHAPES[provider].test(key)).toBe(ok))
