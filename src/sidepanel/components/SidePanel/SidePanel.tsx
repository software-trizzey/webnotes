import type { ReactNode, RefObject } from 'react'

type RootProps = {
  children: ReactNode
}

type BrandProps = {
  title: string
  subtitle?: string
  url?: string
  actions?: ReactNode
}

type ActionsProps = {
  onExport: () => void
  onClose: () => void
}

type MetaProps = {
  editedLabel: string
  saveState: 'idle' | 'saving' | 'saved'
  saveLabel: string
}

type EditorProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  inputRef?: RefObject<HTMLTextAreaElement | null>
}

type ContextStatusProps = {
  detail: string
  timestampLabel: string
  count: number
  onOpen: () => void
  title?: string
}

export const Root = ({ children }: RootProps) => (
  <div className="webnotes-theme panel-shell">{children}</div>
)

export const Header = ({ children }: RootProps) => (
  <header className="panel-header">{children}</header>
)

export const Brand = ({ title, subtitle, url, actions }: BrandProps) => (
  <div className="brand">
    <div className="brand-row">
      <div className="brand-title">{title}</div>
      {actions ? <div className="panel-actions">{actions}</div> : null}
    </div>
    {subtitle ? <div className="brand-subtitle">{subtitle}</div> : null}
    {url ? <div className="brand-url">{url}</div> : null}
  </div>
)

export const Actions = ({ onExport, onClose }: ActionsProps) => (
  <>
    <button className="export-button" onClick={onExport}>
      Export
    </button>
    <button className="close-button" onClick={onClose} aria-label="Close sidebar">
      x
    </button>
  </>
)

export const Meta = ({ editedLabel, saveLabel, saveState }: MetaProps) => (
  <section className="meta-row">
    <div className="meta-inline">
      <span className="meta-label">Edited</span>
      <span className="meta-value">{editedLabel}</span>
    </div>
    <div className={`save-pill ${saveState}`}>
      {saveLabel}
    </div>
  </section>
)

export const Editor = ({ value, onChange, placeholder, inputRef }: EditorProps) => (
  <main className="editor-wrap">
    <textarea
      ref={inputRef}
      className="editor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      spellCheck
    />
  </main>
)

export const ContextStatus = ({ detail, timestampLabel, count, onOpen, title }: ContextStatusProps) => (
  <section className="context-wrap">
    <button
      className="context-statusbar"
      type="button"
      onClick={onOpen}
      aria-label="Open recent captures"
    >
      <div className="context-status-left">
        <div className="context-status-title">{title ?? 'Recent captures'}</div>
        <div className="context-status-detail">{detail}</div>
      </div>
      <div className="context-status-right">
        <div className="context-status-time">{timestampLabel}</div>
        <div className="context-status-count">{count}</div>
      </div>
    </button>
  </section>
)
