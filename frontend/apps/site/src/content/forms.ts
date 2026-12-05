/** The contact and franchise forms. Messages are saved in admin and emailed to HQ. */
import type { Lang } from '../lib/paths'

export const forms = {
  el: {
    name: 'Ονοματεπώνυμο',
    email: 'Email',
    phone: 'Τηλέφωνο',
    optional: '(προαιρετικό)',
    area: 'Περιοχή που σας ενδιαφέρει',
    message: 'Μήνυμα',
    send: 'ΑΠΟΣΤΟΛΗ',
    sending: 'ΑΠΟΣΤΕΛΛΕΤΑΙ…',
    required: 'Συμπληρώστε αυτό το πεδίο.',
    badEmail: 'Ελέγξτε το email σας.',
    privacy: 'Χρησιμοποιούμε τα στοιχεία σας μόνο για να σας απαντήσουμε. Δείτε την',
    privacyLink: 'Πολιτική Απορρήτου',
    tooMany: 'Στείλατε πολλά μηνύματα σε λίγη ώρα. Δοκιμάστε ξανά αργότερα ή στείλτε μας email.',
    failed: 'Το μήνυμα δεν στάλθηκε. Δοκιμάστε ξανά ή στείλτε μας email στο',
    sentTitle: ['ΕΥΧΑΡΙΣΤΟΥΜΕ', '*ΠΟΛΥ!*'] as [string, string],
    sent: {
      contact: 'Λάβαμε το μήνυμά σας και θα σας απαντήσουμε σύντομα.',
      franchise: 'Λάβαμε το ενδιαφέρον σας. Θα επικοινωνήσουμε μαζί σας σύντομα.',
    },
  },
  en: {
    name: 'Full name',
    email: 'Email',
    phone: 'Phone',
    optional: '(optional)',
    area: 'Area you are interested in',
    message: 'Message',
    send: 'SEND',
    sending: 'SENDING…',
    required: 'Please fill this in.',
    badEmail: 'Please check your email.',
    privacy: 'We use your details only to reply to you. See our',
    privacyLink: 'Privacy Policy',
    tooMany: 'You sent several messages in a short time. Please try again later, or email us.',
    failed: 'Your message wasn’t sent. Please try again, or email us at',
    sentTitle: ['THANK', '*YOU!*'] as [string, string],
    sent: {
      contact: 'We received your message and will reply soon.',
      franchise: 'We received your interest and will get in touch soon.',
    },
  },
} satisfies Record<Lang, unknown>
