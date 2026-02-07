import { APP_NAME, SHORTCUTS } from '../constants/config'
import '../styles/theme.css'
import './App.css'

export default function App() {
  const handleOpenSidePanel = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id
      if (tabId) {
        chrome.sidePanel.open({ tabId })
        window.close()
      }
    })
  }

  const isMac = navigator.platform.toLowerCase().includes('mac')
  const shortcutLabel = isMac ? SHORTCUTS.display.mac : SHORTCUTS.display.default

  return (
    <div className="webnotes-theme popup-shell">
      <div className="popup-card">
        <div className="popup-title">{APP_NAME}</div>
        <div className="popup-subtitle">Quick markdown notes in your sidebar.</div>

        <button className="open-button" onClick={handleOpenSidePanel}>
          Open Scratch Pad
        </button>

        <div className="popup-shortcut">
          Shortcut: <code>{shortcutLabel}</code>
        </div>
      </div>
    </div>
  )
}
