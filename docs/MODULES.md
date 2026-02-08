# Modules

## content/
- `content/notes/*.md`: note source files.
- `content/assets/`: images and assets copied to `dist/assets/`.
- `content/config.json`: site-level configuration.
  - uploads go to `content/assets/uploads/`.

## scripts/
- `scripts/build.mjs`: build pipeline (parse, link, render, emit).
- `scripts/serve.mjs`: local static server.
  - includes optional admin API for note create/edit/build.
- `scripts/db.mjs`: SQLite index for admin search and future APIs.

## site/
- `site/templates/`: HTML templates for pages.
- `site/src/`: CSS and JS shipped to `dist/`.
  - includes optional `welcome.html` template for landing page.
  - includes optional `admin.html` template for local admin.

## dist/
- Generated output. Safe to delete and re-build.

## data/
- `data/notes.db`: SQLite index (generated).
  - `data/versions/`: note version history snapshots.

## docs/
- Project docs, requirements, interfaces, development notes.
