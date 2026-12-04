import type { MenuCategory } from '@mondays/api'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { categoryElementId } from './categoryElementId'

/**
 * The bar of categories that sticks to the top while scrolling. Clicking one
 * scrolls to it; the category being read is highlighted.
 */
export function CategoryNav({ categories }: { categories: MenuCategory[] }) {
  const { t } = useTranslation()
  const active = useActiveSection(categories.map((c) => categoryElementId(c.slug)))

  return (
    <nav
      aria-label={t('menu.categories')}
      className="sticky top-0 z-10 -mx-4 border-b border-stone-200 bg-stone-50/95 px-4 py-3 backdrop-blur"
    >
      <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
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
      // A thin band near the top of the screen: the section crossing it is "active".
      { rootMargin: '-80px 0px -70% 0px' },
    )
    for (const id of key.split(',')) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [key])

  return active
}
