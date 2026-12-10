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

  const left = (el) => el.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft;
  const centerScroll = (el) => left(el) - (track.clientWidth - el.offsetWidth) / 2;
  const period = () => left(slides[N]) - left(slides[0]);

  let currentIdx = 0;
  let glideRaf = 0;
  let glideIdx = null;
  let down = false;
  let moved = false;
  let idle = 0;

  function update() {
    const rect = track.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    let best = 0;
    let bestDist = Infinity;
    slides.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - center);
      if (d < bestDist) { bestDist = d; best = i; }
    });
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
    const L1 = centerScroll(slides[N]);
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

  function glideTo(el, duration = 520) {
    cancelAnimationFrame(glideRaf);
    const to = centerScroll(el);
    const from = track.scrollLeft;
    const dist = to - from;
    track.classList.add('is-gliding');
    if (Math.abs(dist) < 1 || reduceMotion()) {
      track.scrollLeft = to;
      glideRaf = 0;
      glideIdx = null;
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
      track.classList.remove('is-gliding');
      setTimeout(recenter, 60);
    };
    glideRaf = requestAnimationFrame(tick);
  }

  function step(dir) {
    const base = glideIdx ?? currentIdx;
    const idx = Math.min(slides.length - 1, Math.max(0, base + dir));
    glideIdx = idx;
    glideTo(slides[idx]);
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
    glideTo(sibling);
  });

  function centerOn(key) {
    const candidates = slides.filter((el) => el.dataset.key === key);
    if (!candidates.length) return false;
    const cur = track.scrollLeft;
    let best = candidates[0];
    let bestDist = Infinity;
    candidates.forEach((el) => {
      const d = Math.abs(centerScroll(el) - cur);
      if (d < bestDist) { bestDist = d; best = el; }
    });
    glideIdx = slides.indexOf(best);
    glideTo(best, 650);
    return true;
  }

  registry.add({ root, centerOn });

  requestAnimationFrame(() => {
    track.classList.add('is-recentering');
    track.scrollLeft = centerScroll(slides[N]);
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
