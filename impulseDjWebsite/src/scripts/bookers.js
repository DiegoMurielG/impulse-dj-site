import site from '../data/site.json';

const RULES = {
  nombre: { strip: /[^\p{L}\p{M} '’.\-]/gu, max: 80 },
  whatsapp: { strip: /[^0-9+ ()\-]/g, max: 20 },
  direccion: { strip: /[^\p{L}\p{N} .,'’&\/()#+\-]/gu, max: 120 },
  mensaje: { strip: /[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, max: 600 },
};
const GENRES = { techno: 'Techno', reggaeton: 'Reggaetón' };

function clean(name, value) {
  const rule = RULES[name];
  let v = String(value);
  if (name !== 'mensaje') v = v.replace(/[\r\n\t]+/g, ' ');
  v = v.replace(rule.strip, '');
  if (name !== 'mensaje') v = v.replace(/ {2,}/g, ' ').replace(/^ /, '');
  return v.slice(0, rule.max);
}

function sanitizeField(el) {
  if (!(el.name in RULES)) return;
  const next = clean(el.name, el.value);
  if (next === el.value) return;
  const caret = el.selectionStart;
  const delta = el.value.length - next.length;
  el.value = next;
  if (caret !== null && typeof el.setSelectionRange === 'function') {
    try {
      const pos = Math.max(0, caret - delta);
      el.setSelectionRange(pos, pos);
    } catch { /* input type without selection */ }
  }
}

function normalize(form) {
  Object.keys(RULES).forEach((name) => {
    const el = form.elements[name];
    if (el) el.value = clean(name, el.value).trim();
  });
}

function validate(form) {
  const f = form.elements;
  const check = (el, ok, msg) => el?.setCustomValidity(ok ? '' : msg);
  check(f.nombre, f.nombre.value.trim().length >= 2 && /\p{L}/u.test(f.nombre.value), 'Escribe tu nombre (solo letras).');
  const digits = f.whatsapp.value.replace(/\D/g, '');
  check(f.whatsapp, digits.length >= 10 && digits.length <= 15, 'Escribe un número de 10 a 15 dígitos.');
  check(f.direccion, /[\p{L}\p{N}]/u.test(f.direccion.value) && f.direccion.value.trim().length >= 4, 'Escribe la dirección del venue.');
  const d = f.fecha.value;
  check(f.fecha, Boolean(d) && (!f.fecha.min || d >= f.fecha.min) && (!f.fecha.max || d <= f.fecha.max), 'Elige una fecha válida.');
  check(f.genero, f.genero.value in GENRES, 'Elige techno o reggaetón.');
}

function waUrl(form) {
  const d = Object.fromEntries(new FormData(form));
  const lines = [
    'Hola Diego, soy booker y quiero cotizar un set.',
    d.nombre && `Nombre: ${d.nombre}`,
    d.fecha && `Fecha: ${d.fecha}`,
    d.genero && `Género: ${GENRES[d.genero] ?? d.genero}`,
    d.direccion && `Venue: ${d.direccion}`,
    d.mensaje && `Mensaje: ${d.mensaje}`,
  ].filter(Boolean);
  return `https://wa.me/${site.contact.whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function setStatus(form, msg, isError = false, href = '') {
  let el = form.querySelector('[data-status]');
  if (!el) {
    el = document.createElement('p');
    el.dataset.status = '';
    el.setAttribute('role', 'status');
    form.append(el);
  }
  el.className = `text-sm ${isError ? 'text-orange' : 'text-blue'}`;
  el.textContent = msg;
  if (href) {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'ml-2 underline';
    a.textContent = 'Enviar también por WhatsApp';
    el.append(a);
  }
}

async function onSubmit(e, form) {
  e.preventDefault();
  normalize(form);
  validate(form);
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  setStatus(form, 'Enviando…');
  try {
    const body = new FormData(form);
    const t = window.dmgTrack;
    if (t) {
      body.set('recaptcha_token', await t.recaptcha('booking'));
      Object.entries(t.utm()).forEach(([k, v]) => body.set(k, v));
    }
    const res = await fetch('/api/booker.php', { method: 'POST', body, headers: { Accept: 'application/json' } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'No se pudo enviar la solicitud.');
    const href = waUrl(form);
    form.reset();
    setStatus(form, 'Solicitud enviada. Te responderé con disponibilidad.', false, href);
  } catch (err) {
    const msg = err instanceof TypeError ? 'No hay conexión con el servidor.' : err.message;
    setStatus(form, `${msg} Puedes enviar la solicitud por WhatsApp.`, true);
  } finally {
    btn.disabled = false;
  }
}

function init() {
  document.querySelectorAll('[data-booker-form]').forEach((form) => {
    if (form.dataset.ready) return;
    form.dataset.ready = '1';
    form.addEventListener('input', (e) => {
      if (!e.isComposing) sanitizeField(e.target);
      validate(form);
    });
    form.addEventListener('change', () => validate(form));
    form.addEventListener('submit', (e) => onSubmit(e, form));
    form.querySelector('[data-whatsapp]')?.addEventListener('click', () => {
      normalize(form);
      validate(form);
      if (!form.reportValidity()) return;
      window.dmgTrack?.contact?.('formulario-bookers');
      window.open(waUrl(form), '_blank', 'noopener');
    });
    validate(form);
  });
}

init();
document.addEventListener('page:ready', init);
