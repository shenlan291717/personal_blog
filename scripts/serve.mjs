import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import crypto from 'node:crypto';
import matter from 'gray-matter';
import archiver from 'archiver';
import { build } from './build.mjs';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const contentDir = path.join(root, 'content');
const notesDir = path.join(contentDir, 'notes');
const assetsDir = path.join(contentDir, 'assets');
const uploadDir = path.join(assetsDir, 'uploads');
const versionsDir = path.join(root, 'data', 'versions');
const port = Number(process.env.PORT || 5173);

let db = null;
let dbApi = null;
try {
  dbApi = await import('./db.mjs');
  db = await dbApi.initDb();
} catch (err) {
  console.warn('DB init failed (optional):', err.message);
}
await fs.mkdir(notesDir, { recursive: true });
await fs.mkdir(uploadDir, { recursive: true });
await fs.mkdir(versionsDir, { recursive: true });

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

const tokens = new Map();
const tokenTtlMs = 1000 * 60 * 60 * 6;

const readConfig = async () => {
  const raw = await fs.readFile(path.join(contentDir, 'config.json'), 'utf-8');
  return JSON.parse(raw);
};

const isLocalhost = (req) => {
  const addr = req.socket.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr.endsWith('127.0.0.1');
};

const parseBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf-8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

const parseMultipart = async (req) => {
  const contentType = req.headers['content-type'] || '';
  const match = contentType.match(/boundary=(.+)$/i);
  if (!match) return [];
  const boundary = match[1];
  const boundaryBuffer = Buffer.from(`--${boundary}`);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  const parts = [];

  let start = buffer.indexOf(boundaryBuffer);
  while (start !== -1) {
    start += boundaryBuffer.length;
    if (buffer[start] === 13 && buffer[start + 1] === 10) start += 2;
    const end = buffer.indexOf(boundaryBuffer, start);
    if (end === -1) break;
    const part = buffer.slice(start, end - 2);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) {
      start = end;
      continue;
    }
    const headerText = part.slice(0, headerEnd).toString('utf-8');
    const body = part.slice(headerEnd + 4);
    parts.push({ headerText, body });
    start = end;
  }
  return parts;
};

const saveVersion = async (slug, content) => {
  const safeSlug = slug.replace(/[\\/]/g, '__');
  const dir = path.join(versionsDir, safeSlug);
  await fs.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(dir, `${stamp}.md`);
  await fs.writeFile(filePath, content, 'utf-8');
};

const sendJson = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
};

const unauthorized = (res, message = 'Unauthorized') => {
  sendJson(res, 401, { error: message });
};

const requireAuth = async (req, res, adminConfig) => {
  if (adminConfig.allowLocalhostOnly && !isLocalhost(req)) {
    unauthorized(res, 'Localhost only');
    return false;
  }
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '');
  const entry = tokens.get(token);
  if (!entry || entry.expiresAt < Date.now()) {
    unauthorized(res, 'Invalid token');
    return false;
  }
  return true;
};

const slugValid = (slug) =>
  /^[A-Za-z0-9][A-Za-z0-9-_\\/]*$/.test(slug) &&
  !slug.includes('..') &&
  !slug.includes('//') &&
  !slug.endsWith('/');

const normalizeSlug = (slug) =>
  slug.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');

const resolveNotePath = (slug) => {
  const safe = normalizeSlug(slug);
  if (!slugValid(safe)) return null;
  const resolved = path.resolve(notesDir, `${safe}.md`);
  if (!resolved.startsWith(notesDir + path.sep)) return null;
  return { slug: safe, filePath: resolved };
};

const resolveFolderPath = (folder) => {
  const safe = normalizeSlug(folder || '');
  if (!safe) return { folder: '', dirPath: notesDir };
  if (!slugValid(safe)) return null;
  const resolved = path.resolve(notesDir, safe);
  if (!resolved.startsWith(notesDir + path.sep)) return null;
  return { folder: safe, dirPath: resolved };
};

const walkMarkdown = async (dir, base = '') => {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const rel = path.join(base, entry.name);
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkMarkdown(full, rel)));
    } else if (entry.isFile() && /\.(md|markdown)$/i.test(entry.name)) {
      files.push(rel);
    }
  }
  return files;
};

const walkFolders = async (dir, base = '') => {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const folders = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    if (!entry.isDirectory()) continue;
    const rel = path.join(base, entry.name);
    const full = path.join(dir, entry.name);
    folders.push(rel);
    folders.push(...(await walkFolders(full, rel)));
  }
  return folders;
};

const listVersions = async (slug) => {
  const safeSlug = slug.replace(/[\\/]/g, '__');
  const dir = path.join(versionsDir, safeSlug);
  try {
    const files = (await fs.readdir(dir)).filter((file) => file.endsWith('.md'));
    return files
      .sort((a, b) => b.localeCompare(a))
      .map((file) => ({
        id: file,
        label: file.replace('.md', '')
      }));
  } catch {
    return [];
  }
};

const stripMarkdown = (input) => {
  return input
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$]+\$/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#>*_~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const noteMetaFromContent = (slug, raw) => {
  const parsed = matter(raw);
  const title = parsed.data.title || path.basename(slug);
  const tags = parsed.data.tags || [];
  const publish = parsed.data.publish !== false;
  const baseSummary = parsed.data.summary || stripMarkdown(parsed.content).slice(0, 180);
  const summary = stripMarkdown(baseSummary);
  const folder = path.dirname(slug) === '.' ? '' : path.dirname(slug);
  return {
    title,
    tags,
    publish,
    summary,
    folder
  };
};

const listNotesRecursive = async () => {
  const files = await walkMarkdown(notesDir);
  const items = [];
  for (const relPath of files) {
    const slug = normalizeSlug(relPath).replace(/\.(md|markdown)$/i, '');
    const filePath = path.join(notesDir, relPath);
    const raw = await fs.readFile(filePath, 'utf-8');
    const meta = noteMetaFromContent(slug, raw);
    items.push({
      slug,
      title: meta.title,
      publish: meta.publish,
      folder: meta.folder
    });
  }
  return items;
};

const handleAdmin = async (req, res) => {
  const parsed = url.parse(req.url || '/', true);
  const pathname = parsed.pathname || '';
  const config = await readConfig();
  const adminConfig = config.site?.admin || {};

  if (!adminConfig.enabled) {
    unauthorized(res, 'Admin disabled');
    return;
  }

  if (pathname === '/admin/api/login' && req.method === 'POST') {
    const body = await parseBody(req);
    if (body.username === adminConfig.username && body.password === adminConfig.password) {
      const token = crypto.randomBytes(24).toString('hex');
      tokens.set(token, {
        expiresAt: Date.now() + tokenTtlMs
      });
      sendJson(res, 200, { token });
      return;
    }
    unauthorized(res, 'Invalid credentials');
    return;
  }

  if (pathname === '/admin/api/list' && req.method === 'GET') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const items = await listNotesRecursive();
    const folderSet = new Set();
    const folderPaths = await walkFolders(notesDir);
    folderPaths.forEach((folder) => {
      const normalized = normalizeSlug(folder);
      if (normalized) folderSet.add(normalized);
    });
    items.forEach((item) => {
      const parts = item.folder ? item.folder.split('/') : [];
      let current = '';
      for (const part of parts) {
        current = current ? `${current}/${part}` : part;
        folderSet.add(current);
      }
    });
    const folders = Array.from(folderSet).sort((a, b) => a.localeCompare(b));
    sendJson(res, 200, { notes: items, folders });
    return;
  }

  if (pathname === '/admin/api/load' && req.method === 'GET') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const slugInput = String(parsed.query.slug || '');
    const resolved = resolveNotePath(slugInput);
    if (!resolved) {
      sendJson(res, 400, { error: 'Invalid slug' });
      return;
    }
    const content = await fs.readFile(resolved.filePath, 'utf-8');
    sendJson(res, 200, { content, slug: resolved.slug });
    return;
  }

  if (pathname === '/admin/api/save' && req.method === 'POST') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const body = await parseBody(req);
    const slugInput = String(body.slug || '').trim();
    const content = String(body.content || '');
    const resolved = resolveNotePath(slugInput);
    if (!resolved) {
      sendJson(res, 400, { error: 'Invalid slug' });
      return;
    }
    if (!content) {
      sendJson(res, 400, { error: 'Content required' });
      return;
    }
    let previous = '';
    try {
      previous = await fs.readFile(resolved.filePath, 'utf-8');
    } catch {
      // first save
    }
    if (previous && previous !== content) {
      await saveVersion(resolved.slug, previous);
    }
    await fs.mkdir(path.dirname(resolved.filePath), { recursive: true });
    await fs.writeFile(resolved.filePath, content, 'utf-8');
    if (db) {
      const meta = noteMetaFromContent(resolved.slug, content);
      dbApi?.upsertNote({
        slug: resolved.slug,
        title: meta.title,
        content,
        summary: meta.summary,
        tags: (meta.tags || []).join(', '),
        folder: meta.folder,
        publish: meta.publish ? 1 : 0,
        updated_at: new Date().toISOString()
      });
    }
    if (body.build) {
      await build();
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/admin/api/folder' && req.method === 'POST') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const body = await parseBody(req);
    const input = String(body.path || '').trim();
    if (!input) {
      sendJson(res, 400, { error: 'Folder path required' });
      return;
    }
    const resolved = resolveFolderPath(input);
    if (!resolved) {
      sendJson(res, 400, { error: 'Invalid folder path' });
      return;
    }
    await fs.mkdir(resolved.dirPath, { recursive: true });
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/admin/api/move' && req.method === 'POST') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const body = await parseBody(req);
    const slugInput = String(body.slug || '').trim();
    const targetFolderInput = String(body.targetFolder || '').trim();
    const resolvedSlug = resolveNotePath(slugInput);
    const resolvedFolder = resolveFolderPath(targetFolderInput);
    if (!resolvedSlug || !resolvedFolder) {
      sendJson(res, 400, { error: 'Invalid move request' });
      return;
    }
    const base = path.basename(resolvedSlug.slug);
    const newSlug = resolvedFolder.folder ? `${resolvedFolder.folder}/${base}` : base;
    const newResolved = resolveNotePath(newSlug);
    if (!newResolved) {
      sendJson(res, 400, { error: 'Invalid target slug' });
      return;
    }
    await fs.mkdir(path.dirname(newResolved.filePath), { recursive: true });
    await fs.rename(resolvedSlug.filePath, newResolved.filePath);
    if (db) {
      const raw = await fs.readFile(newResolved.filePath, 'utf-8');
      const meta = noteMetaFromContent(newResolved.slug, raw);
      dbApi?.deleteNote(resolvedSlug.slug);
      dbApi?.upsertNote({
        slug: newResolved.slug,
        title: meta.title,
        content: raw,
        summary: meta.summary,
        tags: (meta.tags || []).join(', '),
        folder: meta.folder,
        publish: meta.publish ? 1 : 0,
        updated_at: new Date().toISOString()
      });
    }
    sendJson(res, 200, { ok: true, slug: newResolved.slug });
    return;
  }

  if (pathname === '/admin/api/search' && req.method === 'GET') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const query = String(parsed.query.q || '').trim();
    if (!query) {
      sendJson(res, 200, []);
      return;
    }
    if (db) {
      sendJson(res, 200, dbApi?.searchNotes(query) || []);
      return;
    }
    const all = await listNotesRecursive();
    const lowered = query.toLowerCase();
    const filtered = all.filter((item) => item.title.toLowerCase().includes(lowered));
    sendJson(res, 200, filtered);
    return;
  }

  if (pathname === '/admin/api/reindex' && req.method === 'POST') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    if (!db) {
      sendJson(res, 200, { ok: false, message: 'DB disabled' });
      return;
    }
    const files = await walkMarkdown(notesDir);
    for (const relPath of files) {
      const slug = normalizeSlug(relPath).replace(/\.(md|markdown)$/i, '');
      const filePath = path.join(notesDir, relPath);
      const raw = await fs.readFile(filePath, 'utf-8');
      const meta = noteMetaFromContent(slug, raw);
      dbApi?.upsertNote({
        slug,
        title: meta.title,
        content: raw,
        summary: meta.summary,
        tags: (meta.tags || []).join(', '),
        folder: meta.folder,
        publish: meta.publish ? 1 : 0,
        updated_at: new Date().toISOString()
      });
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/admin/api/export' && req.method === 'GET') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const slugInput = String(parsed.query.slug || '');
    const resolved = resolveNotePath(slugInput);
    if (!resolved) {
      sendJson(res, 400, { error: 'Invalid slug' });
      return;
    }
    const content = await fs.readFile(resolved.filePath, 'utf-8');
    const filename = `${path.basename(resolved.slug)}.md`;
    res.writeHead(200, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`
    });
    res.end(content);
    return;
  }

  if (pathname === '/admin/api/export-all' && req.method === 'GET') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="notes.zip"'
    });
    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', (err) => {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err.message || 'Archive error');
    });
    archive.pipe(res);
    const files = await walkMarkdown(notesDir);
    for (const relPath of files) {
      archive.file(path.join(notesDir, relPath), { name: relPath.replace(/\\/g, '/') });
    }
    await archive.finalize();
    return;
  }

  if (pathname === '/admin/api/versions' && req.method === 'GET') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const slugInput = String(parsed.query.slug || '');
    const resolved = resolveNotePath(slugInput);
    if (!resolved) {
      sendJson(res, 400, { error: 'Invalid slug' });
      return;
    }
    const versions = await listVersions(resolved.slug);
    sendJson(res, 200, versions);
    return;
  }

  if (pathname === '/admin/api/restore' && req.method === 'POST') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const body = await parseBody(req);
    const slugInput = String(body.slug || '');
    const version = String(body.version || '');
    const resolved = resolveNotePath(slugInput);
    if (!resolved || !version) {
      sendJson(res, 400, { error: 'Invalid request' });
      return;
    }
    const safeSlug = resolved.slug.replace(/[\\/]/g, '__');
    const versionPath = path.join(versionsDir, safeSlug, version);
    const content = await fs.readFile(versionPath, 'utf-8');
    await fs.writeFile(resolved.filePath, content, 'utf-8');
    if (db) {
      const meta = noteMetaFromContent(resolved.slug, content);
      dbApi?.upsertNote({
        slug: resolved.slug,
        title: meta.title,
        content,
        summary: meta.summary,
        tags: (meta.tags || []).join(', '),
        folder: meta.folder,
        publish: meta.publish ? 1 : 0,
        updated_at: new Date().toISOString()
      });
    }
    if (body.build) {
      await build();
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/admin/api/upload' && req.method === 'POST') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    const parts = await parseMultipart(req);
    const filePart = parts.find((part) => part.headerText.includes('name="file"'));
    if (!filePart) {
      sendJson(res, 400, { error: 'File missing' });
      return;
    }
    const nameMatch = filePart.headerText.match(/filename="([^"]+)"/);
    const original = nameMatch ? nameMatch[1] : 'upload.bin';
    const ext = path.extname(original) || '.bin';
    const base = path
      .basename(original, ext)
      .replace(/[^A-Za-z0-9-_]+/g, '-')
      .slice(0, 40) || 'file';
    const date = new Date();
    const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(
      date.getDate()
    ).padStart(2, '0')}`;
    const fileName = `${base}-${Date.now()}${ext}`;
    const dir = path.join(uploadDir, day);
    await fs.mkdir(dir, { recursive: true });
    const filePath = path.join(dir, fileName);
    await fs.writeFile(filePath, filePart.body);
    const urlPath = `/assets/uploads/${day}/${fileName}`;
    sendJson(res, 200, { url: urlPath });
    return;
  }

  if (pathname === '/admin/api/build' && req.method === 'POST') {
    if (!(await requireAuth(req, res, adminConfig))) return;
    await build();
    sendJson(res, 200, { ok: true });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
};

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url || '/');
  const pathname = parsed.pathname || '';

  if (pathname.startsWith('/admin/api/')) {
    try {
      await handleAdmin(req, res);
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Server error' });
    }
    return;
  }

  try {
    let resolvedPath = decodeURIComponent(pathname);
    if (resolvedPath === '/') resolvedPath = '/index.html';

    let filePath = path.join(distDir, resolvedPath);
    try {
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) {
        res.writeHead(301, { Location: '/index.html' });
        res.end();
        return;
      }
    } catch {
      // Fallback for uploaded assets before build
      if (resolvedPath.startsWith('/assets/')) {
        filePath = path.join(assetsDir, resolvedPath.replace('/assets/', ''));
      } else {
        throw new Error('not found');
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    const type = mime[ext] || 'application/octet-stream';
    const data = await fs.readFile(filePath);

    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found. Did you run `npm run build`?');
  }
});

server.listen(port, () => {
  console.log(`Local server running at http://localhost:${port}`);
});

const warmIndex = async () => {
  if (!db) return;
  const files = await walkMarkdown(notesDir);
  for (const relPath of files) {
    const slug = normalizeSlug(relPath).replace(/\.(md|markdown)$/i, '');
    const filePath = path.join(notesDir, relPath);
    const raw = await fs.readFile(filePath, 'utf-8');
    const meta = noteMetaFromContent(slug, raw);
    dbApi?.upsertNote({
      slug,
      title: meta.title,
      content: raw,
      summary: meta.summary,
      tags: (meta.tags || []).join(', '),
      folder: meta.folder,
      publish: meta.publish ? 1 : 0,
      updated_at: new Date().toISOString()
    });
  }
};

warmIndex().catch((err) => {
  console.warn('DB warm index failed:', err.message);
});
