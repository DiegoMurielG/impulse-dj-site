const root = document.querySelector('[data-whatsapp-fab]');
const panel = root?.querySelector('[data-wa-panel]');
const toggle = root?.querySelector('[data-wa-toggle]');

function setOpen(open) {
  if (!panel || !toggle) return;
  panel.hidden = !open;
  toggle.hidden = open;
  toggle.setAttribute('aria-expanded', String(open));
  if (open) panel.querySelector('[data-wa-close]')?.focus({ preventScroll: true });
}

if (root && panel && toggle) {
  toggle.addEventListener('click', () => setOpen(true));
  root.querySelector('[data-wa-close]')?.addEventListener('click', () => {
    setOpen(false);
    toggle.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      toggle.focus({ preventScroll: true });
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !root.contains(e.target)) setOpen(false);
  });
  document.addEventListener('page:ready', () => setOpen(false));
}
