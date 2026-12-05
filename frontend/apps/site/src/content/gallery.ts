/** The "Gallery" page. The photos, videos and their descriptions are managed in admin. */
import type { Lang } from '../lib/paths'

export const gallery = {
  el: {
    title: "Gallery · Monday's",
    description: 'Στιγμές από τα Monday’s: ο καφές, οι χυμοί, τα σνακ, η ομάδα και οι βραδιές μας.',
    label: 'GALLERY',
    heroTitle: ['ΣΤΙΓΜΕΣ ΣΤΟ', "*MONDAY'S*"] as [string, string],
    intro: 'Ο καφές, οι χυμοί, τα σνακ, η ομάδα και οι βραδιές μας.',
    open: 'Άνοιγμα φωτογραφίας: {alt}',
    openVideo: 'Άνοιγμα βίντεο: {alt}',
    close: 'Κλείσιμο',
    previous: 'Προηγούμενη',
    next: 'Επόμενη',
    counter: '{n} / {total}',
  },
  en: {
    title: "Gallery · Monday's",
    description:
      'Moments at Monday’s: the coffee, the juices, the snacks, the team and our evenings.',
    label: 'GALLERY',
    heroTitle: ['MOMENTS AT', "*MONDAY'S*"] as [string, string],
    intro: 'The coffee, the juices, the snacks, the team and our evenings.',
    open: 'Open photo: {alt}',
    openVideo: 'Play video: {alt}',
    close: 'Close',
    previous: 'Previous',
    next: 'Next',
    counter: '{n} / {total}',
  },
} satisfies Record<Lang, unknown>
