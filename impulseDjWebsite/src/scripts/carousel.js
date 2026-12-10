const registry = new Set();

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
  const stepSize = () => (slides[1] ? left(slides[1]) - left(slides[0]) : 284);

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
    const S = period();
    const L1 = centerScroll(slides[N]);
    const x = track.scrollLeft;
    let shift = 0;
    if (x < L1 - S / 2) shift = S;
    else if (x >= L1 + S / 2) shift = -S;
    if (!shift) return;
    track.style.scrollSnapType = 'none';
    track.style.scrollBehavior = 'auto';
    track.scrollLeft = x + shift;
    requestAnimationFrame(() => {
      track.style.scrollSnapType = '';
      track.style.scrollBehavior = '';
      update();
    });
  }

  let raf = 0;
  let idle = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(update);
    clearTimeout(idle);
    idle = setTimeout(recenter, 140);
  }, { passive: true });

  root.querySelector('[data-carousel-prev]')?.addEventListener('click', () => track.scrollBy({ left: -stepSize(), behavior: 'smooth' }));
  root.querySelector('[data-carousel-next]')?.addEventListener('click', () => track.scrollBy({ left: stepSize(), behavior: 'smooth' }));

  let down = false;
  let moved = false;
  let startX = 0;
  let startLeft = 0;
  track.addEventListener('pointerdown', (e) => {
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
    track.scrollTo({ left: centerScroll(sibling), behavior: 'smooth' });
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
    track.scrollTo({ left: centerScroll(best), behavior: 'smooth' });
    return true;
  }

  registry.add({ root, centerOn });

  requestAnimationFrame(() => {
    track.style.scrollBehavior = 'auto';
    track.style.scrollSnapType = 'none';
    track.scrollLeft = centerScroll(slides[N]);
    requestAnimationFrame(() => {
      track.style.scrollBehavior = '';
      track.style.scrollSnapType = '';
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
