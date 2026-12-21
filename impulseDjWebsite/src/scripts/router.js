const ROUTES = new Set(['/', '/contrata', '/conoce', '/contacto', '/fiestas-antro-bar', '/fiestas-privadas', '/muro-de-eventos']);
const cache = new Map();
let busy = false;

const normalize = (p) => p.replace(/\/index\.html$/, '/').replace(/(.)\/$/, '$1') || '/';
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let currentPath = normalize(location.pathname);

function fetchPage(href) {
  const key = href.split('#')[0];
  if (!cache.has(key)) {
    cache.set(
      key,
      fetch(key, { headers: { Accept: 'text/html' } }).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.text();
      })
    );
  }
  return cache.get(key).catch((err) => {
    cache.delete(key);
    throw err;
  });
}

function mergeHead(doc) {
  const haveLinks = new Set([...document.head.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href));
  const haveStyles = new Set([...document.head.querySelectorAll('style')].map((s) => s.textContent));
  const pending = [];
  doc.head.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
    const href = new URL(l.getAttribute('href'), location.href).href;
    if (haveLinks.has(href)) return;
    const el = document.createElement('link');
    el.rel = 'stylesheet';
    el.href = href;
    pending.push(new Promise((resolve) => { el.onload = el.onerror = resolve; }));
    document.head.appendChild(el);
  });
  doc.head.querySelectorAll('style').forEach((s) => {
    if (!haveStyles.has(s.textContent)) document.head.appendChild(s.cloneNode(true));
  });
  return Promise.all(pending);
}

function updateNav(pathname) {
  const p = normalize(pathname);
  document.querySelectorAll('[data-nav-link]').forEach((a) => {
    const on = normalize(new URL(a.href).pathname) === p;
    a.classList.toggle('border-b-2', on);
    a.classList.toggle('border-blue', on);
    a.classList.toggle('text-blue', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function scrollToHash(hash) {
  if (hash) {
    try {
      const el = document.querySelector(hash);
      if (el) { el.scrollIntoView(); return; }
    } catch { /* invalid hash */ }
  }
  window.scrollTo(0, 0);
}

async function go(href, { push = true } = {}) {
  if (busy) return;
  busy = true;
  const url = new URL(href, location.href);
  const main = document.getElementById('page-content');
  try {
    const html = await fetchPage(url.href);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const next = doc.getElementById('page-content');
    if (!next || !main) throw new Error('missing #page-content');
    await mergeHead(doc);
    const animate = !reduceMotion();
    if (animate) await main.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-out' }).finished;
    main.innerHTML = next.innerHTML;
    document.title = doc.title;
    const desc = doc.querySelector('meta[name="description"]');
    document.querySelector('meta[name="description"]')?.setAttribute('content', desc?.getAttribute('content') ?? '');
    if (push) history.pushState({}, '', url.pathname + url.search + url.hash);
    currentPath = normalize(url.pathname);
    updateNav(url.pathname);
    scrollToHash(url.hash);
    main.setAttribute('tabindex', '-1');
    main.focus({ preventScroll: true });
    if (animate) main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-in' });
    document.dispatchEvent(new CustomEvent('page:ready'));
  } catch {
    location.href = url.href;
  } finally {
    busy = false;
  }
}

function isRoutable(a, e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  if ((a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-no-route')) return false;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !ROUTES.has(normalize(url.pathname))) return false;
  if (normalize(url.pathname) === currentPath && url.hash) return false;
  return true;
}

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || !isRoutable(a, e)) return;
  e.preventDefault();
  const url = new URL(a.href, location.href);
  if (normalize(url.pathname) === currentPath) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  go(url.href);
});

const prefetch = (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a) return;
  const url = new URL(a.href, location.href);
  if (url.origin === location.origin && ROUTES.has(normalize(url.pathname)) && normalize(url.pathname) !== currentPath) {
    fetchPage(url.href).catch(() => {});
  }
};
document.addEventListener('pointerover', prefetch);
document.addEventListener('focusin', prefetch);

window.addEventListener('popstate', () => {
  if (normalize(location.pathname) === currentPath) return;
  go(location.href, { push: false });
});

window.dmgGo = (href) => {
  const url = new URL(href, location.href);
  if (normalize(url.pathname) === currentPath) scrollToHash(url.hash);
  else go(url.href);
};
