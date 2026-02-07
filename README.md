# WebNotes

A minimal chrome extension for quickly capturing notes within in a webpage without losing context.

After loading the browser extension you can toggle the note editor at any time by pressing `Cmd + Shift + L`.

**Features:**
- Quickly capture article text by highlighting a passage and opening the editor.
- Auto save input after entry and when closing the sidepanel
- Export note as markdown to local device

## Getting started:
Run `pnpm install`

Then `pnpm dev` to load the development server

Go to the extensions panel in chrome and load the extensions `dist/` directory.

During development the extension will autoupdate thanks to vite.

Once ready, you can install the prod. version by runnning `pnpm build` and then loading the `dist/` directory.