/**
 * The "About" page. The Greek text is the current mondayscafe.gr's; the
 * markers *word* and _word_ work as on the home page (see home.ts).
 */
import type { Lang } from '../lib/paths'

export const about = {
  el: {
    title: "Σχετικά με εμάς · Monday's",
    description:
      'Ένα ευχάριστο ξεκίνημα, it’s a happy start. Φυσικοί χυμοί, ξεχωριστές ποικιλίες καφέ και υγιεινά σνακ, κάθε μέρα.',
    hero: {
      label: 'ΣΧΕΤΙΚΑ ΜΕ ΕΜΑΣ',
      title: ['ΕΝΑ ΕΥΧΑΡΙΣΤΟ', '*ΞΕΚΙΝΗΜΑ*'] as [string, string],
      intro: 'It’s a happy start.',
    },
    philosophy: {
      label: 'ΦΙΛΟΣΟΦΙΑ',
      text: 'Στόχος των Monday’s είναι ένα ευχάριστο ξεκίνημα κάθε Δευτέρα για μία καινούργια και γεμάτη ενέργεια εβδομάδα. Με τους 100% φυσικούς χυμούς και γρανίτες, τις ξεχωριστές ποικιλίες καφέ και τα υγιεινά σνακ, τα Monday’s αποτελούν μέρος της καθημερινής σας ρουτίνας και σας παρέχουν ένα ευχάριστο ξεκίνημα κάθε εβδομάδα.',
    },
    blends: {
      label: 'ΟΙ ΠΟΙΚΙΛΙΕΣ ΜΑΣ',
      title: ['100% ARABICA', '*SPECIALTY*'] as [string, string],
      items: [
        {
          name: 'TreeHouse Blend',
          text: 'Μοναδικό blend από 100% κόκκους Arabica με έντονη γεύση, νότες σοκολάτας και ξηρών καρπών, που καλλιεργούνται σε Rainforest Alliance certified φάρμες.',
        },
        {
          name: 'Monthly Single Origin',
          text: 'Τα Monday’s σας δίνουν τη δυνατότητα να δοκιμάζετε διαφορετικά μονοποικιλιακά χαρμάνια, που κάνουν την εβδομάδα σας ακόμα πιο ενδιαφέρουσα.',
        },
      ],
    },
    closing: {
      line: "IT'S A _HAPPY_ START",
      text: '…γιατί η κατάκτηση κάθε στόχου ξεκινάει τη Δευτέρα.',
      cta: 'ΠΑΡΑΓΓΕΙΛΕ ONLINE →',
    },
  },
  en: {
    title: "About us · Monday's",
    description:
      'It’s a happy start. Fresh juices, special coffee varieties and healthy snacks, every day.',
    hero: {
      label: 'ABOUT US',
      title: ['A HAPPY', '*START*'] as [string, string],
      intro: 'It’s a happy start.',
    },
    philosophy: {
      label: 'PHILOSOPHY',
      text: 'Monday’s aims to give every Monday a happy start, for a new week full of energy. With 100% natural juices and granitas, special coffee varieties and healthy snacks, Monday’s becomes part of your daily routine and gives you a happy start every week.',
    },
    blends: {
      label: 'OUR COFFEE',
      title: ['100% ARABICA', '*SPECIALTY*'] as [string, string],
      items: [
        {
          name: 'TreeHouse Blend',
          text: 'A unique blend of 100% Arabica beans with an intense taste and notes of chocolate and nuts, grown on Rainforest Alliance certified farms.',
        },
        {
          name: 'Monthly Single Origin',
          text: 'Monday’s lets you try different single-origin coffees, to make your week even more interesting.',
        },
      ],
    },
    closing: {
      line: "IT'S A _HAPPY_ START",
      text: '…because reaching every goal starts on a Monday.',
      cta: 'ORDER ONLINE →',
    },
  },
} satisfies Record<Lang, unknown>
