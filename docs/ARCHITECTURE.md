# Architecture

## High-Level Flow
1. Notes live in `content/notes/*.md` with frontmatter.
2. `scripts/build.mjs` parses notes, extracts links, builds backlinks.
3. The build emits static HTML + JSON into `dist/`.
4. `scripts/serve.mjs` optionally serves `dist/` locally.
5. Optional `welcome.html` is generated from `site.welcome` config.
6. Optional admin API allows local create/edit/build of notes.
7. Optional SQLite index keeps metadata for fast admin search.
8. Uploads are stored in `content/assets/uploads/` and copied to `dist/assets/`.
9. Version history stored under `data/versions/`.

## Frontend
- `site/templates/*.html` are static templates.
- `site/src/styles.css` defines the UI theme.
- `site/src/app.js` renders note cards and search.
- `site/src/graph.js` draws a force-directed knowledge graph.

## Data Outputs
- `dist/notes.json`: index data used by the homepage.
- `dist/graph.json`: node/edge list for the graph.
- `dist/notes/*.html`: one page per note.

## Algorithms
- Link extraction: regex for `[[wiki]]` and Markdown links.
- Backlinks: inverted index of internal links.
- Graph layout: lightweight force-directed simulation (repulsion + spring).

## Extensibility
- Replace `dist/*.json` with a database-backed API later.
- Add search index (e.g., mini inverted index) without changing templates.
- Add auth/admin UI by adding a lightweight backend.
