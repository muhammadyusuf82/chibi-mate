import type { Button } from '../../shared/bridge'
import { Mute, Sliders, Sound, Swap } from '../icons'

/** Buttons that come up beside the character while the cursor is on it. */
export function Hud({ shown, quiet }: { shown: boolean; quiet: boolean }) {
  const button = (what: Button, label: string, icon: React.ReactNode) => (
    <button type="button" aria-label={label} title={label} tabIndex={-1} onClick={() => window.mate.press(what)}>{icon}</button>
  )
  return (
    <div className="hud" data-shown={shown}>
      {button('settings', 'Настройки и характер', <Sliders />)}
      {button('next', 'Другой персонаж', <Swap />)}
      {button('quiet', quiet ? 'Включить голос' : 'Выключить голос', quiet ? <Mute /> : <Sound />)}
    </div>
  )
}

export type Status = 'listen' | 'think'

/** Shows that it hears or thinks, while there are no words yet. */
export function StatusBubble({ status }: { status: Status }) {
  return (
    <div className="bubble">
      <p className={`status ${status}`} aria-label={status === 'listen' ? 'Слушаю' : 'Думаю'}><i /><i /><i />{status === 'listen' && <><i /><i /></>}</p>
    </div>
  )
}
