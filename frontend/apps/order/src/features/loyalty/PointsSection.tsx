/** "My points" on the account page: balance, member QR code, how it works, history. */
import { formatDate, formatDateTime, formatPrice, toCents } from '@mondays/web'
import QRCode from 'react-qr-code'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useMyPoints } from './queries'

export function PointsSection({
  Section,
}: {
  Section: (props: { title: string; children: React.ReactNode }) => React.ReactNode
}) {
  const { t, i18n } = useTranslation()
  const points = useMyPoints()
  if (!points.data?.program) return null // no active program: nothing to show

  const { program, balance, balance_value, member_code, expires_on, history } = points.data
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
          {canRedeem && (
            <p className="text-stone-600">{t('points.worth', { amount: money(balance_value) })}</p>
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

      {history.length > 0 && (
        <ul className="mt-5 divide-y divide-stone-100 text-sm">
          {history.map((row, index) => (
            <li key={index} className="flex items-center justify-between gap-3 py-2">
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
          ))}
        </ul>
      )}
    </Section>
  )
}
