import type { ContextEntry, PageContext, PageInfo, PageNote } from './types'

export const STORAGE_KEY = 'webnotesPageNotes'

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
])

export const formatTimestamp = (timestamp: number | null) => {
  if (!timestamp) return 'Not yet'
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp))
}

export const mergeContext = (entry: ContextEntry, previous: ContextEntry[]) => {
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

export const formatTimestampForExport = (timestamp: number | null) => {
  if (!timestamp) return 'Not yet'
  return new Date(timestamp).toLocaleString('en-US')
}

export const normalizeSelection = (selection: string) => selection.replace(/\s+/g, ' ').trim()

const isTrackingParam = (param: string) => param.startsWith('utm_') || TRACKING_PARAMS.has(param)

export const normalizeUrl = (rawUrl: string) => {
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

export const slugify = (value: string) => {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
  return slug.slice(0, 48)
}

export const getPageInfo = (context: PageContext): PageInfo => {
  const url = context.canonicalUrl ?? context.url
  return {
    key: normalizeUrl(url),
    title: context.title,
    url,
  }
}

export const buildSelectionBlock = (entry: ContextEntry) => {
  const selection = entry.selectionText?.trim()
  if (!selection) return ''
  const quoted = selection
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n')
  const sourceLine = `- Source: [${entry.title}](${entry.url}) (${formatTimestampForExport(entry.timestamp)})`
  return `${quoted}\n${sourceLine}`
}

export const buildSelectionHash = (entry: ContextEntry) => {
  const selection = entry.selectionText?.trim()
  if (!selection) return null
  return `${entry.url}::${normalizeSelection(selection)}`
}

export const buildExportMarkdown = (record: PageNote) => {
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

export const fetchContext = () => new Promise<PageContext | null>((resolve) => {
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
