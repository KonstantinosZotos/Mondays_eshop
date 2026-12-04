/** "My points" on the account page: balance, member QR code, how it works, history. */
import type { PointsTransaction } from '@mondays/api'
import { formatDate, formatDateTime, formatPrice, toCents } from '@mondays/web'
import { useState } from 'react'
import QRCode from 'react-qr-code'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useMyPoints, useMyPointsHistory } from './queries'

const LATEST = 3
const PAGE_SIZE = 10

export function PointsSection({
  Section,
}: {
  Section: (props: { title: string; children: React.ReactNode }) => React.ReactNode
}) {
  const { t, i18n } = useTranslation()
  const points = useMyPoints()
  if (!points.data?.program) return null // no active program: nothing to show

  const { program, balance, balance_value, member_code, expires_on, history, history_count } =
    points.data
  const toNext = points.data.points_to_next_reward
  const money = (price: string) => formatPrice(toCents(price), 'EUR', i18n.language)
  // Value 0 or maximum 0 in admin: points are only collected for now.
  const canRedeem = Number(program.reward_value) > 0 && program.max_redeem_percent > 0

  return (
    <Section title={t('points.title')}>
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex-1">
          <p className="text-3xl font-bold text-cocoa-600">
            {t('points.count', { count: balance })}
          </p>
          {canRedeem && toCents(balance_value) > 0 && (
            <p className="text-stone-600">{t('points.worth', { amount: money(balance_value) })}</p>
          )}
          {canRedeem && toNext !== null && (
            <p className="text-sm text-brand-700">
              {t('points.toNext', { count: toNext, amount: money(program.reward_value) })}
            </p>
          )}
          {expires_on && (
            <p className="mt-1 text-sm text-stone-500">
              {t('points.expiresOn', { date: formatDate(expires_on, i18n.language) })}
            </p>
          )}
          <p className="mt-3 text-sm text-stone-600">
            {[
              Number(program.points_per_euro) > 0 &&
                t('points.perEuro', { count: Number(program.points_per_euro) }),
              program.points_per_order > 0 &&
                t('points.perOrder', { count: program.points_per_order }),
              ...program.item_rules.map((rule) =>
                t('points.perItem', { name: rule.name, count: rule.points_per_item }),
              ),
              canRedeem &&
                t('points.value', {
                  count: program.reward_points,
                  amount: money(program.reward_value),
                }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <figure className="text-center">
          <div className="rounded-xl bg-white p-2 ring-1 ring-stone-200">
            <QRCode value={member_code} size={112} title={t('points.memberCard')} />
          </div>
          <figcaption className="mt-1 font-mono text-xs text-stone-600">{member_code}</figcaption>
        </figure>
      </div>

      {history.length > 0 && <History latest={history} count={history_count} />}
    </Section>
  )
}

/** The latest 3 changes; "All history" opens the full list, 10 per page. */
function History({ latest, count }: { latest: PointsTransaction[]; count: number }) {
  const { t } = useTranslation()
  const [showAll, setShowAll] = useState(false)
  const [page, setPage] = useState(1)
  const all = useMyPointsHistory(page, showAll)
  const rows = showAll && all.data ? all.data.results : latest.slice(0, LATEST)

  return (
    <div className="mt-5">
      <ul className="divide-y divide-stone-100 text-sm">
        {rows.map((row, index) => (
          <HistoryRow key={index} row={row} />
        ))}
      </ul>
      {showAll && count > PAGE_SIZE && (
        <div className="mt-2 flex justify-between text-sm font-semibold text-brand-700">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="underline disabled:invisible"
          >
            ← {t('myOrders.newer')}
          </button>
          <button
            type="button"
            disabled={page * PAGE_SIZE >= count}
            onClick={() => setPage(page + 1)}
            className="underline disabled:invisible"
          >
            {t('myOrders.older')} →
          </button>
        </div>
      )}
      {count > LATEST && (
        <button
          type="button"
          onClick={() => {
            setShowAll(!showAll)
            setPage(1)
          }}
          className="mt-3 text-sm font-semibold text-brand-700 underline"
        >
          {showAll ? t('points.showLatest') : t('points.showAll', { count })}
        </button>
      )}
    </div>
  )
}

function HistoryRow({ row }: { row: PointsTransaction }) {
  const { t, i18n } = useTranslation()
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span>
        <span className="font-semibold">{t(`points.kinds.${row.kind}`)}</span>
        {row.order_number && row.order_public_id && (
          <>
            {' · '}
            <Link to={`/order/${row.order_public_id}`} className="underline">
              #{row.order_number}
            </Link>
          </>
        )}
        {row.note && <span className="text-stone-500"> · {row.note}</span>}
        <span className="block text-xs text-stone-500">
          {formatDateTime(row.created_at, i18n.language)}
        </span>
      </span>
      <span
        className={`font-semibold tabular-nums ${row.points > 0 ? 'text-brand-700' : 'text-stone-600'}`}
      >
        {row.points > 0 ? `+${row.points}` : row.points}
      </span>
    </li>
  )
}
