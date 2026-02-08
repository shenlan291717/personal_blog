# Project Requirements

## Goal
Build a fast, local-first personal knowledge blog that supports Markdown + LaTeX notes, bidirectional links, and a knowledge graph view. The system must be easy to extend and structured for future features.

## Functional Requirements
- Author notes in Markdown with optional LaTeX math.
- Support `[[wiki-links]]` and standard Markdown links between notes.
- Generate backlinks for each note (where it is referenced).
- Provide a knowledge graph page showing note connections.
- Provide a welcome page with configurable background media (image/video).
- Provide a homepage listing published notes with search.
- Allow per-note publish control (show/hide).
- Allow external link list per note (e.g., GitHub).
- Allow a configurable hero image with transparency overlay.
- Provide an admin page to create/edit Markdown notes locally.
- Allow remote admin login (with credentials) for hosted use.
- Allow exporting Markdown notes (single and bulk).
- Provide a fast block-style editor with live preview (Feishu-like workflow).
- Support creating folders and dragging notes into folders.
- Provide a database index for fast search and future expansion.
- Allow admin login on homepage; editing buttons stay disabled when logged out.
- Add slash command menu, image drag-drop upload, and version history.

## Non-Functional Requirements
- Fast local build and fast page load.
- Clear modular structure: content, build, frontend, data outputs.
- Extensible data interfaces for future backend/database.
- Maintainable documentation and traceability for debugging.

## Roles
- Admin (you): author notes, control publish flags, change hero image.

## Constraints
- Local-first, static output.
- No mandatory cloud services.
- Minimal dependencies.
