import path from 'node:path';
import { promises as fs } from 'node:fs';
import Database from 'better-sqlite3';

const root = process.cwd();
const dataDir = path.join(root, 'data');
const dbPath = path.join(dataDir, 'notes.db');

let db;

export const initDb = async () => {
  if (db) return db;
  await fs.mkdir(dataDir, { recursive: true });
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      slug TEXT PRIMARY KEY,
      title TEXT,
      content TEXT,
      summary TEXT,
      tags TEXT,
      folder TEXT,
      publish INTEGER,
      updated_at TEXT
    );
  `);
  const columns = db.prepare('PRAGMA table_info(notes)').all();
  const hasPublish = columns.some((col) => col.name === 'publish');
  if (!hasPublish) {
    db.exec('ALTER TABLE notes ADD COLUMN publish INTEGER DEFAULT 1');
  }
  return db;
};

export const upsertNote = (note) => {
  if (!db) throw new Error('DB not initialized');
  const stmt = db.prepare(`
    INSERT INTO notes (slug, title, content, summary, tags, folder, publish, updated_at)
    VALUES (@slug, @title, @content, @summary, @tags, @folder, @publish, @updated_at)
    ON CONFLICT(slug) DO UPDATE SET
      title = excluded.title,
      content = excluded.content,
      summary = excluded.summary,
      tags = excluded.tags,
      folder = excluded.folder,
      publish = excluded.publish,
      updated_at = excluded.updated_at
  `);
  stmt.run(note);
};

export const deleteNote = (slug) => {
  if (!db) throw new Error('DB not initialized');
  db.prepare('DELETE FROM notes WHERE slug = ?').run(slug);
};

export const listNotes = () => {
  if (!db) throw new Error('DB not initialized');
  return db.prepare('SELECT slug, title, folder, updated_at FROM notes ORDER BY updated_at DESC').all();
};

export const searchNotes = (query) => {
  if (!db) throw new Error('DB not initialized');
  const q = `%${query}%`;
  return db
    .prepare(
      'SELECT slug, title, folder, updated_at FROM notes WHERE title LIKE ? OR content LIKE ? OR tags LIKE ? ORDER BY updated_at DESC LIMIT 50'
    )
    .all(q, q, q);
};
