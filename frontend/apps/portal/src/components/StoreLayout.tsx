/**
 * The frame of a store's pages: header (store, tabs, pause, sound, auto-print,
 * logout) above the orders board or the stock page. The board data and the
 * new-order alarm (ring + flashing screen edge) live here, so they work on
 * every tab.
 */
import { formatTime } from '@mondays/web'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useParams } from 'react-router'

import { playChime, soundUnlocked, unlockSound, useAlarm } from '../features/board/alarm'
import { useDeviceSetting, useNow, useWakeLock } from '../features/board/hooks'
import { useBoard, usePause } from '../features/board/queries'
import { logoutAndRestart } from '../features/session/queries'
import { T } from '../texts'
import { Spinner } from './Spinner'

export function StoreLayout() {
  const { slug = '' } = useParams()
  const board = useBoard(slug)
  const [autoPrint, setAutoPrint] = useDeviceSetting('autoPrint', true)
  const [soundReady, setSoundReady] = useState(soundUnlocked())
  const now = useNow(board.data?.clockOffset)
  useWakeLock()

  const pendingCount = board.data?.orders.filter((order) => order.status === 'pending').length ?? 0
  useAlarm(pendingCount > 0, soundReady)
  useEffect(() => {
    document.title =
      pendingCount > 0 ? `(${pendingCount}) ${T.newOrders} · ${T.appName}` : T.appName
  }, [pendingCount])

  if (board.isPending) return <Spinner />
  if (board.isError || !board.data) {
    return (
      <div role="alert" className="py-16 text-center">
        <p>{T.error}</p>
        <button
          type="button"
          onClick={() => void board.refetch()}
          className="mt-3 font-semibold text-brand-700 underline"
        >
          {T.retry}
        </button>
      </div>
    )
  }
  const store = board.data.store

  const tab = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-2 font-semibold ${isActive ? 'bg-brand-700 text-white' : 'text-stone-700 hover:bg-stone-200'}`

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 px-4 py-2">
          <h1 className="mr-2 text-lg font-bold">{store.name}</h1>
          <nav className="flex gap-1">
            <NavLink to={`/stores/${slug}`} end className={tab}>
              {T.orders}
              {pendingCount > 0 && (
                <span className="ml-2 rounded-full bg-red-600 px-2 text-sm text-white">
                  {pendingCount}
                </span>
              )}
            </NavLink>
            <NavLink to={`/stores/${slug}/stock`} className={tab}>
              {T.stock}
            </NavLink>
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <PauseControl slug={slug} pausedUntil={store.paused_until} now={now} />
            {soundReady ? (
              <span className="flex items-center gap-2 text-sm text-brand-700">
                🔔 {T.soundOn}
                <button
                  type="button"
                  onClick={playChime}
                  className="rounded-full px-3 py-1.5 font-semibold ring-1 ring-brand-500 hover:bg-brand-50"
                >
                  {T.testSound}
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  unlockSound()
                  setSoundReady(true)
                }}
                className="animate-pulse rounded-full bg-amber-400 px-4 py-2 font-semibold"
              >
                🔔 {T.enableSound}
              </button>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoPrint}
                onChange={(e) => setAutoPrint(e.target.checked)}
                className="size-4"
              />
              {T.autoPrint}
            </label>
            <button
              type="button"
              onClick={() => void logoutAndRestart()}
              className="text-sm text-stone-600 underline"
            >
              {T.logout}
            </button>
          </div>
        </div>
      </header>
      <Outlet context={{ autoPrint }} />
      {/* Seen from across the room, even when nobody hears the ring. */}
      {pendingCount > 0 && <div aria-hidden className="alarm-flash" />}
    </div>
  )
}

/** "Pause for 15 / 30 / 60 minutes / until closing", or "paused until 15:30 · Resume". */
function PauseControl(props: { slug: string; pausedUntil: string | null; now: number }) {
  const { slug, pausedUntil, now } = props
  const { pause, resume } = usePause(slug)
  const [open, setOpen] = useState(false)
  const paused = pausedUntil !== null && Date.parse(pausedUntil) > now

  if (paused) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1.5 text-sm font-semibold text-amber-900"
      >
        {T.pausedUntil(formatTime(pausedUntil, 'el'))}
        <button
          type="button"
          onClick={() => resume.mutate()}
          className="rounded-full bg-brand-700 px-3 py-1 text-white"
        >
          {T.resume}
        </button>
      </div>
    )
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full px-3 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-100"
      >
        ⏸ {T.pause}
      </button>
    )
  }
  const choose = (minutes: number | null) => {
    pause.mutate(minutes)
    setOpen(false)
  }
  return (
    <div role="group" aria-label={T.pause} className="flex flex-wrap items-center gap-1 text-sm">
      {[15, 30, 60].map((minutes) => (
        <button
          key={minutes}
          type="button"
          onClick={() => choose(minutes)}
          className="rounded-full bg-amber-100 px-3 py-2 font-semibold"
        >
          {T.pauseFor(minutes)}
        </button>
      ))}
      <button
        type="button"
        onClick={() => choose(null)}
        className="rounded-full bg-amber-100 px-3 py-2 font-semibold"
      >
        {T.pauseUntilClosing}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="px-2 text-stone-600 underline"
      >
        {T.back}
      </button>
    </div>
  )
}
