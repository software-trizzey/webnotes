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

type NoteRecord = {
  note: string
  createdAt: number | null
  updatedAt: number | null
  contexts: ContextEntry[]
  lastSelectionHash?: string | null
}

const STORAGE_KEY = 'webnotes'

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
  if (latest.title === entry.title && latest.url === entry.url) {
    return [entry, ...rest]
  }
  return [entry, ...previous]
}

const formatTimestampForExport = (timestamp: number | null) => {
  if (!timestamp) return 'Not yet'
  return new Date(timestamp).toLocaleString('en-US')
}

const normalizeSelection = (selection: string) => selection.replace(/\s+/g, ' ').trim()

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

const buildExportMarkdown = (record: NoteRecord) => {
  const headerLines = [
    '# WebNotes',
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

const fetchContext = () => new Promise<ContextEntry | null>((resolve) => {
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
        timestamp: Date.now(),
        selectionText: typeof response.selectionText === 'string' ? response.selectionText : undefined,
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
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const panelWindowId = useRef<number | null>(null)
  const noteStateRef = useRef(note)
  const createdAtRef = useRef<number | null>(createdAt)
  const updatedAtRef = useRef<number | null>(updatedAt)
  const contextsRef = useRef<ContextEntry[]>(contexts)
  const lastSelectionHashRef = useRef<string | null>(null)
  const skipInitialSave = useRef(true)

  useEffect(() => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      const record = result[STORAGE_KEY] as NoteRecord | undefined
      if (record) {
        setNote(record.note ?? '')
        setCreatedAt(record.createdAt ?? null)
        setUpdatedAt(record.updatedAt ?? null)
        setContexts(record.contexts ?? [])
        lastSelectionHashRef.current = record.lastSelectionHash ?? null
      }
      setIsReady(true)
    })
  }, [])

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
    fetchContext().then((entry) => {
      if (!entry) return
      const selectionHash = buildSelectionHash(entry)
      const shouldCaptureSelection = selectionHash && selectionHash !== lastSelectionHashRef.current
      let nextNote = noteStateRef.current
      if (shouldCaptureSelection) {
        const block = buildSelectionBlock(entry)
        if (block) {
          const trimmed = nextNote.trimEnd()
          nextNote = trimmed ? `${trimmed}\n\n${block}\n` : `${block}\n`
          noteStateRef.current = nextNote
          setNote(nextNote)
          lastSelectionHashRef.current = selectionHash
        }
      }
      setContexts((previous) => {
        const nextContexts = mergeContext(entry, previous)
        const record: NoteRecord = {
          note: nextNote,
          createdAt: createdAtRef.current,
          updatedAt: updatedAtRef.current,
          contexts: nextContexts,
          lastSelectionHash: lastSelectionHashRef.current,
        }
        chrome.storage.local.set({ [STORAGE_KEY]: record })
        return nextContexts
      })
    })
  }, [isReady])

  useEffect(() => {
    if (!isReady) return
    if (skipInitialSave.current) {
      skipInitialSave.current = false
      return
    }

    const handle = window.setTimeout(async () => {
      const now = Date.now()
      setSaveState('saving')
      const nextCreatedAt = createdAtRef.current ?? (note.trim() ? now : null)
      const entry = await fetchContext()
      const baseContexts = contextsRef.current
      const nextContexts = entry ? mergeContext(entry, baseContexts) : baseContexts
      const record: NoteRecord = {
        note,
        createdAt: nextCreatedAt,
        updatedAt: now,
        contexts: nextContexts,
        lastSelectionHash: lastSelectionHashRef.current,
      }

      setCreatedAt(nextCreatedAt)
      setUpdatedAt(now)
      setContexts(nextContexts)
      createdAtRef.current = nextCreatedAt
      updatedAtRef.current = now
      contextsRef.current = nextContexts

      chrome.storage.local.set({ [STORAGE_KEY]: record }, () => {
        setSaveState('saved')
        window.setTimeout(() => setSaveState('idle'), 1200)
      })
    }, 700)

    return () => window.clearTimeout(handle)
  }, [note, isReady])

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
    const entry = await fetchContext()
    const baseContexts = contextsRef.current
    const nextContexts = entry ? mergeContext(entry, baseContexts) : baseContexts
    const record: NoteRecord = {
      note: currentNote,
      createdAt: nextCreatedAt,
      updatedAt: now,
      contexts: nextContexts,
      lastSelectionHash: lastSelectionHashRef.current,
    }

    return new Promise<void>((resolve) => {
      chrome.storage.local.set({ [STORAGE_KEY]: record }, () => {
        setCreatedAt(nextCreatedAt)
        setUpdatedAt(now)
        setContexts(nextContexts)
        createdAtRef.current = nextCreatedAt
        updatedAtRef.current = now
        contextsRef.current = nextContexts
        setSaveState('saved')
        window.setTimeout(() => setSaveState('idle'), 1200)
        resolve()
      })
    })
  }, [])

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
    const record: NoteRecord = {
      note,
      createdAt,
      updatedAt,
      contexts,
      lastSelectionHash: lastSelectionHashRef.current,
    }
    const markdown = buildExportMarkdown(record)
    const blob = new Blob([markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `webnotes-${new Date().toISOString().slice(0, 10)}.md`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="webnotes-theme panel-shell">
      <header className="panel-header">
        <div className="brand">
          <div className="brand-title">{APP_NAME}</div>
          <div className="brand-subtitle">Global markdown scratch pad</div>
        </div>
        <div className="panel-actions">
          <button className="export-button" onClick={handleExport}>
            Export
          </button>
          <button className="close-button" onClick={handleClose} aria-label="Close sidebar">
            x
          </button>
        </div>
      </header>

      <section className="meta-row">
        <div className="meta-inline">
          <span className="meta-label">Created</span>
          <span className="meta-value">{formatTimestamp(createdAt)}</span>
        </div>
        <div className="meta-inline">
          <span className="meta-label">Last edited</span>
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
        <div className="context-header-row">
          <div className="context-header">Recent context</div>
          <button
            className="context-toggle"
            type="button"
            onClick={() => setIsContextOpen((value) => !value)}
            aria-expanded={isContextOpen}
          >
            {isContextOpen ? 'Hide' : `Show (${contexts.length})`}
          </button>
        </div>
        {isContextOpen ? (
          contexts.length === 0 ? (
            <div className="context-empty">Open a page to capture its title and link.</div>
          ) : (
            <div className="context-list">
              {contexts.map((entry) => (
                <a
                  key={`${entry.timestamp}-${entry.url}`}
                  className="context-item"
                  href={entry.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <div className="context-title">{entry.title}</div>
                  <div className="context-url">{entry.url}</div>
                  {entry.selectionText ? (
                    <div className="context-snippet">"{normalizeSelection(entry.selectionText)}"</div>
                  ) : null}
                  <div className="context-time">{formatTimestamp(entry.timestamp)}</div>
                </a>
              ))}
            </div>
          )
        ) : (
          contexts.length === 0 ? (
            <div className="context-collapsed">Open a page to capture its title and link.</div>
          ) : (
            <a
              className="context-preview"
              href={contexts[0].url}
              target="_blank"
              rel="noreferrer"
            >
              <div className="context-preview-title">{contexts[0].title}</div>
              {contexts[0].selectionText ? (
                <div className="context-preview-snippet">"{normalizeSelection(contexts[0].selectionText)}"</div>
              ) : (
                <div className="context-preview-url">{contexts[0].url}</div>
              )}
              <div className="context-time">{formatTimestamp(contexts[0].timestamp)}</div>
            </a>
          )
        )}
      </section>
    </div>
  )
}
