const panelOpenByWindow = new Map<number, boolean>()

chrome.sidePanel.onOpened.addListener((info) => {
  panelOpenByWindow.set(info.windowId, true)
})

chrome.sidePanel.onClosed.addListener((info) => {
  panelOpenByWindow.set(info.windowId, false)
})

chrome.commands.onCommand.addListener((command) => {
  if (command !== 'open-sidepanel') return
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0]
    if (!tab || tab.windowId === undefined) return
    const tabId = tab.id
    if (tabId === undefined) return
    const windowId = tab.windowId
    if (panelOpenByWindow.get(windowId)) {
      chrome.runtime.sendMessage({ action: 'requestClose', windowId })
      return
    }
    chrome.sidePanel.open({ tabId })
  })
})
