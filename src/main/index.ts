import { app } from 'electron'
import { join } from 'node:path'
import { registerScheme, serveApp } from './protocol'
import { createCompanionWindow } from './window'

if (!app.isPackaged && process.env.MATE_USER_DATA) app.setPath('userData', process.env.MATE_USER_DATA)

registerScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  void app.whenReady().then(() => {
    serveApp(join(__dirname, '../renderer'), app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'))
    createCompanionWindow()
  })
  app.on('window-all-closed', () => app.quit())
}
