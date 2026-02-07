import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { APP_NAME } from '../constants/config'
import '../styles/theme.css'
import './App.css'

type ContextEntry = {
  title: string
  url: string
  timestamp: number
  selectionText?: string
}

type PageNote = {
  note: string
  createdAt: number | null
  updatedAt: number | null
  contexts: ContextEntry[]
  title: string
  url: string
  lastSelectionHash?: string | null
}

type StorageShape = {
  pageNotes: Record<string, PageNote>
}

type PageContext = {
  title: string
  url: string
  canonicalUrl?: string
  selectionText?: string
}

type PageInfo = {
  key: string
  title: string
  url: string
}

const STORAGE_KEY = 'webnotesPageNotes'

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
])

const formatTimestamp = (timestamp: number | null) => {
  if (!timestamp) return 'Not yet'
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp))
}

const mergeContext = (entry: ContextEntry, previous: ContextEntry[]) => {
  if (previous.length === 0) return [entry]
  const [latest, ...rest] = previous
  const latestSelection = normalizeSelection(latest.selectionText ?? '')
  const nextSelection = normalizeSelection(entry.selectionText ?? '')
  const samePage = latest.url === entry.url
  const sameSelection = Boolean(latestSelection)
    && Boolean(nextSelection)
    && latestSelection === nextSelection
  if (samePage && (!nextSelection || sameSelection)) {
    return [entry, ...rest]
  }
  return [entry, ...previous]
}

const formatTimestampForExport = (timestamp: number | null) => {
  if (!timestamp) return 'Not yet'
  return new Date(timestamp).toLocaleString('en-US')
}

const normalizeSelection = (selection: string) => selection.replace(/\s+/g, ' ').trim()

const isTrackingParam = (param: string) => param.startsWith('utm_') || TRACKING_PARAMS.has(param)

const normalizeUrl = (rawUrl: string) => {
  try {
    const url = new URL(rawUrl)
    url.hash = ''
    const params = new URLSearchParams()
    const entries = Array.from(url.searchParams.entries())
      .filter(([key]) => !isTrackingParam(key.toLowerCase()))
      .sort(([aKey, aValue], [bKey, bValue]) => {
        if (aKey === bKey) return aValue.localeCompare(bValue)
        return aKey.localeCompare(bKey)
      })
    entries.forEach(([key, value]) => params.append(key, value))
    url.search = params.toString()
    return url.toString()
  } catch {
    return rawUrl
  }
}

const slugify = (value: string) => {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
  return slug.slice(0, 48)
}

const getPageInfo = (context: PageContext): PageInfo => {
  const url = context.canonicalUrl ?? context.url
  return {
    key: normalizeUrl(url),
    title: context.title,
    url,
  }
}

const buildSelectionBlock = (entry: ContextEntry) => {
  const selection = entry.selectionText?.trim()
  if (!selection) return ''
  const quoted = selection
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n')
  const sourceLine = `- Source: [${entry.title}](${entry.url}) (${formatTimestampForExport(entry.timestamp)})`
  return `${quoted}\n${sourceLine}`
}

const buildSelectionHash = (entry: ContextEntry) => {
  const selection = entry.selectionText?.trim()
  if (!selection) return null
  return `${entry.url}::${normalizeSelection(selection)}`
}

const buildExportMarkdown = (record: PageNote) => {
  const headerLines = [
    '# WebNotes',
    `Page: ${record.title || 'Untitled'}`,
    `URL: ${record.url || 'Unknown'}`,
    `Created: ${formatTimestampForExport(record.createdAt)}`,
    `Last edited: ${formatTimestampForExport(record.updatedAt)}`,
    '',
    '## Notes',
    record.note.trim() ? record.note : '_(empty)_',
    '',
    '## Context Log',
  ]

  const contextLines = record.contexts.length
    ? record.contexts.flatMap((entry) => {
      const baseLine = `- [${entry.title}](${entry.url}) - ${formatTimestampForExport(entry.timestamp)}`
      const selection = entry.selectionText?.trim()
      if (!selection) return [baseLine]
      return [
        baseLine,
        `  - Snippet: "${normalizeSelection(selection)}"`,
      ]
    })
    : ['- (none)']

  return [...headerLines, ...contextLines, ''].join('\n')
}

const fetchContext = () => new Promise<PageContext | null>((resolve) => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tabId = tabs[0]?.id
    if (!tabId) {
      resolve(null)
      return
    }

    chrome.tabs.sendMessage(tabId, { type: 'webnotes-context' }, (response) => {
      if (chrome.runtime.lastError) {
        resolve(null)
        return
      }

      if (!response?.title || !response?.url) {
        resolve(null)
        return
      }

      resolve({
        title: response.title,
        url: response.url,
        selectionText: typeof response.selectionText === 'string' ? response.selectionText : undefined,
        canonicalUrl: typeof response.canonicalUrl === 'string' ? response.canonicalUrl : undefined,
      })
    })
  })
})

export default function App() {
  const [note, setNote] = useState('')
  const [createdAt, setCreatedAt] = useState<number | null>(null)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [contexts, setContexts] = useState<ContextEntry[]>([])
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [isReady, setIsReady] = useState(false)
  const [isContextOpen, setIsContextOpen] = useState(false)
  const [pageTitle, setPageTitle] = useState('')
  const [pageUrl, setPageUrl] = useState('')
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const panelWindowId = useRef<number | null>(null)
  const pageKeyRef = useRef<string | null>(null)
  const pageNotesRef = useRef<Record<string, PageNote>>({})
  const noteStateRef = useRef(note)
  const createdAtRef = useRef<number | null>(createdAt)
  const updatedAtRef = useRef<number | null>(updatedAt)
  const contextsRef = useRef<ContextEntry[]>(contexts)
  const lastSelectionHashRef = useRef<string | null>(null)
  const skipInitialSave = useRef(true)

  const persistPageNotes = useCallback((nextNotes: Record<string, PageNote>) => {
    pageNotesRef.current = nextNotes
    chrome.storage.local.set({ [STORAGE_KEY]: { pageNotes: nextNotes } })
  }, [])

  const persistCurrentPageNote = useCallback((record: PageNote) => {
    const pageKey = pageKeyRef.current
    if (!pageKey) return
    persistPageNotes({
      ...pageNotesRef.current,
      [pageKey]: record,
    })
  }, [persistPageNotes])

  const buildContextEntry = (context: PageContext, url: string): ContextEntry => ({
    title: context.title,
    url,
    timestamp: Date.now(),
    selectionText: context.selectionText?.trim() || undefined,
  })

  const applyContextCapture = useCallback((context: PageContext) => {
    const pageKey = pageKeyRef.current
    if (!pageKey) return
    const pageLink = context.canonicalUrl ?? context.url
    const entry = buildContextEntry(context, pageLink)
    const selectionHash = buildSelectionHash(entry)
    const shouldCaptureSelection = selectionHash && selectionHash !== lastSelectionHashRef.current
    let nextNote = noteStateRef.current
    let noteChanged = false

    if (shouldCaptureSelection) {
      const block = buildSelectionBlock(entry)
      if (block) {
        const trimmed = nextNote.trimEnd()
        nextNote = trimmed ? `${trimmed}\n\n${block}\n` : `${block}\n`
        noteChanged = true
        lastSelectionHashRef.current = selectionHash
        noteStateRef.current = nextNote
        setNote(nextNote)
      }
    }

    const nextContexts = mergeContext(entry, contextsRef.current)
    setContexts(nextContexts)
    contextsRef.current = nextContexts

    const now = Date.now()
    let nextCreatedAt = createdAtRef.current
    let nextUpdatedAt = updatedAtRef.current
    if (noteChanged) {
      if (!nextCreatedAt && nextNote.trim()) {
        nextCreatedAt = now
        setCreatedAt(nextCreatedAt)
        createdAtRef.current = nextCreatedAt
      }
      nextUpdatedAt = now
      setUpdatedAt(nextUpdatedAt)
      updatedAtRef.current = nextUpdatedAt
    }

    const record: PageNote = {
      note: nextNote,
      createdAt: nextCreatedAt,
      updatedAt: nextUpdatedAt,
      contexts: nextContexts,
      title: context.title,
      url: pageLink,
      lastSelectionHash: lastSelectionHashRef.current,
    }
    persistCurrentPageNote(record)
  }, [persistCurrentPageNote])

  const loadPageNote = useCallback((context: PageContext) => {
    const pageInfo = getPageInfo(context)
    pageKeyRef.current = pageInfo.key
    setPageTitle(pageInfo.title)
    setPageUrl(pageInfo.url)
    skipInitialSave.current = true

    chrome.storage.local.get([STORAGE_KEY], (result) => {
      const store = result[STORAGE_KEY] as StorageShape | undefined
      const pageNotes = store?.pageNotes ?? {}
      pageNotesRef.current = pageNotes

      const existing = pageNotes[pageInfo.key]
      const pageNote: PageNote = existing ? {
        ...existing,
        title: pageInfo.title,
        url: pageInfo.url,
      } : {
        note: '',
        createdAt: null,
        updatedAt: null,
        contexts: [],
        title: pageInfo.title,
        url: pageInfo.url,
        lastSelectionHash: null,
      }

      setNote(pageNote.note)
      setCreatedAt(pageNote.createdAt)
      setUpdatedAt(pageNote.updatedAt)
      setContexts(pageNote.contexts)
      noteStateRef.current = pageNote.note
      createdAtRef.current = pageNote.createdAt
      updatedAtRef.current = pageNote.updatedAt
      contextsRef.current = pageNote.contexts
      lastSelectionHashRef.current = pageNote.lastSelectionHash ?? null
      setIsReady(true)
      setSaveState('idle')

      persistCurrentPageNote(pageNote)
      applyContextCapture(context)
    })
  }, [applyContextCapture, persistCurrentPageNote])

  useEffect(() => {
    fetchContext().then((context) => {
      if (!context) return
      loadPageNote(context)
    })
  }, [loadPageNote])

  useEffect(() => {
    const focusInput = () => noteRef.current?.focus()
    focusInput()
    window.addEventListener('focus', focusInput)
    return () => window.removeEventListener('focus', focusInput)
  }, [])

  useEffect(() => {
    chrome.windows.getCurrent((windowInfo) => {
      if (windowInfo.id === undefined) return
      panelWindowId.current = windowInfo.id
    })
  }, [])

  useEffect(() => {
    noteStateRef.current = note
  }, [note])

  useEffect(() => {
    createdAtRef.current = createdAt
  }, [createdAt])

  useEffect(() => {
    updatedAtRef.current = updatedAt
  }, [updatedAt])

  useEffect(() => {
    contextsRef.current = contexts
  }, [contexts])

  useEffect(() => {
    if (!isReady) return
    fetchContext().then((context) => {
      if (!context) return
      const pageInfo = getPageInfo(context)
      if (pageKeyRef.current && pageInfo.key !== pageKeyRef.current) {
        loadPageNote(context)
        return
      }
      setPageTitle(pageInfo.title)
      setPageUrl(pageInfo.url)
      applyContextCapture(context)
    })
  }, [applyContextCapture, isReady, loadPageNote])

  useEffect(() => {
    if (!isReady) return
    if (skipInitialSave.current) {
      skipInitialSave.current = false
      return
    }

    const handle = window.setTimeout(() => {
      const now = Date.now()
      setSaveState('saving')
      const currentNote = noteStateRef.current
      const nextCreatedAt = createdAtRef.current ?? (currentNote.trim() ? now : null)
      const nextUpdatedAt = currentNote.trim() ? now : updatedAtRef.current
      const record: PageNote = {
        note: currentNote,
        createdAt: nextCreatedAt,
        updatedAt: nextUpdatedAt,
        contexts: contextsRef.current,
        title: pageTitle || 'Untitled',
        url: pageUrl || '',
        lastSelectionHash: lastSelectionHashRef.current,
      }

      setCreatedAt(nextCreatedAt)
      setUpdatedAt(nextUpdatedAt)
      createdAtRef.current = nextCreatedAt
      updatedAtRef.current = nextUpdatedAt

      persistCurrentPageNote(record)
      setSaveState('saved')
      window.setTimeout(() => setSaveState('idle'), 1200)
    }, 700)

    return () => window.clearTimeout(handle)
  }, [note, isReady, pageTitle, pageUrl, persistCurrentPageNote])

  const saveLabel = useMemo(() => {
    if (saveState === 'saving') return 'Saving...'
    if (saveState === 'saved') return 'Saved'
    return 'Idle'
  }, [saveState])

  const saveNow = useCallback(async () => {
    const now = Date.now()
    setSaveState('saving')
    const currentNote = noteStateRef.current
    const nextCreatedAt = createdAtRef.current ?? (currentNote.trim() ? now : null)
    const nextUpdatedAt = currentNote.trim() ? now : updatedAtRef.current
    const record: PageNote = {
      note: currentNote,
      createdAt: nextCreatedAt,
      updatedAt: nextUpdatedAt,
      contexts: contextsRef.current,
      title: pageTitle || 'Untitled',
      url: pageUrl || '',
      lastSelectionHash: lastSelectionHashRef.current,
    }

    return new Promise<void>((resolve) => {
      persistCurrentPageNote(record)
      setCreatedAt(nextCreatedAt)
      setUpdatedAt(nextUpdatedAt)
      createdAtRef.current = nextCreatedAt
      updatedAtRef.current = nextUpdatedAt
      setSaveState('saved')
      window.setTimeout(() => setSaveState('idle'), 1200)
      resolve()
    })
  }, [pageTitle, pageUrl, persistCurrentPageNote])

  const closePanel = useCallback(() => {
    const windowId = panelWindowId.current
    if (windowId === null) {
      window.close()
      return
    }

    if (chrome.sidePanel?.close) {
      chrome.sidePanel.close({ windowId }, () => {
        window.close()
      })
      return
    }

    window.close()
  }, [])

  const handleClose = useCallback(async () => {
    await saveNow()
    closePanel()
  }, [saveNow, closePanel])

  useEffect(() => {
    const handleMessage = (
      message: { action?: string; windowId?: number },
      _sender: chrome.runtime.MessageSender,
      sendResponse?: (response?: { handled: boolean }) => void,
    ) => {
      if (message?.action !== 'requestClose') return
      const isSameWindow = message.windowId === undefined
        || panelWindowId.current === null
        || message.windowId === panelWindowId.current
      if (!isSameWindow) {
        sendResponse?.({ handled: false })
        return
      }
      sendResponse?.({ handled: true })
      handleClose()
    }

    chrome.runtime.onMessage.addListener(handleMessage)
    return () => chrome.runtime.onMessage.removeListener(handleMessage)
  }, [handleClose])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      const isMacShortcut = event.metaKey && event.shiftKey && key === 'l'
      const isWindowsShortcut = event.ctrlKey && event.shiftKey && key === 'l'
      if (isMacShortcut || isWindowsShortcut) {
        event.preventDefault()
        handleClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleClose])

  const handleExport = () => {
    const record: PageNote = {
      note,
      createdAt,
      updatedAt,
      contexts,
      title: pageTitle || 'Untitled',
      url: pageUrl || '',
      lastSelectionHash: lastSelectionHashRef.current,
    }
    const markdown = buildExportMarkdown(record)
    const blob = new Blob([markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    const slug = slugify(record.title || 'page') || 'page'
    link.download = `webnotes-${slug}-${timestamp}.md`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const latestContext = contexts[0]
  const statusDetail = (() => {
    if (!latestContext) return 'No captures yet'
    const selection = latestContext.selectionText?.trim()
    if (selection) {
      return `Last: "${normalizeSelection(selection)}"`
    }
    if (latestContext.title) return `Last: ${latestContext.title}`
    return `Last: ${latestContext.url}`
  })()
  const statusTimestamp = latestContext
    ? formatTimestamp(latestContext.timestamp)
    : 'No activity yet'
  const captureCountLabel = contexts.length === 1
    ? '1 capture'
    : `${contexts.length} captures`

  return (
    <div className="webnotes-theme panel-shell">
      <header className="panel-header">
        <div className="brand">
          <div className="brand-row">
            <div className="brand-title">{APP_NAME}</div>
            <div className="panel-actions">
              <button className="export-button" onClick={handleExport}>
                Export
              </button>
              <button className="close-button" onClick={handleClose} aria-label="Close sidebar">
                x
              </button>
            </div>
          </div>
          {/* <div className="brand-subtitle">{pageTitle || 'Current page'}</div> */}
          {/* {pageUrl ? (
            <div className="brand-url">{pageUrl}</div>
          ) : null} */}
        </div>
      </header>

      <section className="meta-row">
        <div className="meta-inline">
          <span className="meta-label">Edited</span>
          <span className="meta-value">{formatTimestamp(updatedAt)}</span>
        </div>
        <div className={`save-pill ${saveState}`}>
          {saveLabel}
        </div>
      </section>

      <main className="editor-wrap">
        <textarea
          ref={noteRef}
          className="editor"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Start writing in markdown..."
          spellCheck
        />
      </main>

      <section className="context-wrap">
        <button
          className="context-statusbar"
          type="button"
          onClick={() => setIsContextOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={isContextOpen}
          aria-controls="recent-captures"
        >
          <div className="context-status-left">
            <div className="context-status-title">Recent captures</div>
            <div className="context-status-detail">{statusDetail}</div>
          </div>
          <div className="context-status-right">
            <div className="context-status-time">{statusTimestamp}</div>
            <div className="context-status-count">{contexts.length}</div>
          </div>
        </button>

        {isContextOpen ? (
          <div className="context-overlay" onClick={() => setIsContextOpen(false)}>
            <div
              className="context-popover"
              role="dialog"
              aria-label="Recent captures"
              id="recent-captures"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="context-popover-header">
                <div>
                  <div className="context-popover-title">Recent captures</div>
                  <div className="context-popover-subtitle">{captureCountLabel} from this page</div>
                </div>
                <button
                  className="context-popover-close"
                  type="button"
                  onClick={() => setIsContextOpen(false)}
                >
                  Close
                </button>
              </div>

              {contexts.length === 0 ? (
                <div className="context-empty">No captures yet for this page.</div>
              ) : (
                <div className="context-feed">
                  {contexts.map((entry) => (
                    <a
                      key={`${entry.timestamp}-${entry.url}`}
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
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )
}
