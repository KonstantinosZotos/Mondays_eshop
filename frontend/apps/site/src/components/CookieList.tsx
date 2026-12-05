import { cookieList, cookieTexts } from '../content/cookies'
import { ADS_ID, GA_ID, openCookieSettings, TRACKING } from '../lib/consent'
import type { Lang } from '../lib/paths'

/** The cookies this site really sets, under the cookie policy's general text. */
export function CookieList({ lang }: { lang: Lang }) {
  const t = cookieTexts[lang]
  const list = cookieList(lang, { ga: GA_ID, ads: ADS_ID })
  return (
    <section className="cookie-list" lang={lang} aria-labelledby="cookie-list-title">
      <h2 id="cookie-list-title">{t.list.title}</h2>
      {list.length === 0 ? (
        <p>{t.list.none}</p>
      ) : (
        <>
          <p>{t.list.intro}</p>
          <div className="cookie-table">
            <table>
              <thead>
                <tr>
                  {t.list.columns.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((cookie) => (
                  <tr key={cookie.name}>
                    <td>
                      <code>{cookie.name}</code>
                    </td>
                    <td>{cookie.provider}</td>
                    <td>{cookie.purpose}</td>
                    <td>{cookie.duration}</td>
                    <td>{t.categories[cookie.category].name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {t.list.google}{' '}
            <a
              href="https://policies.google.com/technologies/cookies"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.list.googleLink}
            </a>
            .
          </p>
          {TRACKING && (
            <button type="button" className="pill pill-dark" onClick={openCookieSettings}>
              {t.list.change}
            </button>
          )}
        </>
      )}
    </section>
  )
}
