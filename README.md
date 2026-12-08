# Frame

A minimal Markdown slideshow workspace built with Next.js, Tailwind CSS 4, GSAP, and JetBrainsMono Nerd Font.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000. For a production build, run `npm run build` and `npm start`.

## Use

- Select a frame, then choose **Edit** to write Markdown. **Preview** centers the rendered result.
- `Ctrl/⌘ + Enter` switches between editing and preview. Left/right arrows navigate in preview, outside text inputs.
- Add frames with **New frame**. Hover a thumbnail to delete it; deletion can be undone for six seconds.
- The editor’s minus/plus buttons change the current frame’s type size.
- **Theme** offers Catppuccin Latte, Mocha, or the system preference.

Frames and preferences save automatically in this browser’s local storage. They do not sync between devices. Clearing browser data removes them. If storage is unavailable, the app reports that changes are not saved.

Markdown supports headings, lists, links, images, blockquotes, fenced code with highlighting, tables, task lists, footnotes, and sanitized inline HTML. Embedded scripts and unsafe HTML are removed. Images in the full preview load from the URLs in your Markdown; thumbnails use placeholders.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

Framework references: [Next.js App Router](https://nextjs.org/docs/app/getting-started/installation), [Tailwind CSS](https://tailwindcss.com/docs/installation/framework-guides/nextjs), [react-markdown](https://github.com/remarkjs/react-markdown).
