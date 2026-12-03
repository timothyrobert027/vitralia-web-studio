// Liquid Glass in movimento, come nella barra delle schede dell'iPhone:
// fermo, il vetro è discreto; quando la scelta cambia, una goccia di vetro si stacca, viaggia fino alla nuova voce
// ingrandendo ciò che attraversa (lente), con un filo d'iride sul bordo, si allunga in corsa e si assesta con un rimbalzo.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPRING = 'cubic-bezier(.3,1.35,.5,1)';

// rettangolo di un elemento nelle coordinate del suo contenitore
const box = (el, host) => { const a = el.getBoundingClientRect(), b = host.getBoundingClientRect(); return { x: a.left - b.left - host.clientLeft, y: a.top - b.top - host.clientTop, w: a.width, h: a.height }; };

// copia "muta" del contenuto del contenitore: è ciò che la lente mostra ingrandito
function mirror(host) {
  const m = document.createElement('div'); m.className = 'lg-in'; m.setAttribute('aria-hidden', 'true');
  m.style.width = host.clientWidth + 'px'; m.style.height = host.clientHeight + 'px';
  // ogni voce è copiata esattamente dove sta l'originale (misurata, non reimpaginata): la lente mostra sempre ciò che ha davvero sotto
  for (const c of [...host.children]) { if (c.classList.contains('lg-drop')) continue; const r = box(c, host); if (r.w < 2 || r.h < 2) continue;
    const k = c.cloneNode(true); k.removeAttribute('id'); k.tabIndex = -1; k.classList.remove('on', 'lg-press'); k.classList.add('lg-ghost');
    Object.assign(k.style, { position: 'absolute', left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', margin: '0', padding: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', boxSizing: 'border-box' }); m.append(k); }
  return m;
}

/**
 * Sposta la goccia da `from` a `to` dentro `host` e chiama `apply` quando arriva (lì la nuova voce diventa quella attiva).
 * Se `from` manca (prima scelta), la goccia nasce sulla voce toccata.
 */
export function liquidMove(host, from, to, apply) {
  if (reduce || !host || !to || !host.animate) { apply && apply(); return; }
  host.querySelectorAll('.lg-drop').forEach((d) => d.remove()); // un cambio alla volta: quello nuovo sostituisce quello in corso
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const b = box(to, host), a = from && from !== to ? box(from, host) : { x: b.x + b.w * 0.2, y: b.y + b.h * 0.2, w: b.w * 0.6, h: b.h * 0.6 };
  const dist = Math.hypot(b.x - a.x, b.y - a.y), dur = Math.round(Math.min(520, 300 + dist * 0.55));
  // a metà corsa la goccia è più larga e più bassa (si allunga nella direzione del moto)
  const k = Math.min(0.22, 0.08 + dist / 900), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: (a.w + b.w) / 2, h: (a.h + b.h) / 2 };
  const horiz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  const g = 0.2; // in corsa la goccia è più grande della voce (una lente che passa sopra), e si allunga nella direzione del moto
  const m = horiz ? { x: mid.x - (mid.w * (k + g * 0.4)) / 2, y: mid.y - (mid.h * g) / 2, w: mid.w * (1 + k + g * 0.4), h: mid.h * (1 + g) } : { x: mid.x - (mid.w * g * 0.5) / 2, y: mid.y - (mid.h * (k + g)) / 2, w: mid.w * (1 + g * 0.5), h: mid.h * (1 + k + g) };
  const drop = document.createElement('span'); drop.className = 'lg-drop'; drop.setAttribute('aria-hidden', 'true');
  const inner = mirror(host), rim = document.createElement('i'); rim.className = 'lg-rim'; drop.append(inner, rim); host.append(drop);
  const Z = 1.2; // ingrandimento della lente
  const kf = (r) => ({ left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  const kin = (r) => ({ left: -r.x + 'px', top: -r.y + 'px', transformOrigin: `${r.x + r.w / 2}px ${r.y + r.h / 2}px`, transform: `scale(${Z})` });
  const opt = { duration: dur, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' };
  if (from && from !== to) from.classList.add('lg-leaving');
  to.classList.add('lg-arriving');
  drop.animate([{ ...kf(a), opacity: 0.2, offset: 0 }, { ...kf(a), opacity: 1, offset: 0.08 }, { ...kf(m), opacity: 1, offset: 0.55 }, { ...kf(b), opacity: 1, offset: 1 }], opt);
  inner.animate([{ ...kin(a), offset: 0 }, { ...kin(a), offset: 0.08 }, { ...kin(m), offset: 0.55 }, { ...kin(b), offset: 1 }], opt);
  // tutta la barra sente il peso della goccia: si sposta di poco nella direzione del moto e torna
  const nx = dist ? ((b.x - a.x) / dist) * 3 : 0, ny = dist ? ((b.y - a.y) / dist) * 2 : 0;
  host.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${nx}px,${ny}px)`, offset: 0.45 }, { transform: 'translate(0,0)' }], { duration: dur + 180, easing: 'ease-out' });
  const end = () => {
    if (from) from.classList.remove('lg-leaving'); to.classList.remove('lg-arriving');
    apply && apply();
    to.animate([{ transform: 'scale(1.07,.93)' }, { transform: 'scale(1)' }], { duration: 420, easing: SPRING }); // l'assestamento
    drop.remove(); // la goccia sparisce nell'istante in cui la voce si accende: niente velo sopra il testo
  };
  let done = false; const once = () => { if (!done) { done = true; end(); } };
  setTimeout(once, dur); setTimeout(() => drop.remove(), dur + 400); // di riserva, se la scheda è in secondo piano
}

// tocco "liquido" su qualsiasi pulsante di vetro: un bagliore di lente che nasce sotto il dito e si allarga
export function liquidPress(sel = '.pill,.chip,.btn,.lnk,.opt,.langs button,#direct,#pitch') {
  if (reduce) return;
  addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest(sel); if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(); b.style.setProperty('--px', ((e.clientX - r.left) / r.width) * 100 + '%'); b.style.setProperty('--py', ((e.clientY - r.top) / r.height) * 100 + '%');
    b.classList.remove('lg-press'); void b.offsetWidth; b.classList.add('lg-press'); setTimeout(() => b.classList.remove('lg-press'), 520);
  }, { passive: true });
}
