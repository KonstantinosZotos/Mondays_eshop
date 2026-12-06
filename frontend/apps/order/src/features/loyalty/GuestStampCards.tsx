/**
 * For visitors who aren't logged in: the running stamp cards, empty, as
 * customers see theirs on the account page, with an invitation to sign up.
 * Hidden for logged-in customers and when no stamp card is running.
 */
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useSession } from '../account/session'
import { useLoyaltyInfo } from './queries'
import { StampDots } from './StampDots'

/** The cards, on the first page. */
export function GuestStampCards() {
  const { t } = useTranslation()
  const cards = useGuestStampCards()
  if (cards.length === 0) return null

  return (
    <section
      aria-label={t('stamps.cardsTitle')}
      className="mt-6 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200"
    >
      <h2 className="mb-4 text-lg font-bold">{t('stamps.cardsTitle')}</h2>
      <ul className="space-y-5">
        {cards.map((card) => (
          <li key={card.name} className="space-y-2">
            <p className="font-semibold">{card.name}</p>
            <StampDots stamps={0} required={card.stamps_required} />
            <p className="text-sm text-stone-700">
              {t('stamps.left', {
                count: card.stamps_required,
                rewards: card.rewards.join(', '),
              })}
            </p>
          </li>
        ))}
      </ul>
      <SignupLinks next="/" label={t('stamps.signupToCollect')} />
    </section>
  )
}

/** After a guest's order: sign up with the same email to collect next time. */
export function GuestSignupAfterOrder({ next }: { next: string }) {
  const { t } = useTranslation()
  if (useGuestStampCards().length === 0) return null

  return (
    <section className="rounded-3xl bg-brand-50 p-5 text-center ring-1 ring-brand-200">
      <p className="font-semibold text-brand-900">{t('stamps.signupAfterOrder')}</p>
      <SignupLinks next={next} label={t('account.createAccount')} />
    </section>
  )
}

function SignupLinks({ next, label }: { next: string; label: string }) {
  const { t } = useTranslation()
  const query = `?next=${encodeURIComponent(next)}`
  return (
    <div className="mt-5 text-center">
      <Link
        to={`/account/signup${query}`}
        className="inline-block rounded-full bg-brand-700 px-5 py-3 font-semibold text-white hover:bg-brand-800"
      >
        {label}
      </Link>
      <p className="mt-3 text-sm text-stone-600">
        {t('account.haveAccount')}{' '}
        <Link to={`/account/login${query}`} className="font-semibold text-brand-700 underline">
          {t('account.login')}
        </Link>
      </p>
    </div>
  )
}

/** The running stamp cards, only for visitors who aren't logged in. */
function useGuestStampCards() {
  const session = useSession()
  const info = useLoyaltyInfo()
  // Not "pending" either: those visitors are in the middle of signing up.
  const isGuest = session.data?.type === 'anonymous'
  return isGuest ? (info.data?.stamp_cards ?? []) : []
}
