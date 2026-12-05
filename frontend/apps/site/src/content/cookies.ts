/**
 * The cookie banner, and the list of cookies on the cookie policy page. The
 * list follows the build's settings (lib/consent.ts): a cookie is listed only
 * when the site can set it.
 */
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
    title: 'Cookies',
    text: {
      analytics:
        'Με τη συγκατάθεσή σας, χρησιμοποιούμε cookies για να μετράμε συγκεντρωτικά πόσοι επισκέπτονται το site και ποιες σελίδες διαβάζουν.',
      both: 'Με τη συγκατάθεσή σας, χρησιμοποιούμε cookies για να μετράμε την επισκεψιμότητα του site και την απόδοση των διαφημίσεών μας.',
    },
    more: 'Περισσότερα',
    accept: 'ΑΠΟΔΟΧΗ ΟΛΩΝ',
    reject: 'ΑΠΟΡΡΙΨΗ',
    settings: 'ΡΥΘΜΙΣΕΙΣ',
    save: 'ΑΠΟΘΗΚΕΥΣΗ ΕΠΙΛΟΓΩΝ',
    close: 'Κλείσιμο',
    footerLink: 'Ρυθμίσεις cookies',
    categories: {
      necessary: {
        name: 'Απαραίτητα',
        text: 'Θυμούνται τις επιλογές σας για τα cookies. Είναι πάντα ενεργά.',
      },
      analytics: {
        name: 'Στατιστικά (Google Analytics)',
        text: 'Μας δείχνουν συγκεντρωτικά πόσοι επισκέπτονται το site και ποιες σελίδες διαβάζουν.',
      },
      marketing: {
        name: 'Διαφημίσεις (Google Ads)',
        text: 'Μετρούν αν οι διαφημίσεις μας στη Google φέρνουν επισκέψεις, και μπορεί να σας δείχνουν διαφημίσεις μας σε άλλα sites.',
      },
    } satisfies Record<Category, unknown>,
    list: {
      title: 'Τα cookies αυτού του ιστότοπου',
      intro:
        'Ο πίνακας δείχνει ό,τι αποθηκεύει σήμερα το mondayscafe.gr στον browser σας. Όσα δεν είναι απαραίτητα μπαίνουν μόνο με τη συγκατάθεσή σας.',
      none: 'Αυτή τη στιγμή το mondayscafe.gr δεν χρησιμοποιεί cookies.',
      columns: ['Όνομα', 'Πάροχος', 'Σκοπός', 'Διάρκεια', 'Κατηγορία'],
      google:
        'Η Google μπορεί να ορίσει και δικά της cookies στους δικούς της ιστότοπους (π.χ. google.com), σύμφωνα με την',
      googleLink: 'πολιτική cookies της Google',
      change: 'ΑΛΛΑΓΗ ΡΥΘΜΙΣΕΩΝ COOKIES',
    },
  },
  en: {
    title: 'Cookies',
    text: {
      analytics:
        'With your consent, we use cookies to measure, in aggregate, how many people visit the site and which pages they read.',
      both: 'With your consent, we use cookies to measure visits to the site and how well our ads work.',
    },
    more: 'Learn more',
    accept: 'ACCEPT ALL',
    reject: 'REJECT',
    settings: 'SETTINGS',
    save: 'SAVE CHOICES',
    close: 'Close',
    footerLink: 'Cookie settings',
    categories: {
      necessary: {
        name: 'Necessary',
        text: 'Remember your cookie choices. Always on.',
      },
      analytics: {
        name: 'Statistics (Google Analytics)',
        text: 'Show us, in aggregate, how many people visit the site and which pages they read.',
      },
      marketing: {
        name: 'Advertising (Google Ads)',
        text: 'Measure whether our Google ads bring visits, and may show you our ads on other sites.',
      },
    } satisfies Record<Category, unknown>,
    list: {
      title: 'The cookies of this website',
      intro:
        'This table shows everything mondayscafe.gr stores in your browser today. Anything not necessary is only stored with your consent.',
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
        ? 'Θυμάται τις επιλογές σας για τα cookies. Μένει στον browser σας (localStorage) και δεν στέλνεται πουθενά.'
        : 'Remembers your cookie choices. It stays in your browser (localStorage) and is not sent anywhere.',
      duration: el ? '12 μήνες' : '12 months',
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
