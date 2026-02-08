(async function init() {
  const grid = document.getElementById('note-grid');
  const folderTree = document.getElementById('folder-tree');
  const search = document.getElementById('search');
  const noteCount = document.getElementById('note-count');
  const linkCount = document.getElementById('link-count');

  let notes = [];
  let graph = { edges: [] };

  try {
    const [notesRes, graphRes] = await Promise.all([
      fetch('/notes.json'),
      fetch('/graph.json')
    ]);
    notes = await notesRes.json();
    graph = await graphRes.json();
  } catch (err) {
    grid.innerHTML = '<p>数据加载失败，请先执行构建。</p>';
    return;
  }

  const slugToUrl = (slug) => {
    const encoded = slug
      .split('/')
      .filter(Boolean)
      .map((part) => encodeURIComponent(part))
      .join('/');
    return `/notes/${encoded}.html`;
  };

  const render = (list) => {
    if (!list.length) {
      grid.innerHTML = '<p>没有匹配的笔记。</p>';
      if (folderTree) folderTree.innerHTML = '<p>没有匹配的文件夹。</p>';
      return;
    }
    grid.innerHTML = list
      .map((note) => {
        const tags = (note.tags || [])
          .map((tag) => `<span class="tag">${tag}</span>`)
          .join('');
        return `
          <article class="note-card">
            <h3>${note.title}</h3>
            <p>${note.summary || ''}</p>
            <div class="tag-list">${tags}</div>
            <a class="btn ghost" href="${slugToUrl(note.slug)}">阅读</a>
          </article>
        `;
      })
      .join('');
    renderFolders(list);
  };

  const renderFolders = (list) => {
    if (!folderTree) return;
    const map = new Map();
    list.forEach((note) => {
      const folder = note.folder || '';
      if (!map.has(folder)) map.set(folder, []);
      map.get(folder).push(note);
    });
    const folders = Array.from(map.keys()).sort((a, b) => a.localeCompare(b));
    const html = folders
      .map((folder) => {
        const depth = folder ? folder.split('/').length - 1 : 0;
        const title = folder || '（根目录）';
        const notes = map.get(folder) || [];
        const items = notes
          .map((note) => `<li><a href="${slugToUrl(note.slug)}">${note.title}</a></li>`)
          .join('');
        return `
          <div class="folder-card" style="--depth:${depth}">
            <details open>
              <summary>${title} <span>(${notes.length})</span></summary>
              <ul>${items}</ul>
            </details>
          </div>
        `;
      })
      .join('');
    folderTree.innerHTML = html || '<p>暂无文件夹。</p>';
  };

  const updateStats = (list) => {
    noteCount.textContent = list.length;
    linkCount.textContent = graph.edges.length;
  };

  render(notes);
  updateStats(notes);

  search.addEventListener('input', (event) => {
    const query = event.target.value.trim().toLowerCase();
    if (!query) {
      render(notes);
      updateStats(notes);
      return;
    }
    const filtered = notes.filter((note) => {
      const haystack = [
        note.title,
        note.summary,
        (note.tags || []).join(' '),
        note.body
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
    render(filtered);
    updateStats(filtered);
  });
})();
