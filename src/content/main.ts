chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'webnotes-context') {
    const selectionText = window.getSelection()?.toString() ?? ''
    const canonicalHref = document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? ''
    let canonicalUrl: string | undefined
    if (canonicalHref) {
      try {
        canonicalUrl = new URL(canonicalHref, window.location.href).toString()
      } catch {
        canonicalUrl = undefined
      }
    }
    sendResponse({
      title: document.title,
      url: window.location.href,
      selectionText: selectionText.trim(),
      canonicalUrl,
    })
  }
})
