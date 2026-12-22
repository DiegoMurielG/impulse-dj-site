import packages from '../data/packages.json';
import booth from '../data/booth.json';

const pkgById = Object.fromEntries(packages.map((p) => [p.id, p]));
const defaultPkg = packages.find((p) => p.recommended) ?? packages[0];

function sceneFor({ audio, lights, karaoke }) {
  const base = `cabina${audio ? '-audio' : ''}${lights ? '-luces' : ''}`;
  const withKaraoke = `${base}-karaoke`;
  return karaoke && booth.scenes[withKaraoke] ? withKaraoke : base;
}

function readState(form) {
  const fd = new FormData(form);
  const pkg = pkgById[fd.get('paquete')] ?? defaultPkg;
  const qty = (id) => {
    const n = parseInt(fd.get(`extra-${id}`), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  return {
    audio: Boolean(pkg.hasAudio),
    lights: Boolean(pkg.hasLights) || qty('luces') > 0,
    karaoke: qty('karaoke') > 0,
    techo: qty('techo') > 0,
    lonas: Math.min(20, qty('lona')),
    humo: qty('humo') > 0,
    transporte: qty('transporte') > 0,
    horaExtra: qty('hora-extra') > 0,
  };
}

function apply(root, s) {
  const scene = sceneFor(s);
  root.querySelectorAll('[data-scene]').forEach((img) => {
    img.toggleAttribute('data-on', img.dataset.scene === scene);
  });

  root.querySelector('[data-booth-techo]')?.toggleAttribute('data-on', s.techo);
  const wrap = root.querySelector('[data-booth-scene-wrap]');
  if (wrap) {
    wrap.style.transformOrigin = wrap.dataset.techoOrigin || '50% 98%';
    wrap.style.transform = s.techo ? `scale(${wrap.dataset.techoScale || 0.66})` : '';
  }

  root.querySelector('[data-booth-lonas]')?.toggleAttribute('data-on', s.lonas > 0);
  const count = root.querySelector('[data-booth-lona-count]');
  if (count) count.textContent = `×${s.lonas}`;

  const showChip = {
    karaoke: s.karaoke && !scene.endsWith('-karaoke'),
    humo: s.humo,
    transporte: s.transporte,
    'hora-extra': s.horaExtra,
  };
  root.querySelectorAll('[data-chip]').forEach((c) => {
    c.hidden = !showChip[c.dataset.chip];
  });
}

function update(form) {
  const root = document.querySelector('[data-booth]');
  if (root && form) apply(root, readState(form));
}

function updateAll() {
  document.querySelectorAll('[data-booking-form]').forEach(update);
}

const onChange = (e) => update(e.target.closest?.('[data-booking-form]'));
document.addEventListener('input', onChange);
document.addEventListener('change', onChange);
document.addEventListener('reset', (e) => {
  const form = e.target.closest?.('[data-booking-form]');
  if (form) setTimeout(() => update(form), 0);
});
document.addEventListener('page:ready', () => requestAnimationFrame(updateAll));
requestAnimationFrame(updateAll);
