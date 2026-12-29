import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KeyVault } from '../../src/main/secrets'

const crypto = (available = true) => ({
  isEncryptionAvailable: () => available,
  encryptString: (s: string) => Buffer.from([...Buffer.from(s)].map(b => b ^ 0x5a)),
  decryptString: (b: Buffer) => {
    const s = Buffer.from([...b].map(x => x ^ 0x5a)).toString()
    if (!s.startsWith('sk-ant-')) throw new Error('cannot decrypt')
    return s
  }
})
const path = () => join(mkdtempSync(join(tmpdir(), 'mate-key-')), 'key.bin')

test('ключ хранится зашифрованным и без лишних пробелов', () => {
  const p = path(), v = new KeyVault(p, crypto())
  expect(v.save(' sk-ant-abcdef123456 \n')).toBe('saved')
  expect(readFileSync(p).includes('abcdef')).toBe(false)
  expect(new KeyVault(p, crypto()).load()).toBe('sk-ant-abcdef123456')
  expect(v.has()).toBe(true)
  v.clear()
  expect([v.has(), v.load(), existsSync(p)]).toEqual([false, null, false])
})
test.each(['hello', '', 'sk-ant-', 'sk-ant-ab cd', 'sk-ant-абв123456'])('не похоже на ключ: "%s"', k =>
  expect(new KeyVault(path(), crypto()).save(k)).toBe('invalid'))
test('без шифрования ничего не пишет', () => {
  const p = path()
  expect(new KeyVault(p, crypto(false)).save('sk-ant-abcdef123456')).toBe('unavailable')
  expect(existsSync(p)).toBe(false)
})
test('чужой или битый файл — ключа нет', () => {
  const p = path()
  writeFileSync(p, 'garbage')
  const v = new KeyVault(p, crypto())
  expect([v.load(), v.has()]).toEqual([null, false])
})
