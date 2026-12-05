import type { Store } from '@mondays/api'
import { Link } from 'react-router'

import { fill } from '../content/home'
import { storesText } from '../content/stores'
import type { Lang } from '../lib/paths'
import { localizedPath } from '../lib/paths'
import { orderUrl } from '../lib/site'
import { directionsUrl, phoneText, sharedDailyHours, shortName, storeStatus } from '../lib/stores'

/** The stores as big rows: name (to its page), status, address, order and directions. */
export function StoreList({
  stores,
  lang,
  theme = 'cream',
}: {
  stores: Store[]
  lang: Lang
  theme?: string
}) {
  const t = storesText[lang]
  const hours = sharedDailyHours(stores)
  return (
    <section className="stores" id="stores" data-theme={theme}>
      <div className="stores-head">
        <p className="label">{t.label}</p>
        {hours && <p className="label muted">{fill(t.everyDay, { hours })}</p>}
      </div>
      <ul>
        {stores.map((store) => {
          const now = storeStatus(store, lang)
          return (
            <li className="store" key={store.slug}>
              <h3>
                <Link to={localizedPath(`stores/${store.slug}`, lang)}>{shortName(store)}</Link>
              </h3>
              <div className="info">
                <span className={`status${now.open ? ' open' : ''}`}>{now.text}</span>
                <span>{store.address}</span>
                <a href={`tel:${store.phone}`}>{phoneText(store.phone)}</a>
              </div>
              <div className="go">
                <a href={orderUrl({ store: store.slug })}>{t.order}</a>
                <a href={directionsUrl(store)} target="_blank" rel="noopener noreferrer">
                  {t.directions}
                </a>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
