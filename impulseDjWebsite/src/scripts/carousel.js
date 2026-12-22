const registry = new Set();
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

function initCarousel(root) {
  const track = root.querySelector('[data-carousel-track]');
  if (!track || track.dataset.ready) return;
  track.dataset.ready = '1';

  const slides = [...track.children];
  const N = Number(root.dataset.count) || Math.round(slides.length / 3);
  const realTotal = Number(root.dataset.real) || 0;
  const counter = root.querySelector('[data-carousel-counter]');
  const pad = (n) => String(n).padStart(2, '0');

  const geom = () => {
    const cs = getComputedStyle(track);
    const gap = parseFloat(cs.columnGap) || parseFloat(cs.gap) || 0;
    const w = slides[0].offsetWidth;
    return { w, step: w + gap, pad: parseFloat(cs.paddingLeft) || 0 };
  };
  const centerOf = (i) => {
    const g = geom();
    return g.pad + i * g.step + g.w / 2 - track.clientWidth / 2;
  };
  const nearest = () => {
    const g = geom();
    const i = Math.round((track.scrollLeft + track.clientWidth / 2 - g.pad - g.w / 2) / g.step);
    return Math.min(slides.length - 1, Math.max(0, i));
  };
  const period = () => N * geom().step;

  let currentIdx = 0;
  let glideRaf = 0;
  let glideIdx = null;
  let down = false;
  let moved = false;
  let idle = 0;

  function update() {
    const best = nearest();
    currentIdx = best;
    slides.forEach((el, i) => {
      const diff = i - best;
      el.dataset.pos = diff === 0 ? 'center' : diff === -1 ? 'left' : diff === 1 ? 'right' : diff < -1 ? 'far-left' : 'far-right';
    });
    if (counter) {
      const idx = Number(slides[best].dataset.idx);
      counter.textContent = idx < realTotal ? `${pad(idx + 1)} / ${pad(realTotal)}` : `-- / ${pad(realTotal)}`;
    }
  }

  function recenter() {
    if (glideRaf || down) return;
    const S = period();
    const L1 = centerOf(N);
    const x = track.scrollLeft;
    let shift = 0;
    if (x < L1 - S / 2) shift = S;
    else if (x >= L1 + S / 2) shift = -S;
    if (!shift) return;
    track.classList.add('is-recentering');
    track.scrollLeft = x + shift;
    update();
    requestAnimationFrame(() => requestAnimationFrame(() => track.classList.remove('is-recentering')));
  }

  function stopGlide() {
    if (!glideRaf) return;
    cancelAnimationFrame(glideRaf);
    glideRaf = 0;
    glideIdx = null;
    track.classList.remove('is-gliding');
  }

  function glideTo(idx, duration = 520) {
    cancelAnimationFrame(glideRaf);
    const to = centerOf(idx);
    const from = track.scrollLeft;
    const dist = to - from;
    track.classList.add('is-gliding');
    if (Math.abs(dist) < 1 || reduceMotion()) {
      track.scrollLeft = to;
      glideRaf = 0;
      glideIdx = null;
      update();
      requestAnimationFrame(() => track.classList.remove('is-gliding'));
      setTimeout(recenter, 60);
      return;
    }
    const t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      track.scrollLeft = from + dist * easeOutQuart(t);
      if (t < 1) {
        glideRaf = requestAnimationFrame(tick);
        return;
      }
      track.scrollLeft = to;
      glideRaf = 0;
      glideIdx = null;
      update();
      requestAnimationFrame(() => track.classList.remove('is-gliding'));
      setTimeout(recenter, 60);
    };
    glideRaf = requestAnimationFrame(tick);
  }

  function step(dir) {
    const base = glideIdx ?? currentIdx;
    let target = base + dir;
    const S = period();
    let shift = 0;
    if (target < N) shift = S;
    else if (target >= 2 * N) shift = -S;
    if (shift) {
      cancelAnimationFrame(glideRaf);
      glideRaf = 0;
      track.classList.add('is-recentering');
      track.scrollLeft += shift;
      target += shift > 0 ? N : -N;
      update();
      requestAnimationFrame(() => requestAnimationFrame(() => track.classList.remove('is-recentering')));
    }
    target = Math.min(slides.length - 1, Math.max(0, target));
    glideIdx = target;
    glideTo(target);
  }

  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(update);
    clearTimeout(idle);
    idle = setTimeout(recenter, 140);
  }, { passive: true });

  root.querySelector('[data-carousel-prev]')?.addEventListener('click', () => step(-1));
  root.querySelector('[data-carousel-next]')?.addEventListener('click', () => step(1));

  track.addEventListener('wheel', stopGlide, { passive: true });
  track.addEventListener('touchstart', stopGlide, { passive: true });

  let startX = 0;
  let startLeft = 0;
  track.addEventListener('pointerdown', (e) => {
    stopGlide();
    if (e.pointerType !== 'mouse') return;
    down = true;
    moved = false;
    startX = e.clientX;
    startLeft = track.scrollLeft;
  });
  track.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 5) {
      moved = true;
      track.classList.add('is-dragging');
      track.setPointerCapture?.(e.pointerId);
    }
    if (moved) track.scrollLeft = startLeft - dx * 1.2;
  });
  const end = () => {
    if (!down) return;
    down = false;
    track.classList.remove('is-dragging');
  };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);
  track.addEventListener('pointerleave', end);
  track.addEventListener('click', (e) => {
    if (moved) {
      e.preventDefault();
      e.stopPropagation();
      moved = false;
    }
  }, true);

  track.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const slide = e.target.closest?.('.tron-slide');
    const sibling = e.key === 'ArrowRight' ? slide?.nextElementSibling : slide?.previousElementSibling;
    const btn = sibling?.querySelector('button:not(:disabled)');
    if (!btn) return;
    e.preventDefault();
    btn.focus({ preventScroll: true });
    glideIdx = slides.indexOf(sibling);
    glideTo(glideIdx);
  });

  function centerOn(key) {
    const candidates = slides.map((el, i) => ({ el, i })).filter((c) => c.el.dataset.key === key);
    if (!candidates.length) return false;
    const cur = track.scrollLeft;
    let best = candidates[0];
    let bestDist = Infinity;
    candidates.forEach((c) => {
      const d = Math.abs(centerOf(c.i) - cur);
      if (d < bestDist) { bestDist = d; best = c; }
    });
    glideIdx = best.i;
    glideTo(best.i, 650);
    return true;
  }

  registry.add({ root, centerOn });

  requestAnimationFrame(() => {
    track.classList.add('is-recentering');
    track.scrollLeft = centerOf(N);
    requestAnimationFrame(() => {
      track.classList.remove('is-recentering');
      update();
      const key = window.dmgPlayer?.key?.();
      if (key) centerOn(key);
    });
  });
}

function initCarousels() {
  document.querySelectorAll('[data-carousel]').forEach(initCarousel);
}

document.addEventListener('player:select', (e) => {
  registry.forEach((c) => {
    if (!c.root.isConnected) registry.delete(c);
    else c.centerOn(e.detail.key);
  });
});

initCarousels();
document.addEventListener('page:ready', initCarousels);
