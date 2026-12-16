/**
 * The Windows app (apps/desktop) opens this same portal and adds
 * window.mondaysDesktop (see its preload.ts). In a browser it is undefined.
 */
declare global {
  interface Window {
    mondaysDesktop?: {
      /** Prints the page (the ticket) to the default printer, with no dialog. */
      print(): Promise<boolean>
    }
  }
}

export function desktopApp(): Window['mondaysDesktop'] {
  return window.mondaysDesktop
}

/** Where the portal offers the Windows app (served by Caddy, see deploy/). */
export const DESKTOP_DOWNLOAD_URL = '/downloads/MondaysStore-Setup.exe'
