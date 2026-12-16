import { gsap } from 'gsap';

let mm = null;

document.addEventListener('click', (e) => {
  const btn = e.target.closest?.('[data-scroll-cards]');
  if (!btn) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelector('[data-cards]')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
});

function init() {
  mm?.revert();
  mm = null;
  const root = document.querySelector('[data-landing], [data-hero-art]');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  mm = gsap.matchMedia();
  mm.add({ wide: '(min-width: 768px)', tall: '(max-width: 767px)' }, (context) => {
    const { wide } = context.conditions;
    const qr = gsap.utils.selector(root);
    const art = root.querySelector('[data-landing-art]');
    const lines = qr('[data-landing-line]');
    const panels = qr('[data-landing-panel]');

    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    if (lines.length) tl.from(lines, { y: 28, opacity: 0, duration: 0.7, stagger: 0.12, clearProps: 'opacity,transform' }, 0.2);
    if (panels.length) tl.from(panels, { y: 40, opacity: 0, duration: 0.8, stagger: 0.15, clearProps: 'opacity,transform' }, 0.4);
    if (!art) return undefined;

    const svg = root.querySelector(`svg[data-variant="${wide ? 'wide' : 'tall'}"]`);
    if (!svg) return undefined;
    const q = gsap.utils.selector(svg);

    const jogContrata = q('[data-jog="contrata"]');
    const jogConoce = q('[data-jog="conoce"]');
    const xfader = q('[data-xfader]');
    const chfaders = q('[data-chfader]');
    const tempos = q('[data-tempo]');
    const knobs = q('[data-knob]');
    const leds = q('[data-led]');

    tl.from(art, { opacity: 0, scale: 0.96, duration: 1.2 }, 0)
      .from(chfaders, { y: 30, duration: 0.9, stagger: 0.1, ease: 'back.out(1.6)' }, 0.4)
      .from(knobs, { rotation: -140, svgOrigin: '0 0', duration: 0.9, stagger: 0.02 }, 0.3);

    gsap.to(jogContrata, { rotation: 360, svgOrigin: '0 0', duration: 16, ease: 'none', repeat: -1 });
    gsap.to(jogConoce, { rotation: -360, svgOrigin: '0 0', duration: 16, ease: 'none', repeat: -1 });
    gsap.to(xfader, { x: 24, duration: 3.4, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 1 });
    gsap.to(chfaders, { y: -14, duration: 2.4, yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: 0.5, delay: 1.5 });
    gsap.to(tempos, { y: -18, duration: 3, yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: 0.8, delay: 1.5 });
    gsap.to(leds, { opacity: 0.15, duration: 0.45, yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: { each: 0.07, from: 'random' } });

    const xTo = gsap.quickTo(art, 'x', { duration: 0.9, ease: 'power3' });
    const yTo = gsap.quickTo(art, 'y', { duration: 0.9, ease: 'power3' });
    const move = (e) => {
      if (e.pointerType !== 'mouse' || !wide) return;
      const r = root.getBoundingClientRect();
      xTo(((e.clientX - r.left) / r.width - 0.5) * -28);
      yTo(((e.clientY - r.top) / r.height - 0.5) * -18);
    };
    root.addEventListener('pointermove', move);
    return () => root.removeEventListener('pointermove', move);
  });
}

init();
document.addEventListener('page:ready', init);
