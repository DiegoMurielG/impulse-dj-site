import media from '../data/media.json';

const DEFAULT_VOLUME = 50;
const VOLUME_KEY = 'dmg-vol';

const tracks = Object.fromEntries(media.soundcloud.map((t) => [`soundcloud:${t.id}`, t]));
const order = Object.keys(tracks);

let initialVolume = DEFAULT_VOLUME;
try {
  const raw = localStorage.getItem(VOLUME_KEY);
  const v = Number(raw);
  if (raw !== null && Number.isFinite(v) && v > 0 && v <= 100) initialVolume = v;
} catch { /* storage unavailable */ }

const s = {
  key: null,
  playing: false,
  pos: 0,
  dur: 0,
  volume: initialVolume,
  lastVolume: initialVolume,
  seeking: false,
  expanded: false,
};
let widget = null;
let widgetPromise = null;
let scPromise = null;
let loadedUrl = null;

const $ = (sel) => document.querySelector(sel);
const all = (sel) => document.querySelectorAll(sel);
const isDesktop = () => matchMedia('(min-width: 768px)').matches;
const fmt = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function loadSC() {
  if (window.SC?.Widget) return Promise.resolve();
  scPromise ??= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://w.soundcloud.com/player/api.js';
    el.onload = resolve;
    el.onerror = reject;
    document.head.appendChild(el);
  });
  return scPromise;
}

function getWidget(url) {
  widgetPromise ??= (async () => {
    await loadSC();
    const iframe = document.createElement('iframe');
    iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=false&visual=false&show_comments=false`;
    iframe.title = 'Audio de SoundCloud';
    iframe.allow = 'autoplay';
    iframe.tabIndex = -1;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.className = 'pointer-events-none fixed -left-[9999px] top-0 h-[166px] w-[300px]';
    document.getElementById('player-root').appendChild(iframe);
    const w = window.SC.Widget(iframe);
    await new Promise((resolve) => w.bind(window.SC.Widget.Events.READY, resolve));
    loadedUrl = url;
    bindEvents(w);
    w.setVolume(s.volume);
    widget = w;
    return w;
  })().catch((err) => {
    widgetPromise = null;
    throw err;
  });
  return widgetPromise;
}

function bindEvents(w) {
  const E = window.SC.Widget.Events;
  w.bind(E.PLAY, () => {
    s.playing = true;
    w.getDuration((d) => { s.dur = d; render(); });
    render();
  });
  w.bind(E.PAUSE, () => { s.playing = false; render(); });
  w.bind(E.FINISH, () => {
    if (order.length > 1) step(1);
    else { s.playing = false; s.pos = 0; render(); }
  });
  w.bind(E.PLAY_PROGRESS, (e) => {
    s.pos = e.currentPosition;
    render();
  });
}

function render() {
  const bar = $('[data-player-bar]');
  if (!bar) return;
  const t = s.key ? tracks[s.key] : null;
  if (!t) s.expanded = false;
  bar.hidden = !t;
  bar.toggleAttribute('data-expanded', Boolean(t) && s.expanded);
  all('[data-player-expand]').forEach((b) => {
    b.setAttribute('aria-expanded', String(s.expanded));
  });

  const h = t ? bar.offsetHeight + 8 : 0;
  $('[data-whatsapp-fab]')?.style.setProperty('transform', t ? `translateY(-${h}px)` : '');
  document.body.style.paddingBottom = t ? '80px' : '';

  if (t) {
    all('[data-player-title]').forEach((el) => { el.textContent = t.title; });
    all('[data-player-toggle]').forEach((el) => {
      el.textContent = s.playing ? '❚❚' : '▶';
      el.setAttribute('aria-label', s.playing ? 'Pausar' : 'Reproducir');
    });
    all('[data-player-elapsed]').forEach((el) => { el.textContent = fmt(s.pos); });
    all('[data-player-duration]').forEach((el) => { el.textContent = fmt(s.dur); });
    if (!s.seeking) {
      const val = s.dur ? String(Math.round((s.pos / s.dur) * 1000)) : '0';
      all('[data-player-seek]').forEach((el) => { el.value = val; });
    }
  }

  all('[data-player-volume]').forEach((el) => {
    if (document.activeElement !== el) el.value = String(s.volume);
  });
  const muted = s.volume === 0;
  all('[data-player-mute]').forEach((b) => {
    b.querySelector('[data-icon-on]')?.classList.toggle('hidden', muted);
    b.querySelector('[data-icon-off]')?.classList.toggle('hidden', !muted);
    b.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar');
    b.setAttribute('aria-pressed', String(muted));
  });

  all('[data-play-track]').forEach((btn) => {
    const on = btn.dataset.playTrack === s.key;
    btn.setAttribute('aria-pressed', String(on && s.playing));
    const lab = btn.querySelector('[data-play-label]');
    if (lab) lab.textContent = on && s.playing ? 'Pausar' : 'Reproducir';
  });
}

function setupMediaSession(t) {
  if (!('mediaSession' in navigator) || !t) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: 'Impulse DMG' });
  navigator.mediaSession.setActionHandler('play', () => widget?.play());
  navigator.mediaSession.setActionHandler('pause', () => widget?.pause());
  navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
  navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
}

async function playTrack(key) {
  const t = tracks[key];
  if (!t) return;
  if (s.key === key && widget) { widget.toggle(); return; }
  s.key = key;
  s.pos = 0;
  s.dur = 0;
  s.playing = false;
  render();
  try {
    const w = await getWidget(t.url);
    if (loadedUrl === t.url) w.play();
    else {
      loadedUrl = t.url;
      w.load(t.url, { auto_play: true, visual: false, show_comments: false });
    }
    setupMediaSession(t);
  } catch {
    s.key = null;
    render();
  }
}

function step(dir) {
  if (!s.key || order.length < 2) return;
  const i = order.indexOf(s.key);
  playTrack(order[(i + dir + order.length) % order.length]);
}

function closePlayer() {
  widget?.pause();
  s.key = null;
  s.playing = false;
  s.pos = 0;
  s.dur = 0;
  s.expanded = false;
  render();
}

function setVolume(v) {
  s.volume = v;
  if (v > 0) {
    s.lastVolume = v;
    try { localStorage.setItem(VOLUME_KEY, String(v)); } catch { /* ignore */ }
  }
  widget?.setVolume(v);
  render();
}

function toggleMute() {
  if (s.volume === 0) setVolume(s.lastVolume || DEFAULT_VOLUME);
  else setVolume(0);
}

function toggleExpanded() {
  if (!s.key || isDesktop()) return;
  s.expanded = !s.expanded;
  render();
}

document.addEventListener('click', (e) => {
  const target = e.target;
  const trackBtn = target.closest?.('[data-play-track]');
  if (trackBtn) { playTrack(trackBtn.dataset.playTrack); return; }
  if (target.closest?.('[data-player-toggle]')) widget?.toggle();
  else if (target.closest?.('[data-player-prev]')) step(-1);
  else if (target.closest?.('[data-player-next]')) step(1);
  else if (target.closest?.('[data-player-mute]')) toggleMute();
  else if (target.closest?.('[data-player-expand]')) toggleExpanded();
  else if (target.closest?.('[data-player-close]')) closePlayer();
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.matches?.('[data-player-seek]')) {
    s.seeking = true;
    all('[data-player-seek]').forEach((o) => { if (o !== el) o.value = el.value; });
    const label = fmt((Number(el.value) / 1000) * s.dur);
    all('[data-player-elapsed]').forEach((o) => { o.textContent = label; });
  } else if (el.matches?.('[data-player-volume]')) {
    setVolume(Number(el.value));
  }
});

document.addEventListener('change', (e) => {
  if (e.target.matches?.('[data-player-seek]')) {
    const ms = Math.round((Number(e.target.value) / 1000) * s.dur);
    widget?.seekTo(ms);
    s.pos = ms;
    s.seeking = false;
    render();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && s.expanded) {
    s.expanded = false;
    render();
  }
});

window.addEventListener('resize', render);

document.addEventListener('page:ready', () => {
  s.expanded = false;
  render();
});
render();
