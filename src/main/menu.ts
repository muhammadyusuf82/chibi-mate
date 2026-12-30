import { Menu, nativeImage, Tray } from 'electron'
import { choiceOf } from '../shared/characters'
import type { Cast } from './cast'
import type { Companion } from './companion'
import type { Preferences } from './store'

export interface MenuDeps { companion: () => Companion; cast: Cast; prefs: Preferences; openSettings: () => void; quit: () => void }

export function buildMenu({ companion, cast, prefs, openSettings, quit }: MenuDeps): Menu {
  const { visible, who } = companion()
  return Menu.buildFromTemplate([
    { label: 'Персонаж', submenu: cast.cards().map(c => ({ label: c.name, type: 'radio' as const, checked: c.who === who, click: () => prefs.set(choiceOf(c.who)) })) },
    { label: 'Настройки и характер', click: openSettings },
    { label: 'Тихий режим', type: 'checkbox', checked: prefs.get().quiet, click: item => prefs.set({ quiet: item.checked }) },
    { label: visible ? 'Скрыть' : 'Показать', click: () => companion().setVisible(!visible) },
    { type: 'separator' },
    { label: 'Выход', click: quit }
  ])
}

/** The way back to a hidden companion. */
export function createTray(iconPath: string, d: MenuDeps): Tray {
  const tray = new Tray(nativeImage.createFromPath(iconPath))
  tray.setToolTip('Mate')
  tray.on('click', () => d.companion().setVisible(true))
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu(d)))
  return tray
}
