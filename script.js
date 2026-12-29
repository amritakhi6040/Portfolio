(() => {
  const root = document.documentElement;
  const themeButton = document.querySelector('.theme-toggle');
  const themeIcon = document.querySelector('.theme-icon');
  const themeLabel = document.querySelector('.theme-label');
  const portraitSource = document.querySelector('#portrait-source');
  const heroCanvas = document.querySelector('#portrait-canvas');
  const panel = document.querySelector('#portrait-panel');
  const panelCanvas = document.querySelector('#portrait-panel-canvas');
  const panelLabel = document.querySelector('.portrait-panel-label');
  const hero = document.querySelector('.hero');
  const cards = [...document.querySelectorAll('.project-card[data-mark]')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const touchLayout = () => window.matchMedia('(max-width: 43.75rem), (pointer: coarse)').matches;
  const characters = ' .,:;i1tfLCG08@';
  const canvases = [heroCanvas, panelCanvas].map(canvas => ({ canvas, ctx: canvas.getContext('2d', { alpha: true }), particles: [], width: 0, height: 0, cellW: 0, cellH: 0 }));
  let activeMark = '';
  let focusedCard = null;
  let tappedCard = null;
  let heroVisible = true;
  let pointer = { x: -10000, y: -10000 };
  let frame = 0;
  let shapes = new Map();

  try {
    const savedTheme = localStorage.getItem('am-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') root.dataset.theme = savedTheme;
  } catch (_) {}

  function updateThemeButton() {
    const isLight = root.dataset.theme === 'light';
    themeButton.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode');
    themeIcon.textContent = isLight ? '☾' : '☼';
    themeLabel.textContent = isLight ? 'Dark mode' : 'Light mode';
  }

  function showPreviewPanel() {
    const shouldShow = Boolean(activeMark) && (!heroVisible || touchLayout());
    panel.classList.toggle('is-visible', shouldShow);
    panelLabel.textContent = activeMark;
    if (shouldShow) {
      resizeCanvas(canvases[1]);
      for (const particle of canvases[1].particles) { particle.x = particle.u * canvases[1].width; particle.y = particle.v * canvases[1].height; }
    }
  }

  function setMark(mark) {
    activeMark = mark || '';
    document.body.classList.toggle('project-preview-active', Boolean(activeMark));
    const reference = canvases[0];
    if (activeMark && reference.width && !shapes.has(activeMark)) {
      shapes.set(activeMark, buildMarkPoints(activeMark, reference.width, reference.height, reference.cellW, reference.cellH));
    }
    showPreviewPanel();
    animate();
  }

  function resizeCanvas(view) {
    const box = view.canvas.getBoundingClientRect();
    if (!box.width || !box.height || !portraitSource.naturalWidth) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    view.width = box.width;
    view.height = box.height;
    view.canvas.width = Math.round(box.width * ratio);
    view.canvas.height = Math.round(box.height * ratio);
    view.ratio = ratio;
    const cols = Math.max(48, Math.floor(box.width / 7));
    view.cellW = box.width / cols;
    view.cellH = view.cellW * 1.65;
    const rows = Math.ceil(box.height / view.cellH);
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    const sourceRatio = portraitSource.naturalWidth / portraitSource.naturalHeight;
    const boxRatio = box.width / box.height;
    let sw, sh, sx, sy;
    if (sourceRatio > boxRatio) {
      sh = portraitSource.naturalHeight;
      sw = sh * boxRatio;
      sx = (portraitSource.naturalWidth - sw) / 2;
      sy = 0;
    } else {
      sw = portraitSource.naturalWidth;
      sh = sw / boxRatio;
      sx = 0;
      sy = (portraitSource.naturalHeight - sh) * .40;
    }
    sampleCtx.drawImage(portraitSource, sx, sy, sw, sh, 0, 0, cols, rows);
    const pixels = sampleCtx.getImageData(0, 0, cols, rows).data;
    view.particles = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const index = (y * cols + x) * 4;
        const luminance = (pixels[index] * .2126 + pixels[index + 1] * .7152 + pixels[index + 2] * .0722) / 255;
        const darkness = 1 - luminance;
        const warm = darkness * 35;
        view.particles.push({
          u: (x * view.cellW) / box.width,
          v: (y * view.cellH) / box.height,
          x: x * view.cellW,
          y: y * view.cellH,
          char: characters[Math.min(characters.length - 1, Math.floor(darkness * characters.length))],
          color: `rgb(${Math.round(107 + luminance * 115 + warm)},${Math.round(75 + luminance * 111 + warm * .6)},${Math.round(54 + luminance * 91)})`
        });
      }
    }
  }

  function buildMarkPoints(mark, width, height, cellW, cellH) {
    const shape = document.createElement('canvas');
    shape.width = Math.max(1, Math.round(width));
    shape.height = Math.max(1, Math.round(height));
    const ctx = shape.getContext('2d', { willReadFrequently: true });
    const fontSize = Math.min(width * .15, height * .43);
    ctx.clearRect(0, 0, shape.width, shape.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${fontSize}px "Times New Roman", Times, serif`;
    ctx.fillText(mark, width / 2, height / 2, width * .9);
    const data = ctx.getImageData(0, 0, shape.width, shape.height).data;
    const points = [];
    const stepX = Math.max(3, cellW * .55);
    const stepY = Math.max(3, cellH * .55);
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        if (data[(Math.floor(y) * shape.width + Math.floor(x)) * 4 + 3] > 100) points.push({ u: x / width, v: y / height });
      }
    }
    return points;
  }

  function drawView(view) {
    if (!view.width || !view.height) return false;
    const { ctx, width, height, ratio } = view;
    const rect = view.canvas.getBoundingClientRect();
    const pointerInside = pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= rect.top && pointer.y <= rect.bottom;
    const mouseX = pointer.x - rect.left;
    const mouseY = pointer.y - rect.top;
    const repulsionRadius = Math.min(7.5 * view.cellW, 8 * parseFloat(getComputedStyle(root).fontSize));
    let unsettled = false;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // The character size stays tied to the same cell-width formula used by the original portrait.
    ctx.font = `${Math.max(7, view.cellW * 1.12)}px "Courier New", monospace`;
    ctx.textBaseline = 'top';
    const markPoints = activeMark ? shapes.get(activeMark) : null;
    const particles = view.particles;
    for (let i = 0; i < particles.length; i++) {
      const particle = particles[i];
      const point = markPoints && markPoints.length ? markPoints[i % markPoints.length] : particle;
      let targetX = point.u * width;
      let targetY = point.v * height;
      if (pointerInside) {
        const dx = targetX - mouseX;
        const dy = targetY - mouseY;
        const distance = Math.max(1, Math.hypot(dx, dy));
        if (distance < repulsionRadius) {
          const force = (repulsionRadius - distance) * .72;
          targetX += dx / distance * force;
          targetY += dy / distance * force;
        }
      }
      if (reducedMotion.matches) {
        particle.x = targetX;
        particle.y = targetY;
      } else {
        particle.x += (targetX - particle.x) * .2;
        particle.y += (targetY - particle.y) * .2;
        if (Math.abs(targetX - particle.x) > .45 || Math.abs(targetY - particle.y) > .45) unsettled = true;
      }
      ctx.fillStyle = particle.color;
      ctx.fillText(particle.char, particle.x, particle.y);
    }
    view.canvas.dataset.ready = 'true';
    if (view.canvas === heroCanvas) root.classList.add('portrait-ready');
    return !reducedMotion.matches && unsettled;
  }

  function animate() {
    if (frame) return;
    const loop = () => {
      frame = 0;
      let again = false;
      for (const view of canvases) again = drawView(view) || again;
      if (again) frame = requestAnimationFrame(loop);
    };
    if (reducedMotion.matches) {
      for (const view of canvases) drawView(view);
      return;
    }
    frame = requestAnimationFrame(loop);
  }

  function rebuildPortrait() {
    if (!portraitSource.naturalWidth) return;
    for (const view of canvases) resizeCanvas(view);
    const reference = canvases[0];
    shapes = new Map();
    if (activeMark) shapes.set(activeMark, buildMarkPoints(activeMark, reference.width, reference.height, reference.cellW, reference.cellH));
    for (const view of canvases) {
      for (const particle of view.particles) {
        particle.x = particle.u * view.width;
        particle.y = particle.v * view.height;
      }
    }
    animate();
  }

  themeButton.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('am-theme', root.dataset.theme); } catch (_) {}
    updateThemeButton();
    animate();
  });
  updateThemeButton();
  document.querySelector('#year').textContent = new Date().getFullYear();
  if (portraitSource.complete && portraitSource.naturalWidth) rebuildPortrait();
  portraitSource.addEventListener('load', rebuildPortrait);
  portraitSource.addEventListener('error', () => { heroCanvas.remove(); panelCanvas.remove(); });
  window.addEventListener('resize', rebuildPortrait, { passive: true });
  window.addEventListener('pointermove', event => {
    pointer = { x: event.clientX, y: event.clientY };
    animate();
  }, { passive: true });
  window.addEventListener('pointerleave', () => {
    pointer = { x: -10000, y: -10000 };
    animate();
  });
  const heroObserver = new IntersectionObserver(entries => {
    heroVisible = entries[0].isIntersecting;
    showPreviewPanel();
  }, { threshold: .12 });
  heroObserver.observe(hero);

  cards.forEach(card => {
    card.addEventListener('pointerenter', event => {
      if (touchLayout() || event.pointerType === 'touch') return;
      setMark(card.dataset.mark);
    });
    card.addEventListener('pointerleave', () => {
      if (!touchLayout() && focusedCard !== card) setMark('');
    });
    card.addEventListener('focusin', () => {
      focusedCard = card;
      setMark(card.dataset.mark);
    });
    card.addEventListener('focusout', event => {
      if (card.contains(event.relatedTarget)) return;
      if (focusedCard === card) focusedCard = null;
      if (touchLayout() && tappedCard) setMark(tappedCard.dataset.mark);
      else setMark('');
    });
    card.addEventListener('click', event => {
      if (!touchLayout() || event.target.closest('.repo-link')) return;
      if (tappedCard === card) {
        tappedCard = null;
        setMark('');
      } else {
        tappedCard = card;
        setMark(card.dataset.mark);
      }
    });
  });
  document.addEventListener('click', event => {
    if (touchLayout() && tappedCard && !event.target.closest('.project-card')) {
      tappedCard = null;
      setMark('');
    }
  });
  reducedMotion.addEventListener?.('change', animate);
})();






