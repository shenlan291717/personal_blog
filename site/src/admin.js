(() => {
  const loginPanel = document.getElementById('login-panel');
  const editorPanel = document.getElementById('editor-panel');
  const loginHint = document.getElementById('login-hint');
  const editorHint = document.getElementById('editor-hint');

  const userInput = document.getElementById('admin-user');
  const passInput = document.getElementById('admin-pass');
  const loginBtn = document.getElementById('login-btn');
  const logoutBtn = document.getElementById('logout-btn');

  const slugInput = document.getElementById('note-slug');
  const noteSelect = document.getElementById('note-select');
  const contentArea = document.getElementById('note-content');
  const preview = document.getElementById('note-preview');
  const newBtn = document.getElementById('new-btn');
  const loadBtn = document.getElementById('load-btn');
  const saveBtn = document.getElementById('save-btn');
  const buildBtn = document.getElementById('build-btn');
  const exportBtn = document.getElementById('export-btn');
  const exportAllBtn = document.getElementById('export-all-btn');

  const folderInput = document.getElementById('folder-input');
  const folderCreateBtn = document.getElementById('folder-create');
  const folderList = document.getElementById('folder-list');
  const noteList = document.getElementById('note-list');
  const noteFilter = document.getElementById('note-filter');
  const versionList = document.getElementById('version-list');
  const versionRefreshBtn = document.getElementById('version-refresh');
  const versionRestoreBtn = document.getElementById('version-restore');

  const blockModeToggle = document.getElementById('block-mode');
  const addBlockBtn = document.getElementById('add-block-btn');
  const syncBlockBtn = document.getElementById('sync-block-btn');
  const blockEditor = document.getElementById('block-editor');
  const outline = document.getElementById('note-outline');
  const toolButtons = document.querySelectorAll('[data-insert]');

  const adminOverlay = document.getElementById('admin-overlay');
  const adminOpenBtn = document.getElementById('admin-open');
  const adminNewShortcut = document.getElementById('admin-new-shortcut');
  const adminFolderShortcut = document.getElementById('admin-folder-shortcut');
  const adminLoginToggle = document.getElementById('admin-login-toggle');
  const adminCloseBtn = document.getElementById('admin-close');
  const adminBackdrop = document.getElementById('admin-overlay-backdrop');
  const adminStatus = document.getElementById('admin-status');

  const tokenKey = 'adminToken';
  const draftKey = 'adminDraft';
  let token = localStorage.getItem(tokenKey) || '';
  let renderTimer;
  let noteCache = [];
  let folderCache = [];
  let blocks = [];
  let dragBlockIndex = null;
  let searchTimer;
  let selectedVersion = null;
  let slashMenu;
  let slashItems = [];
  let slashIndex = 0;
  let slashState = null;
  let activeEditor = contentArea;

  if (addBlockBtn) addBlockBtn.disabled = true;
  if (syncBlockBtn) syncBlockBtn.disabled = true;

  const setHint = (el, msg, ok = false) => {
    el.textContent = msg;
    el.style.color = ok ? '#9ed0b7' : '#f2b8b5';
  };

  const apiFetch = async (path, options = {}) => {
    const headers = new Headers(options.headers || {});
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (!headers.has('Content-Type') && options.body && !isFormData) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(path, { ...options, headers });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || 'Request failed');
    }
    return res;
  };

  const commandItems = [
    { key: 'h1', label: '标题 1', insert: '# ' },
    { key: 'h2', label: '标题 2', insert: '## ' },
    { key: 'h3', label: '标题 3', insert: '### ' },
    { key: 'quote', label: '引用', insert: '> ' },
    { key: 'task', label: '任务', insert: '- [ ] ' },
    { key: 'list', label: '列表', insert: '- ' },
    { key: 'code', label: '代码块', insert: '```\n\n```' },
    { key: 'hr', label: '分隔线', insert: '---\n' },
    { key: 'link', label: '链接', insert: '[text](url)' },
    { key: 'image', label: '图片', action: 'image' }
  ];

  const initSlashMenu = () => {
    slashMenu = document.createElement('div');
    slashMenu.className = 'slash-menu';
    document.body.appendChild(slashMenu);
  };

  const openOverlay = () => {
    if (!adminOverlay) return;
    adminOverlay.classList.add('show');
  };

  const closeOverlay = () => {
    if (!adminOverlay) return;
    adminOverlay.classList.remove('show');
  };

  const setToolbarState = (authed) => {
    if (adminOpenBtn) adminOpenBtn.disabled = !authed;
    if (adminNewShortcut) adminNewShortcut.disabled = !authed;
    if (adminFolderShortcut) adminFolderShortcut.disabled = !authed;
    if (adminStatus) adminStatus.textContent = authed ? '已登录' : '未登录';
    if (adminLoginToggle) adminLoginToggle.textContent = authed ? '打开编辑器' : '管理员登录';
  };

  const showEditor = () => {
    loginPanel.classList.add('hidden');
    editorPanel.classList.remove('hidden');
  };

  const showLogin = () => {
    editorPanel.classList.add('hidden');
    loginPanel.classList.remove('hidden');
  };

  const templateContent = () => `---\n` +
    `title: "新的笔记"\n` +
    `publish: true\n` +
    `summary: ""\n` +
    `links:\n` +
    `  - label: GitHub\n` +
    `    url: https://github.com/\n` +
    `tags: ["tag"]\n` +
    `---\n\n` +
    `# 标题\n\n` +
    `在这里写你的内容。\n`;

  const stripFrontmatter = (text) => text.replace(/^---[\s\S]*?---\s*/, '');

  const renderMath = (text) => {
    if (!window.katex) return text;
    const parts = text.split(/```/);
    return parts
      .map((part, idx) => {
        if (idx % 2 === 1) return part;
        let out = part.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
          try {
            return katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false });
          } catch {
            return expr;
          }
        });
        out = out.replace(/\$([^\n$]+?)\$/g, (_, expr) => {
          try {
            return katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false });
          } catch {
            return expr;
          }
        });
        return out;
      })
      .join('```');
  };

  const renderPreview = () => {
    if (!preview) return;
    if (!window.marked) {
      preview.textContent = 'Preview requires marked.min.js';
      return;
    }
    const raw = contentArea.value || '';
    const cleaned = stripFrontmatter(raw);
    const withMath = renderMath(cleaned);
    const html = window.marked.parse(withMath, { gfm: true, breaks: true });
    preview.innerHTML = html || '<p>暂无内容</p>';
    buildOutline();
  };

  const scheduleRender = () => {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderPreview, 200);
  };

  const saveDraft = () => {
    const payload = {
      slug: slugInput.value.trim(),
      content: contentArea.value,
      updatedAt: Date.now()
    };
    localStorage.setItem(draftKey, JSON.stringify(payload));
  };

  const loadDraft = () => {
    const raw = localStorage.getItem(draftKey);
    if (!raw) return;
    try {
      const payload = JSON.parse(raw);
      if (payload.content) {
        contentArea.value = payload.content;
        slugInput.value = payload.slug || '';
        scheduleRender();
      }
    } catch {
      // ignore
    }
  };

  const downloadBlob = async (path, filename) => {
    const res = await apiFetch(path);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const parseBlocks = (text) => {
    const lines = text.split('\n');
    const blocksOut = [];
    let buffer = [];
    let inCode = false;

    for (const line of lines) {
      if (line.startsWith('```')) {
        inCode = !inCode;
        buffer.push(line);
        continue;
      }
      if (!inCode && line.trim() === '') {
        if (buffer.length) {
          blocksOut.push(buffer.join('\n'));
          buffer = [];
        }
        continue;
      }
      buffer.push(line);
    }
    if (buffer.length) blocksOut.push(buffer.join('\n'));
    return blocksOut.length ? blocksOut : [''];
  };

  const blocksToMarkdown = (blockList) => {
    return blockList.map((block) => block.trimEnd()).join('\n\n') + '\n';
  };

  const renderBlocks = () => {
    if (!blockEditor) return;
    blockEditor.innerHTML = '';
    blocks.forEach((block, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'admin-block';
      wrapper.draggable = true;
      wrapper.dataset.index = String(index);

      const head = document.createElement('div');
      head.className = 'admin-block-head';
      head.innerHTML = `<span class="admin-block-handle">:: Block ${index + 1}</span>`;

      const typeSelect = document.createElement('select');
      typeSelect.className = 'admin-block-type';
      ['paragraph', 'h1', 'h2', 'h3', 'quote', 'list', 'task', 'code'].forEach((type) => {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = type;
        typeSelect.appendChild(option);
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'btn ghost';
      delBtn.type = 'button';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', () => {
        blocks.splice(index, 1);
        if (blocks.length === 0) blocks = [''];
        syncFromBlocks();
        renderBlocks();
      });

      head.appendChild(delBtn);

      const textarea = document.createElement('textarea');
      textarea.value = block;
      textarea.dataset.index = String(index);
      textarea.addEventListener('input', () => {
        blocks[index] = textarea.value;
        syncFromBlocks();
      });

      wrapper.addEventListener('dragstart', () => {
        dragBlockIndex = index;
        wrapper.classList.add('dragging');
      });

      wrapper.addEventListener('dragend', () => {
        wrapper.classList.remove('dragging');
        dragBlockIndex = null;
      });

      wrapper.addEventListener('dragover', (event) => {
        event.preventDefault();
      });

      wrapper.addEventListener('drop', (event) => {
        event.preventDefault();
        if (dragBlockIndex === null || dragBlockIndex === index) return;
        const next = [...blocks];
        const [moved] = next.splice(dragBlockIndex, 1);
        next.splice(index, 0, moved);
        blocks = next;
        syncFromBlocks();
        renderBlocks();
      });

      wrapper.appendChild(head);
      wrapper.appendChild(textarea);
      blockEditor.appendChild(wrapper);

      const detectType = (text) => {
        if (/^```/.test(text.trim())) return 'code';
        if (/^###\s+/.test(text)) return 'h3';
        if (/^##\s+/.test(text)) return 'h2';
        if (/^#\s+/.test(text)) return 'h1';
        if (/^>\s+/.test(text)) return 'quote';
        if (/^- \[[ xX]\]\s+/.test(text)) return 'task';
        if (/^-\s+/.test(text)) return 'list';
        return 'paragraph';
      };

      const normalizeText = (text) =>
        text
          .replace(/^#{1,3}\s+/, '')
          .replace(/^>\s+/, '')
          .replace(/^- \[[ xX]\]\s+/, '')
          .replace(/^-+\s+/, '')
          .replace(/^```[\s\S]*?```/g, (match) => match.replace(/^```/, '').replace(/```$/, ''))
          .trim();

      const applyType = (text, type) => {
        const core = normalizeText(text);
        if (type === 'h1') return `# ${core}`;
        if (type === 'h2') return `## ${core}`;
        if (type === 'h3') return `### ${core}`;
        if (type === 'quote') return `> ${core}`;
        if (type === 'list') return core.split('\n').map((line) => (line ? `- ${line}` : '')).join('\n');
        if (type === 'task') return core.split('\n').map((line) => (line ? `- [ ] ${line}` : '')).join('\n');
        if (type === 'code') return `\`\`\`\n${text.replace(/^```|```$/g, '').trim()}\n\`\`\``;
        return core;
      };

      typeSelect.value = detectType(block);
      typeSelect.addEventListener('change', () => {
        const updated = applyType(textarea.value, typeSelect.value);
        textarea.value = updated;
        blocks[index] = updated;
        syncFromBlocks();
        renderBlocks();
      });

      head.appendChild(typeSelect);
    });
  };

  const slugify = (text) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const buildOutline = () => {
    if (!outline || !preview) return;
    const headings = Array.from(preview.querySelectorAll('h1, h2, h3'));
    if (!headings.length) {
      outline.innerHTML = '<p>暂无大纲</p>';
      return;
    }
    outline.innerHTML = '';
    headings.forEach((heading) => {
      const text = heading.textContent || '';
      if (!heading.id) heading.id = slugify(text) || `h-${Math.random().toString(36).slice(2, 8)}`;
      const link = document.createElement('a');
      link.href = `#${heading.id}`;
      link.textContent = text;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      outline.appendChild(link);
    });
  };

  const updateSlashMenu = (items) => {
    if (!slashMenu) return;
    slashMenu.innerHTML = '';
    items.forEach((item, index) => {
      const div = document.createElement('div');
      div.className = `slash-item${index === slashIndex ? ' active' : ''}`;
      div.textContent = `${item.key} — ${item.label}`;
      div.addEventListener('mousedown', (event) => {
        event.preventDefault();
        applySlashItem(item);
      });
      slashMenu.appendChild(div);
    });
  };

  const showSlashMenu = (input, match) => {
    if (!slashMenu) return;
    const query = match.query.toLowerCase();
    slashItems = commandItems.filter((item) => item.key.startsWith(query));
    if (!slashItems.length) {
      hideSlashMenu();
      return;
    }
    slashIndex = 0;
    slashState = { input, start: match.start, end: match.end };
    updateSlashMenu(slashItems);
    const rect = input.getBoundingClientRect();
    slashMenu.style.left = `${rect.left}px`;
    slashMenu.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 240)}px`;
    slashMenu.classList.add('show');
  };

  const hideSlashMenu = () => {
    if (!slashMenu) return;
    slashMenu.classList.remove('show');
    slashState = null;
  };

  const replaceRange = (input, start, end, text) => {
    const value = input.value;
    input.value = value.slice(0, start) + text + value.slice(end);
    input.selectionStart = input.selectionEnd = start + text.length;
  };

  const getLineInfo = (value, cursor) => {
    const lineStart = value.lastIndexOf('\n', cursor - 1) + 1;
    const lineEnd = value.indexOf('\n', cursor);
    return {
      lineStart,
      lineEnd: lineEnd === -1 ? value.length : lineEnd,
      line: value.slice(lineStart, lineEnd === -1 ? value.length : lineEnd),
      beforeCursor: value.slice(lineStart, cursor)
    };
  };

  const getSlashMatch = (value, cursor) => {
    const info = getLineInfo(value, cursor);
    const match = info.beforeCursor.match(/(^|\s)\/([A-Za-z0-9]*)$/);
    if (!match) return null;
    const start = info.lineStart + match.index + match[1].length;
    return { start, end: cursor, query: match[2] };
  };

  const handleAutoList = (event, input) => {
    if (event.key !== 'Enter') return false;
    const cursor = input.selectionStart || 0;
    const info = getLineInfo(input.value, cursor);
    const match = info.line.match(/^(\s*)(- \[.\]\s+|- |\d+\.\s+|> )/);
    if (!match) return false;
    event.preventDefault();
    const prefix = match[2];
    replaceRange(input, cursor, cursor, `\n${match[1]}${prefix}`);
    if (input !== contentArea) {
      const idx = Number(input.dataset.index || 0);
      blocks[idx] = input.value;
      syncFromBlocks();
      renderBlocks();
    }
    return true;
  };

  const applySlashItem = async (item) => {
    if (!slashState || !slashState.input) return;
    const input = slashState.input;
    hideSlashMenu();
    if (item.action === 'image') {
      await openFilePicker();
      return;
    }
    replaceRange(input, slashState.start, slashState.end, item.insert);
    input.focus();
    if (input === contentArea) {
      scheduleRender();
      saveDraft();
      if (blockModeToggle?.checked) {
        blocks = parseBlocks(contentArea.value || '');
        renderBlocks();
      }
    } else {
      const idx = Number(input.dataset.index || 0);
      blocks[idx] = input.value;
      syncFromBlocks();
      renderBlocks();
    }
  };

  const handleSlashForInput = (input) => {
    const cursor = input.selectionStart || 0;
    const match = getSlashMatch(input.value, cursor);
    if (match) {
      showSlashMenu(input, match);
    } else {
      hideSlashMenu();
    }
  };

  const handleSlashKeydown = (event) => {
    if (!slashMenu || !slashMenu.classList.contains('show')) return false;
    if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) {
      event.preventDefault();
    }
    if (event.key === 'ArrowDown') {
      slashIndex = (slashIndex + 1) % slashItems.length;
      updateSlashMenu(slashItems);
      return true;
    }
    if (event.key === 'ArrowUp') {
      slashIndex = (slashIndex - 1 + slashItems.length) % slashItems.length;
      updateSlashMenu(slashItems);
      return true;
    }
    if (event.key === 'Enter') {
      const item = slashItems[slashIndex];
      if (item) applySlashItem(item);
      return true;
    }
    if (event.key === 'Escape') {
      hideSlashMenu();
      return true;
    }
    return false;
  };

  const insertText = (text) => {
    if (blockModeToggle?.checked) {
      blocks.push(text);
      renderBlocks();
      syncFromBlocks();
      return;
    }
    const start = contentArea.selectionStart || 0;
    const end = contentArea.selectionEnd || 0;
    const value = contentArea.value;
    contentArea.value = value.slice(0, start) + text + value.slice(end);
    contentArea.selectionStart = contentArea.selectionEnd = start + text.length;
    contentArea.focus();
    scheduleRender();
    saveDraft();
  };

  const uploadFiles = async (files) => {
    const urls = [];
    for (const file of files) {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch('/admin/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (data.url) urls.push(data.url);
    }
    return urls;
  };

  const openFilePicker = async () => {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.addEventListener('change', async () => {
        if (input.files && input.files.length) {
          try {
            const urls = await uploadFiles(input.files);
            const markdown = urls.map((url) => `![](${url})`).join('\n');
            insertText(markdown + '\n');
            setHint(editorHint, '图片已插入', true);
          } catch (err) {
            setHint(editorHint, err.message || '上传失败');
          }
        }
        resolve();
      });
      input.click();
    });
  };

  const syncFromBlocks = () => {
    const markdown = blocksToMarkdown(blocks);
    contentArea.value = markdown;
    scheduleRender();
    saveDraft();
  };

  const toggleBlockMode = (enabled) => {
    if (!enabled) {
      blockEditor.classList.add('hidden');
      contentArea.classList.remove('hidden');
      if (addBlockBtn) addBlockBtn.disabled = true;
      if (syncBlockBtn) syncBlockBtn.disabled = true;
      return;
    }
    blocks = parseBlocks(contentArea.value || '');
    renderBlocks();
    blockEditor.classList.remove('hidden');
    contentArea.classList.add('hidden');
    if (addBlockBtn) addBlockBtn.disabled = false;
    if (syncBlockBtn) syncBlockBtn.disabled = false;
  };

  const renderFolders = () => {
    if (!folderList) return;
    folderList.innerHTML = '';
    const rootItem = document.createElement('div');
    rootItem.className = 'admin-folder-item';
    rootItem.dataset.folder = '';
    rootItem.textContent = '（根目录）';
    folderList.appendChild(rootItem);

    folderCache.forEach((folder) => {
      const item = document.createElement('div');
      const depth = folder.split('/').length - 1;
      item.className = 'admin-folder-item';
      item.dataset.folder = folder;
      item.style.paddingLeft = `${12 + depth * 12}px`;
      item.textContent = folder;
      folderList.appendChild(item);
    });

    folderList.querySelectorAll('.admin-folder-item').forEach((item) => {
      item.addEventListener('dragover', (event) => {
        event.preventDefault();
        item.classList.add('drag-over');
      });
      item.addEventListener('dragleave', () => {
        item.classList.remove('drag-over');
      });
      item.addEventListener('drop', async (event) => {
        event.preventDefault();
        item.classList.remove('drag-over');
        const slug = event.dataTransfer.getData('text/plain');
        if (!slug) return;
        try {
          await apiFetch('/admin/api/move', {
            method: 'POST',
            body: JSON.stringify({ slug, targetFolder: item.dataset.folder || '' })
          });
          await refreshList();
          if (slugInput.value.trim() === slug) {
            const base = slug.split('/').pop();
            slugInput.value = item.dataset.folder ? `${item.dataset.folder}/${base}` : base;
          }
          setHint(editorHint, '已移动', true);
        } catch (err) {
          setHint(editorHint, err.message || '移动失败');
        }
      });
    });
  };

  const renderNotes = (list) => {
    if (!noteList) return;
    const query = (noteFilter?.value || '').trim().toLowerCase();
    const source = list || noteCache;
    const filtered = source.filter((note) => {
      if (!query) return true;
      return (note.title || note.slug).toLowerCase().includes(query);
    });
    noteList.innerHTML = '';
    filtered.forEach((note) => {
      const item = document.createElement('div');
      item.className = 'admin-note-item';
      item.draggable = true;
      item.dataset.slug = note.slug;
      item.textContent = note.folder ? `${note.folder}/${note.slug.split('/').pop()}` : note.slug;
      item.title = note.title || note.slug;
      item.addEventListener('click', () => {
        loadNote(note.slug);
      });
      item.addEventListener('dragstart', (event) => {
        item.classList.add('dragging');
        event.dataTransfer.setData('text/plain', note.slug);
      });
      item.addEventListener('dragend', () => {
        item.classList.remove('dragging');
      });
      noteList.appendChild(item);
    });
  };

  const renderVersions = (list) => {
    if (!versionList) return;
    versionList.innerHTML = '';
    if (!list.length) {
      versionList.innerHTML = '<div class="admin-version-item">暂无版本</div>';
      selectedVersion = null;
      return;
    }
    list.forEach((item) => {
      const div = document.createElement('div');
      div.className = `admin-version-item${selectedVersion === item.id ? ' active' : ''}`;
      div.textContent = item.label;
      div.addEventListener('click', () => {
        selectedVersion = item.id;
        renderVersions(list);
      });
      versionList.appendChild(div);
    });
  };

  const loadVersions = async (slug) => {
    if (!slug) {
      renderVersions([]);
      return;
    }
    try {
      const res = await apiFetch(`/admin/api/versions?slug=${encodeURIComponent(slug)}`);
      const data = await res.json();
      selectedVersion = null;
      renderVersions(data || []);
    } catch (err) {
      setHint(editorHint, err.message || '版本加载失败');
    }
  };

  const refreshList = async () => {
    try {
      const res = await apiFetch('/admin/api/list');
      const data = await res.json();
      noteCache = data.notes || [];
      folderCache = data.folders || [];
      noteSelect.innerHTML = noteCache
        .map((note) => `<option value="${note.slug}">${note.title || note.slug}</option>`)
        .join('');
      renderFolders();
      renderNotes();
    } catch (err) {
      setHint(editorHint, err.message || '加载列表失败');
    }
  };

  const loadNote = async (slug) => {
    if (!slug) return;
    try {
      const res = await apiFetch(`/admin/api/load?slug=${encodeURIComponent(slug)}`);
      const data = await res.json();
      slugInput.value = data.slug || slug;
      contentArea.value = data.content;
      scheduleRender();
      saveDraft();
      if (blockModeToggle?.checked) {
        blocks = parseBlocks(contentArea.value || '');
        renderBlocks();
      }
      await loadVersions(data.slug || slug);
      setHint(editorHint, '已加载', true);
    } catch (err) {
      setHint(editorHint, err.message || '加载失败');
    }
  };

  loginBtn.addEventListener('click', async () => {
    try {
      loginHint.textContent = '';
      const res = await apiFetch('/admin/api/login', {
        method: 'POST',
        body: JSON.stringify({
          username: userInput.value.trim(),
          password: passInput.value
        })
      });
      const data = await res.json();
      token = data.token;
      localStorage.setItem(tokenKey, token);
      showEditor();
      setToolbarState(true);
      await refreshList();
      loadDraft();
      setHint(editorHint, '已登录');
    } catch (err) {
      setHint(loginHint, err.message || '登录失败');
    }
  });

  logoutBtn.addEventListener('click', () => {
    token = '';
    localStorage.removeItem(tokenKey);
    showLogin();
    setToolbarState(false);
  });

  newBtn.addEventListener('click', () => {
    contentArea.value = templateContent();
    slugInput.value = '';
    scheduleRender();
    saveDraft();
    if (blockModeToggle?.checked) {
      blocks = parseBlocks(contentArea.value || '');
      renderBlocks();
    }
    renderVersions([]);
    editorHint.textContent = '';
  });

  adminOpenBtn?.addEventListener('click', () => {
    openOverlay();
    showEditor();
  });

  adminLoginToggle?.addEventListener('click', () => {
    openOverlay();
    if (token) {
      showEditor();
    } else {
      showLogin();
    }
  });

  adminNewShortcut?.addEventListener('click', () => {
    openOverlay();
    showEditor();
    newBtn?.click();
  });

  adminFolderShortcut?.addEventListener('click', () => {
    openOverlay();
    showEditor();
    folderInput?.focus();
  });

  adminCloseBtn?.addEventListener('click', closeOverlay);
  adminBackdrop?.addEventListener('click', closeOverlay);

  loadBtn.addEventListener('click', async () => {
    const slug = noteSelect.value;
    if (!slug) return;
    loadNote(slug);
  });

  saveBtn.addEventListener('click', async () => {
    const slug = slugInput.value.trim();
    const content = contentArea.value.trim();
    if (!slug || !content) {
      setHint(editorHint, '请填写 slug 和内容');
      return;
    }
    try {
      await apiFetch('/admin/api/save', {
        method: 'POST',
        body: JSON.stringify({ slug, content, build: true })
      });
      await refreshList();
      await loadVersions(slug);
      setHint(editorHint, '保存并构建完成', true);
    } catch (err) {
      setHint(editorHint, err.message || '保存失败');
    }
  });

  buildBtn.addEventListener('click', async () => {
    try {
      await apiFetch('/admin/api/build', { method: 'POST', body: '{}' });
      setHint(editorHint, '构建完成', true);
    } catch (err) {
      setHint(editorHint, err.message || '构建失败');
    }
  });

  exportBtn.addEventListener('click', async () => {
    const slug = slugInput.value.trim() || noteSelect.value;
    if (!slug) {
      setHint(editorHint, '请选择或输入 slug');
      return;
    }
    try {
      await downloadBlob(`/admin/api/export?slug=${encodeURIComponent(slug)}`, `${slug.split('/').pop()}.md`);
      setHint(editorHint, '已导出', true);
    } catch (err) {
      setHint(editorHint, err.message || '导出失败');
    }
  });

  exportAllBtn.addEventListener('click', async () => {
    try {
      await downloadBlob('/admin/api/export-all', 'notes.zip');
      setHint(editorHint, '已导出全部', true);
    } catch (err) {
      setHint(editorHint, err.message || '导出失败');
    }
  });

  folderCreateBtn?.addEventListener('click', async () => {
    const path = folderInput.value.trim();
    if (!path) return;
    try {
      await apiFetch('/admin/api/folder', {
        method: 'POST',
        body: JSON.stringify({ path })
      });
      folderInput.value = '';
      await refreshList();
      setHint(editorHint, '文件夹已创建', true);
    } catch (err) {
      setHint(editorHint, err.message || '创建失败');
    }
  });

  versionRefreshBtn?.addEventListener('click', async () => {
    const slug = slugInput.value.trim() || noteSelect.value;
    await loadVersions(slug);
  });

  versionRestoreBtn?.addEventListener('click', async () => {
    const slug = slugInput.value.trim() || noteSelect.value;
    if (!slug || !selectedVersion) {
      setHint(editorHint, '请选择版本与笔记');
      return;
    }
    try {
      await apiFetch('/admin/api/restore', {
        method: 'POST',
        body: JSON.stringify({ slug, version: selectedVersion, build: true })
      });
      await loadNote(slug);
      setHint(editorHint, '已恢复版本', true);
    } catch (err) {
      setHint(editorHint, err.message || '恢复失败');
    }
  });

  noteFilter?.addEventListener('input', () => {
    const query = noteFilter.value.trim();
    clearTimeout(searchTimer);
    if (!query) {
      renderNotes(noteCache);
      return;
    }
    searchTimer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/admin/api/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        renderNotes(data);
      } catch {
        renderNotes(noteCache);
      }
    }, 200);
  });

  blockModeToggle?.addEventListener('change', (event) => {
    toggleBlockMode(event.target.checked);
  });

  addBlockBtn?.addEventListener('click', () => {
    blocks.push('');
    renderBlocks();
    syncFromBlocks();
  });

  syncBlockBtn?.addEventListener('click', () => {
    blocks = parseBlocks(contentArea.value || '');
    renderBlocks();
  });

  toolButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.getAttribute('data-action');
      if (action === 'image') {
        openFilePicker();
        return;
      }
      const text = btn.getAttribute('data-insert') || '';
      if (text) insertText(text);
    });
  });

  const attachEditorEvents = (input) => {
    input.addEventListener('focus', () => {
      activeEditor = input;
    });
    input.addEventListener('input', () => {
      scheduleRender();
      saveDraft();
      handleSlashForInput(input);
    });
    input.addEventListener('keydown', (event) => {
      if (handleSlashKeydown(event)) return;
      if (handleAutoList(event, input)) return;
      if (event.key === 'Escape') hideSlashMenu();
    });
    input.addEventListener('blur', () => {
      setTimeout(() => hideSlashMenu(), 100);
    });
    input.addEventListener('dragover', (event) => {
      if (event.dataTransfer?.types.includes('Files')) {
        event.preventDefault();
      }
    });
    input.addEventListener('drop', async (event) => {
      if (!event.dataTransfer?.files?.length) return;
      event.preventDefault();
      try {
        const urls = await uploadFiles(event.dataTransfer.files);
        const markdown = urls.map((url) => `![](${url})`).join('\n');
        insertText(markdown + '\n');
        setHint(editorHint, '图片已插入', true);
      } catch (err) {
        setHint(editorHint, err.message || '上传失败');
      }
    });
  };

  attachEditorEvents(contentArea);

  blockEditor?.addEventListener('focusin', (event) => {
    const target = event.target;
    if (target && target.tagName === 'TEXTAREA') {
      activeEditor = target;
    }
  });

  blockEditor?.addEventListener('input', (event) => {
    const target = event.target;
    if (target && target.tagName === 'TEXTAREA') {
      handleSlashForInput(target);
    }
  });

  blockEditor?.addEventListener('keydown', (event) => {
    const target = event.target;
    if (!target || target.tagName !== 'TEXTAREA') return;
    if (handleSlashKeydown(event)) return;
    if (handleAutoList(event, target)) return;
  });

  blockEditor?.addEventListener('dragover', (event) => {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
    }
  });

  blockEditor?.addEventListener('drop', async (event) => {
    const target = event.target;
    if (!target || target.tagName !== 'TEXTAREA') return;
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    try {
      const urls = await uploadFiles(event.dataTransfer.files);
      const markdown = urls.map((url) => `![](${url})`).join('\n');
      replaceRange(target, target.selectionStart || 0, target.selectionEnd || 0, markdown + '\n');
      const idx = Number(target.dataset.index || 0);
      blocks[idx] = target.value;
      syncFromBlocks();
      renderBlocks();
      setHint(editorHint, '图片已插入', true);
    } catch (err) {
      setHint(editorHint, err.message || '上传失败');
    }
  });

  slugInput.addEventListener('input', () => {
    saveDraft();
  });

  window.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveBtn.click();
    }
  });

  initSlashMenu();

  if (token) {
    showEditor();
    setToolbarState(true);
    refreshList().then(() => {
      loadDraft();
      scheduleRender();
      if (blockModeToggle?.checked) {
        blocks = parseBlocks(contentArea.value || '');
        renderBlocks();
      }
    });
  } else {
    setToolbarState(false);
  }
})();
