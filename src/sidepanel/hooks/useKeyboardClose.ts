import { useEffect } from 'react'

export function useKeyboardClose(onClose: () => void) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      const isMacShortcut = event.metaKey && event.shiftKey && key === 'l'
      const isWindowsShortcut = event.ctrlKey && event.shiftKey && key === 'l'
      if (isMacShortcut || isWindowsShortcut) {
        event.preventDefault()
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])
}
