/**
 * The "Rewards" page. The numbers ({stamps}, {months}...) come from the
 * loyalty settings in admin, so the page never promises something that
 * isn't set.
 */
import type { Lang } from '../lib/paths'

export const rewards = {
  el: {
    title: "Monday's Rewards · σφραγίδες και πόντοι",
    description:
      'Κάθε online παραγγελία στα Monday’s ανταμείβεται: σφραγίδες για δωρεάν καφέ και πόντοι για έκπτωση.',
    label: "MONDAY'S REWARDS",
    intro: 'Κάθε online παραγγελία σας ανταμείβεται, με σφραγίδες και πόντους.',
    stepsLabel: 'ΠΩΣ ΛΕΙΤΟΥΡΓΕΙ',
    steps: [
      {
        title: 'ΚΑΝΕ ΛΟΓΑΡΙΑΣΜΟ',
        text: 'Στην online παραγγελία, με το email σας. Μία φορά αρκεί.',
      },
      { title: 'ΠΑΡΑΓΓΕΙΛΕ ONLINE', text: 'Για παραλαβή ή delivery, από όποιο κατάστημα θέλετε.' },
      {
        title: 'ΚΕΡΔΙΣΕ',
        text: 'Σφραγίδες και πόντοι μπαίνουν μόλις ολοκληρωθεί η παραγγελία σας.',
      },
    ],
    stampsLabel: 'ΚΑΡΤΑ ΣΦΡΑΓΙΔΩΝ',
    stampsHow:
      'Με {stamps} σφραγίδες, το επόμενο από: {rewards} είναι δωρεάν. Εφαρμόζεται αυτόματα στο καλάθι σας, ή το κρατάτε για αργότερα.',
    pointsLabel: 'ΠΟΝΤΟΙ',
    pointsTitle: ['ΠΟΝΤΟΙ ΠΟΥ', '*ΓΙΝΟΝΤΑΙ* ΕΚΠΤΩΣΗ'] as [string, string],
    pointsHow: 'Τους πόντους σας τους εξαργυρώνετε στο ταμείο της online παραγγελίας.',
    expiry: 'Οι πόντοι λήγουν αν περάσουν {months} μήνες χωρίς παραγγελία.',
    account: 'Τις σφραγίδες και τους πόντους σας τους βλέπετε στον λογαριασμό σας.',
    signup: 'ΚΑΝΕ ΛΟΓΑΡΙΑΣΜΟ →',
    myAccount: 'Ο ΛΟΓΑΡΙΑΣΜΟΣ ΜΟΥ',
    none: 'Αυτή τη στιγμή δεν τρέχει κάποιο πρόγραμμα επιβράβευσης. Ξαναρχόμαστε σύντομα!',
  },
  en: {
    title: "Monday's Rewards · stamps and points",
    description:
      'Every online order at Monday’s is rewarded: stamps for a free coffee and points for a discount.',
    label: "MONDAY'S REWARDS",
    intro: 'Every online order is rewarded, with stamps and points.',
    stepsLabel: 'HOW IT WORKS',
    steps: [
      { title: 'SIGN UP', text: 'In the online ordering app, with your email. Once is enough.' },
      { title: 'ORDER ONLINE', text: 'For pickup or delivery, from any store.' },
      { title: 'EARN', text: 'Stamps and points are added as soon as your order is completed.' },
    ],
    stampsLabel: 'STAMP CARD',
    stampsHow:
      'With {stamps} stamps, your next one from: {rewards} is free. It is applied to your cart automatically, or you can keep it for later.',
    pointsLabel: 'POINTS',
    pointsTitle: ['POINTS THAT', '*BECOME* A DISCOUNT'] as [string, string],
    pointsHow: 'Spend your points at checkout in the online ordering app.',
    expiry: 'Points expire after {months} months without an order.',
    account: 'You can see your stamps and points in your account.',
    signup: 'SIGN UP →',
    myAccount: 'MY ACCOUNT',
    none: 'No rewards scheme is running right now. Back soon!',
  },
} satisfies Record<Lang, unknown>
