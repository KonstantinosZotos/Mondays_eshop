/** The HTML id of a category's section, used by the category bar to scroll to it. */
export function categoryElementId(slug: string): string {
  return `category-${slug}`
}
