function initCarousel(root) {
  const track = root.querySelector('[data-carousel-track]');
  if (!track || track.dataset.ready) return;
  track.dataset.ready = '1';
  const counter = root.querySelector('[data-carousel-counter]');
  const total = track.querySelectorAll('[data-play-track]').length;
  const pad = (n) => String(n).padStart(2, '0');

  function update() {
    const slides = [...track.children];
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
    if (counter) counter.textContent = `${pad(Math.min(total, best + 1))} / ${pad(total)}`;
  }

  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(update);
  }, { passive: true });

  root.querySelector('[data-carousel-prev]')?.addEventListener('click', () => track.scrollBy({ left: -270, behavior: 'smooth' }));
  root.querySelector('[data-carousel-next]')?.addEventListener('click', () => track.scrollBy({ left: 270, behavior: 'smooth' }));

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
    btn.focus();
    btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  });

  requestAnimationFrame(update);
}

function initCarousels() {
  document.querySelectorAll('[data-carousel]').forEach(initCarousel);
}

initCarousels();
document.addEventListener('page:ready', initCarousels);
