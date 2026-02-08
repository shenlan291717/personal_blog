(async function init() {
  const canvas = document.getElementById('graph-canvas');
  const ctx = canvas.getContext('2d');

  const state = {
    nodes: [],
    edges: [],
    view: { x: 0, y: 0, scale: 1 }
  };

  try {
    const res = await fetch('/graph.json');
    const graph = await res.json();
    state.nodes = graph.nodes.map((node) => ({
      ...node,
      x: (Math.random() - 0.5) * 400,
      y: (Math.random() - 0.5) * 300,
      vx: 0,
      vy: 0
    }));
    state.edges = graph.edges.map((edge) => ({
      ...edge,
      source: graph.nodes.findIndex((n) => n.id === edge.source),
      target: graph.nodes.findIndex((n) => n.id === edge.target)
    }));
  } catch (err) {
    ctx.fillText('图谱数据加载失败，请先执行构建。', 24, 48);
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  };
  resize();
  window.addEventListener('resize', resize);

  const strength = {
    repulsion: 2200,
    link: 0.02,
    center: 0.02,
    damping: 0.88
  };

  const tick = () => {
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    const { nodes, edges, view } = state;

    nodes.forEach((node) => {
      let fx = -node.x * strength.center;
      let fy = -node.y * strength.center;

      nodes.forEach((other) => {
        if (node === other) return;
        const dx = node.x - other.x;
        const dy = node.y - other.y;
        const dist = Math.sqrt(dx * dx + dy * dy) + 0.01;
        const force = strength.repulsion / (dist * dist);
        fx += (dx / dist) * force;
        fy += (dy / dist) * force;
      });

      node.vx = (node.vx + fx) * strength.damping;
      node.vy = (node.vy + fy) * strength.damping;
    });

    edges.forEach((edge) => {
      const source = nodes[edge.source];
      const target = nodes[edge.target];
      if (!source || !target) return;
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const dist = Math.sqrt(dx * dx + dy * dy) + 0.01;
      const desired = 140;
      const force = (dist - desired) * strength.link;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      source.vx += fx;
      source.vy += fy;
      target.vx -= fx;
      target.vy -= fy;
    });

    nodes.forEach((node) => {
      node.x += node.vx;
      node.y += node.vy;
    });

    ctx.save();
    ctx.translate(canvas.width / (2 * dpr) + view.x, canvas.height / (2 * dpr) + view.y);
    ctx.scale(view.scale, view.scale);

    ctx.strokeStyle = 'rgba(47, 111, 109, 0.3)';
    edges.forEach((edge) => {
      const source = nodes[edge.source];
      const target = nodes[edge.target];
      if (!source || !target) return;
      ctx.beginPath();
      ctx.moveTo(source.x, source.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    });

    nodes.forEach((node) => {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(194, 124, 72, 0.9)';
      ctx.arc(node.x, node.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f2a33';
      ctx.font = '12px "Avenir Next", sans-serif';
      ctx.fillText(node.title, node.x + 14, node.y + 4);
    });

    ctx.restore();

    requestAnimationFrame(tick);
  };

  let dragging = false;
  let last = { x: 0, y: 0 };

  canvas.addEventListener('mousedown', (event) => {
    dragging = true;
    last = { x: event.clientX, y: event.clientY };
  });

  window.addEventListener('mouseup', () => {
    dragging = false;
  });

  window.addEventListener('mousemove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    state.view.x += dx;
    state.view.y += dy;
    last = { x: event.clientX, y: event.clientY };
  });

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const delta = event.deltaY > 0 ? 0.9 : 1.1;
    state.view.scale = Math.min(2.5, Math.max(0.5, state.view.scale * delta));
  });

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2 - state.view.x) / state.view.scale;
    const y = (event.clientY - rect.top - rect.height / 2 - state.view.y) / state.view.scale;
    const target = state.nodes.find((node) => {
      const dx = node.x - x;
      const dy = node.y - y;
      return Math.sqrt(dx * dx + dy * dy) < 12;
    });
    if (target) {
      const encoded = target.slug
        .split('/')
        .filter(Boolean)
        .map((part) => encodeURIComponent(part))
        .join('/');
      window.location.href = `/notes/${encoded}.html`;
    }
  });

  requestAnimationFrame(tick);
})();
