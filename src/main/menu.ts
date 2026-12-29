import { Menu, nativeImage, Tray } from 'electron'
import type { Companion } from './companion'
import type { Preferences } from './store'

export interface MenuDeps { companion: () => Companion; prefs: Preferences; openSettings: () => void; quit: () => void }

export function buildMenu({ companion, prefs, openSettings, quit }: MenuDeps): Menu {
  const { visible } = companion()
  return Menu.buildFromTemplate([
    { label: 'Настройки', click: openSettings },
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
