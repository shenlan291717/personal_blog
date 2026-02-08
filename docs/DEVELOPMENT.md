# Development Guide

## Setup
1. Install Node.js (>= 18 recommended).
2. Install deps:
   - `npm install`

## Build
- `npm run build`
- Output goes to `dist/`.

## Local Preview
- `npm run serve`
- Open `http://localhost:5173`.

## Admin (Create/Edit Notes)
- Configure credentials in `content/config.json` -> `site.admin`.
- Visit `http://localhost:5173/admin.html`.
- Login, then create/edit Markdown and click “保存并构建”.
- Export current note or all notes via the buttons in admin.
- Use “块编辑” for block-style editing with drag reorder.
- Create folders and drag notes into them.
- Homepage shows admin toolbar; buttons are disabled until login.
- Use “/” in editor to open quick command menu.
- Drag images into the editor to upload and insert Markdown links.
- Use version history panel to restore previous saves.

## Remote Admin Access (Hosted)
- Set `site.admin.allowLocalhostOnly: false` to allow non-local access.
- Use a reverse proxy (HTTPS) and strong password.

## Database Index
- SQLite index stored at `data/notes.db`.
- `better-sqlite3` is optional and may fail on non‑LTS Node.
- For full DB support, use Node 20/22 LTS, then run `npm install`.

## Authoring Notes
- Add new Markdown files in `content/notes/`.
- Use `publish: false` to hide a note.
- Use `[[wiki-links]]` for fast internal references.
- You can create subfolders under `content/notes/` and use slugs like `folder/note`.

## Replace Hero Image
- Put a file in `content/assets/`.
- Update `content/config.json` `heroImage` to `/assets/<file>`.
- Optionally adjust `heroOpacity`.

## Welcome Page Media (Image or Video)
- Configure `content/config.json` `site.welcome.media`.
- For image: set `type: "image"` and `src: "/assets/<file>"`.
- For video: set `type: "video"` and `src: "/assets/<file>.mp4"`, optionally `poster`.
- Adjust `site.welcome.overlayOpacity` for contrast.

## Troubleshooting
- If LaTeX styling is missing, run `npm install` again to ensure `katex` is present.
- If graph is empty, confirm internal links and `publish: true`.
