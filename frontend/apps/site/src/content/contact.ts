/** The "Contact" page. The form's own texts are in forms.ts. */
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
    form: {
      label: 'ΦΟΡΜΑ ΕΠΙΚΟΙΝΩΝΙΑΣ',
      title: ['ΣΤΕΙΛΤΕ ΜΑΣ', '*ΜΗΝΥΜΑ*'] as [string, string],
      text: 'Μια ερώτηση, μια ιδέα ή κάτι που δεν πήγε καλά; Γράψτε μας και θα σας απαντήσουμε στο email σας.',
    },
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
    form: {
      label: 'CONTACT FORM',
      title: ['SEND US A', '*MESSAGE*'] as [string, string],
      text: 'A question, an idea, or something that went wrong? Write to us and we will reply to your email.',
    },
  },
} satisfies Record<Lang, unknown>
