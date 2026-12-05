import { Fragment } from 'react'
import { Link } from 'react-router'

/**
 * The legal texts are kept as simple Markdown (src/content/legal/*.md):
 * "## " a heading, "- " a list item, anything else a paragraph, and
 * [text](address) a link. Enough for these documents, without a library.
 */
export function LegalText({ markdown }: { markdown: string }) {
  const blocks = markdown
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
  const out: React.ReactNode[] = []
  let list: string[] = []
  const flushList = () => {
    if (list.length)
      out.push(
        <ul key={`list-${out.length}`}>
          {list.map((item, i) => (
            <li key={i}>{inline(item)}</li>
          ))}
        </ul>,
      )
    list = []
  }
  for (const block of blocks) {
    if (block.startsWith('- ')) {
      list.push(block.slice(2))
      continue
    }
    flushList()
    if (block.startsWith('## ')) out.push(<h2 key={out.length}>{inline(block.slice(3))}</h2>)
    else out.push(<p key={out.length}>{inline(block)}</p>)
  }
  flushList()
  return <div className="legal-text">{out}</div>
}

/** Text with [links](address): our pages open inside the site, others in a new tab. */
function inline(text: string) {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((piece, i) => {
    const link = piece.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (!link) return <Fragment key={i}>{piece}</Fragment>
    const [, label, href] = link
    if (href.startsWith('/'))
      return (
        <Link key={i} to={href}>
          {label}
        </Link>
      )
    const external = href.startsWith('http')
    return (
      <a
        key={i}
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {label}
      </a>
    )
  })
}
