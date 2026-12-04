/**
 * printOrder(order) renders the ticket into #print-root (the only thing the
 * print stylesheet shows) and opens the browser's print. With Chrome started
 * with --kiosk-printing, it prints straight to the default printer without a
 * dialog (see the README).
 */
import { type ReactNode, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PrintContext, type PrintJob } from './context'
import { Ticket } from './Ticket'

export function PrintProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<PrintJob | null>(null)

  useEffect(() => {
    if (!job) return
    // Wait for the ticket to be on the page, then print it.
    const frame = requestAnimationFrame(() => window.print())
    const done = () => setJob(null)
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
