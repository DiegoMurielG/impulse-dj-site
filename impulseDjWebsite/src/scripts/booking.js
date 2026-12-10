import site from '../data/site.json';
import packages from '../data/packages.json';
import extras from '../data/extras.json';
import { mxn } from '../lib/format.js';

const pkgById = Object.fromEntries(packages.map((p) => [p.id, p]));

function readState(form) {
  const fd = new FormData(form);
  const pkg = pkgById[fd.get('paquete')] ?? packages[0];
  const chosen = [];
  for (const e of extras) {
    if (e.price === null) continue;
    if (e.id === 'luces' && pkg.hasLights) continue;
    const raw = fd.get(`extra-${e.id}`);
    const qty = e.max > 1 ? Math.min(e.max, Math.max(0, parseInt(raw, 10) || 0)) : raw ? 1 : 0;
    if (qty > 0) chosen.push({ ...e, qty });
  }
  const total = pkg.price + chosen.reduce((sum, e) => sum + e.price * e.qty, 0);
  return { pkg, chosen, total, data: Object.fromEntries(fd) };
}

const extrasLabel = (chosen) =>
  chosen.length ? chosen.map((e) => (e.qty > 1 ? `${e.name} x${e.qty}` : e.name)).join(', ') : 'Ninguno';

function waUrl({ pkg, chosen, total, data }) {
  const lines = [
    'Hola Diego, quiero cotizar un evento con Impulse DMG.',
    data.nombre && `Nombre: ${data.nombre}`,
    data.tipo && `Evento: ${data.tipo}`,
    data.fecha && `Fecha: ${data.fecha}`,
    data.zona && `Zona: ${data.zona}`,
    data.aforo && `Aforo: ${data.aforo}`,
    `Paquete: ${pkg.name} (${mxn(pkg.price)} MXN / ${pkg.hours} h)`,
    `Extras: ${extrasLabel(chosen)}`,
    `Total estimado: ${mxn(total)} MXN`,
    data.mensaje && `Mensaje: ${data.mensaje}`,
  ].filter(Boolean);
  return `https://wa.me/${site.contact.whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function sync(form) {
  const s = readState(form);
  form.querySelectorAll('[data-total]').forEach((el) => { el.textContent = mxn(s.total); });
  const lights = form.querySelector('input[name="extra-luces"]');
  if (lights) {
    lights.disabled = s.pkg.hasLights;
    if (s.pkg.hasLights) lights.checked = false;
    lights.closest('label')?.classList.toggle('opacity-40', s.pkg.hasLights);
  }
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
  d.querySelector('[data-sum="paquete"]').textContent = `${s.pkg.name} — ${mxn(s.pkg.price)} MXN`;
  d.querySelector('[data-sum="extras"]').textContent = extrasLabel(s.chosen);
  d.querySelector('[data-sum="total"]').textContent = `${mxn(s.total)} MXN`;
  d.querySelector('[data-wa]').href = waHref;
  d.showModal();
}

async function onSubmit(e, form) {
  e.preventDefault();
  const s = sync(form);
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  setStatus(form, 'Enviando…');
  try {
    const body = new FormData(form);
    body.set('total_estimado', String(s.total));
    const res = await fetch('/api/contact.php', { method: 'POST', body, headers: { Accept: 'application/json' } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'No se pudo enviar la solicitud.');
    setStatus(form, '');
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
    if (date) date.min = new Date().toLocaleDateString('sv-SE');
    form.addEventListener('input', () => sync(form));
    form.addEventListener('change', () => sync(form));
    form.addEventListener('submit', (e) => onSubmit(e, form));
    form.querySelector('[data-whatsapp]')?.addEventListener('click', () => {
      if (!form.reportValidity()) return;
      window.open(waUrl(sync(form)), '_blank', 'noopener');
    });
    sync(form);
  });
}

initBooking();
document.addEventListener('page:ready', () => initBooking());
