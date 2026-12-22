import cfg from '../data/tracking.json';

const CONSENT_KEY = 'dmg_consent';
const UTM_KEY = 'dmg_utm';
const hasTrackers = Boolean(cfg.metaPixelId || cfg.ga4Id || cfg.clarityId);
let started = false;

const read = (k, store = localStorage) => { try { return store.getItem(k); } catch { return null; } };
const write = (k, v, store = localStorage) => { try { store.setItem(k, v); } catch { /* storage blocked */ } };
const consent = () => read(CONSENT_KEY);

function addScript(src) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function captureUtm() {
  const q = new URLSearchParams(location.search);
  const found = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'].forEach((k) => {
    const v = q.get(k);
    if (v) found[k] = v.slice(0, 100);
  });
  if (Object.keys(found).length) write(UTM_KEY, JSON.stringify(found), sessionStorage);
}

const utm = () => {
  try { return JSON.parse(read(UTM_KEY, sessionStorage) || '{}'); } catch { return {}; }
};

function startMeta() {
  if (!cfg.metaPixelId || window.fbq) return;
  const f = function () { if (f.callMethod) f.callMethod.apply(f, arguments); else f.queue.push(arguments); };
  window.fbq = f;
  if (!window._fbq) window._fbq = f;
  f.push = f;
  f.loaded = true;
  f.version = '2.0';
  f.queue = [];
  addScript('https://connect.facebook.net/en_US/fbevents.js');
  f('init', cfg.metaPixelId);
  f('track', 'PageView');
}

function startGa() {
  if (!cfg.ga4Id || window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', cfg.ga4Id, { send_page_view: false });
  window.gtag('event', 'page_view');
  addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cfg.ga4Id)}`);
}

function startClarity() {
  if (!cfg.clarityId || window.clarity) return;
  window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
  addScript(`https://www.clarity.ms/tag/${encodeURIComponent(cfg.clarityId)}`);
}

function start() {
  if (started || !hasTrackers) return;
  started = true;
  startMeta();
  startGa();
  startClarity();
}

function pageView() {
  if (!started) return;
  window.fbq?.('track', 'PageView');
  window.gtag?.('event', 'page_view', { page_title: document.title, page_location: location.href });
}

function syncHead() {
  const link = document.querySelector('link[rel="canonical"]');
  const base = link ? new URL(link.href).origin : location.origin;
  const path = location.pathname.replace(/\/index\.html$/, '/');
  const url = base + (path.endsWith('/') ? path : `${path}/`);
  link?.setAttribute('href', url);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title);
  const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', desc);
}

let rcPromise = null;
function loadRecaptcha() {
  if (!cfg.recaptchaSiteKey) return Promise.resolve(null);
  if (!rcPromise) {
    rcPromise = new Promise((resolve) => {
      const st = document.createElement('style');
      st.textContent = '.grecaptcha-badge{visibility:hidden}';
      document.head.appendChild(st);
      const s = document.createElement('script');
      s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(cfg.recaptchaSiteKey)}`;
      s.async = true;
      s.onload = () => resolve(window.grecaptcha ?? null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
  }
  return rcPromise;
}

async function recaptcha(action) {
  const g = await loadRecaptcha();
  if (!g) return '';
  try {
    await new Promise((r) => g.ready(r));
    return await g.execute(cfg.recaptchaSiteKey, { action });
  } catch {
    return '';
  }
}

window.dmgTrack = {
  utm,
  recaptcha,
  adsConsent: () => consent() === 'granted',
  lead(eventId, value) {
    if (!started) return;
    const hasValue = typeof value === 'number' && Number.isFinite(value);
    window.fbq?.('track', 'Lead', hasValue ? { value, currency: 'MXN' } : {}, { eventID: eventId });
    window.gtag?.('event', 'generate_lead', hasValue ? { value, currency: 'MXN' } : {});
  },
  contact(source) {
    if (!started) return;
    window.fbq?.('track', 'Contact', { content_name: source });
    window.gtag?.('event', 'contact', { method: source });
  },
};

function banner() { return document.querySelector('[data-consent-banner]'); }
function setConsent(value) {
  write(CONSENT_KEY, value);
  banner()?.setAttribute('hidden', '');
  if (value === 'granted') start();
  else if (started) location.reload();
}

document.addEventListener('click', (e) => {
  const t = e.target;
  if (t.closest?.('[data-consent-accept]')) setConsent('granted');
  else if (t.closest?.('[data-consent-reject]')) setConsent('denied');
  else if (t.closest?.('[data-consent-open]')) banner()?.removeAttribute('hidden');
  else if (t.closest?.('a[href*="wa.me"]')) window.dmgTrack.contact('whatsapp_link');
});

document.addEventListener('focusin', (e) => {
  const form = e.target.closest?.('[data-booking-form]');
  if (!form || !cfg.recaptchaSiteKey) return;
  loadRecaptcha();
  if (form.querySelector('[data-rc-note]')) return;
  const p = document.createElement('p');
  p.dataset.rcNote = '';
  p.className = 'text-xs text-muted';
  p.innerHTML = 'Este sitio está protegido por reCAPTCHA y se aplican la <a class="underline" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Política de privacidad</a> y los <a class="underline" href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">Términos del servicio</a> de Google.';
  form.append(p);
});

document.addEventListener('page:ready', () => {
  captureUtm();
  syncHead();
  pageView();
});

captureUtm();
if (consent() === 'granted') start();
else if (hasTrackers && consent() === null) banner()?.removeAttribute('hidden');
