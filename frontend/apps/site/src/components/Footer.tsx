import { Link } from 'react-router'

import logo from '../assets/images/logo.png'
import { common } from '../content/common'
import { cookieTexts } from '../content/cookies'
import { openCookieSettings, TRACKING } from '../lib/consent'
import { CONTACT } from '../lib/site'
import { useLang } from '../lib/useLang'
import { AppBadges } from './AppBadges'

const YEAR = new Date().getFullYear() // the build's year (the site is rebuilt often)

/** Contact details and links, on a brown band with a curved top. */
export function Footer() {
  const { lang, to } = useLang()
  const t = common[lang].footer
  return (
    <footer className="end" data-theme="espresso">
      <p className="end-tagline" aria-hidden="true">
        <span className="hand">IT'S A HAPPY START</span>
      </p>
      <div className="end-cols">
        <div>
          <h2>{t.contact}</h2>
          <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
          <a href={`tel:${CONTACT.phone}`}>{CONTACT.phoneText}</a>
        </div>
        <div>
          <h2>{t.social}</h2>
          <a href={CONTACT.instagram} target="_blank" rel="noopener noreferrer">
            Instagram
          </a>
          <a href={CONTACT.facebook} target="_blank" rel="noopener noreferrer">
            Facebook
          </a>
          <a href={CONTACT.youtube} target="_blank" rel="noopener noreferrer">
            YouTube
          </a>
        </div>
        <div>
          <h2>{t.company}</h2>
          {t.links.map((link) => (
            <Link key={link.path} to={to(link.path)}>
              {link.label}
            </Link>
          ))}
        </div>
        <div>
          <h2>{t.legal}</h2>
          {t.legalLinks.map((link) => (
            <Link key={link.path} to={to(link.path)}>
              {link.label}
            </Link>
          ))}
          {TRACKING && (
            <button type="button" className="end-link" onClick={openCookieSettings}>
              {cookieTexts[lang].footerLink}
            </button>
          )}
        </div>
      </div>
      <div className="end-app">
        <div>
          <h2>{t.app}</h2>
          <p>{t.appText}</p>
        </div>
        <AppBadges />
      </div>
      <div className="end-bottom">
        <img src={logo} alt="Monday's" width={80} height={40} />
        <span>{t.copyright.replace('{year}', String(YEAR))}</span>
      </div>
    </footer>
  )
}
