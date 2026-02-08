import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { ContextEntry, PageContext, PageNote } from '../types'
import {
  buildExportMarkdown,
  buildSelectionBlock,
  buildSelectionHash,
  fetchContext,
  getPageInfo,
  mergeContext,
  slugify,
  STORAGE_KEY,
} from '../utils'

type SaveState = 'idle' | 'saving' | 'saved'

export type PageNoteState = {
  note: string
  setNote: (value: string) => void
  createdAt: number | null
  updatedAt: number | null
  contexts: ContextEntry[]
  saveState: SaveState
  saveLabel: string
  noteRef: RefObject<HTMLTextAreaElement | null>
  saveNow: () => Promise<void>
  openRecents: () => void
  exportNote: () => void
}

export function usePageNote(): PageNoteState {
  const [note, setNote] = useState('')
  const [createdAt, setCreatedAt] = useState<number | null>(null)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [contexts, setContexts] = useState<ContextEntry[]>([])
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [isReady, setIsReady] = useState(false)
  const [pageTitle, setPageTitle] = useState('')
  const [pageUrl, setPageUrl] = useState('')
  const noteRef = useRef<HTMLTextAreaElement>(null)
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

  const buildContextEntry = useCallback((context: PageContext, url: string): ContextEntry => ({
    title: context.title,
    url,
    timestamp: Date.now(),
    selectionText: context.selectionText?.trim() || undefined,
  }), [])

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
  }, [buildContextEntry, persistCurrentPageNote])

  const loadPageNote = useCallback((context: PageContext) => {
    const pageInfo = getPageInfo(context)
    pageKeyRef.current = pageInfo.key
    setPageTitle(pageInfo.title)
    setPageUrl(pageInfo.url)
    skipInitialSave.current = true

    chrome.storage.local.get([STORAGE_KEY], (result) => {
      const store = result[STORAGE_KEY] as { pageNotes?: Record<string, PageNote> } | undefined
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

  const openRecents = useCallback(() => {
    const openWindow = (pageKey: string, url: string) => {
      const recentsUrl = new URL(chrome.runtime.getURL('src/sidepanel/index.html'))
      recentsUrl.searchParams.set('view', 'recents')
      recentsUrl.searchParams.set('pageKey', pageKey)
      if (url) {
        recentsUrl.searchParams.set('pageUrl', url)
      }
      chrome.windows.create({
        url: recentsUrl.toString(),
        type: 'popup',
        width: 520,
        height: 640,
      })
    }

    if (pageKeyRef.current) {
      openWindow(pageKeyRef.current, pageUrl)
      return
    }

    fetchContext().then((context) => {
      if (!context) return
      const pageInfo = getPageInfo(context)
      openWindow(pageInfo.key, pageInfo.url)
    })
  }, [pageUrl])

  const exportNote = useCallback(() => {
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
  }, [note, createdAt, updatedAt, contexts, pageTitle, pageUrl])

  return {
    note,
    setNote,
    createdAt,
    updatedAt,
    contexts,
    saveState,
    saveLabel,
    noteRef,
    saveNow,
    openRecents,
    exportNote,
  }
}
