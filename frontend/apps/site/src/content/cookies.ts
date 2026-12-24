/**
 * The cookie banner, and the list of cookies on the cookie policy page. The
 * list follows the build's settings (lib/consent.ts): a cookie is listed only
 * when the site can set it.
 */
import { consentTexts } from '@mondays/web'

import type { Lang } from '../lib/paths'

type Category = 'necessary' | 'analytics' | 'marketing'

export interface CookieEntry {
  name: string
  provider: string
  purpose: string
  duration: string
  category: Category
}

export const cookieTexts = {
  el: {
    ...consentTexts.el,
    list: {
      title: 'Τα cookies των ιστότοπών μας',
      intro:
        'Ο πίνακας δείχνει ό,τι αποθηκεύουν σήμερα στον browser σας το mondayscafe.gr και το order.mondayscafe.gr (η σελίδα παραγγελιών). Όσα δεν είναι απαραίτητα μπαίνουν μόνο με τη συγκατάθεσή σας, και η επιλογή σας ισχύει και για τους δύο.',
      none: 'Αυτή τη στιγμή το mondayscafe.gr δεν χρησιμοποιεί cookies.',
      columns: ['Όνομα', 'Πάροχος', 'Σκοπός', 'Διάρκεια', 'Κατηγορία'],
      google:
        'Η Google μπορεί να ορίσει και δικά της cookies στους δικούς της ιστότοπους (π.χ. google.com), σύμφωνα με την',
      googleLink: 'πολιτική cookies της Google',
      change: 'ΑΛΛΑΓΗ ΡΥΘΜΙΣΕΩΝ COOKIES',
    },
  },
  en: {
    ...consentTexts.en,
    list: {
      title: 'The cookies of our websites',
      intro:
        'This table shows everything mondayscafe.gr and order.mondayscafe.gr (the ordering site) store in your browser today. Anything not necessary is only stored with your consent, and your choice applies to both.',
      none: 'mondayscafe.gr currently uses no cookies.',
      columns: ['Name', 'Provider', 'Purpose', 'Duration', 'Category'],
      google: 'Google may also set its own cookies on its own websites (e.g. google.com), under',
      googleLink: 'Google’s cookie policy',
      change: 'CHANGE COOKIE SETTINGS',
    },
  },
} satisfies Record<Lang, unknown>

/** The cookies the site can set, for the build's settings. */
export function cookieList(lang: Lang, { ga, ads }: { ga: string; ads: string }): CookieEntry[] {
  if (!ga && !ads) return []
  const el = lang === 'el'
  const list: CookieEntry[] = [
    {
      name: 'mondays-consent',
      provider: "Monday's",
      purpose: el
        ? 'Θυμάται τις επιλογές σας για τα cookies, για το mondayscafe.gr και το order.mondayscafe.gr.'
        : 'Remembers your cookie choices, for mondayscafe.gr and order.mondayscafe.gr.',
      duration: el ? '12 μήνες' : '12 months',
      category: 'necessary',
    },
    {
      name: 'sessionid, csrftoken',
      provider: "Monday's",
      purpose: el
        ? 'Κρατούν τη σύνδεσή σας στον λογαριασμό σας και προστατεύουν τις φόρμες (order.mondayscafe.gr).'
        : 'Keep you logged in to your account and protect the forms (order.mondayscafe.gr).',
      duration: el ? '2 εβδομάδες / 1 χρόνος' : '2 weeks / 1 year',
      category: 'necessary',
    },
    {
      name: 'mondays.*',
      provider: "Monday's",
      purpose: el
        ? 'Θυμούνται το καλάθι, το κατάστημα, τη γλώσσα και τις πρόσφατες παραγγελίες σας (order.mondayscafe.gr). Μένουν στον browser σας (localStorage) και δεν στέλνονται πουθενά.'
        : 'Remember your cart, store, language and recent orders (order.mondayscafe.gr). They stay in your browser (localStorage) and are not sent anywhere.',
      duration: el ? 'Μέχρι να τα διαγράψετε' : 'Until you delete them',
      category: 'necessary',
    },
  ]
  if (ga) {
    list.push(
      {
        name: '_ga',
        provider: 'Google Analytics',
        purpose: el
          ? 'Ξεχωρίζει τους επισκέπτες, για τα στατιστικά.'
          : 'Tells visitors apart, for the statistics.',
        duration: el ? '2 χρόνια' : '2 years',
        category: 'analytics',
      },
      {
        name: `_ga_${ga.replace(/^G-/, '')}`,
        provider: 'Google Analytics',
        purpose: el ? 'Θυμάται την τρέχουσα επίσκεψη.' : 'Remembers the current visit.',
        duration: el ? '2 χρόνια' : '2 years',
        category: 'analytics',
      },
    )
  }
  if (ads) {
    list.push({
      name: '_gcl_au',
      provider: 'Google Ads',
      purpose: el
        ? 'Συνδέει μια επίσκεψη με το κλικ σε διαφήμισή μας.'
        : 'Links a visit to a click on one of our ads.',
      duration: el ? '3 μήνες' : '3 months',
      category: 'marketing',
    })
  }
  return list
}
