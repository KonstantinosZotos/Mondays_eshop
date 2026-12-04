import { T } from '../texts'

export function Spinner() {
  return (
    <div role="status" className="flex justify-center py-16">
      <span className="size-8 animate-spin rounded-full border-4 border-stone-300 border-t-brand-600" />
      <span className="sr-only">{T.loading}</span>
    </div>
  )
}
