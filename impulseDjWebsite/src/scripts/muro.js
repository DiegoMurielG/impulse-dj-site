const LIGHTBOX = '(max-width: 767px), (hover: none)';
const DURATION = 300;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let box = null;
let card = null;
let img = null;
let info = null;
let closeBtn = null;
let lastFocus = null;
let closeTimer = 0;
let settling = 0;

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

function fit() {
  if (!card || !img) return;
  const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0.8;
  const w = Math.min(window.innerWidth, window.innerHeight * ratio);
  card.style.width = `${w}px`;
  card.style.height = `${w / ratio}px`;
}

function build() {
  if (box?.isConnected) return;
  box = document.createElement('div');
  box.className = 'pl-box';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Flyer del evento');
  box.innerHTML = '<button type="button" class="pl-close" aria-label="Cerrar flyer">✕</button>'
    + '<figure class="pl-fig"><div class="pl-card" tabindex="0"><img class="pl-img" alt="" /><figcaption class="pl-info" aria-live="polite"></figcaption></div></figure>'
    + '<p class="pl-hint" aria-hidden="true"><span class="pl-hint-a">Toca el flyer para ver la información</span><span class="pl-hint-b">Toca para volver al flyer</span></p>';
  document.body.appendChild(box);
  closeBtn = box.querySelector('.pl-close');
  card = box.querySelector('.pl-card');
  img = box.querySelector('.pl-img');
  info = box.querySelector('.pl-info');
  img.addEventListener('load', fit);
  window.addEventListener('resize', () => { if (!box.hidden) fit(); });
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closeBox(); });
  card.addEventListener('click', () => box.toggleAttribute('data-info'));
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      box.toggleAttribute('data-info');
    }
  });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.pl-card') || e.target.closest('.pl-close')) return;
    closeBox();
  });
}

function openBox(poster) {
  build();
  clearTimeout(closeTimer);
  const d = poster.dataset;
  img.src = d.src;
  img.alt = d.name || '';
  fillInfo(info, d);
  box.removeAttribute('data-info');
  fit();
  box.hidden = false;
  document.documentElement.classList.add('pl-open');
  lastFocus = poster;
  void box.offsetWidth;
  box.classList.add('is-open');
  closeBtn.focus({ preventScroll: true });
}

function closeBox() {
  if (!box || box.hidden) return;
  box.classList.remove('is-open');
  const done = () => {
    box.hidden = true;
    document.documentElement.classList.remove('pl-open');
    lastFocus?.focus?.({ preventScroll: true });
  };
  clearTimeout(closeTimer);
  if (reduce()) done();
  else closeTimer = setTimeout(done, DURATION);
}

function settleHash() {
  const hash = location.hash;
  if (!hash || !document.querySelector('.ev-wall')) return;
  let target = null;
  try { target = document.querySelector(hash); } catch { return; }
  if (!target) return;
  const token = ++settling;
  const imgs = [...document.querySelectorAll('.ev-wall img')];
  imgs.forEach((i) => { i.loading = 'eager'; });
  const pending = imgs.filter((i) => !i.complete).map((i) => new Promise((resolve) => {
    i.addEventListener('load', resolve, { once: true });
    i.addEventListener('error', resolve, { once: true });
  }));
  const jump = () => { if (token === settling) target.scrollIntoView({ block: 'start' }); };
  jump();
  Promise.race([Promise.all(pending), new Promise((resolve) => setTimeout(resolve, 5000))]).then(() => {
    jump();
    setTimeout(jump, 150);
  });
}

const cancelSettle = () => { settling += 1; };
window.addEventListener('wheel', cancelSettle, { passive: true });
window.addEventListener('touchstart', cancelSettle, { passive: true });
window.addEventListener('hashchange', settleHash);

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

document.addEventListener('page:ready', () => {
  closeBox();
  settleHash();
});

settleHash();
