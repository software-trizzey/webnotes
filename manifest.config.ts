import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

export default defineManifest({
  manifest_version: 3,
  name: 'WebNotes',
  version: pkg.version,
  description: 'Global markdown scratch pad in your browser sidebar.',
  action: {
    default_popup: 'src/popup/index.html',
  },
  permissions: ['storage', 'sidePanel'],
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  side_panel: {
    default_path: 'src/sidepanel/index.html',
  },
  commands: {
    'open-sidepanel': {
      suggested_key: {
        default: 'Ctrl+Shift+L',
        mac: 'Command+Shift+L',
      },
      description: 'Open WebNotes Sidebar',
    },
  },
  content_scripts: [{
    js: ['src/content/main.ts'],
    matches: ['http://*/*', 'https://*/*'],
  }],
})
