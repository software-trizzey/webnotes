chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'webnotes-context') {
    const selectionText = window.getSelection()?.toString() ?? ''
    sendResponse({
      title: document.title,
      url: window.location.href,
      selectionText: selectionText.trim(),
    })
  }
})
