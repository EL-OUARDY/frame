<p align="center">
  <img src="./src/app/icon.svg" alt="Frame logo" width="64" height="64" />
</p>

<h1 align="center">Frame</h1>

<p align="center">A minimal Markdown workspace for slide-style notes and ideas.</p>

![Frame app demo](./screenshot.png)

## Tech stack

- Next.js 16, React 19, and TypeScript
- Tailwind CSS 4, GSAP, and Lucide icons
- React Markdown, Remark GFM, and Rehype for rendering, sanitization, and code highlighting
- JetBrainsMono Nerd Font and Catppuccin colors

## Features

- Markdown editing, one-click formatting, and optional centered previews, including tables, task lists, and code blocks
- Live frame thumbnails, drag-to-reorder, adjustable text sizes, and deletion with undo
- Bottom frame strip or a vertically scrolling left sidebar
- Light, dark, and system themes
- Automatic browser saving and JSON workspace import/export
- Responsive layout, an animated logo loading screen, and reduced-motion support

## How to use

1. Select a frame and choose **Edit** to write Markdown. Use **Format** to tidy the source; the confirmation alert offers **Undo** to restore it. Choose **Preview** to view it.
2. Use **increase / decrease** in **Edit** or **Preview** to resize text, **New frame** to add a frame, and the thumbnail’s **Delete** control to delete it.
3. Drag a frame to reorder it. On touch screens, drag its small handle; swipe elsewhere to scroll the cards. The order saves automatically. You can also focus a frame and press `Alt + ← / →` to move it, or `Alt + ↑ / ↓` in the left layout.
4. Open **Settings** to change the theme, choose **Bottom** (default) or **Left** under **Frame layout**, turn on **Center preview** (off by default), or import/export your workspace. These preferences save automatically. Import replaces the current workspace after confirmation.

**Shortcuts:** `Ctrl/⌘ + Enter` toggles edit/preview. `← / →` switches frames; `Ctrl + ←` jumps to the first frame and `Ctrl + →` to the last. The left layout also supports `↑ / ↓` and `Ctrl + ↑ / ↓`. Frame navigation works in preview when focus is outside the editor, preview content, settings, and dialogs.

Workspaces stay in your browser and do not sync across devices. Export a JSON copy to back up or move your work.

## Run locally

```sh
npm install
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000).

For production:

```sh
npm run build
npm start
```
