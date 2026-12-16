/**
 * The frame of a store's pages: header (store, tabs, pause, closing delivery
 * or pickup, automatic acceptance, sound, auto-print, and a ☰ menu at the top
 * right with logout) above the
 * orders board or the stock page. The board data, the new-order alarm (ring +
 * flashing screen edge) and the ring + print of automatically accepted
 * orders live here, so they work on every tab.
 */
import { formatTime } from '@mondays/web'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useParams } from 'react-router'

import { playChime, unlockSound, useAlarm, useSoundReady } from '../features/board/alarm'
import {
  useAutoAcceptedArrivals,
  useDeviceSetting,
  useNow,
  useWakeLock,
} from '../features/board/hooks'
import {
  type FulfilmentKind,
  useAutoAccept,
  useBoard,
  useFulfilment,
  usePause,
} from '../features/board/queries'
import { usePrint } from '../features/printing/context'
import { logoutAndRestart } from '../features/session/queries'
import { DESKTOP_DOWNLOAD_URL, desktopApp } from '../lib/desktop'
import { T } from '../texts'
import { Spinner } from './Spinner'

export function StoreLayout() {
  const { slug = '' } = useParams()
  const board = useBoard(slug)
  const [autoPrint, setAutoPrint] = useDeviceSetting('autoPrint', true)
  const soundReady = useSoundReady()
  const now = useNow(board.data?.clockOffset)
  const print = usePrint()
  useWakeLock()
  useAutoAcceptedArrivals(board.data?.orders, (order) => {
    if (soundReady) playChime()
    if (autoPrint && board.data) print({ order, storeName: board.data.store.name })
  })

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
      <header className="sticky top-0 z-10 flex items-start gap-3 border-b border-stone-200 bg-white px-4 py-2">
        <div className="flex flex-1 flex-wrap items-center gap-3">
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
            <FulfilmentControl slug={slug} kind="delivery" open={store.offers_delivery} />
            <FulfilmentControl slug={slug} kind="pickup" open={store.offers_pickup} />
            <AutoAcceptControl
              slug={slug}
              enabled={store.auto_accept}
              pickupMinutes={store.default_pickup_minutes}
              deliveryMinutes={store.default_delivery_minutes}
            />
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
                onClick={unlockSound}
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
          </div>
        </div>
        <HeaderMenu />
      </header>
      <Outlet context={{ autoPrint }} />
      {/* Seen from across the room, even when nobody hears the ring. */}
      {pendingCount > 0 && <div aria-hidden className="alarm-flash" />}
    </div>
  )
}

/**
 * ☰ at the top right: less often used things, out of the way of the buttons:
 * the Windows app's download (only in a browser) and logout.
 */
function HeaderMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={T.menu}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-10 place-items-center rounded-full text-2xl text-stone-700 hover:bg-stone-100"
      >
        ☰
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-1 w-72 rounded-xl bg-white py-1 shadow-lg ring-1 ring-stone-200"
        >
          {!desktopApp() && (
            <a
              role="menuitem"
              href={DESKTOP_DOWNLOAD_URL}
              download
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-4 py-3 hover:bg-stone-100"
            >
              <DownloadIcon />
              {T.downloadDesktop}
            </a>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => void logoutAndRestart()}
            className="block w-full px-4 py-3 text-left hover:bg-stone-100"
          >
            {T.logout}
          </button>
        </div>
      )}
    </div>
  )
}

/** An arrow into a tray: "download". */
function DownloadIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5 shrink-0 text-brand-700"
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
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

/**
 * "Παράδοση: ανοιχτή" -> asks first -> "Παράδοση κλειστή · Άνοιγμα". No time
 * limit, unlike a pause, so the closed state is red and hard to miss.
 */
function FulfilmentControl(props: { slug: string; kind: FulfilmentKind; open: boolean }) {
  const { slug, kind, open } = props
  const fulfilment = useFulfilment(slug)
  const [asking, setAsking] = useState(false)
  const set = (value: boolean) => {
    fulfilment.mutate({ kind, open: value })
    setAsking(false)
  }

  if (!open) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-full bg-red-100 px-3 py-1.5 text-sm font-semibold text-red-800"
      >
        ⛔ {T.fulfilmentClosed[kind]}
        <button
          type="button"
          onClick={() => set(true)}
          disabled={fulfilment.isPending}
          className="rounded-full bg-brand-700 px-3 py-1 text-white disabled:opacity-60"
        >
          {T.reopen}
        </button>
      </div>
    )
  }
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="rounded-full px-3 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-100"
      >
        {T.fulfilmentOpen[kind]}
      </button>
    )
  }
  return (
    <div
      role="group"
      aria-label={T.closeQuestion[kind]}
      className="flex items-center gap-2 text-sm"
    >
      <span className="font-semibold">{T.closeQuestion[kind]}</span>
      <button
        type="button"
        onClick={() => set(false)}
        className="rounded-full bg-red-700 px-3 py-2 font-semibold text-white"
      >
        {T.confirmClose}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className="px-2 text-stone-600 underline"
      >
        {T.back}
      </button>
    </div>
  )
}

/**
 * "Αυτόματη αποδοχή: όχι" -> asks first -> on. While on, every new order is
 * accepted at once with the default time (and rings and prints on arrival).
 */
function AutoAcceptControl(props: {
  slug: string
  enabled: boolean
  pickupMinutes: number
  deliveryMinutes: number
}) {
  const { slug, enabled } = props
  const autoAccept = useAutoAccept(slug)
  const [asking, setAsking] = useState(false)
  const set = (value: boolean) => {
    autoAccept.mutate(value)
    setAsking(false)
  }

  if (enabled) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-full bg-brand-100 px-3 py-1.5 text-sm font-semibold text-brand-800"
      >
        {T.autoAcceptOn(props.pickupMinutes, props.deliveryMinutes)}
        <button
          type="button"
          onClick={() => set(false)}
          disabled={autoAccept.isPending}
          className="rounded-full bg-white px-3 py-1 ring-1 ring-brand-500 disabled:opacity-60"
        >
          {T.stopAutoAccept}
        </button>
      </div>
    )
  }
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="rounded-full px-3 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-100"
      >
        {T.autoAcceptOff}
      </button>
    )
  }
  return (
    <div role="group" aria-label={T.autoAcceptQuestion} className="flex items-center gap-2 text-sm">
      <span className="font-semibold">{T.autoAcceptQuestion}</span>
      <button
        type="button"
        onClick={() => set(true)}
        className="rounded-full bg-brand-700 px-3 py-2 font-semibold text-white"
      >
        {T.confirmAutoAccept}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className="px-2 text-stone-600 underline"
      >
        {T.back}
      </button>
    </div>
  )
}
