/**
 * What the portal page can ask of the app, as window.mondaysDesktop. Its
 * presence also tells the portal it runs inside the app (so it hides the
 * "download the app" link).
 */
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('mondaysDesktop', {
  /** Prints the page (the ticket) to the default printer; true when it printed. */
  print: (): Promise<boolean> => ipcRenderer.invoke('print'),
})
