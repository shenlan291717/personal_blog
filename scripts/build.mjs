import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import texmath from 'markdown-it-texmath';
import katex from 'katex';

const root = process.cwd();
const contentDir = path.join(root, 'content');
const notesDir = path.join(contentDir, 'notes');
const distDir = path.join(root, 'dist');
const templatesDir = path.join(root, 'site', 'templates');
const staticDir = path.join(root, 'site', 'src');

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true
}).use(texmath, { engine: katex, delimiters: 'dollars' });

const readJson = async (filePath) => {
  const raw = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(raw);
};

const slugToUrl = (slug) => {
  const encoded = slug
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `/notes/${encoded}.html`;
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

const extractInternalLinks = (content, slugMap) => {
  const results = new Set();
  const wikiRe = /\[\[([^\]]+)\]\]/g;
  const mdLinkRe = /\[[^\]]+\]\(([^)]+)\)/g;

  let match;
  while ((match = wikiRe.exec(content))) {
    const raw = match[1].split('#')[0].trim();
    const slug = slugMap.get(raw) || slugMap.get(raw.toLowerCase());
    if (slug) results.add(slug);
  }

  while ((match = mdLinkRe.exec(content))) {
    const href = match[1].split('#')[0].split('?')[0].trim();
    if (/^(https?:|mailto:|tel:)/i.test(href)) continue;
    if (!href) continue;
    const cleaned = href.replace(/^\.\//, '').replace(/^\//, '');
    const base = cleaned.replace(/\.md$/, '').replace(/\.markdown$/, '');
    const slug = slugMap.get(base) || slugMap.get(base.toLowerCase());
    if (slug) results.add(slug);
  }

  return Array.from(results);
};

const replaceWikiLinks = (content, slugMap) => {
  return content.replace(/\[\[([^\]]+)\]\]/g, (_, raw) => {
    const [name, anchor] = raw.split('#');
    const key = name.trim();
    const slug = slugMap.get(key) || slugMap.get(key.toLowerCase());
    if (!slug) return key;
    const url = slugToUrl(slug) + (anchor ? `#${encodeURIComponent(anchor.trim())}` : '');
    return `[${key}](${url})`;
  });
};

const rewriteInternalLinks = (html, slugMap) => {
  return html.replace(/href="([^"]+)"/g, (match, href) => {
    if (/^(https?:|mailto:|tel:|#)/i.test(href)) return match;
    const cleaned = href.replace(/^\.\//, '').replace(/^\//, '');
    const base = cleaned.replace(/\.md$/, '').replace(/\.markdown$/, '');
    const slug = slugMap.get(base) || slugMap.get(base.toLowerCase());
    if (!slug) return match;
    return `href="${slugToUrl(slug)}"`;
  });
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

const normalizeSlug = (relPath) =>
  relPath
    .replace(/\\/g, '/')
    .replace(/\.(md|markdown)$/i, '')
    .replace(/^\//, '');

const buildNotes = async () => {
  const files = await walkMarkdown(notesDir);
  const rawNotes = await Promise.all(
    files.map(async (relPath) => {
      const fullPath = path.join(notesDir, relPath);
      const raw = await fs.readFile(fullPath, 'utf-8');
      const parsed = matter(raw);
      const slug = normalizeSlug(relPath);
      const title = parsed.data.title || slug;
      const publish = parsed.data.publish !== false;
      const tags = parsed.data.tags || [];
      const links = parsed.data.links || [];
      const baseSummary = parsed.data.summary || stripMarkdown(parsed.content).slice(0, 140);
      const summary = stripMarkdown(baseSummary);
      const stat = await fs.stat(fullPath);

      return {
        slug,
        title,
        publish,
        tags,
        links,
        summary,
        content: parsed.content,
        updated: stat.mtime.toISOString(),
        folder: path.dirname(slug) === '.' ? '' : path.dirname(slug)
      };
    })
  );

  const basenameCount = new Map();
  rawNotes.forEach((note) => {
    const base = path.basename(note.slug);
    basenameCount.set(base, (basenameCount.get(base) || 0) + 1);
  });

  const slugMap = new Map();
  rawNotes.forEach((note) => {
    slugMap.set(note.slug, note.slug);
    slugMap.set(note.slug.toLowerCase(), note.slug);
    slugMap.set(note.title, note.slug);
    slugMap.set(note.title.toLowerCase(), note.slug);
    const base = path.basename(note.slug);
    if (basenameCount.get(base) === 1) {
      slugMap.set(base, note.slug);
      slugMap.set(base.toLowerCase(), note.slug);
    }
  });

  const notesWithLinks = rawNotes.map((note) => ({
    ...note,
    internalLinks: extractInternalLinks(note.content, slugMap)
  }));

  return { notes: notesWithLinks, slugMap };
};

const renderTemplate = (template, vars) => {
  return Object.entries(vars).reduce(
    (acc, [key, value]) => acc.replaceAll(`{{${key}}}`, value),
    template
  );
};

export const build = async () => {
  const config = await readJson(path.join(contentDir, 'config.json'));
  const site = config.site || {};
  const welcome = site.welcome || {};
  const admin = site.admin || {};
  const { notes, slugMap } = await buildNotes();

  const published = notes.filter((note) => note.publish);

  const backlinks = new Map();
  published.forEach((note) => {
    note.internalLinks.forEach((target) => {
      if (!backlinks.has(target)) backlinks.set(target, []);
      backlinks.get(target).push(note.slug);
    });
  });

  await fs.rm(distDir, { recursive: true, force: true });
  await fs.mkdir(distDir, { recursive: true });
  await fs.mkdir(path.join(distDir, 'notes'), { recursive: true });

  await fs.copyFile(path.join(staticDir, 'styles.css'), path.join(distDir, 'styles.css'));
  await fs.copyFile(path.join(staticDir, 'app.js'), path.join(distDir, 'app.js'));
  await fs.copyFile(path.join(staticDir, 'graph.js'), path.join(distDir, 'graph.js'));
  try {
    await fs.copyFile(path.join(staticDir, 'admin.js'), path.join(distDir, 'admin.js'));
  } catch {
    // Optional admin client.
  }

  try {
    await fs.copyFile(
      path.join(root, 'node_modules', 'katex', 'dist', 'katex.min.css'),
      path.join(distDir, 'katex.min.css')
    );
    await fs.copyFile(
      path.join(root, 'node_modules', 'katex', 'dist', 'katex.min.js'),
      path.join(distDir, 'katex.min.js')
    );
  } catch {
    // If dependencies are missing, skip CSS copy. Build still succeeds for content.
  }

  try {
    await fs.copyFile(
      path.join(root, 'node_modules', 'marked', 'marked.min.js'),
      path.join(distDir, 'marked.min.js')
    );
  } catch {
    // Optional: preview-only dependency.
  }

  const assetsDir = path.join(contentDir, 'assets');
  try {
    await fs.cp(assetsDir, path.join(distDir, 'assets'), { recursive: true });
  } catch {
    // ignore if no assets
  }

  const noteTemplate = await fs.readFile(path.join(templatesDir, 'note.html'), 'utf-8');

  const notesJson = [];
  const graphNodes = [];
  const graphEdges = [];

  published.forEach((note) => {
    graphNodes.push({
      id: note.slug,
      title: note.title,
      slug: note.slug
    });
  });

  published.forEach((note) => {
    note.internalLinks.forEach((target) => {
      if (!published.find((n) => n.slug === target)) return;
      graphEdges.push({ source: note.slug, target });
    });
  });

  for (const note of published) {
    const processed = replaceWikiLinks(note.content, slugMap);
    let html = md.render(processed);
    html = rewriteInternalLinks(html, slugMap);

    const linkList = note.links.length
      ? `<ul>${note.links
          .map((link) => `<li><a href="${link.url}">${link.label}</a></li>`)
          .join('')}</ul>`
      : '<p>暂无</p>';

    const backlinkList = backlinks.get(note.slug) || [];
    const backlinksHtml = backlinkList.length
      ? `<ul>${backlinkList
          .map((slug) => {
            const target = published.find((n) => n.slug === slug);
            const title = target ? target.title : slug;
            return `<li><a href="${slugToUrl(slug)}">${title}</a></li>`;
          })
          .join('')}</ul>`
      : '<p>暂无</p>';

    const metaHtml = `<ul>
      <li>Slug: ${note.slug}</li>
      <li>Updated: ${note.updated.slice(0, 10)}</li>
      <li>Tags: ${(note.tags || []).join(', ') || '无'}</li>
    </ul>`;

    const noteHtml = renderTemplate(noteTemplate, {
      site_title: site.title || 'Notes',
      hero_image: site.heroImage || '/assets/hero.svg',
      hero_opacity: site.heroOpacity ?? 0.3,
      note_title: note.title,
      note_summary: note.summary || '',
      note_content: html,
      note_links: linkList,
      note_backlinks: backlinksHtml,
      note_meta: metaHtml
    });

    const noteOutPath = path.join(distDir, 'notes', ...note.slug.split('/')) + '.html';
    await fs.mkdir(path.dirname(noteOutPath), { recursive: true });
    await fs.writeFile(noteOutPath, noteHtml, 'utf-8');

    notesJson.push({
      slug: note.slug,
      title: note.title,
      summary: note.summary,
      tags: note.tags,
      updated: note.updated,
      body: stripMarkdown(note.content).slice(0, 400),
      folder: note.folder
    });
  }

  const indexTemplate = await fs.readFile(path.join(templatesDir, 'index.html'), 'utf-8');
  const graphTemplate = await fs.readFile(path.join(templatesDir, 'graph.html'), 'utf-8');
  let welcomeTemplate = '';
  let adminTemplate = '';
  try {
    welcomeTemplate = await fs.readFile(path.join(templatesDir, 'welcome.html'), 'utf-8');
  } catch {
    // Optional welcome page template.
  }
  try {
    adminTemplate = await fs.readFile(path.join(templatesDir, 'admin.html'), 'utf-8');
  } catch {
    // Optional admin page template.
  }

  const graphLinkSection = site.showGraphOnHome
    ? '<a class="btn" href="/graph.html">进入知识图谱</a>'
    : '';

  const showWelcomeLink = welcome.enabled !== false && welcomeTemplate;
  const welcomeLinkSection = showWelcomeLink
    ? '<a class="btn ghost" href="/welcome.html">欢迎页</a>'
    : '';

  const showAdminLink = admin.enabled !== false && adminTemplate;
  const adminLinkSection = showAdminLink
    ? '<a class="btn ghost" href="/admin.html">管理员入口</a>'
    : '';

  const indexHtml = renderTemplate(indexTemplate, {
    site_title: site.title || 'Notes',
    site_description: site.description || '',
    hero_image: site.heroImage || '/assets/hero.svg',
    hero_opacity: site.heroOpacity ?? 0.3,
    graph_link_section: graphLinkSection,
    welcome_link_section: welcomeLinkSection,
    admin_link_section: adminLinkSection
  });

  const graphHtml = renderTemplate(graphTemplate, {
    site_title: site.title || 'Notes',
    hero_image: site.heroImage || '/assets/hero.svg',
    hero_opacity: site.heroOpacity ?? 0.3
  });

  await fs.writeFile(path.join(distDir, 'index.html'), indexHtml, 'utf-8');
  await fs.writeFile(path.join(distDir, 'graph.html'), graphHtml, 'utf-8');
  await fs.writeFile(path.join(distDir, 'notes.json'), JSON.stringify(notesJson, null, 2));
  await fs.writeFile(path.join(distDir, 'graph.json'), JSON.stringify({ nodes: graphNodes, edges: graphEdges }, null, 2));

  if (welcome.enabled !== false && welcomeTemplate) {
    const media = welcome.media || {};
    let mediaHtml = '';
    if (media.type === 'video' && media.src) {
      const posterAttr = media.poster ? ` poster=\"${media.poster}\"` : '';
      mediaHtml = `<video autoplay muted loop playsinline${posterAttr}><source src=\"${media.src}\" type=\"video/mp4\" /></video>`;
    } else {
      const src = media.src || site.heroImage || '/assets/hero.svg';
      mediaHtml = `<img src=\"${src}\" alt=\"Welcome background\" />`;
    }

    const avatarHtml = welcome.avatar
      ? `<img class=\"welcome-avatar\" src=\"${welcome.avatar}\" alt=\"Avatar\" />`
      : '';

    const highlights = (welcome.highlights || []).length
      ? `<ul>${welcome.highlights.map((item) => `<li>${item}</li>`).join('')}</ul>`
      : '<p>Update highlights in config.</p>';

    const socials = (welcome.social || []).length
      ? welcome.social
          .map((link) => `<a href=\"${link.url}\">${link.label}</a>`)
          .join('')
      : '<p>Add social links in config.</p>';

    const primaryAction = welcome.primaryAction || { label: 'Enter Notes', href: '/index.html' };
    const secondaryAction = welcome.secondaryAction;

    const welcomeHtml = renderTemplate(welcomeTemplate, {
      site_title: site.title || 'Notes',
      site_description: site.description || '',
      welcome_title: welcome.title || site.title || 'Welcome',
      welcome_subtitle: welcome.subtitle || site.description || '',
      welcome_bio: welcome.bio || '',
      welcome_media: mediaHtml,
      welcome_overlay: welcome.overlayOpacity ?? 0.45,
      welcome_avatar: avatarHtml,
      welcome_highlights: highlights,
      welcome_social: socials,
      welcome_primary_action: primaryAction
        ? `<a class=\"btn\" href=\"${primaryAction.href}\">${primaryAction.label}</a>`
        : '',
      welcome_secondary_action: secondaryAction
        ? `<a class=\"btn ghost\" href=\"${secondaryAction.href}\">${secondaryAction.label}</a>`
        : ''
    });

    await fs.writeFile(path.join(distDir, 'welcome.html'), welcomeHtml, 'utf-8');
  }

  if (adminTemplate) {
    const adminHtml = renderTemplate(adminTemplate, {
      site_title: site.title || 'Notes'
    });
    await fs.writeFile(path.join(distDir, 'admin.html'), adminHtml, 'utf-8');
  }
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  build().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
