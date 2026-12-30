import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { APP_ORIGIN } from './protocol'

export const TEST_MODE = !app.isPackaged && process.env.MATE_TEST === '1'
export const COMPANION_SIZE = { width: 320, height: 360 }

/** No page of ours ever navigates or opens windows; links go through the main process. */
export function lockNavigation(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.webContents.on('will-attach-webview', e => e.preventDefault())
}

export function createCompanionWindow(page: string): BrowserWindow {
  const win = new BrowserWindow({
    ...COMPANION_SIZE,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    thickFrame: false,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: join(__dirname, '../preload/companion.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required', // timers speak up without a click
      additionalArguments: TEST_MODE ? ['--mate-test'] : []
    }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  lockNavigation(win)
  setClickThrough(win, true)
  win.once('ready-to-show', () => win.showInactive())
  showLook(win, page)
  return win
}

/** `page` says what to draw: "3d&who=<figure>", or "2d&who=<character>". */
export const showLook = (win: BrowserWindow, page: string): void => void win.loadURL(`${APP_ORIGIN}/companion/index.html?look=${page}`)

/** While on, clicks land in whatever is underneath; the page still sees the cursor move. */
export function setClickThrough(win: BrowserWindow, on: boolean): void {
  if (win.isDestroyed()) return
  if (on) win.setIgnoreMouseEvents(true, { forward: true })
  else win.setIgnoreMouseEvents(false)
}
