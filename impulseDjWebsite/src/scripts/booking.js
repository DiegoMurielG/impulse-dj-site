import site from '../data/site.json';
import packages from '../data/packages.json';
import extras from '../data/extras.json';
import { mxn } from '../lib/format.js';

const pkgById = Object.fromEntries(packages.map((p) => [p.id, p]));
const defaultPkg = packages.find((p) => p.recommended) ?? packages[0];

const RULES = {
  nombre: { strip: /[^\p{L}\p{M} '’.\-]/gu, max: 80 },
  whatsapp: { strip: /[^0-9+ ()\-]/g, max: 20 },
  tipo: { strip: /[^\p{L}\p{N} .,'’&\/()+\-]/gu, max: 60 },
  zona: { strip: /[^\p{L}\p{N} .,'’&\/()#+\-]/gu, max: 80 },
  aforo: { strip: /\D/g, max: 5 },
  mensaje: { strip: /[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, max: 600 },
};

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

function clampCounter(input, final = false) {
  const max = Number(input.closest('[data-counter]')?.dataset.max) || 0;
  const digits = input.value.replace(/\D/g, '').slice(0, 2);
  if (digits === '') {
    input.value = final ? '0' : '';
    return;
  }
  input.value = String(Math.min(max, parseInt(digits, 10)));
}

function normalize(form) {
  Object.keys(RULES).forEach((name) => {
    const el = form.elements[name];
    if (el) el.value = clean(name, el.value).trim();
  });
  form.querySelectorAll('[data-counter-input]').forEach((el) => clampCounter(el, true));
}

function validate(form) {
  const f = form.elements;
  const check = (el, ok, msg) => el?.setCustomValidity(ok ? '' : msg);
  check(f.nombre, f.nombre.value.trim().length >= 2 && /\p{L}/u.test(f.nombre.value), 'Escribe tu nombre (solo letras).');
  const digits = f.whatsapp.value.replace(/\D/g, '');
  check(f.whatsapp, digits.length >= 10 && digits.length <= 15, 'Escribe un número de 10 a 15 dígitos.');
  check(f.tipo, /[\p{L}\p{N}]/u.test(f.tipo.value), 'Describe el tipo de evento.');
  check(f.zona, /[\p{L}\p{N}]/u.test(f.zona.value), 'Escribe la ciudad o zona.');
  const n = Number(f.aforo.value);
  check(f.aforo, /^\d{1,5}$/.test(f.aforo.value) && n >= 1 && n <= 50000, 'El aforo debe ser un número entre 1 y 50,000.');
  const d = f.fecha.value;
  check(f.fecha, Boolean(d) && (!f.fecha.min || d >= f.fecha.min) && (!f.fecha.max || d <= f.fecha.max), 'Elige una fecha válida.');
}

function readState(form) {
  const fd = new FormData(form);
  const pkg = pkgById[fd.get('paquete')] ?? defaultPkg;
  const chosen = [];
  for (const e of extras) {
    if (e.price === null && !e.quotable) continue;
    if (e.id === 'luces' && pkg.hasLights) continue;
    if (e.requiresAudio && !pkg.hasAudio) continue;
    const raw = fd.get(`extra-${e.id}`);
    const qty = e.max > 1 ? Math.min(e.max, Math.max(0, parseInt(raw, 10) || 0)) : raw ? 1 : 0;
    if (qty > 0) chosen.push({ ...e, qty });
  }
  const extrasTotal = chosen.reduce((sum, e) => sum + (e.price ?? 0) * e.qty, 0);
  const total = pkg.price === null ? null : pkg.price + extrasTotal;
  return { pkg, chosen, total, data: Object.fromEntries(fd) };
}

const label = (e) => `${e.short ?? e.name}${e.qty > 1 ? ` x${e.qty}` : ''}${e.price === null ? ' (por cotizar)' : ''}`;
const extrasLabel = (chosen) => (chosen.length ? chosen.map(label).join(', ') : 'Ninguno');
const totalLabel = (total) => (total === null ? 'Por cotizar' : `${mxn(total)} MXN`);
const pkgLabel = (pkg) => (pkg.price === null ? pkg.name : `${pkg.name} (${mxn(pkg.price)} MXN / ${pkg.hours} h)`);

function waUrl({ pkg, chosen, total, data }) {
  const lines = [
    'Hola Diego, quiero cotizar un evento con Impulse DMG.',
    data.nombre && `Nombre: ${data.nombre}`,
    data.tipo && `Evento: ${data.tipo}`,
    data.fecha && `Fecha: ${data.fecha}`,
    data.zona && `Zona: ${data.zona}`,
    data.aforo && `Aforo: ${data.aforo}`,
    `Paquete: ${pkgLabel(pkg)}`,
    `Extras: ${extrasLabel(chosen)}`,
    `Total estimado: ${totalLabel(total)}`,
    data.mensaje && `Mensaje: ${data.mensaje}`,
  ].filter(Boolean);
  return `https://wa.me/${site.contact.whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function syncBooth(s) {
  const booth = document.querySelector('[data-booth]');
  if (!booth) return;
  const qty = (id) => s.chosen.find((e) => e.id === id)?.qty ?? 0;
  const on = {
    audio: s.pkg.hasAudio,
    lights: s.pkg.hasLights || qty('luces') > 0,
    techo: qty('techo') > 0,
    humo: qty('humo') > 0,
    lona: qty('lona') > 0,
    transporte: qty('transporte') > 0,
    'hora-extra': qty('hora-extra') > 0,
  };
  booth.querySelectorAll('[data-layer]').forEach((g) => {
    const id = g.dataset.layer;
    if (id === 'base') return;
    g.toggleAttribute('data-on', Boolean(on[id]));
  });
  const lonaText = booth.querySelector('[data-lona-count]');
  if (lonaText) lonaText.textContent = `LONAS ×${qty('lona')}`;
  const names = [s.pkg.name, ...s.chosen.map(label)];
  booth.querySelector('[data-booth-caption]').textContent = names.join(' · ');
  booth.querySelector('[data-booth-count]').textContent = `${names.length} ${names.length === 1 ? 'elemento' : 'elementos'}`;
  booth.querySelector('svg')?.setAttribute('aria-label', `Montaje: ${names.join(', ')}`);
}

function lockExtra(form, id, locked) {
  const el = form.querySelector(`input[name="extra-${id}"]`);
  if (!el) return;
  el.disabled = locked;
  if (locked) el.checked = false;
  el.closest('label')?.classList.toggle('opacity-40', locked);
}

function sync(form) {
  const s = readState(form);
  form.querySelectorAll('[data-total]').forEach((el) => { el.textContent = totalLabel(s.total); });
  lockExtra(form, 'luces', s.pkg.hasLights);
  lockExtra(form, 'karaoke', !s.pkg.hasAudio);
  syncBooth(s);
  return s;
}

function setStatus(form, msg, isError = false) {
  let el = form.querySelector('[data-status]');
  if (!el) {
    el = document.createElement('p');
    el.dataset.status = '';
    el.setAttribute('role', 'status');
    form.append(el);
  }
  el.className = `text-sm ${isError ? 'text-orange' : 'text-muted'}`;
  el.textContent = msg;
}

function getDialog() {
  let d = document.getElementById('booking-confirm');
  if (d) return d;
  d = document.createElement('dialog');
  d.id = 'booking-confirm';
  d.setAttribute('aria-labelledby', 'booking-confirm-title');
  d.className = 'm-auto w-[min(32rem,calc(100%-2rem))] border-2 border-blue bg-ink p-6 text-paper backdrop:bg-ink/80 backdrop:backdrop-blur-sm lg:p-8';
  d.innerHTML = `
    <p class="font-mono text-xs uppercase tracking-widest text-blue">Confirmación</p>
    <h2 id="booking-confirm-title" class="mt-2 font-display text-2xl font-bold uppercase">Solicitud enviada</h2>
    <p class="mt-3 text-muted">Recibimos los detalles de tu evento. Diego te responderá con la disponibilidad.</p>
    <dl class="mt-6 grid gap-2 border border-line p-4 text-sm">
      <div class="flex justify-between gap-4"><dt class="text-muted">Paquete</dt><dd data-sum="paquete" class="text-right"></dd></div>
      <div class="flex justify-between gap-4"><dt class="text-muted">Extras</dt><dd data-sum="extras" class="text-right"></dd></div>
      <div class="flex justify-between gap-4 border-t border-line pt-2 font-mono uppercase"><dt>Total estimado</dt><dd data-sum="total" class="text-blue"></dd></div>
    </dl>
    <div class="mt-6 flex flex-col gap-3 sm:flex-row">
      <a data-wa target="_blank" rel="noopener noreferrer" class="flex-1 bg-orange px-5 py-3.5 text-center font-mono text-sm uppercase tracking-wider text-ink hover:bg-paper">Enviar también por WhatsApp</a>
      <button type="button" data-close class="border border-line-strong px-6 py-3.5 font-mono text-sm uppercase tracking-wider hover:border-blue hover:text-blue">Cerrar</button>
    </div>`;
  document.body.appendChild(d);
  d.querySelector('[data-close]').addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  return d;
}

function showConfirm(s, waHref) {
  const d = getDialog();
  d.querySelector('[data-sum="paquete"]').textContent = s.pkg.price === null ? s.pkg.name : `${s.pkg.name} — ${mxn(s.pkg.price)} MXN`;
  d.querySelector('[data-sum="extras"]').textContent = extrasLabel(s.chosen);
  d.querySelector('[data-sum="total"]').textContent = totalLabel(s.total);
  d.querySelector('[data-wa]').href = waHref;
  d.showModal();
}

async function onSubmit(e, form) {
  e.preventDefault();
  normalize(form);
  validate(form);
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const s = sync(form);
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  setStatus(form, 'Enviando…');
  try {
    const body = new FormData(form);
    body.set('total_estimado', String(s.total ?? ''));
    const eventId = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    body.set('event_id', eventId);
    const t = window.dmgTrack;
    if (t) {
      body.set('recaptcha_token', await t.recaptcha('booking'));
      Object.entries(t.utm()).forEach(([k, v]) => body.set(k, v));
      if (t.adsConsent()) body.set('consent_ads', '1');
    }
    const res = await fetch('/api/contact.php', { method: 'POST', body, headers: { Accept: 'application/json' } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'No se pudo enviar la solicitud.');
    setStatus(form, '');
    t?.lead(eventId, s.total);
    showConfirm(s, waUrl(s));
    form.reset();
    sync(form);
  } catch (err) {
    const msg = err instanceof TypeError ? 'No hay conexión con el servidor.' : err.message;
    setStatus(form, `${msg} Puedes enviar la solicitud por WhatsApp.`, true);
  } finally {
    btn.disabled = false;
  }
}

export function initBooking(root = document) {
  root.querySelectorAll('[data-booking-form]').forEach((form) => {
    if (form.dataset.ready) return;
    form.dataset.ready = '1';
    const date = form.querySelector('input[name="fecha"]');
    if (date) {
      const today = new Date();
      date.min = today.toLocaleDateString('sv-SE');
      const limit = new Date(today);
      limit.setFullYear(limit.getFullYear() + 3);
      date.max = limit.toLocaleDateString('sv-SE');
    }
    form.addEventListener('input', (e) => {
      const el = e.target;
      if (el.matches?.('[data-counter-input]')) clampCounter(el);
      else if (!e.isComposing) sanitizeField(el);
      validate(form);
      sync(form);
    });
    form.addEventListener('change', (e) => {
      if (e.target.matches?.('[data-counter-input]')) clampCounter(e.target, true);
      validate(form);
      sync(form);
    });
    form.addEventListener('submit', (e) => onSubmit(e, form));
    form.querySelector('[data-whatsapp]')?.addEventListener('click', () => {
      normalize(form);
      validate(form);
      if (!form.reportValidity()) return;
      window.dmgTrack?.contact('formulario');
      window.open(waUrl(sync(form)), '_blank', 'noopener');
    });
    validate(form);
    sync(form);
  });
}

document.addEventListener('click', (e) => {
  const step = e.target.closest?.('[data-counter-dec], [data-counter-inc]');
  if (step) {
    const wrap = step.closest('[data-counter]');
    const input = wrap?.querySelector('[data-counter-input]');
    if (!input) return;
    const max = Number(wrap.dataset.max) || 0;
    const cur = parseInt(input.value, 10) || 0;
    const delta = step.hasAttribute('data-counter-inc') ? 1 : -1;
    input.value = String(Math.min(max, Math.max(0, cur + delta)));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const btn = e.target.closest?.('[data-select-package]');
  if (!btn) return;
  const form = document.querySelector('[data-booking-form]');
  if (!form) return;
  form.elements.paquete.value = btn.dataset.selectPackage;
  form.elements.paquete.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

initBooking();
document.addEventListener('page:ready', () => initBooking());
