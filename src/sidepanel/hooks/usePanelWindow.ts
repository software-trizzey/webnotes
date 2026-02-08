import { useCallback, useEffect, useRef } from 'react'
import type { RefObject } from 'react'

export type PanelWindowState = {
  panelWindowId: RefObject<number | null>
  closePanel: () => void
}

export function usePanelWindow(): PanelWindowState {
  const panelWindowId = useRef<number | null>(null)

  useEffect(() => {
    chrome.windows.getCurrent((windowInfo) => {
      if (windowInfo.id === undefined) return
      panelWindowId.current = windowInfo.id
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

  return { panelWindowId, closePanel }
}
