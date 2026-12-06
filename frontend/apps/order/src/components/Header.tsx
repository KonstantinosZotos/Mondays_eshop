import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import logo from '../assets/logo.png'
import { useProfile, useSession } from '../features/account/session'
import { LANGUAGES } from '../i18n'
import { sitePage } from '../lib/site'

export function Header() {
  const { t, i18n } = useTranslation()
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2">
        {/* The logo leads to the marketing site; the cart stays saved in the browser. */}
        <a href={sitePage('', i18n.language)} aria-label={t('app.toSite')}>
          <img src={logo} alt="Monday's" className="h-12 w-auto" width={92} height={48} />
        </a>
        <div className="flex items-center gap-3">
          <AccountLink />
          <LanguageSwitch />
        </div>
      </div>
    </header>
  )
}

/** "Log in", or the customer's first name linking to their account. */
function AccountLink() {
  const { t } = useTranslation()
  const session = useSession()
  const profile = useProfile()
  if (session.isPending) return null
  const loggedIn = session.data?.type === 'authenticated'
  return (
    <Link
      to={loggedIn ? '/account' : '/account/login'}
      className="rounded-full px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
    >
      {loggedIn ? profile.data?.first_name || t('account.myAccount') : t('account.login')}
    </Link>
  )
}

function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  return (
    <div role="group" aria-label={t('app.language')} className="flex rounded-full bg-stone-100 p-1">
      {LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          aria-pressed={i18n.language === language}
          onClick={() => void i18n.changeLanguage(language)}
          className="rounded-full px-3 py-1 text-sm font-semibold uppercase text-stone-600 aria-pressed:bg-white aria-pressed:text-stone-900 aria-pressed:shadow-sm"
        >
          {language === 'el' ? 'ΕΛ' : 'EN'}
        </button>
      ))}
    </div>
  )
}
