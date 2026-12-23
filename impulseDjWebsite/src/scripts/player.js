import media from '../data/media.json';
import generated from '../data/media.generated.json';

const DEFAULT_VOLUME = 50;
const VOLUME_KEY = 'dmg-vol';
const FALLBACK_COVER = media.fallbackCover;
const CIRC_LG = 842;
const CIRC_MINI = 113;

const items = [
  ...media.soundcloud.map((t) => ({ ...t, source: 'soundcloud', key: `soundcloud:${t.id}` })),
  ...media.youtube.map((t) => ({ ...t, source: 'youtube', key: `youtube:${t.id}` })),
].map((t) => ({ ...t, cover: generated.covers?.[t.key] || FALLBACK_COVER }));
const byKey = Object.fromEntries(items.map((t) => [t.key, t]));
const listOf = (source) => items.filter((t) => t.source === source);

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
  stageVisible: false,
  overlay: false,
};
let req = 0;
let lastFocus = null;

const $ = (sel) => document.querySelector(sel);
const all = (sel) => document.querySelectorAll(sel);
const pad = (n) => String(n).padStart(2, '0');
const fmt = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
};
const current = () => (s.key ? byKey[s.key] : null);
const isSource = (source) => current()?.source === source;
const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

/* ---------- title marquee ---------- */
const watchedTitles = new WeakSet();
const titleObserver = typeof ResizeObserver === 'undefined'
  ? null
  : new ResizeObserver((entries) => {
      entries.forEach(({ target }) => {
        if (target.dataset.title && target.clientWidth !== target._w) fitTitle(target);
      });
    });

function fitTitle(el) {
  const text = el.dataset.title ?? '';
  const width = el.clientWidth;
  el._w = width;
  el.classList.remove('is-marquee');
  el.style.removeProperty('--marquee-dur');
  const wrap = document.createElement('span');
  wrap.className = 'dmg-title';
  const item = document.createElement('span');
  item.className = 't';
  item.textContent = text;
  wrap.append(item);
  el.replaceChildren(wrap);
  if (!width || item.offsetWidth <= width) return;
  el.classList.add('is-marquee');
  const clone = item.cloneNode(true);
  clone.setAttribute('aria-hidden', 'true');
  wrap.append(clone);
  el.style.setProperty('--marquee-dur', `${Math.max(10, item.offsetWidth / 35)}s`);
}

function setTitle(el, text) {
  if (titleObserver && !watchedTitles.has(el)) {
    watchedTitles.add(el);
    titleObserver.observe(el);
  }
  if (el.dataset.title === text) return;
  el.dataset.title = text;
  fitTitle(el);
}

/* ---------- SoundCloud ---------- */
const sc = { widget: null, promise: null, api: null, loadedUrl: null };

function scLoadApi() {
  if (window.SC?.Widget) return Promise.resolve();
  sc.api ??= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://w.soundcloud.com/player/api.js';
    el.onload = resolve;
    el.onerror = reject;
    document.head.appendChild(el);
  });
  return sc.api;
}

function scGet(url) {
  sc.promise ??= (async () => {
    await scLoadApi();
    const iframe = document.createElement('iframe');
    iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=false&visual=false&show_comments=false`;
    iframe.title = 'Audio de SoundCloud';
    iframe.allow = 'autoplay; encrypted-media';
    iframe.tabIndex = -1;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.className = 'pointer-events-none fixed -left-[9999px] top-0 h-[166px] w-[300px]';
    document.getElementById('player-root').appendChild(iframe);
    const w = window.SC.Widget(iframe);
    await new Promise((resolve) => w.bind(window.SC.Widget.Events.READY, resolve));
    sc.loadedUrl = url;
    const E = window.SC.Widget.Events;
    w.bind(E.PLAY, () => {
      if (!isSource('soundcloud')) {
        w.pause();
        return;
      }
      s.playing = true;
      w.getDuration((d) => { s.dur = d; render(); });
      render();
    });
    w.bind(E.PAUSE, () => { if (isSource('soundcloud')) { s.playing = false; render(); } });
    w.bind(E.FINISH, () => { if (isSource('soundcloud')) onEnded(); });
    w.bind(E.PLAY_PROGRESS, (e) => {
      if (!isSource('soundcloud') || s.seeking) return;
      s.pos = e.currentPosition;
      render();
    });
    w.setVolume(s.volume);
    sc.widget = w;
    return w;
  })().catch((err) => {
    sc.promise = null;
    throw err;
  });
  return sc.promise;
}

async function scPlay(t, token) {
  const w = await scGet(t.url);
  if (token !== req) return;
  if (sc.loadedUrl === t.url) w.play();
  else {
    sc.loadedUrl = t.url;
    w.load(t.url, { auto_play: true, visual: false, show_comments: false });
  }
}

/* ---------- YouTube ---------- */
const yt = { player: null, promise: null, api: null, timer: null, loaded: null };

function ytLoadApi() {
  if (window.YT?.Player) return Promise.resolve();
  yt.api ??= new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
    const el = document.createElement('script');
    el.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(el);
  });
  return yt.api;
}

function ytTick() {
  const p = yt.player;
  if (!p?.getCurrentTime || !isSource('youtube') || s.seeking) return;
  s.pos = p.getCurrentTime() * 1000;
  s.dur = (p.getDuration() || 0) * 1000;
  render();
}

function ytState(e) {
  const S = window.YT.PlayerState;
  if (!isSource('youtube')) {
    if (e.data === S.PLAYING) yt.player?.pauseVideo?.();
    return;
  }
  if (e.data === S.PLAYING) {
    s.playing = true;
    clearInterval(yt.timer);
    yt.timer = setInterval(ytTick, 250);
  } else {
    if (e.data === S.PAUSED || e.data === S.ENDED) s.playing = false;
    clearInterval(yt.timer);
    if (e.data === S.ENDED) onEnded();
  }
  ytTick();
  render();
}

function ytGet(videoId) {
  yt.promise ??= (async () => {
    await ytLoadApi();
    const holder = $('[data-yt-holder]');
    if (!holder) throw new Error('no video holder');
    const mount = document.createElement('div');
    mount.className = 'h-full w-full';
    holder.replaceChildren(mount);
    return new Promise((resolve) => {
      const p = new window.YT.Player(mount, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1 },
        events: {
          onReady: () => {
            yt.player = p;
            yt.loaded = videoId;
            p.setVolume(s.volume);
            resolve(p);
          },
          onStateChange: ytState,
        },
      });
    });
  })().catch((err) => {
    yt.promise = null;
    throw err;
  });
  return yt.promise;
}

async function ytPlay(t, token) {
  const p = await ytGet(t.videoId);
  if (token !== req) return;
  if (yt.loaded === t.videoId) p.playVideo();
  else {
    yt.loaded = t.videoId;
    p.loadVideoById(t.videoId);
  }
}

function destroyYt() {
  clearInterval(yt.timer);
  try { yt.player?.destroy?.(); } catch { /* ignore */ }
  yt.player = null;
  yt.promise = null;
  yt.loaded = null;
}

/* ---------- floating / docked YouTube window ---------- */
let lastLayout = '';
let layoutRaf = 0;

function layoutYt() {
  const box = $('[data-yt-float]');
  if (!box) return;
  const on = isSource('youtube');
  box.hidden = !on;
  if (!on) {
    lastLayout = '';
    return;
  }
  const slot = $('[data-yt-slot]');
  const stage = $('[data-stage]');
  let docked = false;
  let r = null;
  if (slot && stage && !stage.hidden && !s.overlay) {
    r = slot.getBoundingClientRect();
    const vis = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    docked = r.width >= 200 && r.height >= 200 && vis >= r.height * 0.5;
  }
  const pending = slot?.closest('[data-ov-yt]')?.style.opacity === '0';
  const sig = docked
    ? `d|${r.left}|${r.top}|${r.width}|${r.height}|${pending}`
    : `f|${s.overlay}|${pending}`;
  if (sig === lastLayout) return;
  lastLayout = sig;
  box.classList.toggle('is-docked', docked);
  box.style.left = docked ? `${r.left}px` : '';
  box.style.top = docked ? `${r.top}px` : '';
  box.style.width = docked ? `${r.width}px` : '';
  box.style.height = docked ? `${r.height}px` : '';
  box.style.bottom = docked ? 'auto' : '';
  box.style.opacity = pending ? '0' : '';
}

function layoutLoop() {
  layoutYt();
  layoutRaf = isSource('youtube') ? requestAnimationFrame(layoutLoop) : 0;
}

function startLayout() {
  if (!layoutRaf) layoutRaf = requestAnimationFrame(layoutLoop);
}

/* ---------- engine control ---------- */
const scCtl = {
  toggle: () => sc.widget?.toggle(),
  pause: () => sc.widget?.pause(),
  seek: (ms) => sc.widget?.seekTo(ms),
  volume: (v) => sc.widget?.setVolume(v),
};
const ytCtl = {
  toggle: () => {
    const p = yt.player;
    if (!p) return;
    if (p.getPlayerState() === window.YT.PlayerState.PLAYING) p.pauseVideo();
    else p.playVideo();
  },
  pause: () => yt.player?.pauseVideo?.(),
  seek: (ms) => yt.player?.seekTo?.(ms / 1000, true),
  volume: (v) => yt.player?.setVolume?.(v),
};
const ctl = (source) => (source === 'youtube' ? ytCtl : scCtl);

/* ---------- render ---------- */
let renderedKey = null;
let renderedPanel = null;

function setSrc(img, src) {
  if (img && img.getAttribute('src') !== src) img.src = src;
}

function render() {
  const mini = $('[data-mini]');
  const overlay = $('[data-overlay]');
  if (!mini || !overlay) return;
  const t = current();
  if (!t) s.overlay = false;
  const covered = s.stageVisible || s.overlay;
  mini.hidden = !t || covered;
  overlay.hidden = !(t && s.overlay);
  document.documentElement.classList.toggle('player-open', Boolean(t) && s.overlay);
  $('[data-whatsapp-fab]')?.style.setProperty('transform', t && !covered ? 'translateY(-72px)' : '');
  document.body.style.paddingBottom = t ? '72px' : '';

  const pct = s.dur ? Math.min(1, s.pos / s.dur) : 0;

  if (t) {
    all('[data-player-title]').forEach((el) => setTitle(el, t.title));
    setSrc($('[data-mini-cover]'), t.cover);

    const stageEl = $('[data-stage]');
    const panel = stageEl && !stageEl.hidden ? stageEl : overlay;
    const q = (sel) => panel.querySelector(sel);
    setSrc(q('[data-ov-cover]'), t.cover);
    const list = listOf(t.source);
    const i = list.findIndex((x) => x.key === t.key);
    const prev = list[(i - 1 + list.length) % list.length];
    const next = list[(i + 1) % list.length];
    q('[data-side-prev-title]').textContent = prev.title;
    q('[data-side-next-title]').textContent = next.title;
    setSrc(q('[data-side-prev-img]'), prev.cover);
    setSrc(q('[data-side-next-img]'), next.cover);
    q('[data-ov-pos]').textContent = `${pad(i + 1)} / ${pad(list.length)}`;

    if (renderedKey !== t.key || renderedPanel !== panel) {
      renderedKey = t.key;
      renderedPanel = panel;
      q('[data-ov-keywords]').replaceChildren(
        ...(t.keywords ?? []).map((kw) => {
          const chip = document.createElement('span');
          chip.className = 'rounded-full border border-navy px-3 py-1 font-mono text-[11px] uppercase text-navy';
          chip.textContent = kw;
          return chip;
        })
      );
      q('[data-ov-link]').href = t.url;
      q('[data-ov-link-text]').textContent = t.source === 'soundcloud' ? 'Escuchar en SoundCloud ↗' : 'Ver en YouTube ↗';
    }
    q('[data-ov-disc]').hidden = t.source === 'youtube';
    const video = q('[data-ov-yt]');
    if (video) video.hidden = t.source !== 'youtube';

    all('[data-player-toggle]').forEach((b) => {
      b.querySelector('[data-icon-play]')?.classList.toggle('hidden', s.playing);
      b.querySelector('[data-icon-pause]')?.classList.toggle('hidden', !s.playing);
      b.setAttribute('aria-label', s.playing ? 'Pausar' : 'Reproducir');
    });

    const cur = fmt(s.pos);
    const dur = fmt(s.dur);
    all('[data-player-elapsed]').forEach((el) => { el.textContent = cur; });
    all('[data-player-duration]').forEach((el) => { el.textContent = dur; });
    $('[data-mini-time]').textContent = `${cur} / ${dur}`;

    if (!s.seeking) {
      all('[data-player-seek]').forEach((el) => {
        el.value = String(Math.round(pct * 1000));
        el.style.setProperty('--p', `${pct * 100}%`);
      });
    }

    const ringColor = s.playing ? '#FF8A3D' : '#688DFF';
    all('[data-ov-ring]').forEach((ring) => {
      ring.setAttribute('stroke-dashoffset', String(CIRC_LG * (1 - pct)));
      ring.setAttribute('stroke', ringColor);
    });
    const miniRing = $('[data-mini-ring]');
    miniRing?.setAttribute('stroke-dashoffset', String(CIRC_MINI * (1 - pct)));
    miniRing?.setAttribute('stroke', ringColor);
    all('[data-ov-yt-progress]').forEach((bar) => { bar.style.width = `${pct * 100}%`; });
    all('[data-ov-disc]').forEach((d) => d.classList.toggle('is-spinning', s.playing));
    $('[data-mini-disc]')?.classList.toggle('is-spinning', s.playing);
  } else {
    renderedKey = null;
  }

  all('[data-player-volume]').forEach((el) => {
    if (document.activeElement !== el) el.value = String(s.volume);
    el.style.setProperty('--p', `${s.volume}%`);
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
    btn.classList.toggle('is-selected', on);
    btn.classList.toggle('is-playing', on && s.playing);
    btn.setAttribute('aria-pressed', String(on && s.playing));
    const lab = btn.querySelector('[data-play-label]');
    if (lab) lab.textContent = on && s.playing ? 'Pausar' : 'Reproducir';
  });

  layoutYt();
}

/* ---------- actions ---------- */
function setOverlay(v) {
  if (v === s.overlay) return;
  if (v && !current()) return;
  s.overlay = v;
  if (v) lastFocus = document.activeElement;
  render();
  if (v) $('[data-overlay-close]')?.focus();
  else lastFocus?.focus?.();
}

function setupMediaSession(t) {
  if (!('mediaSession' in navigator) || !t) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: 'Impulse DMG',
    artwork: [{ src: t.cover }],
  });
  navigator.mediaSession.setActionHandler('play', () => { if (!s.playing) ctl(t.source).toggle(); });
  navigator.mediaSession.setActionHandler('pause', () => ctl(t.source).pause());
  navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
  navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
}

async function playItem(key, { from, quiet } = {}) {
  const t = byKey[key];
  if (!t) return;
  emit('player:select', { key });

  if (s.key === key) {
    if (!s.playing) ctl(t.source).toggle();
    if (from) emit('player:change', { key, from, quiet });
    return;
  }

  const prev = current();
  if (prev && prev.source !== t.source) ctl(prev.source).pause();

  const token = ++req;
  s.key = key;
  s.pos = 0;
  s.dur = 0;
  s.playing = false;
  render();
  emit('player:change', { key, from, quiet });
  render();
  if (t.source === 'youtube') startLayout();

  try {
    if (t.source === 'youtube') await ytPlay(t, token);
    else await scPlay(t, token);
    if (token === req) setupMediaSession(t);
  } catch {
    if (token === req) {
      s.key = null;
      s.playing = false;
      render();
      emit('player:close');
    }
  }
}

function step(dir) {
  const t = current();
  if (!t) return;
  const list = listOf(t.source);
  if (list.length < 2) return;
  const i = list.findIndex((x) => x.key === t.key);
  playItem(list[(i + dir + list.length) % list.length].key);
}

function onEnded() {
  const t = current();
  if (t && listOf(t.source).length > 1) step(1);
  else {
    s.playing = false;
    s.pos = 0;
    render();
  }
}

function closePlayer() {
  req++;
  scCtl.pause();
  ytCtl.pause();
  destroyYt();
  s.key = null;
  s.playing = false;
  s.pos = 0;
  s.dur = 0;
  s.overlay = false;
  render();
  emit('player:close');
}

function setVolume(v) {
  s.volume = v;
  if (v > 0) {
    s.lastVolume = v;
    try { localStorage.setItem(VOLUME_KEY, String(v)); } catch { /* ignore */ }
  }
  scCtl.volume(v);
  ytCtl.volume(v);
  render();
}

function toggleMute() {
  setVolume(s.volume === 0 ? s.lastVolume || DEFAULT_VOLUME : 0);
}

/* ---------- events ---------- */
document.addEventListener('click', (e) => {
  const target = e.target;
  const trackBtn = target.closest?.('[data-play-track]');
  if (trackBtn) {
    const key = trackBtn.dataset.playTrack;
    const quiet = Boolean(trackBtn.closest('[data-quiet]')) && byKey[key]?.source === 'soundcloud';
    const body = trackBtn.classList.contains('tron-disc-btn') ? trackBtn.querySelector('.tron-disc-body') : null;
    const from = body && !quiet ? { rect: body.getBoundingClientRect(), node: body.cloneNode(true) } : null;
    playItem(key, { from, quiet });
    return;
  }
  const t = current();
  if (target.closest?.('[data-player-toggle]')) { if (t) ctl(t.source).toggle(); }
  else if (target.closest?.('[data-player-prev]') || target.closest?.('[data-side-prev]')) step(-1);
  else if (target.closest?.('[data-player-next]') || target.closest?.('[data-side-next]')) step(1);
  else if (target.closest?.('[data-player-mute]')) toggleMute();
  else if (target.closest?.('[data-player-expand]')) {
    const stage = $('[data-stage]');
    if (t && (!stage || stage.hidden)) setOverlay(true);
  }
  else if (target.closest?.('[data-overlay-close]')) setOverlay(false);
  else if (target.closest?.('[data-player-close]')) closePlayer();
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.matches?.('[data-player-seek]')) {
    s.seeking = true;
    const pct = Number(el.value) / 1000;
    all('[data-player-seek]').forEach((o) => {
      o.value = el.value;
      o.style.setProperty('--p', `${pct * 100}%`);
    });
    const label = fmt(pct * s.dur);
    all('[data-player-elapsed]').forEach((o) => { o.textContent = label; });
  } else if (el.matches?.('[data-player-volume]')) {
    setVolume(Number(el.value));
  }
});

document.addEventListener('change', (e) => {
  if (!e.target.matches?.('[data-player-seek]')) return;
  const t = current();
  const ms = Math.round((Number(e.target.value) / 1000) * s.dur);
  if (t) ctl(t.source).seek(ms);
  s.pos = ms;
  s.seeking = false;
  render();
});

document.addEventListener('keydown', (e) => {
  if (!s.overlay) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    setOverlay(false);
    return;
  }
  if (e.key !== 'Tab') return;
  const focusable = [...$('[data-overlay]').querySelectorAll('button:not([disabled]), a[href], input:not([disabled])')].filter((el) => el.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

document.addEventListener('stage:visibility', (e) => {
  s.stageVisible = Boolean(e.detail?.visible);
  render();
});

document.addEventListener('page:ready', () => {
  s.overlay = false;
  render();
  if (isSource('youtube')) startLayout();
});

window.dmgPlayer = { key: () => s.key };
render();
