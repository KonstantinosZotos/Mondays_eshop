/**
 * Texts about the stores, used on the home page, the stores page, each
 * store's page and the contact page. Store names, addresses and hours come
 * from the API (admin).
 */
import type { Lang } from '../lib/paths'

export const storesText = {
  el: {
    label: 'ΚΑΤΑΣΤΗΜΑΤΑ',
    everyDay: 'ΑΝΟΙΧΤΑ ΚΑΘΕ ΜΕΡΑ {hours}',
    open: 'ΑΝΟΙΧΤΟ ΤΩΡΑ',
    closed: 'ΚΛΕΙΣΤΟ',
    opensAt: 'ΚΛΕΙΣΤΟ · ΑΝΟΙΓΕΙ {time}',
    order: 'ΠΑΡΑΓΓΕΙΛΕ',
    directions: 'ΟΔΗΓΙΕΣ',
    details: 'ΣΤΟΙΧΕΙΑ',
    // the API numbers days from Monday = 0
    days: ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'],
    closedDay: 'Κλειστά',
    pickup: 'Παραλαβή',
    delivery: 'Delivery',
    // the stores page
    page: {
      title: "Καταστήματα · Monday's",
      description:
        'Τα καταστήματα Monday’s στην Αθήνα: διευθύνσεις, τηλέφωνα, ωράριο. Παράγγειλε online για παραλαβή ή delivery.',
      label: 'ΚΑΤΑΣΤΗΜΑΤΑ',
      title1: 'ΒΡΕΙΤΕ',
      title2: '*ΜΑΣ*',
      intro: 'Περάστε από το πλησιέστερο Monday’s ή παραγγείλτε online για παραλαβή ή delivery.',
    },
    // each store's page
    store: {
      title: "Monday's {name} · {address}",
      description:
        "Monday's {name}: {address}, τηλ. {phone}. Ωράριο, οδηγίες και online παραγγελία για παραλαβή ή delivery.",
      label: 'ΚΑΤΑΣΤΗΜΑ',
      hours: 'ΩΡΑΡΙΟ',
      contact: 'ΕΠΙΚΟΙΝΩΝΙΑ',
      orderHere: 'ΠΑΡΑΓΓΕΙΛΕ ΑΠΟ ΑΥΤΟ ΤΟ ΚΑΤΑΣΤΗΜΑ →',
      offers: 'Online παραγγελία',
      others: 'ΑΛΛΑ ΚΑΤΑΣΤΗΜΑΤΑ',
      today: 'σήμερα',
    },
  },
  en: {
    label: 'STORES',
    everyDay: 'OPEN EVERY DAY {hours}',
    open: 'OPEN NOW',
    closed: 'CLOSED',
    opensAt: 'CLOSED · OPENS {time}',
    order: 'ORDER',
    directions: 'DIRECTIONS',
    details: 'DETAILS',
    days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    closedDay: 'Closed',
    pickup: 'Pickup',
    delivery: 'Delivery',
    page: {
      title: "Stores · Monday's",
      description:
        'Monday’s stores in Athens: addresses, phone numbers, opening hours. Order online for pickup or delivery.',
      label: 'STORES',
      title1: 'FIND',
      title2: '*US*',
      intro: 'Drop by your nearest Monday’s, or order online for pickup or delivery.',
    },
    store: {
      title: "Monday's {name} · {address}",
      description:
        "Monday's {name}: {address}, tel. {phone}. Opening hours, directions and online ordering for pickup or delivery.",
      label: 'STORE',
      hours: 'OPENING HOURS',
      contact: 'CONTACT',
      orderHere: 'ORDER FROM THIS STORE →',
      offers: 'Online ordering',
      others: 'OTHER STORES',
      today: 'today',
    },
  },
} satisfies Record<Lang, unknown>
