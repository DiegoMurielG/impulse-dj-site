import { gsap } from 'gsap';

let ctx = null;

function init() {
  ctx?.revert();
  ctx = null;
  const root = document.querySelector('[data-landing]');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  ctx = gsap.context(() => {
    const q = gsap.utils.selector(root);
    const art = root.querySelector('[data-landing-art]');
    const jogL = q('[data-jog="l"]');
    const jogR = q('[data-jog="r"]');
    const xfader = q('[data-xfader]');
    const chfaders = q('[data-chfader]');
    const knobs = q('[data-knob]');

    gsap
      .timeline({ defaults: { ease: 'power3.out' } })
      .from(art, { opacity: 0, scale: 0.94, duration: 1.2 })
      .from(q('[data-landing-line]'), { y: 28, opacity: 0, duration: 0.7, stagger: 0.12 }, 0.2)
      .from(q('[data-landing-panel]'), { y: 60, opacity: 0, duration: 0.8, stagger: 0.15 }, 0.5)
      .from(chfaders, { y: 40, duration: 0.9, stagger: 0.1, ease: 'back.out(1.6)' }, 0.4)
      .from(knobs, { rotation: -140, svgOrigin: '0 0', duration: 0.9, stagger: 0.04 }, 0.3);

    const spinL = gsap.to(jogL, { rotation: 360, svgOrigin: '0 0', duration: 16, ease: 'none', repeat: -1 });
    const spinR = gsap.to(jogR, { rotation: -360, svgOrigin: '0 0', duration: 16, ease: 'none', repeat: -1 });

    const setSide = (side) => {
      const x = side === 'contrata' ? -60 : side === 'conoce' ? 60 : 0;
      const speed = (own) => (side === own ? 4 : side ? 0.6 : 1);
      gsap.to(xfader, { x, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
      gsap.to(spinL, { timeScale: speed('contrata'), duration: 0.6, overwrite: 'auto' });
      gsap.to(spinR, { timeScale: speed('conoce'), duration: 0.6, overwrite: 'auto' });
    };

    q('[data-landing-panel]').forEach((panel) => {
      const side = panel.dataset.landingPanel;
      panel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setSide(side); });
      panel.addEventListener('pointerleave', () => setSide(null));
      panel.addEventListener('focus', () => setSide(side));
      panel.addEventListener('blur', () => setSide(null));
    });

    const xTo = gsap.quickTo(art, 'x', { duration: 0.9, ease: 'power3' });
    const yTo = gsap.quickTo(art, 'y', { duration: 0.9, ease: 'power3' });
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = root.getBoundingClientRect();
      xTo(((e.clientX - r.left) / r.width - 0.5) * -28);
      yTo(((e.clientY - r.top) / r.height - 0.5) * -18);
    });
  }, root);
}

init();
document.addEventListener('page:ready', init);
