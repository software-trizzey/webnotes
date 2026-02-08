import type { ReactNode } from 'react'
import type { ContextEntry } from '../../types'
import { formatTimestamp, normalizeSelection } from '../../utils'

type RootProps = {
  children: ReactNode
}

type HeaderProps = {
  title: string
  subtitle: string
  onClose: () => void
}

type FeedProps = {
  children: ReactNode
}

type ItemProps = {
  entry: ContextEntry
}

export const Root = ({ children }: RootProps) => (
  <div className="webnotes-theme panel-shell recents-shell">{children}</div>
)

export const Header = ({ title, subtitle, onClose }: HeaderProps) => (
  <header className="recents-header">
    <div>
      <div className="recents-title">{title}</div>
      <div className="recents-subtitle">{subtitle}</div>
    </div>
    <button className="recents-close" type="button" onClick={onClose}>
      Close
    </button>
  </header>
)

export const Empty = ({ children }: RootProps) => (
  <div className="context-empty">{children}</div>
)

export const Feed = ({ children }: FeedProps) => (
  <div className="context-feed recents-feed">{children}</div>
)

export const Item = ({ entry }: ItemProps) => (
  <a
    className="context-feed-item"
    href={entry.url}
    target="_blank"
    rel="noreferrer"
  >
    <div className="context-feed-title">{entry.title || 'Untitled page'}</div>
    <div className="context-feed-url">{entry.url}</div>
    {entry.selectionText ? (
      <div className="context-feed-snippet">"{normalizeSelection(entry.selectionText)}"</div>
    ) : null}
    <div className="context-feed-time">{formatTimestamp(entry.timestamp)}</div>
  </a>
)
