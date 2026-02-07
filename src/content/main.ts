const isOpenShortcut = (event: KeyboardEvent) => {
  const key = event.key.toLowerCase()
  const isMacShortcut = event.metaKey && event.shiftKey && key === 'e'
  const isWindowsShortcut = event.ctrlKey && event.shiftKey && key === 'e'
  return isMacShortcut || isWindowsShortcut
}

const handleKeyDown = (event: KeyboardEvent) => {
  if (isOpenShortcut(event)) {
    event.preventDefault()
    chrome.runtime.sendMessage({ action: 'openSidePanel' })
  }
}

window.addEventListener('keydown', handleKeyDown)

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'webnotes-context') {
    sendResponse({
      title: document.title,
      url: window.location.href,
    })
  }
})
