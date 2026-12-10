import media from '../data/media.json';

const tracks = Object.fromEntries(media.soundcloud.map((t) => [`soundcloud:${t.id}`, t]));
const order = Object.keys(tracks);

let storedVolume = 80;
try {
  const v = Number(localStorage.getItem('dmg-volume') ?? 80);
  if (Number.isFinite(v)) storedVolume = Math.min(100, Math.max(0, v));
} catch { /* storage unavailable */ }

const s = { key: null, playing: false, pos: 0, dur: 0, volume: storedVolume, seeking: false };
let widget = null;
let widgetPromise = null;
let scPromise = null;
let loadedUrl = null;

const $ = (sel) => document.querySelector(sel);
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
  bar.hidden = !t;
  $('[data-whatsapp-fab]')?.style.setProperty('transform', t ? 'translateY(-76px)' : '');
  if (t) {
    $('[data-player-title]').textContent = t.title;
    const toggle = $('[data-player-toggle]');
    toggle.textContent = s.playing ? '❚❚' : '▶';
    toggle.setAttribute('aria-label', s.playing ? 'Pausar' : 'Reproducir');
    $('[data-player-elapsed]').textContent = fmt(s.pos);
    $('[data-player-duration]').textContent = fmt(s.dur);
    if (!s.seeking) $('[data-player-seek]').value = s.dur ? String(Math.round((s.pos / s.dur) * 1000)) : '0';
  }
  const vol = $('[data-player-volume]');
  if (vol && document.activeElement !== vol) vol.value = String(s.volume);
  document.querySelectorAll('[data-play-track]').forEach((btn) => {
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
  render();
}

function setVolume(v) {
  s.volume = v;
  widget?.setVolume(v);
  try { localStorage.setItem('dmg-volume', String(v)); } catch { /* ignore */ }
}

document.addEventListener('click', (e) => {
  const trackBtn = e.target.closest?.('[data-play-track]');
  if (trackBtn) { playTrack(trackBtn.dataset.playTrack); return; }
  if (e.target.closest?.('[data-player-toggle]')) widget?.toggle();
  else if (e.target.closest?.('[data-player-prev]')) step(-1);
  else if (e.target.closest?.('[data-player-next]')) step(1);
  else if (e.target.closest?.('[data-player-close]')) closePlayer();
});

document.addEventListener('input', (e) => {
  if (e.target.matches?.('[data-player-seek]')) {
    s.seeking = true;
    $('[data-player-elapsed]').textContent = fmt((Number(e.target.value) / 1000) * s.dur);
  } else if (e.target.matches?.('[data-player-volume]')) {
    setVolume(Number(e.target.value));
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

document.addEventListener('page:ready', render);
render();
