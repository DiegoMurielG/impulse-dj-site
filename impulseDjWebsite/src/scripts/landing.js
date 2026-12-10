import { gsap } from 'gsap';

let mm = null;

function init() {
  mm?.revert();
  mm = null;
  const root = document.querySelector('[data-landing]');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  mm = gsap.matchMedia();
  mm.add({ wide: '(min-width: 768px)', tall: '(max-width: 767px)' }, (context) => {
    const { wide } = context.conditions;
    const svg = root.querySelector(`svg[data-variant="${wide ? 'wide' : 'tall'}"]`);
    const art = root.querySelector('[data-landing-art]');
    if (!svg || !art) return undefined;
    const q = gsap.utils.selector(svg);
    const qr = gsap.utils.selector(root);

    const jogContrata = q('[data-jog="contrata"]');
    const jogConoce = q('[data-jog="conoce"]');
    const xfader = q('[data-xfader]');
    const chfaders = q('[data-chfader]');
    const tempos = q('[data-tempo]');
    const knobs = q('[data-knob]');
    const leds = q('[data-led]');

    gsap
      .timeline({ defaults: { ease: 'power3.out' } })
      .from(art, { opacity: 0, scale: 0.96, duration: 1.2 })
      .from(qr('[data-landing-line]'), { y: 28, opacity: 0, duration: 0.7, stagger: 0.12 }, 0.2)
      .from(qr('[data-landing-panel]'), { y: 60, opacity: 0, duration: 0.8, stagger: 0.15 }, 0.5)
      .from(chfaders, { y: 30, duration: 0.9, stagger: 0.1, ease: 'back.out(1.6)' }, 0.4)
      .from(knobs, { rotation: -140, svgOrigin: '0 0', duration: 0.9, stagger: 0.02 }, 0.3);

    const spinContrata = gsap.to(jogContrata, { rotation: 360, svgOrigin: '0 0', duration: 16, ease: 'none', repeat: -1 });
    const spinConoce = gsap.to(jogConoce, { rotation: -360, svgOrigin: '0 0', duration: 16, ease: 'none', repeat: -1 });

    gsap.to(chfaders, { y: -14, duration: 2.4, yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: 0.5, delay: 1.5 });
    gsap.to(tempos, { y: -18, duration: 3, yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: 0.8, delay: 1.5 });
    gsap.to(leds, { opacity: 0.15, duration: 0.45, yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: { each: 0.07, from: 'random' } });

    const setSide = (side) => {
      const x = side === 'contrata' ? 34 : side === 'conoce' ? -34 : 0;
      const speed = (own) => (side === own ? 4 : side ? 0.6 : 1);
      gsap.to(xfader, { x, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
      gsap.to(spinContrata, { timeScale: speed('contrata'), duration: 0.6, overwrite: 'auto' });
      gsap.to(spinConoce, { timeScale: speed('conoce'), duration: 0.6, overwrite: 'auto' });
    };

    const off = [];
    qr('[data-landing-panel]').forEach((panel) => {
      const side = panel.dataset.landingPanel;
      const enter = (e) => { if (e.pointerType === 'mouse') setSide(side); };
      const leave = () => setSide(null);
      const focus = () => setSide(side);
      panel.addEventListener('pointerenter', enter);
      panel.addEventListener('pointerleave', leave);
      panel.addEventListener('focus', focus);
      panel.addEventListener('blur', leave);
      off.push(() => {
        panel.removeEventListener('pointerenter', enter);
        panel.removeEventListener('pointerleave', leave);
        panel.removeEventListener('focus', focus);
        panel.removeEventListener('blur', leave);
      });
    });

    const xTo = gsap.quickTo(art, 'x', { duration: 0.9, ease: 'power3' });
    const yTo = gsap.quickTo(art, 'y', { duration: 0.9, ease: 'power3' });
    const move = (e) => {
      if (e.pointerType !== 'mouse' || !wide) return;
      const r = root.getBoundingClientRect();
      xTo(((e.clientX - r.left) / r.width - 0.5) * -28);
      yTo(((e.clientY - r.top) / r.height - 0.5) * -18);
    };
    root.addEventListener('pointermove', move);
    off.push(() => root.removeEventListener('pointermove', move));

    return () => off.forEach((fn) => fn());
  });
}

init();
document.addEventListener('page:ready', init);
