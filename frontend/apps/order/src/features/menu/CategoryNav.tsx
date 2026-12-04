import type { MenuCategory } from '@mondays/api'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { categoryElementId } from './categoryElementId'

/**
 * The row of categories (kept at the top while scrolling by MenuPage).
 * Clicking one scrolls to it; the category being read is highlighted.
 */
export function CategoryNav({ categories }: { categories: MenuCategory[] }) {
  const { t } = useTranslation()
  const active = useActiveSection(categories.map((c) => categoryElementId(c.slug)))

  return (
    <nav aria-label={t('menu.categories')}>
      {/* Padding so the chips' outlines aren't clipped by the scrolling row; the
          row reaches the bar's edges and fades out on the right, to show it scrolls. */}
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none]">
        {categories.map((category) => {
          const id = categoryElementId(category.slug)
          return (
            <li key={category.slug} className="shrink-0">
              <a
                href={`#${id}`}
                aria-current={active === id ? 'true' : undefined}
                onClick={(event) => {
                  event.preventDefault()
                  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
                }}
                className="block rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-stone-700 ring-1 ring-stone-200 aria-[current]:bg-brand-700 aria-[current]:text-white aria-[current]:ring-brand-700"
              >
                {category.name}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The id of the section nearest the top of the screen (IntersectionObserver). */
function useActiveSection(ids: string[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(ids[0])
  const key = ids.join(',')

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return // e.g. in tests
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting)
        if (visible.length > 0) setActive(visible[0].target.id)
      },
      // A thin band just below the search and categories bar: the section
      // crossing it is "active".
      { rootMargin: '-130px 0px -65% 0px' },
    )
    for (const id of key.split(',')) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [key])

  // After a search hides the active category, highlight the first one left.
  return active !== undefined && ids.includes(active) ? active : ids[0]
}
