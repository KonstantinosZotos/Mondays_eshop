/**
 * The "Franchise" page. The Greek text is the current mondayscafe.gr's.
 * The interest form arrives in step 11c; until then the button opens an email.
 */
import type { Lang } from '../lib/paths'

export const franchise = {
  el: {
    title: "Franchise · Monday's",
    description:
      'Πρόταση συνεργασίας franchise με τα Monday’s: μηδενικά entry fees, marketing fees και royalties, έτοιμα καταστήματα σε τιμή κόστους.',
    label: 'FRANCHISE',
    heroTitle: ["ΕΝΑ MONDAY'S", '*ΣΤΗ ΓΕΙΤΟΝΙΑ ΣΟΥ;*'] as [string, string],
    intro: 'Πρόταση συνεργασίας.',
    vision: {
      label: 'ΟΡΑΜΑ',
      text: 'Ο στόχος των Monday’s είναι ένα ευχάριστο ξεκίνημα κάθε Δευτέρα, και όχι μόνο, για μία καινούργια και γεμάτη ενέργεια εβδομάδα. Με τους 100% φυσικούς χυμούς και γρανίτες, τις ξεχωριστές ποικιλίες καφέ και τα υγιεινά σνακ, όπου ανοίγουν τα Monday’s αποτελούν μέρος της καθημερινής ρουτίνας μας και μας παρέχουν ένα ευχάριστο ξεκίνημα.',
    },
    strategy: {
      label: 'ΣΤΡΑΤΗΓΙΚΗ ΑΝΑΠΤΥΞΗΣ',
      title: ['ΧΩΡΙΣ', '*ΡΙΣΚΟ*'] as [string, string],
      paragraphs: [
        'Η στρατηγική ανάπτυξης της μητρικής εταιρείας αφορά στη μίσθωση, κατασκευή και έναρξη λειτουργίας των καταστημάτων. Εκμηδενίζεται το επιχειρηματικό ρίσκο των συνεργατών (franchisees) και ταυτόχρονα θεμελιώνεται η στιβαρή ανάπτυξη της αλυσίδας.',
        'Οι ενδιαφερόμενοι δικαιοδόχοι μπορούν να επιλέξουν κάποιο από τα διαθέσιμα καταστήματα ή να καθορίσουν συγκεκριμένες περιοχές που τους ενδιαφέρουν. Αφού βρεθεί, κατασκευαστεί και λειτουργήσει κατάστημα σε αυτές, μπορούν να το αγοράσουν, πάντα σε τιμή κόστους, χωρίς να επιβαρυνθούν με την υπεραξία που θα έχει δημιουργηθεί.',
      ],
    },
    benefits: {
      label: 'ΠΡΟΝΟΜΙΑ FRANCHISE',
      items: [
        'All day concept',
        'Μηδενικά entry fees, marketing fees & royalties',
        'Ευρεία γκάμα προϊόντων',
        'Προϊόντα σε άριστη ποιότητα και σε πολύ καλές τιμές',
        'Online παραγγελίες μέσω ιστοσελίδας',
        'Κορυφαίος επαγγελματικός εξοπλισμός',
        'Πολυετής εξειδίκευση στην καφεστίαση',
        'Πλήρης κάλυψη συντήρησης και εξυπηρέτησης σε κάθε τεχνικό πρόβλημα',
        'Αρχική και συνεχής εκπαίδευση',
        'Δυνατές προωθητικές ενέργειες στα κοινωνικά δίκτυα',
        'Συνεχής τεχνική υποστήριξη',
        'Αξιολόγηση και εμπορική μελέτη καταστημάτων προς μίσθωση',
        'Συμπιεσμένη αρχική επένδυση',
        'Δυνατότητα έτοιμου, εν λειτουργία καταστήματος',
      ],
    },
    interest: {
      label: 'ΕΚΔΗΛΩΣΗ ΕΝΔΙΑΦΕΡΟΝΤΟΣ',
      title: ['ΑΣ', '*ΜΙΛΗΣΟΥΜΕ*'] as [string, string],
      text: 'Στείλτε μας τα στοιχεία σας και την περιοχή που σας ενδιαφέρει, και θα επικοινωνήσουμε μαζί σας.',
      email: 'ΣΤΕΙΛΤΕ EMAIL →',
      subject: 'Ενδιαφέρον για franchise',
      or: 'ή καλέστε μας στο',
    },
  },
  en: {
    title: "Franchise · Monday's",
    description:
      'Become a Monday’s franchise partner: zero entry, marketing and royalty fees, ready-made stores at cost price.',
    label: 'FRANCHISE',
    heroTitle: ["A MONDAY'S", '*IN YOUR NEIGHBOURHOOD?*'] as [string, string],
    intro: 'A partnership proposal.',
    vision: {
      label: 'VISION',
      text: 'Monday’s aims to give every Monday, and every other day, a happy start for a new week full of energy. With 100% natural juices and granitas, special coffee varieties and healthy snacks, wherever Monday’s opens it becomes part of the daily routine and gives everyone a happy start.',
    },
    strategy: {
      label: 'GROWTH STRATEGY',
      title: ['WITHOUT', '*THE RISK*'] as [string, string],
      paragraphs: [
        'The parent company leases, builds and opens the stores. This removes the business risk for its franchise partners and builds solid growth for the chain at the same time.',
        'Interested franchisees can choose one of the available stores, or name the areas they are interested in. Once a store has been found, built and opened there, they can buy it, always at cost price, without paying for the added value it has gained.',
      ],
    },
    benefits: {
      label: 'FRANCHISE BENEFITS',
      items: [
        'All-day concept',
        'Zero entry fees, marketing fees & royalties',
        'A wide range of products',
        'Excellent quality products at very good prices',
        'Online ordering through the website',
        'Top professional equipment',
        'Many years of expertise in coffee and food service',
        'Full maintenance and support for every technical problem',
        'Initial and ongoing training',
        'Strong promotion on social media',
        'Ongoing technical support',
        'Assessment and market study of stores to lease',
        'A compact initial investment',
        'The option of a ready, already running store',
      ],
    },
    interest: {
      label: 'EXPRESS YOUR INTEREST',
      title: ["LET'S", '*TALK*'] as [string, string],
      text: 'Send us your details and the area you are interested in, and we will get in touch.',
      email: 'SEND AN EMAIL →',
      subject: 'Franchise enquiry',
      or: 'or call us on',
    },
  },
} satisfies Record<Lang, unknown>
