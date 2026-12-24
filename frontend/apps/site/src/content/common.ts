/**
 * Texts on every page (header, menu, footer), in Greek and English.
 * Edit the wording here; the layout is in src/components.
 *
 * Big display texts are written in capitals without accents, the way Greek
 * capitals are written.
 */
import type { Lang } from '../lib/paths'

export const common = {
  el: {
    home: "Monday's, αρχική",
    order: 'ΠΑΡΑΓΓΕΛΙΑ',
    menu: 'Μενού',
    openMenu: 'Άνοιγμα μενού',
    closeMenu: 'Κλείσιμο μενού',
    nav: [
      { label: 'ΑΡΧΙΚΗ', path: '' },
      { label: 'ΣΧΕΤΙΚΑ', path: 'about' },
      { label: 'ΚΑΤΑΣΤΗΜΑΤΑ', path: 'stores' },
      { label: 'REWARDS', path: 'rewards' },
      { label: 'FRANCHISE', path: 'franchise' },
      { label: 'GALLERY', path: 'gallery' },
      { label: 'ΕΠΙΚΟΙΝΩΝΙΑ', path: 'contact' },
    ],
    language: 'Γλώσσα',
    footer: {
      contact: 'ΕΠΙΚΟΙΝΩΝΙΑ',
      social: 'SOCIAL',
      company: "MONDAY'S",
      legal: 'ΝΟΜΙΚΑ',
      app: 'Η ΕΦΑΡΜΟΓΗ',
      appText: 'Παράγγειλε πιο γρήγορα από το κινητό σου και μάζεψε σφραγίδες.',
      links: [
        { label: 'Σχετικά', path: 'about' },
        { label: 'Καταστήματα', path: 'stores' },
        { label: 'Franchise', path: 'franchise' },
        { label: 'Gallery', path: 'gallery' },
      ],
      legalLinks: [
        { label: 'Όροι χρήσης', path: 'legal/terms' },
        { label: 'Προσωπικά δεδομένα', path: 'legal/privacy' },
        { label: 'Cookies', path: 'legal/cookies' },
      ],
      copyright: "© {year} Monday's · It's a happy start",
    },
  },
  en: {
    home: "Monday's, home",
    order: 'ORDER',
    menu: 'Menu',
    openMenu: 'Open the menu',
    closeMenu: 'Close the menu',
    nav: [
      { label: 'HOME', path: '' },
      { label: 'ABOUT', path: 'about' },
      { label: 'STORES', path: 'stores' },
      { label: 'REWARDS', path: 'rewards' },
      { label: 'FRANCHISE', path: 'franchise' },
      { label: 'GALLERY', path: 'gallery' },
      { label: 'CONTACT', path: 'contact' },
    ],
    language: 'Language',
    footer: {
      contact: 'CONTACT',
      social: 'SOCIAL',
      company: "MONDAY'S",
      legal: 'LEGAL',
      app: 'THE APP',
      appText: 'Order faster from your phone and collect stamps.',
      links: [
        { label: 'About', path: 'about' },
        { label: 'Stores', path: 'stores' },
        { label: 'Franchise', path: 'franchise' },
        { label: 'Gallery', path: 'gallery' },
      ],
      legalLinks: [
        { label: 'Terms of use', path: 'legal/terms' },
        { label: 'Privacy', path: 'legal/privacy' },
        { label: 'Cookies', path: 'legal/cookies' },
      ],
      copyright: "© {year} Monday's · It's a happy start",
    },
  },
} satisfies Record<Lang, unknown>
