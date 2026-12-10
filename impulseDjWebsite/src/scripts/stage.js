import { gsap } from 'gsap';

const $ = (sel) => document.querySelector(sel);
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const HEADER_OFFSET = 89;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

let tween = null;
let ghost = null;
let ghostTarget = null;
let io = null;

function emitVisibility(visible) {
  document.dispatchEvent(new CustomEvent('stage:visibility', { detail: { visible } }));
}

function observe() {
  io?.disconnect();
  io = null;
  const stage = $('[data-stage]');
  if (!stage) {
    emitVisibility(false);
    return;
  }
  io = new IntersectionObserver(
    ([entry]) => emitVisibility(entry.isIntersecting && entry.intersectionRatio >= 0.25),
    { threshold: [0, 0.25, 0.5, 1] }
  );
  io.observe(stage);
}

function stageTop(stage) {
  return Math.max(0, stage.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET);
}

function targetOf(stage) {
  const video = stage.querySelector('[data-ov-yt]');
  return video && !video.hidden ? video : stage.querySelector('[data-ov-disc]');
}

function finish() {
  tween?.kill();
  tween = null;
  ghost?.remove();
  ghost = null;
  if (ghostTarget) ghostTarget.style.opacity = '';
  ghostTarget = null;
  const stage = $('[data-stage]');
  if (stage) {
    stage.style.opacity = '';
    const card = stage.querySelector('[data-stage-card]');
    if (card) {
      card.style.transform = '';
      card.style.opacity = '';
    }
  }
}

function reveal(from) {
  const stage = $('[data-stage]');
  if (!stage) return;
  finish();
  const wasHidden = stage.hidden;
  stage.hidden = false;
  ['height', 'minHeight', 'marginBottom'].forEach((p) => { stage.style[p] = ''; });
  if (!from) return;

  const y1 = stageTop(stage);
  if (reduce()) {
    window.scrollTo({ top: y1, behavior: 'instant' });
    return;
  }

  const target = targetOf(stage);
  const card = stage.querySelector('[data-stage-card]');
  const isVideo = target.hasAttribute('data-ov-yt');
  const r = from.rect;
  const g = from.node;
  g.classList.add('tron-ghost');
  Object.assign(g.style, {
    position: 'fixed',
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: '0',
    zIndex: '80',
    pointerEvents: 'none',
    borderRadius: '50%',
  });
  document.body.appendChild(g);
  ghost = g;
  ghostTarget = target;
  target.style.opacity = '0';
  if (wasHidden) stage.style.opacity = '0';
  if (card) card.style.opacity = '0';

  const y0 = window.scrollY;
  const prog = { p: 0 };
  tween = gsap.to(prog, {
    p: 1,
    duration: 0.9,
    ease: 'power3.inOut',
    onUpdate: () => {
      const p = prog.p;
      window.scrollTo({ top: lerp(y0, y1, p), behavior: 'instant' });
      const t = target.getBoundingClientRect();
      g.style.left = `${lerp(r.left, t.left, p)}px`;
      g.style.top = `${lerp(r.top, t.top, p)}px`;
      g.style.width = `${lerp(r.width, t.width, p)}px`;
      g.style.height = `${lerp(r.height, t.height, p)}px`;
      g.style.borderRadius = isVideo ? `${lerp(50, 0, p)}%` : '50%';
      if (wasHidden) stage.style.opacity = String(clamp01((p - 0.1) / 0.5));
      if (card) {
        const c = clamp01((p - 0.35) / 0.65);
        card.style.opacity = String(c);
        card.style.transform = `translateY(${(1 - c) * 40}px)`;
      }
    },
    onComplete: finish,
  });
}

function collapse() {
  const stage = $('[data-stage]');
  finish();
  if (!stage || stage.hidden) return;
  if (reduce()) {
    stage.hidden = true;
    return;
  }
  const h = stage.offsetHeight;
  const mb = parseFloat(getComputedStyle(stage).marginBottom) || 0;
  gsap.fromTo(
    stage,
    { height: h, minHeight: h, marginBottom: mb, opacity: 1 },
    {
      height: 0,
      minHeight: 0,
      marginBottom: 0,
      opacity: 0,
      duration: 0.45,
      ease: 'power2.inOut',
      onComplete: () => {
        stage.hidden = true;
        ['height', 'minHeight', 'marginBottom', 'opacity'].forEach((p) => { stage.style[p] = ''; });
      },
    }
  );
}

document.addEventListener('player:change', (e) => reveal(e.detail?.from ?? null));
document.addEventListener('player:close', collapse);

document.addEventListener('page:ready', () => {
  observe();
  const stage = $('[data-stage]');
  if (stage && window.dmgPlayer?.key?.()) stage.hidden = false;
});

document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-stage-scroll]')) {
    $('[data-carousels]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (e.target.closest?.('[data-player-expand]')) {
    const stage = $('[data-stage]');
    if (stage && !stage.hidden) window.scrollTo({ top: stageTop(stage), behavior: 'smooth' });
    else window.dmgGo?.('/conoce#muestra-sonora');
  }
});

observe();
