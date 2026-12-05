/** The "Contact" page. The message form arrives in step 11c. */
import type { Lang } from '../lib/paths'

export const contact = {
  el: {
    title: "Επικοινωνία · Monday's",
    description: 'Επικοινωνήστε με τα Monday’s: email, τηλέφωνο και τα καταστήματά μας στην Αθήνα.',
    label: 'ΕΠΙΚΟΙΝΩΝΙΑ',
    heroTitle: ['ΕΠΙΚΟΙΝΩΝΗΣΤΕ', '*ΜΑΖΙ ΜΑΣ*'] as [string, string],
    intro: 'Είμαστε εδώ για να λύσουμε κάθε απορία.',
    email: 'EMAIL',
    phone: 'ΤΗΛΕΦΩΝΟ',
    social: 'SOCIAL',
  },
  en: {
    title: "Contact · Monday's",
    description: 'Contact Monday’s: email, phone and our stores in Athens.',
    label: 'CONTACT',
    heroTitle: ['GET IN', '*TOUCH*'] as [string, string],
    intro: 'We are here to answer every question.',
    email: 'EMAIL',
    phone: 'PHONE',
    social: 'SOCIAL',
  },
} satisfies Record<Lang, unknown>
