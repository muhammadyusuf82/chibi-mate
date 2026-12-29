import { readdir } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { tokenize } from '../core/text'

export interface AppEntry { name: string; path: string }

/** Spoken names → words used in shortcut names. */
const SPOKEN: Record<string, string[]> = {
  хром: ['chrome'], гугл: ['google'], телеграм: ['telegram'], телеграмм: ['telegram'], телега: ['telegram'],
  калькулятор: ['calculator'], calculator: ['калькулятор'], блокнот: ['notepad'], notepad: ['блокнот'],
  проводник: ['explorer'], explorer: ['проводник'], ворд: ['word'], эксель: ['excel'], стим: ['steam'], дискорд: ['discord'],
  вс: ['visual', 'studio'], vs: ['visual', 'studio'], код: ['code'], спотифай: ['spotify'], фотошоп: ['photoshop'],
  файрфокс: ['firefox'], эдж: ['edge'], блендер: ['blender'], фигма: ['figma'], ютуб: ['youtube'], пейнт: ['paint']
}
const REMOVERS = ['uninstall', 'удалить', 'удаление', 'деинсталлировать']

export async function scanStartMenu(dirs: string[]): Promise<AppEntry[]> {
  const lists = await Promise.all(dirs.map(async dir => {
    const files = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])
    return files
      .filter(f => f.isFile() && extname(f.name).toLowerCase() === '.lnk')
      .map(f => ({ name: basename(f.name, extname(f.name)), path: join(f.parentPath, f.name) }))
  }))
  return lists.flat()
}

/** Finds an installed program by its spoken name. Only entries of `apps` can ever be returned. */
export function findApp(q: string, apps: AppEntry[]): AppEntry | null {
  const asked = tokenize(q)
  if (asked.length === 0 || asked.some(w => REMOVERS.includes(w))) return null
  const translated = asked.flatMap(w => SPOKEN[w] ?? [w])

  const candidates = apps
    .map(app => ({ app, words: tokenize(app.name) }))
    .filter(({ words }) => !words.some(w => REMOVERS.includes(w)))
  for (const query of [asked, translated]) {
    const exact = candidates.find(c => c.words.join(' ') === query.join(' '))
    if (exact) return exact.app
  }
  for (const query of [asked, translated]) {
    const hits = candidates.filter(c => query.every(w => c.words.includes(w)))
    // "visual studio" is Visual Studio 2026 rather than Visual Studio Code: a version number is not a different program
    const extra = (words: string[]) => words.filter(w => !query.includes(w) && !/^\d+$/.test(w)).length
    const best = hits.sort((a, b) => extra(a.words) - extra(b.words) || a.words.length - b.words.length)[0]
    if (best) return best.app
  }
  return null
}
