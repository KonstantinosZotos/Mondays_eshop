import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import logo from '../assets/images/logo.png'
import { common } from '../content/common'
import { getLenis } from '../effects/motion'
import { switchLanguage } from '../lib/paths'
import { orderUrl } from '../lib/site'
import { useLang } from '../lib/useLang'

/**
 * Logo, the always-visible order button, and the menu button that opens a
 * full-screen menu (it grows as a circle from the button).
 */
export function Header() {
  const { lang, to } = useLang()
  const t = common[lang]
  const { pathname } = useLocation()
  // The page the menu was opened on: going to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null)

  // While open, the page behind doesn't scroll; Escape closes it.
  useEffect(() => {
    document.body.classList.toggle('menu-open', open)
    if (open) getLenis()?.stop()
    else getLenis()?.start()
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpenOn(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <header className="bar">
        <Link className="logo" to={to('')} aria-label={t.home}>
          <img src={logo} alt="Monday's" width={120} height={60} />
        </Link>
        <div className="bar-end">
          <a className="pill" href={orderUrl()}>
            <BagIcon />
            {t.order}
          </a>
          <button
            className="menu-button"
            type="button"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? t.closeMenu : t.openMenu}
            onClick={() => setOpen(!open)}
          >
            <span />
            <span />
          </button>
        </div>
      </header>

      <nav className="menu" id="site-menu" aria-label={t.menu} inert={!open}>
        <ul>
          {t.nav.map((item) => (
            <li key={item.path}>
              <Link to={to(item.path)} onClick={() => setOpen(false)}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="menu-foot">
          <div className="lang" role="group" aria-label={t.language}>
            <Link
              to={switchLanguage(pathname, 'el')}
              aria-current={lang === 'el' ? 'true' : undefined}
              lang="el"
            >
              ΕΛ
            </Link>
            <Link
              to={switchLanguage(pathname, 'en')}
              aria-current={lang === 'en' ? 'true' : undefined}
              lang="en"
            >
              EN
            </Link>
          </div>
        </div>
      </nav>
    </>
  )
}

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        d="M6 8h12l-1 12H7L6 8Zm3 0V6a3 3 0 0 1 6 0v2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}
