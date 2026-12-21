const MOBILE = '(max-width: 767px)';
const PHONE_ONLY = '(max-width: 1023px)';
const SLOW = new Set(['slow-2g', '2g', '3g']);
const GIVE_UP_MS = 8000;

function allowed() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const c = navigator.connection;
  if (!c) return true;
  return !c.saveData && !SLOW.has(c.effectiveType);
}

function start(video) {
  if (video.dataset.ready) return;
  if (video.hasAttribute('data-mobile-only') && !matchMedia(PHONE_ONLY).matches) return;
  video.dataset.ready = '1';
  if (!allowed()) return;

  const d = video.dataset;
  const mobile = matchMedia(MOBILE).matches;
  const webm = (mobile && d.webmMobile) || d.webm;
  const mp4 = (mobile && d.mp4Mobile) || d.mp4;
  const list = [];
  if (webm) list.push([webm, 'video/webm']);
  if (mp4) list.push([mp4, 'video/mp4']);
  if (!list.length) return;

  video.muted = true;
  list.forEach(([src, type]) => {
    const s = document.createElement('source');
    s.src = src;
    s.type = type;
    video.append(s);
  });
  video.preload = 'auto';
  video.load();

  let done = false;
  const giveUp = () => {
    if (done) return;
    done = true;
    video.pause();
    video.querySelectorAll('source').forEach((s) => s.remove());
    video.removeAttribute('src');
    video.load();
  };
  const timer = setTimeout(giveUp, GIVE_UP_MS);

  video.addEventListener('playing', () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    video.style.opacity = '1';
    const io = new IntersectionObserver(([entry]) => {
      if (!video.isConnected) { io.disconnect(); return; }
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    io.observe(video);
  }, { once: true });
  video.addEventListener('error', giveUp, { once: true, capture: true });
  video.play().catch(giveUp);
}

function init() {
  document.querySelectorAll('[data-hero-video]').forEach(start);
}

init();
document.addEventListener('page:ready', init);
