/**
 * printOrder(order) renders the ticket into #print-root (the only thing the
 * print stylesheet shows) and prints the page. In the Windows app it goes
 * straight to the default printer; in a browser it opens the browser's print,
 * which Chrome started with --kiosk-printing also sends straight to the
 * default printer (see the README).
 */
import { type ReactNode, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { desktopApp } from '../../lib/desktop'
import { PrintContext, type PrintJob } from './context'
import { Ticket } from './Ticket'

export function PrintProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<PrintJob | null>(null)

  useEffect(() => {
    if (!job) return
    const done = () => setJob(null)
    // Wait for the ticket to be on the page, then print it.
    const frame = requestAnimationFrame(() => {
      const app = desktopApp()
      if (app) void app.print().finally(done)
      else window.print()
    })
    window.addEventListener('afterprint', done)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('afterprint', done)
    }
  }, [job])

  const root = document.getElementById('print-root')
  return (
    <PrintContext.Provider value={setJob}>
      {children}
      {job && root && createPortal(<Ticket order={job.order} storeName={job.storeName} />, root)}
    </PrintContext.Provider>
  )
}
