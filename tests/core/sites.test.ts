import { siteOf } from '../../src/core/sites'

test.each([['ютуб', 'youtube.com'], ['YouTube', 'youtube.com'], ['wikipedia.org', 'wikipedia.org'], ['wikipedia.org/w/index.php?action=x', 'wikipedia.org']])('%s → %s', (said, host) =>
  expect(siteOf(said)?.replace(/^www\./, '')).toBe(host))
test.each(['телеграмма бабушке', 'javascript:alert(1)', 'file:///c:/', 'user@evil.com', 'evil.exe', '..', ''])('не сайт: %s', said =>
  expect(siteOf(said)).toBeNull())
