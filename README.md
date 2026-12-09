<p align="center">
  <img src="./src/app/icon.svg" alt="Frame logo" width="64" height="64" />
</p>

<h1 align="center">Frame</h1>

<p align="center">A minimal Markdown workspace for slide-style notes and ideas.</p>

![Frame app demo](./screenshot.png)

## Tech stack

- Next.js 16, React 19, and TypeScript
- Tailwind CSS 4, GSAP, and Lucide icons
- React Markdown, Remark GFM, Rehype, and Prettier for Markdown rendering, highlighting, sanitization, and formatting
- JetBrainsMono Nerd Font and Catppuccin colors

## Features

- Markdown editing and previews with tables, task lists, highlighted code, and formatting with undo
- Live thumbnails, drag-to-reorder, and frame deletion with undo
- Per-frame text sizing and a configurable default for new frames
- Left or bottom frame layouts, optional vertical preview centering, and light/dark/system themes
- Fullscreen presentations with keyboard navigation
- Automatic browser saving, JSON import/export, and reduced-motion support

## How to use

1. Select a frame and choose **Edit** to write Markdown or **Preview** to view it. **Format** tidies the Markdown.
2. Use **New frame** to add a frame, drag to reorder, and the thumbnail’s **Delete** control to remove it with undo. On touch screens, drag the handle; swipe elsewhere to scroll. **− / +** adjusts text size in either mode.
3. Open **Settings** to change the theme, switch from the default **Left** layout to **Bottom**, or enable **Center vertically** for previews (off by default). **Default font size** uses **− / +** to set new frames to 18–56 px, starting at 28 px; existing frames keep their size.
4. Click **Present fullscreen** beside Settings to present only the main view. `Esc` returns to your previous edit/preview mode.
5. Use Settings to export a JSON backup or import a workspace. Import replaces the current workspace after confirmation.

Frames and preferences save automatically in this browser and are included in JSON exports. They do not sync across devices.

### Shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl/⌘ + Enter` | Toggle edit/preview |
| `← / →` | Previous/next frame in preview |
| `Ctrl + ← / →` | First/last frame in preview |
| `Alt + ← / →` | Move the focused frame earlier/later |
| `Space` / `Shift + Space` | Next/previous frame in fullscreen preview |
| `Esc` | Exit fullscreen or cancel a drag |

The left layout also accepts `↑ / ↓`, including the `Ctrl` and `Alt` variants. Preview navigation skips the editor, settings, and dialogs; outside fullscreen, it also skips focused preview content.

## Run locally

Use Node.js 24 and npm. From the project directory:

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

Run the tests and TypeScript checks:

```sh
npm test
npm run typecheck
```
