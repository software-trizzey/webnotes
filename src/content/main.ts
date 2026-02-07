chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'webnotes-context') {
    sendResponse({
      title: document.title,
      url: window.location.href,
    })
  }
})
