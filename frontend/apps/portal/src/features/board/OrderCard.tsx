/**
 * One order on the board, with exactly the actions its status allows (the
 * server sends them in `actions`). Large touch targets for a tablet.
 */
import type { PortalAction, PortalOrder } from '@mondays/api'
import { formatPrice, formatTime, toCents } from '@mondays/web'
import { useState } from 'react'

import { T } from '../../texts'

const QUICK_MINUTES = [10, 15, 20, 30, 45]
const money = (price: string) => formatPrice(toCents(price), 'EUR', 'el')

interface Props {
  order: PortalOrder
  now: number // server-corrected current time (ms)
  defaultMinutes: number
  busy: boolean
  onAction: (action: PortalAction, extra?: { minutes?: number; reason?: string }) => void
  onPrint: () => void
}

export function OrderCard({ order, now, defaultMinutes, busy, onAction, onPrint }: Props) {
  const [mode, setMode] = useState<'normal' | 'reject' | 'cancel' | 'estimate'>('normal')
  const can = (action: PortalAction) => order.actions.includes(action)
  const isDelivery = order.fulfilment === 'delivery'
  const pending = order.status === 'pending'

  return (
    <article
      aria-label={`#${order.number}`}
      className={`rounded-2xl bg-white p-4 shadow-sm ring-2 ${pending ? 'ring-red-500' : 'ring-transparent'}`}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-2xl font-bold">#{order.number}</h3>
        <span
          className={`rounded-full px-3 py-1 text-sm font-bold ${isDelivery ? 'bg-cocoa-500 text-white' : 'bg-brand-100 text-brand-800'}`}
        >
          {isDelivery ? T.delivery : T.pickup}
        </span>
        <span className="text-sm text-stone-600">{formatTime(order.placed_at, 'el')}</span>
      </header>

      {pending && <Countdown acceptBy={order.accept_by} now={now} />}
      {order.estimated_at && ['accepted', 'ready', 'out_for_delivery'].includes(order.status) && (
        <p className="mt-1 text-lg font-bold text-brand-800">
          {isDelivery
            ? T.arrivesAt(formatTime(order.estimated_at, 'el'))
            : T.readyAt(formatTime(order.estimated_at, 'el'))}
        </p>
      )}

      {order.auto_accepted && order.status === 'accepted' && (
        <p className="text-sm font-semibold text-brand-700">⚡ {T.acceptedAutomatically}</p>
      )}
      {order.pos && (
        <PosStatus pos={order.pos} canRetry={can('pos_retry')} busy={busy} onAction={onAction} />
      )}

      <ul className="mt-3 space-y-1">
        {order.items.map((item, index) => (
          <li key={index}>
            <span className="font-semibold">
              {item.quantity} × {item.product_name}
            </span>
            {item.modifiers.length > 0 && (
              <span className="block pl-4 text-sm text-stone-600">
                {item.modifiers
                  .map((m) =>
                    m.children.length
                      ? `${m.modifier_name} (${m.children.map((c) => c.modifier_name).join(', ')})`
                      : m.modifier_name,
                  )
                  .join(', ')}
              </span>
            )}
            {item.notes && (
              <span className="mt-0.5 ml-4 block rounded bg-amber-100 px-2 py-0.5 text-sm font-semibold wrap-anywhere text-amber-900">
                {T.notes}: {item.notes}
              </span>
            )}
          </li>
        ))}
      </ul>
      {order.customer_notes && (
        <p className="mt-2 rounded-lg bg-amber-100 p-2 font-semibold text-amber-900">
          {T.notes}: {order.customer_notes}
        </p>
      )}

      <div className="mt-3 space-y-0.5 border-t border-stone-100 pt-2 text-sm">
        <p>
          <span className="font-semibold">{order.customer_name}</span> ·{' '}
          <a href={`tel:${order.customer_phone}`} className="text-brand-700 underline">
            {order.customer_phone}
          </a>
        </p>
        {isDelivery && (
          <p>
            {order.delivery_street} {order.delivery_street_number}, {order.delivery_city} ·{' '}
            {T.floor(order.delivery_floor)} · {order.delivery_doorbell_name}
            {order.delivery_notes && (
              <span className="block text-stone-600">
                {T.courierNotes}: {order.delivery_notes}
              </span>
            )}
          </p>
        )}
        <p>
          {T.payment[order.payment_method]} ·{' '}
          <span className="font-semibold">{money(order.total)}</span>
          {order.discounts.map((discount) => (
            <span
              key={`${discount.source}-${discount.description}`}
              className="block text-brand-700"
            >
              {discount.source === 'coupon'
                ? T.coupon(discount.code)
                : discount.source === 'points'
                  ? T.points
                  : discount.description}{' '}
              −{money(discount.amount)}
            </span>
          ))}
        </p>
        {order.rejection_reason && <p className="text-red-700">{order.rejection_reason}</p>}
      </div>

      <div className="mt-3 space-y-2">
        {mode === 'normal' && (
          <>
            {can('accept') && (
              <MinutesPicker
                label={T.acceptIn}
                defaultMinutes={defaultMinutes}
                disabled={busy}
                onPick={(minutes) => onAction('accept', { minutes })}
              />
            )}
            <div className="flex flex-wrap gap-2">
              {can('ready') && (
                <BigButton onClick={() => onAction('ready')} disabled={busy}>
                  {T.ready}
                </BigButton>
              )}
              {can('out_for_delivery') && (
                <BigButton onClick={() => onAction('out_for_delivery')} disabled={busy}>
                  {T.outForDelivery}
                </BigButton>
              )}
              {can('complete') && (
                <BigButton onClick={() => onAction('complete')} disabled={busy}>
                  {T.complete}
                </BigButton>
              )}
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              {can('reject') && (
                <TextButton danger onClick={() => setMode('reject')}>
                  {T.reject}
                </TextButton>
              )}
              {can('estimate') && (
                <TextButton onClick={() => setMode('estimate')}>{T.changeTime}</TextButton>
              )}
              {can('cancel') && !can('reject') && (
                <TextButton danger onClick={() => setMode('cancel')}>
                  {T.cancelOrder}
                </TextButton>
              )}
              {order.status !== 'pending' && <TextButton onClick={onPrint}>🖨 {T.print}</TextButton>}
            </div>
          </>
        )}
        {(mode === 'reject' || mode === 'cancel') && (
          <ReasonPicker
            confirmLabel={mode === 'reject' ? T.confirmReject : T.confirmCancel}
            disabled={busy}
            onConfirm={(reason) => onAction(mode, { reason })}
            onBack={() => setMode('normal')}
          />
        )}
        {mode === 'estimate' && (
          <>
            <MinutesPicker
              label={T.changeTime}
              defaultMinutes={defaultMinutes}
              disabled={busy}
              onPick={(minutes) => {
                onAction('estimate', { minutes })
                setMode('normal')
              }}
            />
            <TextButton onClick={() => setMode('normal')}>{T.back}</TextButton>
          </>
        )}
      </div>
    </article>
  )
}

/** Sending to the store's xqpos POS: sent (with its number), not sent (send again), by hand. */
function PosStatus(props: {
  pos: NonNullable<PortalOrder['pos']>
  canRetry: boolean
  busy: boolean
  onAction: Props['onAction']
}) {
  const { pos } = props
  const color = {
    queued: 'text-stone-600',
    sending: 'text-stone-600',
    sent: 'text-brand-700',
    failed: 'bg-red-50 text-red-800',
    manual: 'bg-amber-100 text-amber-900',
  }[pos.status]
  return (
    <div
      role="status"
      className={`mt-2 rounded-lg text-sm ${color} ${pos.status === 'failed' || pos.status === 'manual' ? 'p-2' : ''}`}
    >
      <p className="font-semibold">
        {T.pos[pos.status]}
        {pos.status === 'sent' && pos.xqpos_number && ` · ${T.posNumber(pos.xqpos_number)}`}
      </p>
      {pos.status === 'manual' && pos.error && <p>{T.posManualReason(pos.error)}</p>}
      {pos.status === 'failed' && pos.error && (
        <p className="line-clamp-2 text-xs break-all opacity-80">{pos.error}</p>
      )}
      {props.canRetry && (
        <button
          type="button"
          disabled={props.busy}
          onClick={() => props.onAction('pos_retry')}
          className="mt-1 rounded-full bg-red-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
        >
          {T.posRetry}
        </button>
      )}
    </div>
  )
}

function Countdown({ acceptBy, now }: { acceptBy: string; now: number }) {
  const left = Math.max(0, Math.floor((Date.parse(acceptBy) - now) / 1000))
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <p className={`mt-1 font-bold ${left < 120 ? 'text-red-700' : 'text-amber-800'}`}>
      {T.autoCancelIn(time)}
    </p>
  )
}

function MinutesPicker(props: {
  label: string
  defaultMinutes: number
  disabled: boolean
  onPick: (minutes: number) => void
}) {
  const choices = [...new Set([...QUICK_MINUTES, props.defaultMinutes])].sort((a, b) => a - b)
  return (
    <div role="group" aria-label={props.label}>
      <p className="mb-1 text-sm font-semibold">{props.label}</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((minutes) => (
          <button
            key={minutes}
            type="button"
            disabled={props.disabled}
            onClick={() => props.onPick(minutes)}
            className={`min-w-14 rounded-xl px-3 py-3 text-lg font-bold disabled:opacity-50 ${
              minutes === props.defaultMinutes
                ? 'bg-brand-700 text-white'
                : 'bg-brand-100 text-brand-800'
            }`}
          >
            {T.minutes(minutes)}
          </button>
        ))}
      </div>
    </div>
  )
}

function ReasonPicker(props: {
  confirmLabel: string
  disabled: boolean
  onConfirm: (reason: string) => void
  onBack: () => void
}) {
  const [reason, setReason] = useState('')
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {T.rejectReasons.map((text) => (
          <button
            key={text}
            type="button"
            aria-pressed={reason === text}
            onClick={() => setReason(text)}
            className="rounded-full px-3 py-2 text-sm font-semibold ring-1 ring-stone-300 aria-pressed:bg-red-700 aria-pressed:text-white aria-pressed:ring-red-700"
          >
            {text}
          </button>
        ))}
      </div>
      <label className="block text-sm">
        <span className="sr-only">{T.otherReason}</span>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={T.otherReason}
          maxLength={200}
          className="w-full rounded-xl border border-stone-300 px-3 py-2"
        />
      </label>
      <div className="flex gap-3">
        <button
          type="button"
          disabled={props.disabled}
          onClick={() => props.onConfirm(reason)}
          className="rounded-full bg-red-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {props.confirmLabel}
        </button>
        <TextButton onClick={props.onBack}>{T.back}</TextButton>
      </div>
    </div>
  )
}

function BigButton(props: { children: React.ReactNode; onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className="flex-1 rounded-xl bg-brand-700 px-4 py-3 text-lg font-bold text-white hover:bg-brand-800 disabled:opacity-50"
    >
      {props.children}
    </button>
  )
}

function TextButton(props: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`font-semibold underline ${props.danger ? 'text-red-700' : 'text-stone-700'}`}
    >
      {props.children}
    </button>
  )
}
