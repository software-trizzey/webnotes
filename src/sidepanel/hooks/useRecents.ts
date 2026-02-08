import { useCallback, useEffect, useState } from 'react'
import type { ContextEntry, PageNote, StorageShape } from '../types'
import { STORAGE_KEY } from '../utils'

export type RecentsState = {
  contexts: ContextEntry[]
  captureCountLabel: string
}

export function useRecents(pageKey: string): RecentsState {
  const [contexts, setContexts] = useState<ContextEntry[]>([])

  const loadFromStorage = useCallback((pageNotes: Record<string, PageNote>) => {
    if (!pageKey) {
      setContexts([])
      return
    }
    const record = pageNotes[pageKey]
    setContexts(record?.contexts ?? [])
  }, [pageKey])

  useEffect(() => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      const stored = result[STORAGE_KEY] as StorageShape | undefined
      const nextNotes = stored?.pageNotes ?? {}
      loadFromStorage(nextNotes)
    })
  }, [loadFromStorage])

  useEffect(() => {
    const handleChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      const change = changes[STORAGE_KEY]
      if (!change) return
      const stored = change.newValue as StorageShape | undefined
      const nextNotes = stored?.pageNotes ?? {}
      loadFromStorage(nextNotes)
    }

    chrome.storage.onChanged.addListener(handleChange)
    return () => chrome.storage.onChanged.removeListener(handleChange)
  }, [loadFromStorage])

  const captureCountLabel = contexts.length === 1
    ? '1 capture'
    : `${contexts.length} captures`

  return { contexts, captureCountLabel }
}
