// Liquid Glass in movimento, come nel selettore dell'iPhone: quando la scelta cambia,
// una capsula colorata scivola dalla voce precedente alla nuova, sotto il testo, e si assesta con un piccolo rimbalzo.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// rettangolo di un elemento nelle coordinate del suo contenitore
const box = (el, host) => { const a = el.getBoundingClientRect(), b = host.getBoundingClientRect(); return { x: a.left - b.left - host.clientLeft, y: a.top - b.top - host.clientTop, w: a.width, h: a.height }; };

/**
 * Sposta l'evidenziatore da `from` a `to` dentro `host` e chiama `apply` quando arriva (lì la nuova voce diventa quella attiva).
 * Una sola capsula colorata scivola SOTTO il testo (come il selettore di iOS): solo transform e opacity, quindi
 * la scheda grafica la muove senza ridisegnare la pagina, e nessun testo viene coperto, copiato o ingrandito.
 */
export function liquidMove(host, from, to, apply) {
  if (reduce || !host || !to || !host.animate) { apply && apply(); return; }
  host.querySelectorAll('.lg-drop').forEach((d) => d.remove()); // un cambio alla volta: quello nuovo sostituisce quello in corso
  host.querySelectorAll('.lg-moving').forEach((c) => c.classList.remove('lg-moving'));
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const b = box(to, host), a = from && from !== to ? box(from, host) : { x: b.x + b.w * 0.15, y: b.y + b.h * 0.15, w: b.w * 0.7, h: b.h * 0.7 };
  const dist = Math.hypot(b.x - a.x, b.y - a.y), dur = Math.round(Math.min(420, 260 + dist * 0.4));
  const drop = document.createElement('span'); drop.className = 'lg-drop'; drop.setAttribute('aria-hidden', 'true');
  Object.assign(drop.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); host.prepend(drop);
  const T = (r, st = 1) => `translate(${r.x - b.x + (r.w - b.w) / 2}px,${r.y - b.y + (r.h - b.h) / 2}px) scale(${(r.w / b.w) * st},${(r.h / b.h) / Math.sqrt(st)})`;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: (a.w + b.w) / 2, h: (a.h + b.h) / 2 }, st = 1 + Math.min(0.14, dist / 1600); // in corsa si allunga appena
  for (const c of [from, to]) if (c) c.classList.add('lg-moving'); // durante il viaggio la voce mostra solo il testo: il colore è la capsula
  if (from && from !== to) from.classList.remove('on');
  apply && apply(); // il testo della nuova voce cambia subito colore: la risposta al tocco è immediata
  const an = drop.animate([{ transform: T(a), opacity: from ? 1 : 0 }, { transform: T(mid, st), opacity: 1, offset: 0.5 }, { transform: 'translate(0,0) scale(1,1)', opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.3,1.2,.45,1)' });
  let done = false; const end = () => { if (done) return; done = true; for (const c of [from, to]) if (c) c.classList.remove('lg-moving'); setTimeout(() => drop.remove(), 280); }; // la voce si colora sopra la capsula, poi la capsula se ne va: nessun istante vuoto
  an.onfinish = end; setTimeout(end, dur + 200); // di riserva, se la scheda è in secondo piano
}

// tocco "liquido" su qualsiasi pulsante di vetro: un bagliore di lente che nasce sotto il dito e si allarga
export function liquidPress(sel = '.pill,.chip,.btn,.lnk,.opt,.langs button,#direct,#pitch') {
  if (reduce) return;
  addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest(sel); if (!b || b.disabled) return;
    if (!b.classList.contains('lg-press') && getComputedStyle(b).animationName !== 'none') return; // chi ha già un'animazione d'entrata (le scelte): sostituirla la farebbe ripartire e il pulsante sparirebbe per un attimo
    const r = b.getBoundingClientRect(); b.style.setProperty('--px', ((e.clientX - r.left) / r.width) * 100 + '%'); b.style.setProperty('--py', ((e.clientY - r.top) / r.height) * 100 + '%');
    b.classList.remove('lg-press'); void b.offsetWidth; b.classList.add('lg-press'); setTimeout(() => b.classList.remove('lg-press'), 520);
  }, { passive: true });
}
