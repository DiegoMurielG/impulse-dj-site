const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DOW = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DOW_FULL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const pad = (n) => String(n).padStart(2, '0');
const toIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a, b) => Boolean(a && b) && toIso(a) === toIso(b);
const monthIndex = (d) => d.getFullYear() * 12 + d.getMonth();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const label = (d) => `${cap(DOW_FULL[d.getDay()].slice(0, 3))} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;

function shiftMonth(d, n) {
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), last));
}

function initPicker(root) {
  if (root.dataset.ready) return;
  const display = root.querySelector('[data-date-display]');
  const hidden = root.querySelector('[data-date-value]');
  const toggle = root.querySelector('[data-date-toggle]');
  const panel = root.querySelector('[data-date-panel]');
  if (!display || !hidden || !toggle || !panel) return;
  root.dataset.ready = '1';

  const today = startOfDay(new Date());
  const limit = new Date(today.getFullYear() + 3, today.getMonth(), today.getDate());
  hidden.setAttribute('min', toIso(today));
  hidden.setAttribute('max', toIso(limit));

  let view = new Date(today.getFullYear(), today.getMonth(), 1);
  let focusIso = toIso(today);
  const selected = () => fromIso(hidden.value);
  const inRange = (d) => d >= today && d <= limit;
  const isOpen = () => !panel.hidden;

  function setValue(d) {
    hidden.value = toIso(d);
    display.value = label(d);
    display.setCustomValidity('');
    hidden.dispatchEvent(new Event('input', { bubbles: true }));
    hidden.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function clearValue() {
    hidden.value = '';
    display.value = '';
    hidden.dispatchEvent(new Event('input', { bubbles: true }));
    hidden.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function render() {
    const y = view.getFullYear();
    const m = view.getMonth();
    const offset = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const sel = selected();
    const canPrev = monthIndex(view) > monthIndex(today);
    const canNext = monthIndex(view) < monthIndex(limit);
    const nav = 'flex h-9 w-9 items-center justify-center border border-line-strong text-lg leading-none transition-colors hover:border-blue hover:text-blue disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-line-strong disabled:hover:text-paper';
    let html = `<div class="mb-3 flex items-center justify-between gap-2">
      <button type="button" data-date-nav="-1" class="${nav}" aria-label="Mes anterior" ${canPrev ? '' : 'disabled'}>‹</button>
      <p class="font-display text-sm font-bold uppercase tracking-wider" aria-live="polite">${MONTHS[m]} ${y}</p>
      <button type="button" data-date-nav="1" class="${nav}" aria-label="Mes siguiente" ${canNext ? '' : 'disabled'}>›</button>
    </div>
    <div class="grid grid-cols-7 gap-1 text-center">`;
    DOW.forEach((d) => { html += `<span class="py-1 font-mono text-[11px] uppercase text-muted" aria-hidden="true">${d}</span>`; });
    for (let i = 0; i < offset; i += 1) html += '<span></span>';
    for (let day = 1; day <= days; day += 1) {
      const d = new Date(y, m, day);
      const iso = toIso(d);
      const ok = inRange(d);
      const isSel = sameDay(d, sel);
      const isToday = sameDay(d, today);
      const cls = [
        'h-10 w-full font-mono text-sm transition-colors',
        isSel ? 'bg-orange font-bold text-ink' : ok ? 'hover:bg-blue hover:text-ink' : 'cursor-not-allowed text-paper/25',
        isToday && !isSel ? 'border border-blue' : '',
      ].join(' ');
      html += `<button type="button" data-date="${iso}" ${ok ? '' : 'disabled'} tabindex="${iso === focusIso ? 0 : -1}" aria-label="${DOW_FULL[d.getDay()]} ${day} de ${MONTHS[m]} de ${y}" ${isSel ? 'aria-pressed="true"' : ''} class="${cls}">${day}</button>`;
    }
    html += `</div>
    <div class="mt-3 flex items-center justify-between border-t border-line pt-3">
      <button type="button" data-date-today class="font-mono text-xs uppercase tracking-wider text-blue transition-colors hover:text-paper">Hoy</button>
      <button type="button" data-date-close class="font-mono text-xs uppercase tracking-wider text-muted transition-colors hover:text-paper">Cerrar</button>
    </div>`;
    panel.innerHTML = html;
  }

  const focusDay = (iso) => panel.querySelector(`[data-date="${iso}"]`)?.focus();

  function open() {
    const sel = selected();
    const base = sel && inRange(sel) ? sel : today;
    view = new Date(base.getFullYear(), base.getMonth(), 1);
    focusIso = toIso(base);
    render();
    panel.style.cssText = '';
    panel.hidden = false;
    display.setAttribute('aria-expanded', 'true');
    const r = panel.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 8 && root.getBoundingClientRect().top > r.height + 16) {
      panel.style.top = 'auto';
      panel.style.bottom = '100%';
      panel.style.marginTop = '0';
      panel.style.marginBottom = '0.5rem';
    }
    focusDay(focusIso);
    panel.scrollIntoView({ block: 'nearest' });
  }

  function close(returnFocus = false) {
    if (!isOpen()) return;
    panel.hidden = true;
    display.setAttribute('aria-expanded', 'false');
    if (returnFocus) display.focus({ preventScroll: true });
  }

  const toggleOpen = () => (isOpen() ? close() : open());
  display.addEventListener('click', toggleOpen);
  toggle.addEventListener('click', toggleOpen);

  display.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen()) open();
    } else if (e.key === 'Escape') {
      close();
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      clearValue();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
    }
  });
  display.addEventListener('beforeinput', (e) => e.preventDefault());
  display.addEventListener('paste', (e) => e.preventDefault());
  display.addEventListener('invalid', () => {
    display.setCustomValidity(hidden.value ? '' : 'Elige la fecha del evento en el calendario.');
  });

  panel.addEventListener('click', (e) => {
    const day = e.target.closest?.('[data-date]');
    const nav = e.target.closest?.('[data-date-nav]');
    if (day && !day.disabled) {
      setValue(fromIso(day.dataset.date));
      close(true);
    } else if (nav && !nav.disabled) {
      const dir = Number(nav.dataset.dateNav);
      view = new Date(view.getFullYear(), view.getMonth() + dir, 1);
      const firstOk = [...Array(31).keys()].map((i) => new Date(view.getFullYear(), view.getMonth(), i + 1)).find((d) => d.getMonth() === view.getMonth() && inRange(d));
      focusIso = firstOk ? toIso(firstOk) : '';
      render();
      panel.querySelector(`[data-date-nav="${dir}"]:not(:disabled)`)?.focus();
    } else if (e.target.closest?.('[data-date-today]')) {
      setValue(today);
      close(true);
    } else if (e.target.closest?.('[data-date-close]')) {
      close(true);
    }
  });

  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
      return;
    }
    const btn = e.target.closest?.('[data-date]');
    if (!btn) return;
    const d = fromIso(btn.dataset.date);
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next = null;
    if (e.key in moves) next = addDays(d, moves[e.key]);
    else if (e.key === 'Home') next = addDays(d, -d.getDay());
    else if (e.key === 'End') next = addDays(d, 6 - d.getDay());
    else if (e.key === 'PageUp') next = shiftMonth(d, e.shiftKey ? -12 : -1);
    else if (e.key === 'PageDown') next = shiftMonth(d, e.shiftKey ? 12 : 1);
    if (!next) return;
    e.preventDefault();
    if (next < today) next = today;
    if (next > limit) next = limit;
    focusIso = toIso(next);
    if (monthIndex(next) !== monthIndex(view)) view = new Date(next.getFullYear(), next.getMonth(), 1);
    render();
    focusDay(focusIso);
  });

  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !root.contains(e.target)) close();
  });

  root.closest('form')?.addEventListener('reset', () => {
    setTimeout(() => {
      hidden.value = '';
      display.value = '';
      display.setCustomValidity('');
      close();
    }, 0);
  });
}

function initPickers() {
  document.querySelectorAll('[data-datepicker]').forEach(initPicker);
}

initPickers();
document.addEventListener('page:ready', initPickers);
