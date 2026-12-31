import type { Allow, Permission } from '../../shared/settings'
import { Section } from './Minds'

const DOORS: Record<Permission, { title: string; does: string; say: string }> = {
  programs: { title: 'Программы', does: 'Открывает установленные программы и считает на калькуляторе Windows.', say: 'Открой Телеграм. Сколько будет 25 умножить на 4?' },
  sites: { title: 'Сайты и видео', does: 'Открывает сайты, поиск и видео на YouTube в твоём браузере.', say: 'Открой ютуб и включи Rihanna Diamonds' },
  media: { title: 'Звук и музыка', does: 'Меняет громкость, ставит на паузу, переключает треки.', say: 'Сделай потише. Следующая песня' },
  internet: { title: 'Ответы из интернета', does: 'AI сам ищет ответ и называет источник. Нужен ключ.', say: 'Какая оценка у GTA 6?' },
  system: { title: 'Окна и экран', does: 'Сворачивает все окна, блокирует компьютер, сохраняет снимок экрана в папку «Изображения», Mate.', say: 'Сверни всё. Сделай скриншот' }
}
const ORDER: Permission[] = ['programs', 'sites', 'media', 'internet', 'system']

export function Access({ allow, onChange }: { allow: Allow; onChange: (allow: Allow) => void }) {
  return (
    <Section title="Что мне можно">
      <ul className="doors">
        {ORDER.map(p => (
          <li key={p}>
            <label htmlFor={`allow-${p}`}>{DOORS[p].title}</label>
            <input id={`allow-${p}`} type="checkbox" role="switch" className="switch" checked={allow[p]} aria-describedby={`about-${p}`} onChange={e => onChange({ ...allow, [p]: e.target.checked })} />
            <div id={`about-${p}`} className="hint">
              <p>{DOORS[p].does}</p>
              <p>Скажи: «{DOORS[p].say}»</p>
              {p === 'internet' && <p>Поиск оплачивается отдельно от токенов: у Claude и GPT $10 за 1000 поисков, у Gemini с платным ключом 5000 в месяц бесплатно, дальше $14 за 1000. С бесплатным ключом Gemini поиска нет, он ответит по памяти. Дневной лимит токенов его не считает.</p>}
            </div>
          </li>
        ))}
      </ul>
      <p className="note">Закрывать программы, удалять файлы, печатать, отправлять сообщения и покупать я не умею, даже если попросить.</p>
    </Section>
  )
}
