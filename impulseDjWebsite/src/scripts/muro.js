const LIGHTBOX = '(max-width: 767px), (hover: none)';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let box = null;
let fig = null;
let img = null;
let info = null;
let closeBtn = null;
let lastFocus = null;

function fillInfo(target, d) {
  target.replaceChildren();
  const h = document.createElement('h3');
  h.className = 'ev-info-name';
  h.textContent = d.name || '';
  const dl = document.createElement('dl');
  dl.className = 'ev-info-list';
  let rows = [];
  try { rows = JSON.parse(d.rows || '[]'); } catch { rows = []; }
  rows.forEach(([k, v]) => {
    const w = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = k;
    dd.textContent = v;
    w.append(dt, dd);
    dl.append(w);
  });
  target.append(h, dl);
}

function build() {
  if (box?.isConnected) return;
  box = document.createElement('div');
  box.className = 'pl-box';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Flyer del evento');
  box.innerHTML = '<button type="button" class="pl-close" aria-label="Cerrar flyer">✕</button><figure class="pl-fig" tabindex="0"><img class="pl-img" alt="" /><figcaption class="pl-info" aria-live="polite"></figcaption></figure>';
  document.body.appendChild(box);
  closeBtn = box.querySelector('.pl-close');
  fig = box.querySelector('.pl-fig');
  img = box.querySelector('.pl-img');
  info = box.querySelector('.pl-info');
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closeBox(); });
  fig.addEventListener('click', () => fig.toggleAttribute('data-info'));
  fig.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fig.toggleAttribute('data-info');
    }
  });
}

function openBox(poster) {
  build();
  const d = poster.dataset;
  img.src = d.src;
  img.alt = d.name || '';
  fillInfo(info, d);
  fig.removeAttribute('data-info');
  box.hidden = false;
  document.documentElement.classList.add('pl-open');
  lastFocus = poster;
  closeBtn.focus({ preventScroll: true });
}

function closeBox() {
  if (!box || box.hidden) return;
  box.hidden = true;
  document.documentElement.classList.remove('pl-open');
  lastFocus?.focus?.({ preventScroll: true });
}

document.addEventListener('click', (e) => {
  const poster = e.target.closest?.('[data-poster]');
  if (!poster || !matchMedia(LIGHTBOX).matches) return;
  openBox(poster);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeBox();
    return;
  }
  const poster = e.target.closest?.('[data-poster]');
  if (poster && (e.key === 'Enter' || e.key === ' ') && matchMedia(LIGHTBOX).matches) {
    e.preventDefault();
    openBox(poster);
  }
});

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-scroll-to]');
  if (!a) return;
  const target = document.querySelector(a.getAttribute('href'));
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
});

document.addEventListener('page:ready', closeBox);
