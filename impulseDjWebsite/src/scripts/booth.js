import packages from '../data/packages.json';

const pkgById = Object.fromEntries(packages.map((p) => [p.id, p]));
const defaultPkg = packages.find((p) => p.recommended) ?? packages[0];

function sceneFor({ audio, lights, karaoke }) {
  if (audio && lights && karaoke) return 'cabina-audio-luces-karaoke';
  if (audio && lights) return 'cabina-audio-luces';
  if (audio && karaoke) return 'cabina-audio-karaoke';
  if (audio) return 'cabina-audio';
  if (lights) return 'cabina-luces';
  return 'cabina';
}

function readState(form) {
  const fd = new FormData(form);
  const pkg = pkgById[fd.get('paquete')] ?? defaultPkg;
  const qty = (id) => {
    const n = parseInt(fd.get(`extra-${id}`), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const audio = Boolean(pkg.hasAudio);
  const lights = Boolean(pkg.hasLights) || qty('luces') > 0;
  const karaoke = audio && qty('karaoke') > 0;
  return {
    audio,
    lights,
    karaoke,
    techo: qty('techo') > 0,
    lonas: Math.min(20, qty('lona')),
    humo: qty('humo') > 0,
    transporte: qty('transporte') > 0,
    horaExtra: qty('hora-extra') > 0,
  };
}

function apply(booth, s) {
  const scene = sceneFor(s);
  booth.querySelectorAll('[data-scene]').forEach((img) => {
    img.toggleAttribute('data-on', img.dataset.scene === scene);
  });

  booth.querySelector('[data-booth-techo]')?.toggleAttribute('data-on', s.techo);
  const wrap = booth.querySelector('[data-booth-scene-wrap]');
  if (wrap) {
    wrap.style.transformOrigin = wrap.dataset.techoOrigin || '50% 98%';
    wrap.style.transform = s.techo ? `scale(${wrap.dataset.techoScale || 0.66})` : '';
  }

  const lonas = booth.querySelector('[data-booth-lonas]');
  lonas?.toggleAttribute('data-on', s.lonas > 0);
  const count = booth.querySelector('[data-booth-lona-count]');
  if (count) count.textContent = `×${s.lonas}`;

  const showChip = {
    karaoke: s.karaoke && !scene.includes('karaoke'),
    humo: s.humo,
    transporte: s.transporte,
    'hora-extra': s.horaExtra,
  };
  booth.querySelectorAll('[data-chip]').forEach((c) => {
    c.hidden = !showChip[c.dataset.chip];
  });
}

function update(form) {
  const booth = document.querySelector('[data-booth]');
  if (booth && form) apply(booth, readState(form));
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
