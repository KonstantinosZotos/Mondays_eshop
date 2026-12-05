/**
 * The home page's texts, in Greek and English.
 *
 * Two markers style single words (see components/Rich.tsx):
 *   *word*  the green italic serif accent       ΟΙ ΔΕΥΤΕΡΕΣ ΕΧΟΥΝ *ΝΟΗΜΑ*
 *   _word_  hand-lettered in LORE, the logo font  IT'S A _HAPPY_ START
 * LORE has no Greek letters: use _..._ only on Latin words.
 *
 * {placeholders} are filled in from the API (stores, loyalty settings in admin).
 */
import type { Lang } from '../lib/paths'

export const home = {
  el: {
    title: "Monday's · Specialty καφές, φρέσκοι χυμοί και υγιεινά σνακ στην Αθήνα",
    description:
      'Specialty καφές 100% Arabica, φρέσκοι χυμοί και υγιεινά σνακ σε {stores} καταστήματα στην Αθήνα. Παράγγειλε online για παραλαβή ή delivery.',
    hero: {
      kicker: 'SPECIALTY COFFEE · ΑΘΗΝΑ',
      lines: ["IT'S A", '_HAPPY_ START'],
      hintMouse: 'ΚΟΥΝΗΣΤΕ ΤΟ ΠΟΝΤΙΚΙ',
      hintTouch: 'ΣΥΡΕΤΕ ΤΟ ΔΑΧΤΥΛΟ',
    },
    order: {
      label: 'ΠΑΡΑΛΑΒΗ Η DELIVERY · {stores} ΚΑΤΑΣΤΗΜΑΤΑ ΣΤΗΝ ΑΘΗΝΑ',
      title: 'ΠΑΡΑΓΓΕΙΛΕ _ONLINE_',
      pickup: 'ΠΑΡΑΛΑΒΗ ΑΠΟ ΚΑΤΑΣΤΗΜΑ →',
      delivery: 'DELIVERY ΣΤΗΝ ΠΟΡΤΑ ΣΟΥ →',
    },
    intro: {
      label: "ΚΑΛΗΜΕΡΑ ΑΠΟ ΤΟ MONDAY'S",
      marqueeOne: 'ΟΙ ΔΕΥΤΕΡΕΣ ΕΧΟΥΝ *ΝΟΗΜΑ*',
      marqueeTwo: "IT'S A _HAPPY_ START ✦ ΚΑΛΗ ΕΒΔΟΜΑΔΑ",
      photoAlt: 'Espresso που ρέει από τη μηχανή',
    },
    manifesto: {
      label: '✦ ΑΠΟ ΤΟ ΠΡΩΤΟ ΦΛΙΤΖΑΝΙ',
      text: '100% ARABICA *SPECIALTY* ΚΑΦΕΣ. ΧΥΜΟΙ ΑΠΟ 100% *ΦΡΕΣΚΑ* ΦΡΟΥΤΑ. ΣΝΑΚ ΜΕ ΦΥΣΙΚΑ ΓΛΥΚΑΝΤΙΚΑ. ΕΝΑ *ΕΥΧΑΡΙΣΤΟ* ΞΕΚΙΝΗΜΑ, ΚΑΘΕ ΜΕΡΑ.',
    },
    collage: {
      freddo: 'FREDDO ESPRESSO',
      place: 'Ο ΧΩΡΟΣ ΜΑΣ',
      green: 'GREEN ISLAND',
      fruit: 'ΦΡΕΣΚΑ ΦΡΟΥΤΑ, ΚΑΘΕ ΠΡΩΙ',
      beetroot: 'BEETROOT LOVE',
      bars: 'ΜΠΑΡΕΣ ΩΜΩΝ ΚΑΡΠΩΝ',
      smoothies: 'SMOOTHIES',
      more: 'ΟΛΟ ΤΟ GALLERY →',
      quoteOne: "Στα Monday's, οι Δευτέρες έχουν *νόημα* και *αξία*.",
      quoteTwo:
        'Καφές, χυμός ή κάτι *υγιεινό* για τον δρόμο. Εσείς διαλέγετε, εμείς το ετοιμάζουμε *τώρα*.',
    },
    favourites: {
      title: ['ΤΑ', '*ΑΓΑΠΗΜΕΝΑ*'],
      text: 'Από τον freddo espresso της πρώτης ώρας μέχρι τον χυμό του απογεύματος: αυτά παραγγέλνετε πιο συχνά.',
      order: 'ΠΑΡΑΓΓΕΙΛΕ →',
    },
    rewards: {
      label: "MONDAY'S REWARDS",
      // {free}: the free coffee's number (stamps for a full card + 1)
      title: ['Ο {free}ος ΚΑΦΕΣ', '*ΔΩΡΕΑΝ*'],
      pointsTitle: ['ΠΟΝΤΟΙ ΣΕ', '*ΚΑΘΕ* ΚΑΦΕ'],
      stamps: '{perItem} σφραγίδα για κάθε προϊόν από: {earnWith}',
      gift: 'ΔΩΡΟ',
      pointsRule: '{points} πόντοι: {rule}',
      pointsPerEuro: '{points} πόντοι για κάθε €1',
      pointsReward: '{points} πόντοι = {value} έκπτωση',
      welcome: '{points} πόντοι δώρο με την εγγραφή',
      signup: 'ΚΑΝΕ ΛΟΓΑΡΙΑΣΜΟ →',
      howItWorks: 'ΠΩΣ ΛΕΙΤΟΥΡΓΕΙ',
    },
    franchise: {
      title: "ΕΝΑ MONDAY'S",
      accent: '*ΣΤΗ ΓΕΙΤΟΝΙΑ ΣΟΥ;*',
      text: 'Αναζητούμε συνεργάτες που μοιράζονται την αγάπη μας για τον καλό καφέ. Στείλτε μας τα στοιχεία σας και θα σας καλέσουμε.',
      cta: 'ΕΝΔΙΑΦΕΡΟΜΑΙ →',
    },
  },
  en: {
    title: "Monday's · Specialty coffee, fresh juices and healthy snacks in Athens",
    description:
      'Specialty 100% Arabica coffee, fresh juices and healthy snacks in {stores} stores in Athens. Order online for pickup or delivery.',
    hero: {
      kicker: 'SPECIALTY COFFEE · ATHENS',
      lines: ["IT'S A", '_HAPPY_ START'],
      hintMouse: 'MOVE YOUR MOUSE',
      hintTouch: 'DRAG YOUR FINGER',
    },
    order: {
      label: 'PICKUP OR DELIVERY · {stores} STORES IN ATHENS',
      title: 'ORDER _ONLINE_',
      pickup: 'PICK UP IN STORE →',
      delivery: 'DELIVERY TO YOUR DOOR →',
    },
    intro: {
      label: "GOOD MORNING FROM MONDAY'S",
      marqueeOne: 'MONDAYS HAVE *MEANING*',
      marqueeTwo: "IT'S A _HAPPY_ START ✦ HAVE A GREAT WEEK",
      photoAlt: 'Espresso pouring from the machine',
    },
    manifesto: {
      label: '✦ FROM THE FIRST CUP',
      text: '100% ARABICA *SPECIALTY* COFFEE. JUICES FROM 100% *FRESH* FRUIT. SNACKS WITH NATURAL SWEETENERS. A *HAPPY* START, EVERY DAY.',
    },
    collage: {
      freddo: 'FREDDO ESPRESSO',
      place: 'OUR PLACE',
      green: 'GREEN ISLAND',
      fruit: 'FRESH FRUIT, EVERY MORNING',
      beetroot: 'BEETROOT LOVE',
      bars: 'RAW NUT BARS',
      smoothies: 'SMOOTHIES',
      more: 'SEE THE GALLERY →',
      quoteOne: "At Monday's, Mondays have *meaning* and *value*.",
      quoteTwo: 'Coffee, juice or something *healthy* for the road. You choose, we make it *now*.',
    },
    favourites: {
      title: ['THE', '*FAVOURITES*'],
      text: 'From the first freddo espresso of the morning to the afternoon juice: what you order most.',
      order: 'ORDER →',
    },
    rewards: {
      label: "MONDAY'S REWARDS",
      title: ['YOUR {free} COFFEE', '*IS ON US*'],
      pointsTitle: ['POINTS ON', '*EVERY* COFFEE'],
      stamps: '{perItem} stamp for every item from: {earnWith}',
      gift: 'FREE',
      pointsRule: '{points} points: {rule}',
      pointsPerEuro: '{points} points for every €1',
      pointsReward: '{points} points = {value} off',
      welcome: '{points} points when you sign up',
      signup: 'SIGN UP →',
      howItWorks: 'HOW IT WORKS',
    },
    franchise: {
      title: "A MONDAY'S",
      accent: '*IN YOUR NEIGHBOURHOOD?*',
      text: 'We are looking for partners who share our love of good coffee. Send us your details and we will call you.',
      cta: "I'M INTERESTED →",
    },
  },
} satisfies Record<Lang, unknown>

/** "Ο 7ος" / "YOUR 7TH": the number of the free coffee. */
export function ordinal(n: number, lang: Lang): string {
  if (lang === 'el') return String(n)
  const suffix =
    n % 100 >= 11 && n % 100 <= 13 ? 'TH' : ({ 1: 'ST', 2: 'ND', 3: 'RD' }[n % 10] ?? 'TH')
  return `${n}${suffix}`
}

/** Fills {placeholders}: fill('ΑΝΟΙΓΕΙ {time}', { time: '07:00' }). */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  )
}
