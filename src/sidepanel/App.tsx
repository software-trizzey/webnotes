import { useCallback, useEffect, useMemo } from 'react'
import { APP_NAME } from '../constants/config'
import '../styles/theme.css'
import './App.css'
import * as Recents from './components/Recents'
import * as SidePanel from './components/SidePanel'
import { useKeyboardClose } from './hooks/useKeyboardClose'
import { usePageNote } from './hooks/usePageNote'
import { usePanelWindow } from './hooks/usePanelWindow'
import { useRecents } from './hooks/useRecents'
import { formatTimestamp, normalizeSelection } from './utils'

function SidePanelApp() {
  const {
    note,
    setNote,
    updatedAt,
    contexts,
    saveState,
    saveLabel,
    noteRef,
    saveNow,
    openRecents,
    exportNote,
  } = usePageNote()
  const { panelWindowId, closePanel } = usePanelWindow()

  const handleClose = useCallback(async () => {
    await saveNow()
    closePanel()
  }, [saveNow, closePanel])

  useKeyboardClose(handleClose)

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
  }, [handleClose, panelWindowId])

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

  return (
    <SidePanel.Root>
      <SidePanel.Header>
        <SidePanel.Brand
          title={APP_NAME}
          actions={<SidePanel.Actions onExport={exportNote} onClose={handleClose} />}
        />
      </SidePanel.Header>

      <SidePanel.Meta
        editedLabel={formatTimestamp(updatedAt)}
        saveState={saveState}
        saveLabel={saveLabel}
      />

      <SidePanel.Editor
        value={note}
        onChange={setNote}
        placeholder="Start writing in markdown..."
        inputRef={noteRef}
      />

      <SidePanel.ContextStatus
        detail={statusDetail}
        timestampLabel={statusTimestamp}
        count={contexts.length}
        onOpen={openRecents}
      />
    </SidePanel.Root>
  )
}

function RecentsWindow() {
  const { pageKey } = useMemo(() => {
    const params = new URLSearchParams(window.location.search)
    return {
      pageKey: params.get('pageKey') ?? '',
    }
  }, [])
  const { contexts, captureCountLabel } = useRecents(pageKey)

  return (
    <Recents.Root>
      <Recents.Header
        title="Recent captures"
        subtitle={`${captureCountLabel} from this page`}
        onClose={() => window.close()}
      />

      {contexts.length === 0 ? (
        <Recents.Empty>No captures yet for this page.</Recents.Empty>
      ) : (
        <Recents.Feed>
          {contexts.map((entry) => (
            <Recents.Item key={`${entry.timestamp}-${entry.url}`} entry={entry} />
          ))}
        </Recents.Feed>
      )}
    </Recents.Root>
  )
}

export default function App() {
  const view = new URLSearchParams(window.location.search).get('view')
  if (view === 'recents') {
    return <RecentsWindow />
  }
  return <SidePanelApp />
}
