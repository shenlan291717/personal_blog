# Interfaces

## content/config.json
```json
{
  "site": {
    "title": "Sunran Notes",
    "description": "...",
    "baseUrl": "/",
    "heroImage": "/assets/hero.svg",
    "heroOpacity": 0.28,
    "showGraphOnHome": true,
    "admin": {
      "enabled": true,
      "username": "admin",
      "password": "change-me",
      "allowLocalhostOnly": true
    },
    "welcome": {
      "enabled": true,
      "title": "Hi, I'm Sunran",
      "subtitle": "Personal knowledge blog",
      "bio": "Short bio here",
      "avatar": "/assets/avatar.jpg",
      "media": {
        "type": "image",
        "src": "/assets/welcome.jpg",
        "poster": "/assets/welcome.jpg"
      },
      "overlayOpacity": 0.45,
      "primaryAction": { "label": "Enter Notes", "href": "/index.html" },
      "secondaryAction": { "label": "Knowledge Graph", "href": "/graph.html" },
      "social": [
        { "label": "GitHub", "url": "https://github.com/" }
      ],
      "highlights": ["Long-form notes", "Bidirectional links"]
    }
  }
}
```

## Admin API (Local Only)
- `POST /admin/api/login` -> `{ token }`
- `GET /admin/api/list` -> `{ notes: [{ slug, title, publish, folder }], folders: [\"path\"] }`
- `GET /admin/api/load?slug=...` -> `{ content }`
- `POST /admin/api/save` -> `{ ok: true }` body: `{ slug, content, build }`
- `POST /admin/api/folder` -> `{ ok: true }` body: `{ path }`
- `POST /admin/api/move` -> `{ ok: true, slug }` body: `{ slug, targetFolder }`
- `GET /admin/api/search?q=...` -> `[{ slug, title, folder }]`
- `POST /admin/api/build` -> `{ ok: true }`
- `POST /admin/api/reindex` -> `{ ok: true }`
- `GET /admin/api/export?slug=...` -> download `slug.md`
- `GET /admin/api/export-all` -> download `notes.zip`
- `GET /admin/api/versions?slug=...` -> `[{ id, label }]`
- `POST /admin/api/restore` -> `{ ok: true }` body: `{ slug, version, build }`
- `POST /admin/api/upload` -> `{ url }` (multipart form-data)

## Note Frontmatter Schema
```yaml
---
title: "Note Title"
publish: true
summary: "Optional short summary"
links:
  - label: GitHub
    url: https://github.com/
tags: ["tag-a", "tag-b"]
---
```

## dist/notes.json (Homepage Index)
```json
[
  {
    "slug": "intro",
    "title": "Welcome",
    "summary": "...",
    "tags": ["start"],
    "updated": "2026-02-08T07:02:44.000Z",
    "body": "Plain text excerpt"
  }
]
```

## dist/graph.json (Knowledge Graph)
```json
{
  "nodes": [
    { "id": "intro", "title": "Welcome", "slug": "intro" }
  ],
  "edges": [
    { "source": "intro", "target": "latex-demo" }
  ]
}
```
