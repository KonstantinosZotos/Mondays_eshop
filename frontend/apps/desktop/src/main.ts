/**
 * Monday's Κατάστημα: the store portal (portal.mondayscafe.gr) in its own
 * Windows window, without the browser's limits that kept the alarm silent:
 *
 * - Sound plays without a tap first, and timers keep their pace when the window
 *   is minimised or covered, so new orders ring on time.
 * - Tickets print straight to the default printer, with no print window.
 * - The screen doesn't go to sleep, the app starts with Windows, a second
 *   start just brings the window forward, and closing asks first.
 * - No internet: a "trying again" page, and the portal comes back by itself.
 * - It updates itself from the server (latest.yml next to the installer).
 *
 * The portal itself is the live website, so portal changes reach the stores
 * without a new app. MONDAYS_PORTAL_URL points it elsewhere (development).
 */
import { join } from 'node:path'

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  powerSaveBlocker,
  shell,
  type Input,
} from 'electron'
import { autoUpdater } from 'electron-updater'

const PORTAL_URL = process.env.MONDAYS_PORTAL_URL ?? 'https://portal.mondayscafe.gr/'
const PORTAL_ORIGIN = new URL(PORTAL_URL).origin
const RETRY_AFTER_MS = 10_000
const CHECK_UPDATES_EVERY_MS = 6 * 60 * 60 * 1000

// Sound without a tap first: the browser rule that kept the alarm silent.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
// Full speed when hidden: browsers slow down background pages' timers, and the
// alarm rings on a timer.
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')

let window: BrowserWindow | null = null
let quitting = false

if (!app.requestSingleInstanceLock()) {
  app.quit() // already open: the running one comes forward (second-instance)
} else {
  app.on('second-instance', () => {
    if (!window) return
    if (window.isMinimized()) window.restore()
    window.focus()
  })
  app.on('before-quit', () => {
    quitting = true
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(start)
}

function start(): void {
  Menu.setApplicationMenu(null)
  powerSaveBlocker.start('prevent-display-sleep')
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true })
    checkForUpdates()
    setInterval(checkForUpdates, CHECK_UPDATES_EVERY_MS)
  }
  ipcMain.handle('print', (event) => printSilently(event.sender))

  window = new BrowserWindow({
    width: 1280,
    height: 860,
    show: false,
    title: "Monday's · Κατάστημα",
    backgroundColor: '#f5f5f4',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  })
  window.once('ready-to-show', () => {
    window?.maximize()
    window?.show()
  })
  window.on('close', confirmClose)
  guardNavigation(window)
  window.webContents.on('before-input-event', (event, input) => {
    if (shortcut(window!, input)) event.preventDefault()
  })
  window.webContents.on('did-fail-load', (_event, code, _description, url, isMainFrame) => {
    // -3: a navigation replaced by another one, not a real failure.
    if (!isMainFrame || code === -3 || !url.startsWith(PORTAL_ORIGIN)) return
    void window?.loadFile(join(__dirname, 'offline.html'))
    setTimeout(() => void window?.loadURL(PORTAL_URL), RETRY_AFTER_MS)
  })
  void window.loadURL(PORTAL_URL)
}

/** The ticket on the page (#print-root) to the default printer, with no dialog. */
function printSilently(contents: Electron.WebContents): Promise<boolean> {
  return new Promise((resolve) => {
    contents.print({ silent: true, printBackground: true }, (success) => resolve(success))
  })
}

/** Closing stops the alarm, so ask first (Windows shutting down doesn't ask). */
function confirmClose(event: Electron.Event): void {
  if (quitting || !window) return
  const choice = dialog.showMessageBoxSync(window, {
    type: 'warning',
    buttons: ['Να μείνει ανοιχτή', 'Κλείσιμο'],
    defaultId: 0,
    cancelId: 0,
    title: "Monday's · Κατάστημα",
    message: 'Κλείσιμο της εφαρμογής;',
    detail: 'Όσο είναι κλειστή, οι νέες παραγγελίες δεν θα ακούγονται ούτε θα τυπώνονται.',
  })
  if (choice === 0) event.preventDefault()
}

/** Only the portal opens inside the app; any other link opens in the browser. */
function guardNavigation(target: BrowserWindow): void {
  target.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin === PORTAL_ORIGIN) return
    event.preventDefault()
    void shell.openExternal(url)
  })
  target.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
}

/** F5 / Ctrl+R reload; Ctrl + / - / 0 make the text bigger, smaller, normal. */
function shortcut(target: BrowserWindow, input: Input): boolean {
  if (input.type !== 'keyDown') return false
  const contents = target.webContents
  if (input.key === 'F5' || (input.control && input.key.toLowerCase() === 'r')) {
    contents.reload()
    return true
  }
  if (!input.control) return false
  if (input.key === '+' || input.key === '=') {
    contents.setZoomLevel(contents.getZoomLevel() + 0.5)
    return true
  }
  if (input.key === '-') {
    contents.setZoomLevel(contents.getZoomLevel() - 0.5)
    return true
  }
  if (input.key === '0') {
    contents.setZoomLevel(0)
    return true
  }
  return false
}

/**
 * A new version downloads in the background and installs the next time the
 * app starts, so it never interrupts an order.
 */
function checkForUpdates(): void {
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.checkForUpdates().catch(() => {}) // offline: try again later
}
