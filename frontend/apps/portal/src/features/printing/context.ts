import type { PortalOrder } from '@mondays/api'
import { createContext, useContext } from 'react'

export type PrintJob = { order: PortalOrder; storeName: string }

export const PrintContext = createContext<(job: PrintJob) => void>(() => {})

/** printOrder({ order, storeName }): prints the kitchen ticket. */
export function usePrint() {
  return useContext(PrintContext)
}
