import { screen } from '@testing-library/react-native'

type Node = NonNullable<typeof screen.root>

/** The tab page's pull-to-refresh (React Native's jest mock keeps no testID on it). */
export function refreshControl(): Node {
  const find = (node: Node): Node | undefined => {
    if (node.type === 'RCTRefreshControl') return node
    for (const child of node.children) {
      if (typeof child !== 'string') {
        const found = find(child)
        if (found) return found
      }
    }
    return undefined
  }
  const found = screen.root && find(screen.root)
  if (!found) throw new Error('no RefreshControl on the screen')
  return found
}
