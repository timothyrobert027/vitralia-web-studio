// Il configuratore: il cliente sceglie cosa gli serve, vede il suo sito prendere forma
// e riceve il pacchetto consigliato (il più basso che include tutte le funzionalità scelte).
// Tutto fluttua nel laboratorio: la domanda iniziale è una lastra di vetro sospesa nell'atrio,
// nelle sale si toccano i pezzi sulla postazione 3D e sotto fluttua solo una piccola guida.
import { t, tr, lang } from './i18n.js';
import { liquidMove } from './liquid.js';
const RANK = { start: 0, business: 1, premium: 2, custom: 3 };
const KEYS = ['start', 'business', 'premium', 'custom'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const ICON = {
  pages: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  contact: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  map: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
  whatsapp: '<path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18.6z"/><path d="M9.5 9.5c.3 1.8 1.5 3.3 3.2 4.1l1.1-1 1.7.8-.4 1.5c-3 .3-6.4-2.8-6.6-5.8l1.5-.5.7 1.7z"/>',
  blog: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  booking: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M9 14l2 2 4-4"/>',
  seo: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  gallery: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M3 17l5-4 4 3 3-2 6 4"/>',
  langs: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 2.5 14.5 0 17M12 3.5c-2.5 2.5-2.5 14.5 0 17"/>',
  shop: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  payments: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  login: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>',
  integrations: '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/><path d="M10 7.5h4a3 3 0 0 1 3 3V13"/>',
  customfx: '<path d="M12 3l2.2 5.2L20 9l-4.3 3.8L17 19l-5-3-5 3 1.3-6.2L4 9l5.8-.8z"/>',
  app: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
};

const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.pages}</svg>`;

export function configurator(opts) {
  const { cfg, slots, slotsAreDemo, onGo, onSkip, onRecommend } = opts;
  const root = document.querySelector('#cfg');
  const F = cfg.features || [], P = cfg.packages, ROOM = opts.rooms, ORDER = opts.order;
  const BASE = 'pages'; // il sito vetrina è la base: sempre incluso, non si toglie
  const st = { mode: 'welcome', focus: null, room: 0, sector: '', business: '', on: new Set(), sent: false };
  const freeCount = (k) => (slots[k] || []).filter((s) => s.status === 'free').length;
  const fl = (f) => tr('features', f.id, 'label', f.label), fs = (f) => tr('features', f.id, 'sub', f.sub);
  const pname = (k) => tr('packages', k, 'name', P[k].name);
  const recommend = () => { let r = 0; for (const id of st.on) { const f = F.find((x) => x.id === id); if (f) r = Math.max(r, RANK[f.pkg] ?? 0); } return KEYS[r]; };
  const needs = (k) => F.filter((f) => st.on.has(f.id) && f.pkg === k).map(fl);
  const siteTitle = () => (st.business.trim() ? t('siteOf', { n: st.business.trim() }) : t('yourSite'));
  const slug = () => (st.business.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '') || 'tuosito') + '.ch';

  // ---------- anteprima del sito del cliente ----------
  function preview() {
    const on = (id) => st.on.has(id), name = esc(st.business || t('pvYourBiz')), sec = st.sector || 'Altro';
    const h1 = tr('hero', sec, 'h', 'Benvenuti'), cta = tr('hero', sec, 'cta', '');
    const nav = [t('pvHome'), t('pvAbout'), on('shop') && t('pvShop'), on('booking') && t('pvBook'), on('blog') && t('pvNews'), on('gallery') && t('pvGallery'), on('contact') && t('pvContact')].filter(Boolean);
    return `
      ${on('seo') ? `<div class="pv-google"><span>Google</span><b>${name} · ${esc(st.sector ? tr('sectors', st.sector, 'label', st.sector) : t('pvCity'))}</b><i>${slug()}</i></div>` : ''}
      <div class="pv-win">
        <div class="pv-bar"><i></i><i></i><i></i><span>${slug()}</span></div>
        <div class="pv-page">
          <header class="pv-head"><b>${name}</b><nav>${nav.map((n) => `<span>${esc(n)}</span>`).join('')}</nav>
            ${on('langs') ? '<span class="pv-lang">IT · DE · FR · EN</span>' : ''}${on('login') ? `<span class="pv-login">${t('pvLogin')}</span>` : ''}${on('shop') ? '<span class="pv-cart">🛒 2</span>' : ''}</header>
          <section class="pv-hero"><h3>${esc(h1)}</h3><span class="pv-btn">${esc(on('booking') ? cta : on('shop') ? t('pvToShop') : t('pvContactUs'))}</span></section>
          ${on('booking') ? `<section class="pv-blk pv-cal"><b>${t('pvBookOnline')}</b><div>${Array.from({ length: 14 }, (_, i) => `<span class="${[3, 6, 9].includes(i) ? 'free' : ''}">${i + 1}</span>`).join('')}</div></section>` : ''}
          ${on('shop') ? `<section class="pv-blk pv-shop"><b>${t('pvShop')}</b><div>${[1, 2, 3].map(() => `<span><i></i>CHF —${on('payments') ? `<em>${t('pvBuy')}</em>` : ''}</span>`).join('')}</div>${on('payments') ? '<small>Visa · Mastercard · TWINT</small>' : ''}</section>` : ''}
          ${on('gallery') ? `<section class="pv-blk pv-gal"><b>${t('pvGallery')}</b><div><i></i><i></i><i></i><i></i></div></section>` : ''}
          ${on('blog') ? `<section class="pv-blk pv-blog"><b>${t('pvNews')}</b><div><span></span><span></span></div></section>` : ''}
          ${on('customfx') ? `<section class="pv-blk pv-fx"><b>${t('pvCustom')}</b></section>` : ''}
          ${on('map') || on('contact') ? `<section class="pv-blk pv-foot">${on('map') ? '<div class="pv-map"><i></i></div>' : ''}${on('contact') ? `<div class="pv-form"><span></span><span></span><em>${t('pvSend')}</em></div>` : ''}</section>` : ''}
          ${on('integrations') ? `<div class="pv-sync">${t('pvSync')}</div>` : ''}
        </div>
        ${on('whatsapp') ? '<span class="pv-wa">WhatsApp</span>' : ''}
      </div>
      ${on('app') ? `<div class="pv-phone"><div><b>${name}</b><span></span><span></span></div></div>` : ''}`;
  }

  const recBox = (compact) => {
    const rec = recommend(), p = P[rec], free = freeCount(rec);
    const price = p.price == null ? t('onRequest') : `${p.from ? t('from') + ' ' : ''}CHF ${opts.fmt(p.price)}`;
    return `<div class="rec${compact ? ' compact' : ''}" data-rec="${rec}"><div><small>${t('recommended')}</small><b>${esc(pname(rec))} <span>${esc(price)}</span></b>
      ${!compact ? `<small class="why">${rec === 'start' ? t('allIncluded') : esc(t('forList', { l: needs(rec).join(', ') }))}</small>` : ''}
      ${p.price != null ? `<small class="dep">${esc(t('depositLine', { d: opts.fmt(p.deposit ?? Math.round(p.price * cfg.depositPercent / 100)) }))}</small>` : ''}
      ${p.price != null && cfg.buildDays ? `<small class="days">${esc(t('onlineInSub', { n: cfg.buildDays }))}</small>` : ''}
      ${rec !== 'custom' ? `<small class="avail">${free ? (free === 1 ? t('seatFree1') : t('seatsFree', { n: free })) + (slotsAreDemo ? ' ' + t('demoData') : '') : t('noSeats')}</small>` : ''}</div>
      ${compact && rec !== 'start' ? `<button class="pill up" type="button" data-final>${esc(t('choose', { p: pname(rec) }))}</button>` : ''}</div>`;
  };
  // la scheda del pezzo toccato: cosa fa davvero, e il bottone per tenerlo o toglierlo
  const detail = () => {
    const f = st.focus && F.find((x) => x.id === st.focus);
    if (!f) return `<p class="hint">${esc(tr('rooms', ORDER[st.room], 'info', ''))}</p><p class="fdet-hint">${t('roomTap')}</p>`; // finché non si tocca niente: cosa c'è in questa sala
    const on = st.on.has(f.id);
    return `<div class="fdet${on ? ' on' : ''}"><span class="ic">${svg(f.id)}</span><div><b>${esc(fl(f))}</b>${on ? `<em>✓ ${t('fAdded')}</em>` : ''}<p>${esc(tr('features', f.id, 'info', fs(f)))}</p></div>
      ${f.id === BASE ? `<span class="pill fixed">${t('fBase')}</span>` : `<button class="pill" type="button" data-f="${f.id}">${on ? t('fRemove') : t('fAdd')}</button>`}</div>`;
  };
  const count = () => (st.on.size === 1 ? t('siteCount1') : t('siteCount', { n: st.on.size }));
  function render() {
    root.dataset.mode = st.mode;
    if (st.mode !== 'room') { root.style.left = ''; root.style.top = ''; } // fuori dalle sale il pannello torna nella sua posizione
    const body = root.querySelector('.cfg-body'), steps = root.querySelector('.cfg-steps');
    if (st.mode === 'welcome') {
      // prima schermata nel laboratorio: come funziona, i quattro reparti spiegati, nessun prezzo
      steps.innerHTML = '';
      body.innerHTML = `<h2>${t('welTitle')}</h2><p class="cfg-sub">${t('welSub')}</p>
        <ol class="wel-steps">${[1, 2, 3].map((i) => `<li style="--i:${i}"><i>${i}</i><div><b>${t('welS' + i)}</b><span>${t('welS' + i + 't')}</span></div></li>`).join('')}</ol>
        <p class="wel-h">${t('welDepts')}</p>
        <ul class="wel-depts">${KEYS.map((k) => `<li><b>${esc(pname(k))}</b><span>${esc(tr('packages', k, 'who', ''))}</span></li>`).join('')}</ul>
        <div class="cfg-acts"><button class="btn" type="button" data-welcome><span class="t"><span>${t('welGo')}</span><small>${t('welGoSub')}</small></span></button></div>`;
    } else if (st.mode === 'intro') {
      steps.innerHTML = '';
      body.innerHTML = `<h2>${t('q1')}</h2><p class="cfg-sub">${t('q1sub')}</p>
        <div class="chips">${cfg.sectors.map((s, i) => `<button type="button" class="chip${st.sector === s ? ' on' : ''}" style="--i:${i}" data-sector="${esc(s)}">${esc(tr('sectors', s, 'label', s))}</button>`).join('')}</div>
        <label class="fld"><span>${t('bizName')}</span><input id="cfgBiz" type="text" maxlength="60" autocomplete="organization" placeholder="${esc(t('bizPh'))}" value="${esc(st.business)}"></label>
        <p class="err need" role="alert"></p>
        <div class="cfg-acts"><button class="btn${st.sector ? '' : ' wait'}" type="button" data-room="0"><span class="t"><span>${t('visit')}</span><small>${t('visitSub', { n: ORDER.length })}</small></span></button></div>`;
    } else if (st.mode === 'room') {
      const k = ORDER[st.room], list = F.filter((f) => f.pkg === k), last = st.room === ORDER.length - 1;
      steps.innerHTML = ORDER.map((x, i) => `<button type="button" class="dot${i === st.room ? ' on' : ''}${i < st.room ? ' done' : ''}" data-room="${i}" aria-label="${esc(tr('rooms', x, 'name', ROOM[x].name))}"></button>`).join('');
      if (!list.some((f) => f.id === st.focus)) st.focus = null;
      body.innerHTML = `<div class="room-head"><small>${esc(t('roomStep', { i: st.room + 1, n: ORDER.length }))}</small></div>
        <div class="sr-only">${list.map((f) => `<button type="button" data-f="${f.id}" aria-pressed="${st.on.has(f.id)}">${esc(fl(f))}: ${esc(fs(f))}</button>`).join('')}</div>
        <div class="fdet-wrap" aria-live="polite">${detail()}</div>
        <div class="room-foot"><span class="count">${count()}</span><div class="nav">${st.room ? `<button class="pill" type="button" data-room="${st.room - 1}" aria-label="${t('prevRoom')}">←</button>` : ''}
          <button class="btn" type="button" ${last ? 'data-final' : `data-room="${st.room + 1}"`}><span class="t"><span>${last ? t('assemble') : esc(tr('rooms', ORDER[st.room + 1], 'name', ROOM[ORDER[st.room + 1]].name))}</span><small>${last ? '' : t('nextRoom')}</small></span></button></div></div>
        ${cfg.featuresDraft ? `<p class="draft">${t('draft')}</p>` : ''}`;
    } else {
      const rec = recommend();
      steps.innerHTML = `<span class="on">${t('ready')}</span>`;
      body.innerHTML = st.sent
        ? `<h2>${esc(t('thanks', { n: st.name ? ', ' + st.name.split(' ')[0] : '' }))}</h2><p class="cfg-sub">${esc(t('thanksTxt', { p: pname(rec) }))}</p>
           <div class="cfg-acts"><button class="btn" type="button" data-dept="${rec}"><span class="t"><span>${esc(t('goDept', { p: pname(rec) }))}</span></span></button></div>`
        : `<h2>${esc(siteTitle())}</h2>
        <div class="picked">${[...st.on].map((id, i) => `<span style="--i:${i}">${esc(fl(F.find((f) => f.id === id) || { id, label: id }))}</span>`).join('')}</div>
        ${recBox(false)}
        <div class="cfg-acts book">${(() => { const pr = P[rec], dep = pr.price == null ? null : (pr.deposit ?? Math.round(pr.price * cfg.depositPercent / 100));
          return `<button class="btn" type="button" data-dept="${rec}"><span class="t"><span>${esc(dep == null ? t('bookNowCustom') : t('bookNow'))}</span>${dep == null ? '' : `<small>${esc(t('bookNowSub', { d: opts.fmt(dep) }))}</small>`}</span></button>`; })()}</div>
        <form id="cfgForm" class="form" novalidate>
          <p class="cfg-sub talk">${t('talkFirst')}</p>
          <label class="fld"><span>${t('fullName')}</span><input name="name" required autocomplete="name" maxlength="80"></label>
          <label class="fld"><span>${t('email')}</span><input name="email" type="email" required autocomplete="email" maxlength="120"></label>
          <label class="fld"><span>${t('phone')} <i>${t('optional')}</i></span><input name="phone" type="tel" autocomplete="tel" maxlength="40"></label>
          <label class="fld"><span>${t('notes')} <i>${t('optional')}</i></span><textarea name="notes" rows="2" maxlength="800"></textarea></label>
          <label class="ok"><input type="checkbox" name="consent" required> <span>${t('consent')}</span></label>
          <p class="err" id="cfgErr" role="alert"></p>
          <div class="cfg-acts"><button class="pill" type="submit">${t('sendOnly')}</button></div>
          <div class="cfg-links"><button class="lnk" type="button" data-room="0">${t('backRooms')}</button></div>
        </form>`;
    }
    const sk = root.querySelector('.cfg-skip'); sk.textContent = t('seeDepts'); sk.hidden = st.mode !== 'final'; // i prezzi di tutti i reparti solo alla fine
    opts.onWelcome?.(st.mode === 'welcome');
    document.documentElement.classList.toggle('pre-price', st.mode !== 'final');
    root.querySelector('.cfg-preview').innerHTML = st.mode === 'final' ? preview() : '';
    onRecommend(st.mode === 'final' ? recommend() : null);
  }
  function go(mode, room = st.room) {
    st.mode = mode; st.room = room;
    root.classList.remove('on'); // dissolvenza tra un passo e l'altro, mentre la camera si sposta
    // nel finale il pannello sparisce: si guarda l'assemblaggio e il decollo, la proposta arriva in orbita (proposal())
    if (mode === 'final') setTimeout(() => { if (!root.classList.contains('on')) root.hidden = true; }, 400);
    else setTimeout(() => { root.hidden = false; render(); requestAnimationFrame(() => root.classList.add('on')); root.querySelector('.cfg-scroll').scrollTop = 0; }, 380);
    if (mode === 'room') opts.onRoom(ORDER[room], room);
    if (mode === 'final') opts.onAssemble([...st.on], st.business);
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sector) { st.sector = b.dataset.sector; // si aggiorna solo ciò che cambia: ridisegnare tutto farebbe sparire il vetro per un istante
      const host = b.parentElement, prev = host.querySelector('.chip.on'); if (prev === b) return; if (prev) prev.classList.remove('on');
      liquidMove(host, prev, b, () => { for (const c of root.querySelectorAll('.chip[data-sector]')) c.classList.toggle('on', c.dataset.sector === st.sector && !c.classList.contains('lg-ghost')); }); // la goccia di vetro viaggia dalla scelta precedente alla nuova
      const go = root.querySelector('.cfg-acts [data-room="0"]'); if (go) go.classList.remove('wait'); const n = root.querySelector('.need'); if (n) n.textContent = ''; return; }
    if (b.dataset.welcome !== undefined) { go('intro'); return; }
    if (b.dataset.f) { toggle(b.dataset.f, true); return; }
    if (b.dataset.room !== undefined) {
      // nessun pulsante muto: se manca l'attività lo si dice, e si indicano le scelte
      if (st.mode === 'intro' && !st.sector) { const n = root.querySelector('.need'); n.textContent = t('needSector'); const c = root.querySelector('.chips'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); return; }
      go('room', +b.dataset.room); return; }
    if (b.dataset.final !== undefined) { go('final'); return; }
    if (b.dataset.dept) { onGo(b.dataset.dept, summary()); return; }
    if (b.classList.contains('cfg-skip')) { onSkip(); }
  });
  // dal 3D: il primo tocco su un pezzo spento lo accende e lo spiega; su un pezzo acceso mai visto lo spiega soltanto
  function toggle(id, fromPanel) {
    const seen = st.focus === id;
    st.focus = id;
    if (id === BASE && st.on.has(id)) { /* la base del sito resta sempre: si apre solo la spiegazione */ } else if (fromPanel || !st.on.has(id) || seen) { const on = !st.on.has(id); on ? st.on.add(id) : st.on.delete(id); opts.onToggle(id, on); }
    const sr = root.querySelector(`.sr-only [data-f="${id}"]`); if (sr) sr.setAttribute('aria-pressed', st.on.has(id));
    const w = root.querySelector('.fdet-wrap'); if (w) w.innerHTML = detail();
    const c = root.querySelector('.room-foot .count'); if (c) c.textContent = count();
  }
  root.addEventListener('input', (e) => { if (e.target.id === 'cfgBiz') st.business = e.target.value; });
  root.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, err = root.querySelector('#cfgErr');
    if (!f.reportValidity()) return;
    const btn = f.querySelector('[type=submit]'); btn.disabled = true; err.textContent = '';
    const data = { 'form-name': 'configuratore', sector: st.sector, business: st.business, name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), notes: f.notes.value.trim(),
      features: [...st.on].map((id) => F.find((x) => x.id === id)?.label).join(', '), package: P[recommend()].name, consent: 'sì', lang, 'bot-field': '' };
    try {
      const r = await fetch('/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
      if (!r.ok) throw new Error(r.status);
      st.sent = true; st.name = data.name; render();
    } catch {
      btn.disabled = false; err.textContent = t('sendErr');
    }
  });
  opts.picker?.((id) => { if (st.mode === 'room' && F.find((f) => f.id === id)?.pkg === ORDER[st.room]) toggle(id); });

  const summary = () => ({ sector: st.sector, business: st.business, features: [...st.on], recommended: recommend(), sent: st.sent });
  return {
    open(initial) {
      root.hidden = false;
      if (initial && !st.started) { st.started = true; for (const id of ['pages', 'contact']) { st.on.add(id); opts.onToggle(id, true, true); } }
      if (st.mode === 'room') opts.onRoom(ORDER[st.room], st.room);
      if (st.mode === 'final') st.mode = 'room';
      render(); requestAnimationFrame(() => root.classList.add('on'));
    },
    close() { root.classList.remove('on'); root.hidden = true; onRecommend(null); document.documentElement.classList.remove('pre-price'); },
    // la guida delle sale segue la postazione: x, y in pixel sullo schermo
    anchor(x, y) { if (st.mode === 'room') { root.style.left = `${x}px`; root.style.top = `${y}px`; } else { root.style.left = ''; root.style.top = ''; } },
    summary, mode: () => st.mode,
    proposal() { st.mode = 'final'; root.hidden = false; render(); requestAnimationFrame(() => root.classList.add('on')); root.querySelector('.cfg-scroll').scrollTop = 0; },
  };
}
