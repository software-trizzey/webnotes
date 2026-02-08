export type ContextEntry = {
  title: string
  url: string
  timestamp: number
  selectionText?: string
}

export type PageNote = {
  note: string
  createdAt: number | null
  updatedAt: number | null
  contexts: ContextEntry[]
  title: string
  url: string
  lastSelectionHash?: string | null
}

export type StorageShape = {
  pageNotes: Record<string, PageNote>
}

export type PageContext = {
  title: string
  url: string
  canonicalUrl?: string
  selectionText?: string
}

export type PageInfo = {
  key: string
  title: string
  url: string
}
