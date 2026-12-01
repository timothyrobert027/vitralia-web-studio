import './polyfills.js'; // per primo: completa i browser meno recenti prima di tutto il resto
// Vitralia Web Studio: un solo mondo, una sola camera, un solo viaggio.
import * as THREE from 'three';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from './vendor/jsm/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from './vendor/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, C } from './palette.js';
import { buildV, buildTunnel, vShape } from './vgeometry.js';
import { LAB, EARTH, SUN_DIR, R_LAB, DEPTS, canvasTex, siteScreen, makeEnvironment, makeMaterials, buildSpace, buildMoon, buildLab, buildCards, buildRocket, setTextureQuality, setScreenScale, upgradeTexturesHD, screenClock } from './world.js';
import { detectQuality } from './quality.js';
import { t, tr, lang, locale, LANGS } from './i18n.js';
import { CameraRig } from './camera.js';
import { Sound } from './audio.js';
import { seatPeople } from './people.js';
import { configurator } from './configurator.js';
import { fontsReady } from './fonts.js';
import { buildRooms, ROOMS, ROOM_ORDER } from './rooms.js';

// tutto il sito vive in una funzione asincrona: i browser meno recenti non accettano "await" fuori da una funzione
(async function main() {

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const rad = (d) => (d * Math.PI) / 180;
const polar = (r, deg, y = 0) => new THREE.Vector3(r * Math.cos(rad(deg)), y, r * Math.sin(rad(deg)));
const L = (x, y, z) => new THREE.Vector3(x, y, z).add(LAB);           // coordinate del laboratorio -> mondo
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// versione leggera: richiesta con ?lite, oppure ricordata se questo computer non ha retto gli effetti pesanti
const store_ = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const lite = new URLSearchParams(location.search).has('lite') || store_.get('vitralia-lite') === '1';
// livello di qualità: dipende dalla scheda grafica, dai processori e dalla memoria del dispositivo
const Q = detectQuality({ coarse: matchMedia('(pointer: coarse)').matches, forced: lite ? 'low' : new URLSearchParams(location.search).get('q') });
const mobile = Q.light; // materiali e geometrie leggeri (telefoni e computer meno potenti)
setTextureQuality(Q.tex === 'hd' ? 'base' : Q.tex); // le texture HD arrivano dopo l'avvio
setScreenScale(Q.tex === 'hd' ? 2 : Q.tex === 'm' ? 1 : 1.5); // schermi dei monitor più nitidi sui computer potenti
console.info(`[Vitralia] qualità: ${Q.tier} (${Q.why})`);

// ================= stato centralizzato =================
// Ogni passaggio di scena passa da qui. Il lancio è bloccato se il pagamento non è confermato
// (o se il visitatore sta guardando esplicitamente l'anteprima dimostrativa).
const FLOW = {
  INITIAL: ['INTRO', 'LAUNCH'],
  INTRO: ['PORTAL', 'LAB_EXTERIOR'],
  PORTAL: ['LAB_EXTERIOR'],
  LAB_EXTERIOR: ['FEATURE_SELECTION', 'DEPARTMENT_SELECTION'],
  FEATURE_SELECTION: ['DEPARTMENT_SELECTION', 'DEPARTMENT_INTERIOR', 'PREVIEW_FLIGHT'],
  PREVIEW_FLIGHT: ['FEATURE_SELECTION', 'DEPARTMENT_SELECTION', 'DEPARTMENT_INTERIOR'], // il viaggio del sito prima dell'acquisto: nessun pagamento implicato
  DEPARTMENT_SELECTION: ['DEPARTMENT_INTERIOR', 'FEATURE_SELECTION'],
  DEPARTMENT_INTERIOR: ['WORKSTATION_SELECTION', 'DEPARTMENT_SELECTION'],
  WORKSTATION_SELECTION: ['BOARDING_PASS', 'DEPARTMENT_SELECTION', 'DEPARTMENT_INTERIOR'],
  BOARDING_PASS: ['PAYMENT', 'WORKSTATION_SELECTION', 'DEPARTMENT_INTERIOR'],
  PAYMENT: ['BOARDING_PASS', 'LAUNCH'],
  LAUNCH: ['ORBIT'],
  ORBIT: [],
};
const store = {
  state: 'INITIAL', ctx: { dept: null, slot: null, paid: false, demoPreview: false }, subs: [],
  go(next, patch = {}) {
    if (!FLOW[this.state].includes(next)) { console.warn(`[stato] ${this.state} -> ${next} non consentito`); return false; }
    const ctx = { ...this.ctx, ...patch };
    if (next === 'LAUNCH' && !(ctx.paid || ctx.demoPreview)) { console.warn('[stato] lancio bloccato: pagamento non confermato'); return false; }
    const prev = this.state; this.state = next; this.ctx = ctx; document.documentElement.dataset.state = next;
    for (const f of this.subs) f(next, prev, ctx);
    return true;
  },
  on(f) { this.subs.push(f); },
};
window.vitralia = { store, quality: Q };
document.documentElement.lang = lang;
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
for (const b of document.querySelectorAll('.langs [data-lang]')) {
  b.setAttribute('aria-pressed', b.dataset.lang === lang);
  b.addEventListener('click', () => {
    if (b.dataset.lang === lang) { // su schermi stretti la lingua attiva apre/chiude l'elenco delle altre
      if (langMenu.matches) { const o = langsEl.classList.toggle('open'); b.setAttribute('aria-expanded', o); }
      return;
    }
    try { localStorage.setItem('vitralia-lang', b.dataset.lang); } catch (e) {} const u = new URL(location.href); u.searchParams.set('lang', b.dataset.lang); location.href = u.toString();
  });
}
// selettore compatto su mobile: 5 lingue non stanno nella barra con pulsanti toccabili
const langsEl = document.querySelector('.langs');
const langMenu = window.matchMedia('(max-width:560px)');
const langActive = langsEl && langsEl.querySelector('[aria-pressed="true"]');
const syncLangMenu = () => { if (!langActive) return; langsEl.classList.remove('open'); if (langMenu.matches) langActive.setAttribute('aria-expanded', 'false'); else langActive.removeAttribute('aria-expanded'); };
syncLangMenu();
if (langMenu.addEventListener) langMenu.addEventListener('change', syncLangMenu); else if (langMenu.addListener) langMenu.addListener(syncLangMenu);
document.addEventListener('click', (e) => { if (langsEl && langsEl.classList.contains('open') && !langsEl.contains(e.target)) syncLangMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && langsEl && langsEl.classList.contains('open')) { syncLangMenu(); langActive.focus(); } });
const ROOMS_VISIBLE = new Set(['INITIAL', 'INTRO', 'PORTAL', 'LAB_EXTERIOR', 'FEATURE_SELECTION', 'PREVIEW_FLIGHT']);
 // utile per i test

// ================= dati =================
const cfg = await fetch('data/config.json', { cache: 'no-store' }).then((r) => r.json());
const live = cfg.mode === 'live';
let slots = cfg.slots, slotsAreDemo = cfg.slotsAreDemo !== false, bookingOff = false;
if (live) {
  try { const r = await fetch(`${cfg.api}/slots`, { cache: 'no-store' }); if (!r.ok) throw 0; slots = (await r.json()).slots; slotsAreDemo = false; }
  catch { bookingOff = true; } // il backend non risponde: si può visitare tutto, ma non prenotare
}
// postazioni dimostrative senza date: avvio il lunedì dopo almeno 7 giorni (poi una settimana in più per ogni postazione), online dopo i giorni di costruzione
if (slotsAreDemo) {
  const iso = (d) => d.toISOString().slice(0, 10), base = new Date(); base.setHours(12, 0, 0, 0); base.setDate(base.getDate() + 7); base.setDate(base.getDate() + ((8 - base.getDay()) % 7));
  for (const list of Object.values(slots || {})) (list || []).forEach((sl, i) => { if (sl.status !== 'free' || sl.start) return; const st = new Date(base); st.setDate(st.getDate() + 7 * (i % 4)); const on = new Date(st); on.setDate(on.getDate() + (cfg.buildDays || 14)); sl.start = iso(st); sl.online = iso(on); });
}
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
for (const [k, p] of Object.entries(cfg.packages)) { p.name = tr('packages', k, 'name', p.name); p.desc = tr('packages', k, 'desc', p.desc); p.priceLabel = p.price == null ? t('onRequest') : `${p.from ? t('from') + ' ' : ''}CHF ${fmt(p.price)}`; }
const deposit = (p) => (p.price == null ? null : p.deposit != null ? p.deposit : Math.round((p.price * cfg.depositPercent) / 100)); // acconto fisso e basso: è una prenotazione, non un acquisto
const dfmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
const date = (s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? dfmt.format(new Date(s + 'T12:00:00')) : s || '—');

// ================= renderer =================
const canvas = $('#gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw 0;
} catch {
  $('#loading').hidden = true; $('#nogl').hidden = false; throw new Error('WebGL non disponibile');
}
// risoluzione limitata a un numero di pixel sostenibile: su schermi grandi e retina il disegno a piena risoluzione bloccava la grafica
const pxBudget = () => Q.pxBudget;
const dprFor = () => Math.min(devicePixelRatio || 1, Q.dprMax, Math.max(1, Math.sqrt(pxBudget() / (innerWidth * innerHeight))));
let dpr = dprFor(), dprTarget = dpr;
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = Q.shadows > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); goLite('La grafica 3D si è interrotta.'); });
// se un effetto non si compila su questa scheda grafica, si riparte nella versione leggera (una sola volta)
function goLite(why) {
  if (lite) { window.__vitraliaError?.(why); return; }
  store_.set('vitralia-lite', '1'); window.__vitraliaError?.(why + ' Carico la versione leggera…');
  setTimeout(() => location.replace(location.pathname + '?lite'), 1600);
}
renderer.debug.onShaderError = () => goLite('Questo computer non supporta alcuni effetti grafici.');

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.night);
scene.environment = makeEnvironment(renderer);
scene.fog = new THREE.FogExp2(PALETTE.night, 0.0009); // la superficie lunare sfuma nel buio verso l'orizzonte
const cam = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.08, 12000);
scene.add(cam);
const rig = new CameraRig(cam);
// in verticale si allarga il campo per tenere la stessa inquadratura orizzontale
const adj = (f) => { const a = innerWidth / innerHeight; if (a >= 1.2) return f; return Math.min(74, (2 * Math.atan((Math.tan(rad(f) / 2) * 1.45) / a) * 180) / Math.PI); };
const P = (p, t, fov) => ({ p: p.clone ? p.clone() : new THREE.Vector3(...p), t: t.clone ? t.clone() : new THREE.Vector3(...t), fov: adj(fov) });

let composer = null, bloom = null, lens = null, fxaa = null;
function makeComposer() {
  composer = new EffectComposer(renderer);
  if (Q.msaa && renderer.capabilities.isWebGL2) { composer.renderTarget1.samples = Q.msaa; composer.renderTarget2.samples = Q.msaa; } // bordi lisci anche con gli effetti
  composer.addPass(new RenderPass(scene, cam));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), mobile ? 0.45 : 0.6, 0.55, 0.86);
  composer.addPass(bloom); bloom.enabled = Q.bloom;
  composer.addPass(new OutputPass());
  // senza MSAA (dispositivi deboli): antialiasing FXAA, leggero, toglie le scalette dai bordi
  if (!(Q.msaa && renderer.capabilities.isWebGL2)) { fxaa = new ShaderPass({ uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / (innerWidth * dpr), 1 / (innerHeight * dpr)) } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 px;varying vec2 vUv;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){vec3 cM=texture2D(tDiffuse,vUv).rgb,nw=texture2D(tDiffuse,vUv+vec2(-1.,-1.)*px).rgb,ne=texture2D(tDiffuse,vUv+vec2(1.,-1.)*px).rgb,sw=texture2D(tDiffuse,vUv+vec2(-1.,1.)*px).rgb,se=texture2D(tDiffuse,vUv+vec2(1.,1.)*px).rgb;
        float lM=L(cM),lNW=L(nw),lNE=L(ne),lSW=L(sw),lSE=L(se),mn=min(lM,min(min(lNW,lNE),min(lSW,lSE))),mx=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
        vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),((lNW+lSW)-(lNE+lSE)));float red=max((lNW+lNE+lSW+lSE)*.03125,1./128.);float rc=1./(min(abs(dir.x),abs(dir.y))+red);dir=clamp(dir*rc,-8.,8.)*px;
        vec3 a=.5*(texture2D(tDiffuse,vUv+dir*(1./3.-.5)).rgb+texture2D(tDiffuse,vUv+dir*(2./3.-.5)).rgb);vec3 b=a*.5+.25*(texture2D(tDiffuse,vUv-dir*.5).rgb+texture2D(tDiffuse,vUv+dir*.5).rgb);
        float lB=L(b);gl_FragColor=vec4((lB<mn||lB>mx)?a:b,1.);}` }); composer.addPass(fxaa); }
  // finitura da obiettivo cinematografico: grana fine, vignettatura morbida, lieve separazione dei colori ai bordi (più forte in velocità)
  lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, time: { value: 0 }, ca: { value: 0 }, vig: { value: 0.32 }, flash: { value: 0 }, grain: { value: mobile ? 0.025 : 0.035 }, warp: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform float time;uniform float ca;uniform float vig;uniform float flash;uniform float grain;uniform float warp;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 d=vUv-.5;float r=length(d);vec2 o=d*ca*r;
        vec3 c=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);
        // passaggio interdimensionale: la scena si "stira" verso il centro (sfocatura radiale) e vira verso il viola-blu
        if(warp>.002){vec3 acc=c;for(int i=1;i<8;i++){vec2 q=vUv-d*float(i)*.022*warp*(.4+r);acc+=vec3(texture2D(tDiffuse,q+o*1.6).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-o*1.6).b);}
          c=acc/8.;c=mix(c,c*vec3(.82,.9,1.3)+vec3(.05,.01,.09)*r,clamp(warp,0.,1.)*.6);}
        c*=mix(1.,smoothstep(.95,.22,r),vig);
        c+=flash*vec3(.55,.85,1.)*(1.-smoothstep(0.,.75,r));                 // lampo quando si attraversa il vetro della V
        c+=(h(vUv*vec2(1731.,977.)+fract(time*7.3))-.5)*grain;
        gl_FragColor=vec4(c,1.);}` });
  composer.addPass(lens);
}
makeComposer();

// ================= luci =================
scene.add(new THREE.HemisphereLight(0x8fa8ff, 0x0d1018, 0.22));
const sun = new THREE.DirectionalLight(0xdfe7ff, 1.6);
sun.position.copy(LAB).addScaledVector(SUN_DIR, 120); sun.target.position.copy(LAB); scene.add(sun, sun.target);
if (Q.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(Q.shadows, Q.shadows); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 300 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; }

// ================= mondo =================
await fontsReady(); // le scritte nella scena 3D si disegnano con i font veri, non con quelli di riserva
const mats = makeMaterials(mobile);
const space = buildSpace(scene, mobile);
const moon = buildMoon(scene, mats, mobile);
const lab = buildLab(scene, mats, { slots }, mobile);
const people = seatPeople(lab.seats); // persone 3D animate alle postazioni occupate
store.on((st) => { if (st === 'LAB_EXTERIOR') people.load(); }); // si scaricano quando si arriva al laboratorio, non durante l'intro
if (!mobile) Object.assign(mats.cardGlass, { color: new THREE.Color(0xd8fff8), attenuationColor: new THREE.Color(0x3aa7b4), attenuationDistance: 1.4, thickness: 0.5, roughness: 0.22, emissive: new THREE.Color(0x0c3a44), emissiveIntensity: 0.6 });
else Object.assign(mats.cardGlass, { color: new THREE.Color(0x1a2c52), opacity: 0.7 });
const cards = buildCards(lab.lab, mats, cfg.packages);
const rk = buildRocket(lab.lab, mats, mobile);
const rooms = buildRooms({ lab: lab.lab, mats, features: cfg.features || [], seats: lab.seats, mobile });
store.on((st) => { const v = ROOMS_VISIBLE.has(st); for (const x of Object.values(rooms.stations)) x.g.visible = v; });
// nelle sale del configuratore le targhette delle postazioni si nascondono: comparivano attraverso le lavagne di vetro
store.on((st) => { const hide = st === 'FEATURE_SELECTION' || st === 'PREVIEW_FLIGHT'; for (const list of Object.values(lab.seats)) for (const s of list) s.badge.visible = !hide; });

// La V: a 20 unità gli strati in profondità si sommano e ricompongono esattamente il logo.
const V_DEPTH = 20, ANCHOR_Y = -(1271 - 1150) / 154.4; // asse di convergenza degli strati (vgeometry.js)
const V = buildV({ glass: mats.heroGlass, depth: V_DEPTH, tunnel: 0, edgeR: 0.05 });
scene.add(V);
// wordmark di vetro sotto la V
const word = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.25), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, map: canvasTex(2048, 305, (c, w, h) => {
  c.textAlign = 'center';
  const g = c.createLinearGradient(w * 0.18, 0, w * 0.82, 0); g.addColorStop(0, '#6f98ff'); g.addColorStop(0.5, '#7fc4ee'); g.addColorStop(1, '#5fe0cf');
  c.font = '300 150px "Space Grotesk", sans-serif'; c.letterSpacing = '62px';
  c.shadowColor = 'rgba(80,170,255,.55)'; c.shadowBlur = 30; c.fillStyle = g; c.fillText('VITRALIA', w / 2 + 31, 160);
  c.shadowBlur = 0; c.globalCompositeOperation = 'source-atop';
  const hl = c.createLinearGradient(0, 40, 0, 170); hl.addColorStop(0, 'rgba(255,255,255,.75)'); hl.addColorStop(0.45, 'rgba(255,255,255,0)'); c.fillStyle = hl; c.fillRect(0, 0, w, 175);
  c.globalCompositeOperation = 'source-over'; c.font = '500 62px "Space Grotesk", sans-serif'; c.letterSpacing = '38px'; c.fillStyle = 'rgba(232,241,255,.95)'; c.fillText('WEB STUDIO', w / 2 + 19, 272);
}) }));
word.position.set(0, -5.55, 0.4); scene.add(word);

// ===== il portale: la V è una porta su un'altra dimensione =====
// "pull" (0 -> 1) cresce scorrendo: ci si avvicina, il vortice accelera; oltre la soglia il portale risucchia da solo.
const portalU = { t: { value: 0 }, pull: { value: 0 }, k: { value: 1 }, c1: { value: C.blue.clone().multiplyScalar(1.5) }, c2: { value: C.teal.clone().multiplyScalar(1.6) }, ctr: { value: new THREE.Vector2(0, ANCHOR_Y + 0.6) } };
// vortice di energia dentro la sagoma della V, appena dietro il vetro
const vortex = new THREE.Mesh(new THREE.ShapeGeometry(vShape(), 1), new THREE.ShaderMaterial({ uniforms: portalU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float t;uniform float pull;uniform float k;uniform vec3 c1;uniform vec3 c2;uniform vec2 ctr;varying vec2 vP;
    void main(){vec2 q=(vP-ctr)*vec2(1.,1.15);float r=length(q);float a=atan(q.y,q.x);
      float sp=t*(.7+pull*5.);
      float sw=a*3.+4.2/(r+.7)*(1.+pull*1.6)-sp*2.2;                       // bracci della spirale che si avvolgono verso il centro
      float arms=pow(.5+.5*sin(sw),4.);
      float rings=pow(.5+.5*sin(r*5.5+sp*3.),10.)*.55;                      // onde che corrono verso il centro
      float core=exp(-r*r*(.55-pull*.3))*(.45+pull*1.8);                    // il centro brucia sempre di più
      float edge=smoothstep(.2,1.6,r);
      vec3 col=mix(c1,c2,.5+.5*sin(a+t*.6))*(arms*.75+rings)*edge+vec3(.75,.92,1.)*core;
      gl_FragColor=vec4(col,(arms*.55*edge+rings*edge+core)*k*(.55+.45*pull));}` }));
vortex.position.z = -0.32; vortex.renderOrder = 1; scene.add(vortex);
// alone dietro la V: respira lentamente, si accende mentre ci si avvicina
const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(120,200,255,.4)'); g.addColorStop(0.3, 'rgba(47,107,255,.16)'); g.addColorStop(0.65, 'rgba(23,184,166,.045)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
aura.position.set(0, ANCHOR_Y + 0.8, -6); aura.scale.setScalar(30); scene.add(aura);
// particelle di luce che orbitano e vengono risucchiate nel centro
const motes = (() => {
  const n = mobile ? 420 : 1000, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([Math.random() * Math.PI * 2, 4.5 + Math.pow(Math.random(), 0.7) * 16, Math.random()], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { ...portalU, px: { value: Math.min(2, devicePixelRatio || 1) }, sz: { value: mobile ? 0.55 : 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec3 seed;uniform float t;uniform float pull;uniform vec2 ctr;uniform float px;uniform float sz;varying float vA;varying float vC;
      void main(){float life=fract(seed.z+t*(.05+pull*.32)*(.6+seed.y*.03));
        float r=seed.y*pow(1.-life,1.6);float an=seed.x+life*(5.+pull*7.)+t*.08;
        vec3 p=vec3(ctr.x+cos(an)*r*1.15,ctr.y+sin(an)*r*.9,-life*life*9.-.5);
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        vA=smoothstep(0.,.12,life)*(1.-smoothstep(.82,1.,life));vC=seed.x/6.2832;
        gl_PointSize=min(px*(1.2+2.6*(1.-life))*(14./max(-mv.z,1.))*sz,7.*px);}`,
    fragmentShader: `uniform vec3 c1;uniform vec3 c2;uniform float k;varying float vA;varying float vC;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;
      gl_FragColor=vec4(mix(c1,c2,vC)*1.4+.25,vA*(1.-d*2.)*k);}` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); return p;
})();
const portal = { pull: 0, target: 0, gone: false }; window.vitralia.portal = portal;
function portalShow(v) { vortex.visible = aura.visible = motes.visible = v; }
function hideHint() { const h = $('#hint'); if (!h) return; h.classList.remove('on'); setTimeout(() => { if (!h.classList.contains('on')) h.hidden = true; }, 500); }

// Il percorso: dal fronte della V, lungo l'asse di convergenza, dentro il centro scuro, giù nel tunnel fino sopra il laboratorio.
const OVER = P(L(0, 30, 64), L(0, 3, -2), 44);
const route = [[0, ANCHOR_Y, V_DEPTH], [0, ANCHOR_Y, 0], [0, ANCHOR_Y, -66], [0, -4, -140], [0, -30, -250], [0, -115, -400], [0, -240, -555], [0, -326, -690], [0, -360, -790], [OVER.p.x, OVER.p.y, OVER.p.z]].map((a) => new THREE.Vector3(...a));
const journey = new THREE.CatmullRomCurve3(route, false, 'centripetal');
const lift = new THREE.Vector3(0, -ANCHOR_Y, 0); // il tunnel ha l'origine delle cornici sopra l'asse, come gli strati della V
const tunCurve = new THREE.CatmullRomCurve3(route.map((p) => p.clone().add(lift)), false, 'centripetal');
const uAt = (test) => { for (let i = 0; i <= 2000; i++) { const u = i / 2000; if (test(journey.getPointAt(u))) return u; } return 1; };
const uT0 = uAt((p) => p.z < -68), uT1 = uAt((p) => p.y < -318);
const tunnel = buildTunnel(tunCurve, { count: Math.round((journey.getLength() * (uT1 - uT0)) / 9), from: uT0, to: uT1, edgeR: 0.07 });
scene.add(tunnel);

// Carta d'imbarco: lastra di vetro vero agganciata alla camera, dietro al testo HTML.
const passMat = mobile
  ? new THREE.MeshPhysicalMaterial({ color: 0x14223f, roughness: 0.25, transparent: true, opacity: 0.86, clearcoat: 1, envMapIntensity: 1.3, depthWrite: false })
  : new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.52, thickness: 2.2, ior: 1.5, attenuationColor: new THREE.Color(0x1d3866), attenuationDistance: 0.65, clearcoat: 0.4, clearcoatRoughness: 0.1, envMapIntensity: 1.1, specularIntensity: 0.25 });
const passSlab = new THREE.Mesh(new THREE.BufferGeometry(), passMat); passSlab.visible = false; passSlab.renderOrder = 10; cam.add(passSlab);
const PASS_D = 1.0;
function fitPass() {
  const r = $('#pass').getBoundingClientRect(); if (!r.width) return;
  const wpp = (2 * PASS_D * Math.tan(rad(cam.fov) / 2)) / innerHeight, w = r.width * wpp, h = r.height * wpp;
  passSlab.geometry.dispose(); passSlab.geometry = new RoundedBoxGeometry(w, h, 0.05, 5, 30 * wpp);
  passSlab.position.set((r.left + r.width / 2 - innerWidth / 2) * wpp, -(r.top + r.height / 2 - innerHeight / 2) * wpp, -PASS_D);
}

// Finale: il sito in orbita, la scia blu-verde acqua.
const panel = new THREE.Group(); panel.visible = false; scene.add(panel); window.vitralia.panel = panel; window.vitralia.cam = cam; window.vitralia.rk = rk; window.vitralia.rig = rig; window.vitralia.space = space; window.vitralia.scene = scene; window.vitralia.moon = moon;
const panelFace = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 9.1), new THREE.MeshBasicMaterial({ map: siteScreen(PALETTE.azure, t('yourSite')), toneMapped: false, transparent: true, opacity: 0.95 }));
{
  const glass = new THREE.Mesh(new RoundedBoxGeometry(16, 10.4, 0.5, 5, 0.9), mobile ? new THREE.MeshPhysicalMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.25, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false }) : mats.heroGlass.clone());
  panelFace.position.z = 0.27; panel.add(glass, panelFace);
}
const trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  uniforms: { r: { value: 0 }, dim: { value: 1 }, c1: { value: C.blue.clone().multiplyScalar(1.8) }, c2: { value: C.teal.clone().multiplyScalar(1.8) } },
  vertexShader: 'varying vec2 vUv;varying float vd;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vd=-mv.z;gl_Position=projectionMatrix*mv;}',
  fragmentShader: 'uniform float r;uniform float dim;uniform vec3 c1;uniform vec3 c2;varying vec2 vUv;varying float vd;void main(){float x=vUv.x;if(x>r)discard;float head=exp(-pow((r-x)*120.,2.))*1.5;float near=smoothstep(6.,45.,vd);gl_FragColor=vec4(mix(c1,c2,smoothstep(.1,1.,x))*(.7+head),near*(.25+.75*smoothstep(0.,.15,x))*(.75+head)*dim);}' }));
trail.visible = false; scene.add(trail);
const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(160,255,240,.7)'); g.addColorStop(0.5, 'rgba(63,224,204,.15)'); g.addColorStop(1, 'rgba(63,224,204,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
const dust = (() => {
  const n = mobile ? 500 : 1100, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random() * 240;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { cam: { value: new THREE.Vector3() }, off: { value: 0 }, px: { value: Math.min(2, devicePixelRatio || 1) } },
    vertexShader: 'uniform vec3 cam;uniform float off;uniform float px;varying float a;void main(){vec3 q=mod(position-cam+vec3(0.,0.,off)+120.,240.)-120.;vec4 mv=viewMatrix*vec4(cam+q,1.);gl_Position=projectionMatrix*mv;float d=length(q);a=smoothstep(120.,30.,d)*smoothstep(2.,10.,d);gl_PointSize=px*(1.2+30./max(-mv.z,1.));}',
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vec3(.75,.88,1.),a*.55*(1.-d*2.));}' });
  const d = new THREE.Points(g, m); d.frustumCulled = false; d.visible = false; scene.add(d); return d;
})();
comet.visible = false; scene.add(comet);
const impact = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6),
  map: canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(210,255,248,.95)'); g.addColorStop(0.35, 'rgba(63,224,204,.55)'); g.addColorStop(0.7, 'rgba(35,146,210,.18)'); g.addColorStop(1, 'rgba(35,146,210,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }) })); impact.visible = false; scene.add(impact); window.vitralia.impact = impact; window.vitralia.comet = comet; // il lampo dove il razzo cade sull'Europa
space.orbit.material.color = new THREE.Color(PALETTE.teal).multiplyScalar(2.2);
space.orbit.visible = false;

// ================= interfaccia =================
const ui = { say: $('#say'), tag: $('#tag'), dock: $('#dock'), pass: $('#pass'), pay: $('#pay'), final: $('#final') };
let sayT = 0;
// la frase guida entra parola per parola (i lettori di schermo leggono la frase intera dall'etichetta)
const words = (t) => t.split(/\s+/).filter(Boolean).map((w, i) => `<span class="w" style="--i:${i}">${w.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</span>`).join(' ');
let sayIn = 0;
function say(t, ms = 0) { clearTimeout(sayT); clearTimeout(sayIn); ui.say.classList.remove('on'); if (!t) return; sayIn = setTimeout(() => { ui.say.innerHTML = words(t); ui.say.setAttribute('aria-label', t); void ui.say.offsetWidth; ui.say.classList.add('on'); }, 250); if (ms) sayT = setTimeout(() => ui.say.classList.remove('on'), ms); }
function dock(items) {
  ui.dock.innerHTML = ''; if (!items) { ui.dock.classList.remove('on', 'solo'); return; }
  ui.dock.classList.toggle('solo', items.length === 1); // una sola scelta: diventa l'invito principale
  items.forEach((it, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'opt' + (it.cls ? ' ' + it.cls : ''); b.innerHTML = it.html; b.style.setProperty('--i', i);
    if (it.label) b.setAttribute('aria-label', it.label);
    if (it.disabled) b.setAttribute('aria-disabled', 'true');
    b.addEventListener('click', () => { if (!it.disabled) it.on(); });
    if (it.hover) { for (const [ev, v] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) b.addEventListener(ev, () => it.hover(v)); }
    ui.dock.append(b);
  });
  ui.dock.classList.remove('on'); void ui.dock.offsetWidth; ui.dock.classList.add('on'); // riparte l'animazione d'ingresso
}
const sound = new Sound();
window.vitralia.sound = sound; window.vitralia.lab = lab; window.vitralia.people = people; window.vitralia.openDept = (k) => openDept(k);
store.on((next) => sound.scene(next));
store.on((st) => { $('#skip').hidden = !['INITIAL', 'INTRO', 'PORTAL'].includes(st); }); // "Salta" serve solo prima del laboratorio: dopo sarebbe un pulsante che non fa nulla // musica lounge nel laboratorio, ambiente nel viaggio
$('#sound').addEventListener('click', (e) => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); e.currentTarget.textContent = on ? t('audioOn') : t('audio'); });

// ================= scelta con il puntatore =================
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let picks = [], hovered = null;
function pickAt(e) {
  if (!picks.length || rig.busy) return null;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
  const hit = ray.intersectObjects(picks.map((p) => p.obj), false)[0];
  return hit ? picks.find((p) => p.obj === hit.object) : null;
}
// v2: la camera segue appena il mouse (sguardo vivo, mai con reduced-motion né al tocco)
if (!reduce && matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; rig.pointer.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)); }, { passive: true });
// pulsante principale "magnetico": si avvicina al puntatore (un solo elemento per schermata, forza limitata)
if (!reduce && matchMedia('(pointer: fine)').matches) {
  const mg = $('#go');
  mg.addEventListener('pointermove', (e) => { const r = mg.getBoundingClientRect(); mg.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.12).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.25).toFixed(1)}px`; });
  mg.addEventListener('pointerleave', () => { mg.style.translate = ''; });
}
canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const p = pickAt(e); if (p !== hovered) { hovered?.hover?.(false); hovered = p; p?.hover?.(true); } canvas.style.cursor = p && !p.disabled ? 'pointer' : ''; });
canvas.addEventListener('click', (e) => { const p = pickAt(e); if (p && !p.disabled) p.on(); else if (store.state === 'INTRO') suck(); });

const tagAt = (world, title, sub) => { ui.tag.querySelector('b').textContent = title; ui.tag.querySelector('span').textContent = sub || ''; ui.tag._w = world; ui.tag.style.opacity = world ? 1 : 0; };
function placeTag() {
  const w = ui.tag._w; if (!w) return; const v = w.clone().project(cam);
  if (v.z > 1) { ui.tag.style.opacity = 0; return; }
  ui.tag.style.left = `${((v.x + 1) / 2) * innerWidth}px`; ui.tag.style.top = `${((1 - v.y) / 2) * innerHeight - 8}px`;
}

// ================= le scene =================
const KEYS = ['start', 'business', 'premium', 'custom'];
const glow = { dept: null, card: null };
let cardsShown = 1;

// 1 - la V nello spazio
function intro() {
  store.go('INTRO');
  rig.set(P([0, ANCHOR_Y + 1.2, 46], [0, 0.6, 0], 44));
  rig.fly(P([0, ANCHOR_Y, V_DEPTH], [0, 0.55, 0], 46), { dur: 6.5, ease: (x) => 1 - Math.pow(1 - x, 3) });
  tunnel.userData.setAlpha(0); V.userData.morph.value = 0; // davanti alla V si vede solo il logo, il tunnel non esiste ancora
  lab.lab.visible = false; // la Luna c'è sempre: è la nebbia della distanza a farla emergere dal buio mentre ci si avvicina
  portalShow(true); portal.pull = portal.target = 0;
  setTimeout(() => { if (store.state === 'INTRO') { dock([{ html: t('enterV'), on: suck }]); $('#hint').hidden = false; requestAnimationFrame(() => $('#hint').classList.add('on')); } }, reduce ? 300 : 2600);
}
// 2 - portale e tunnel
// clic, tastiera o pulsante: il portale risucchia (con reduced-motion si entra subito)
function suck() { if (store.state !== 'INTRO') return; if (reduce) { enter(); return; } portal.target = Math.max(portal.target, 1); }
function enter() {
  if (store.state !== 'INTRO') return;
  dock(null); say(null); hideHint(); store.go('PORTAL'); sound.tunnel();
  rig.breath = 0;
  const z0 = cam.position.z, u0 = Math.min(0.2, uAt((p) => p.z < z0)); // si parte da dove l'avvicinamento ci ha portati
  rig.path(journey, {
    dur: reduce ? 4.5 : 5.6, lookAhead: 0.035, endPose: OVER, blendFrom: 0.8, from: u0,
    speed: (k) => (k < 0.42 ? Math.pow(k / 0.42, 2.6) * 0.55 : 0.55 + 0.45 * (1 - Math.pow(1 - (k - 0.42) / 0.58, 3))), // risucchiati: accelerazione violenta, poi l'uscita frena dolcemente
    onProgress: (u) => {
      const z = cam.position.z;
      vortex.material.uniforms.k.value = smooth((z - 0.8) / 6); aura.material.opacity = smooth((z - 1) / 8); if (z < 0) portalShow(false);
      V.userData.body.visible = z > 0.6;
      // gli strati scuri e il centro della V si dissolvono mentre la camera li attraversa: nessun "tappo" nel tunnel
      for (const f of V.userData.fills) f.material.opacity = f.userData.baseOpacity * smooth((z - f.position.z - 1.5) / 14);
      V.userData.core.material.opacity = 0.92 * smooth((z - V.userData.core.position.z - 2) / 18);
      word.material.opacity = smooth((z - 6) / 10);
      if (u > 0.15 && !lab.lab.visible) lab.lab.visible = true;
      V.visible = u < 0.5;
      // la V si trasforma nel trapezio del tunnel mentre la camera si avvicina: la tacca si appiattisce, senza stacchi
      V.userData.morph.value = smooth((17 - z) / 15);
      // attraversando il vetro: un lampo morbido; poi il tunnel si accende davanti
      lens.uniforms.flash.value = reduce ? 0 : 0.5 * Math.exp(-Math.pow((z - 0.3) / 2.2, 2));
      tunnel.userData.setAlpha(u < uT1 + 0.08 ? smooth((1.5 - z) / 30) : 0);
      const tk = Math.sin(Math.PI * clamp01((u - uT0 + 0.02) / (uT1 - uT0 + 0.04))), now = performance.now() / 1000;
      if (!reduce) {
        cam.fov += (portraitNow() ? 13 : 22) * tk; cam.updateProjectionMatrix();
        const roll = 0.045 * tk * Math.sin(now * 0.55); cam.up.set(Math.sin(roll), Math.cos(roll), 0);
      }
      lens.uniforms.ca.value = (mobile ? 0.012 : 0.026) * tk;
      lens.uniforms.warp.value = reduce ? 0 : (mobile ? 0.6 : 1) * Math.max(tk, smooth((u - u0) / 0.06) * (1 - smooth((u - 0.86) / 0.1))); // passaggio interdimensionale
      if (u > 0.9 && !reduce) lens.uniforms.flash.value = Math.max(lens.uniforms.flash.value, 0.65 * Math.exp(-Math.pow((u - 0.935) / 0.022, 2))); // lampo all'uscita dal portale
      tunnel.userData.uniforms.glow.value = (0.6 + 0.4 * tk) * (tunnel.userData.uniforms.fade ?? 1);
    },
    onDone: arriveLab,
  });
}
function setMoon(a) {
  for (const m of [moon.material, moon.userData.rocks.material]) { m.transparent = a < 1; m.opacity = a; m.depthWrite = a > 0.5; }
}
// 3 - il laboratorio visto dall'alto
function arriveLab() {
  renderer.setClearColor(0x1b2a47); cam.up.set(0, 1, 0); lens.uniforms.ca.value = 0; lens.uniforms.flash.value = 0; lens.uniforms.warp.value = 0; portalShow(false);
  V.visible = tunnel.visible = false; setMoon(1); rig.breath = 1;
  store.go('LAB_EXTERIOR');
  say('The Website Lab');
  labReady();
}
// dall'alto: il visitatore decide quando entrare (pulsante, oppure clic sul laboratorio)
let labHit = null;
let labReadyAt = 0;
function labReady() {
  labReadyAt = performance.now();
  if (!labHit) { labHit = new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 1, R_LAB + 1, 12, 32), new THREE.MeshBasicMaterial({ visible: false })); labHit.position.set(0, 6, 0); lab.lab.add(labHit); }
  dock([{ html: t('enterLab'), on: enterLab }]);
  picks = [{ obj: labHit, on: enterLab, hover: (v) => { glowLab = v; } }];
}
let glowLab = false;
// lo scorrimento rimasto dal tunnel non conta
function enterLab(scrollAt) { if (store.state !== 'LAB_EXTERIOR' || rig.busy || (typeof scrollAt === 'number' && scrollAt - labReadyAt < 1500)) return; picks = []; dock(null); say(null); glowLab = false; canvas.style.cursor = ''; toLobby(); }
function skip() {
  if (!['INTRO', 'PORTAL'].includes(store.state)) return;
  store.go('LAB_EXTERIOR');
  rig.move = null; dock(null);
  V.visible = tunnel.visible = false; portalShow(false); lab.lab.visible = moon.visible = moon.userData.rocks.visible = true; setMoon(1);
  cam.up.set(0, 1, 0); lens.uniforms.ca.value = 0; lens.uniforms.flash.value = 0; lens.uniforms.warp.value = 0; tunnel.userData.setAlpha(0); portalShow(false); hideHint();
  rig.set(OVER); rig.breath = 1; renderer.setClearColor(0x1b2a47); say('The Website Lab');
  labReady();
}
$('#skip').addEventListener('click', skip);
addEventListener('wheel', (e) => { if (store.state === 'INTRO') { if (reduce) { if (e.deltaY > 8) enter(); } else portal.target = clamp01(portal.target + Math.max(-60, Math.min(120, e.deltaY)) * 0.0024); } else if (e.deltaY > 8 && store.state === 'LAB_EXTERIOR') enterLab(e.timeStamp); }, { passive: true });
let ty = 0; addEventListener('touchstart', (e) => { ty = e.touches[0].clientY; }, { passive: true });
addEventListener('touchmove', (e) => { const dy = ty - e.touches[0].clientY; if (store.state === 'INTRO') { if (reduce) { if (dy > 30) enter(); } else { portal.target = clamp01(portal.target + dy * 0.0036); ty = e.touches[0].clientY; } } else if (dy > 30 && store.state === 'LAB_EXTERIOR') enterLab(e.timeStamp); }, { passive: true });

// 4 - i quattro reparti
const LOBBY = () => (innerWidth / innerHeight < 1 ? P(L(0, 2.9, 8.4 + 5.2 * Math.min(1, (1 - innerWidth / innerHeight) / 0.55)), L(0, 1.6, 2.0), 50) : P(L(0, 2.25, 8.4), L(0, 1.7, 2.0), 50)); // in verticale si arretra: le quattro schede entrano tutte nello schermo
function toLobby() {
  store.go('FEATURE_SELECTION');
  rig.fly(LOBBY(), { dur: 5.2, via: [L(0, 9, 36), L(0, 3.2, R_LAB + 3.5), L(0, 2.4, R_LAB - 2.5)], lookVia: [L(0, 2.8, R_LAB), L(0, 2, 6)], onDone: () => conf.open(true) });
  showCards(false);
}
// 4a - il configuratore: cosa serve al tuo business
const portraitNow = () => innerWidth / innerHeight < 1;
// la camera davanti alla postazione della sala: la lastra in alto, sotto il pannello delle scelte
const roomPose = (k) => { const mid = rooms.midOf(k), pt = portraitNow(); return P(polar(pt ? 1.6 : 1.4, mid, pt ? 2.4 : 2.3).add(LAB), polar(6.9, mid, pt ? 1.0 : 1.55).add(LAB), 52); };
let pickFn = null, curRoom = null;
const conf = configurator({
  cfg, slots, slotsAreDemo, fmt, reduce, rooms: ROOMS, order: ROOM_ORDER,
  onRecommend: (k) => { glow.card = k; },
  onToggle: (id, on, silent) => { rooms.set(id, on, silent); if (on && !silent) sound.chime(1175); },
  picker: (fn) => { pickFn = fn; },
  onRoom: (k) => {
    curRoom = k;
    const fromOrbit = store.state === 'PREVIEW_FLIGHT'; if (fromOrbit) { backToLab(); store.go('FEATURE_SELECTION'); }
    rooms.hideAssembly(); glow.dept = k; showCards(false); sound.whoosh();
    picks = rooms.picks().filter((p) => rooms.tiles[p.id].k === k).map((p) => ({ obj: p.obj, on: () => pickFn?.(p.id) }));
    rig.fly(roomPose(k), fromOrbit ? { dur: reduce ? 2 : 6, via: [...returnVia(), L(0, 3.4, 1.5)] } : { dur: reduce ? 1.2 : 2.6, via: [L(0, 3.4, 1.5)] });
  },
  onAssemble: (ids, name) => {
    picks = []; glow.dept = null; showCards(false); sound.whoosh();
    rig.fly(P(L(0, 2.5, 10.5), L(0, 2.3, 2.0), 50), { dur: reduce ? 1 : 2.2, via: [L(0, 3.6, 4)], onDone: () => { rooms.assemble(ids, name); sound.chime(784); say(t('siteReady'), 3800); rig.fly(P(L(0, 2.35, 7.2), L(0, 2.3, 2.0), 50), { dur: 3.4, onDone: () => previewFlight(name) }); } });
  },
  onGo: (k, req) => { store.ctx.request = req; conf.close(); rooms.hideAssembly(); const o = store.state === 'PREVIEW_FLIGHT'; if (o) backToLab(); openDept(k, o ? { dur: reduce ? 2 : 7, via: returnVia() } : null); },
  onSkip: () => { store.ctx.request = conf.summary(); conf.close(); rooms.hideAssembly(); glow.dept = null; const o = store.state === 'PREVIEW_FLIGHT'; if (o) backToLab(); if (store.go('DEPARTMENT_SELECTION')) { rig.fly(LOBBY(), o ? { dur: reduce ? 2 : 6, via: returnVia(), onDone: lobbyReady } : { dur: 2.4, via: [L(0, 3.4, 4)], onDone: lobbyReady }); showCards(true); } },
});
function openConfig() { if (!store.go('FEATURE_SELECTION')) return; picks = []; dock(null); say(null); tagAt(null); showCards(false); conf.open(); }
function lobbyReady() {
  showCards(true);
  say(t('chooseDept'));
  const items = KEYS.map((k) => ({ html: `${cfg.packages[k].name} <small>${cfg.packages[k].priceLabel}</small>`, label: `${cfg.packages[k].name}, ${cfg.packages[k].priceLabel}: ${cfg.packages[k].desc}`, on: () => openDept(k), hover: (v) => hoverCard(k, v) }));
  items.push({ html: t('yourFeatures'), cls: 'back', on: openConfig });
  dock(items);
  picks = KEYS.map((k) => ({ obj: cards[k].hit, on: () => openDept(k), hover: (v) => hoverCard(k, v) }));
}
function hoverCard(k, on) {
  glow.card = on ? k : null;
  if (on) tagAt(cards[k].tag.localToWorld(new THREE.Vector3(0, -1.22, 0)), '', cfg.packages[k].desc); else tagAt(null);
}
function showCards(v) { cardsShown = v ? 1 : 0; }
function backToLobby() {
  if (!store.go('DEPARTMENT_SELECTION')) return;
  passOff(); picks = []; dock(null); say(null); tagAt(null); resetSeat();
  showCards(true);
  rig.fly(LOBBY(), { dur: 3, via: [L(0, 3.6, 3)], onDone: lobbyReady });
}

// 5 - dentro il reparto, le postazioni
const deptPose = (k) => { const d = DEPTS[k], mid = (d.phi[0] + d.phi[1]) / 2, pt = innerWidth / innerHeight < 1; return P(polar(pt ? -1.6 : 2.2, mid, pt ? 5.4 : 4.3).add(LAB), polar(12.6, mid, pt ? 0.2 : 0.5).add(LAB), 54); }; // in verticale la camera arretra: si vedono tutte le postazioni
function openDept(k, path, swing) {
  const from = store.state;
  if (!store.go('DEPARTMENT_INTERIOR', { dept: k, slot: null })) return;
  picks = []; dock(null); say(null); tagAt(null); passOff(); resetSeat(); sound.whoosh(); if (!$('#cfg').hidden) conf.close(); // nessun pannello rimasto aperto davanti alle postazioni
  glow.dept = k; showCards(false);
  const to = deptPose(k), mid = (DEPTS[k].phi[0] + DEPTS[k].phi[1]) / 2;
  const via = from === 'DEPARTMENT_SELECTION' || from === 'FEATURE_SELECTION' ? [L(0, 3.4, 5.2), polar(2.2, mid, 3.6).add(LAB)] : [polar(4.5, mid + 25, 3.3).add(LAB), L(0, 3.8, 0)];
  if (swing) { // da un reparto al vicino: la camera ruota lungo il cerchio, lo sguardo scorre sulle postazioni
    const a = swing.from, d = ((mid - a + 540) % 360) - 180, b = a + d / 2;
    rig.fly(to, { dur: reduce ? 1.2 : 2.3, via: [cam.position.clone().lerp(to.p, 0.5).add(new THREE.Vector3(0, 0.5, 0))], lookVia: [polar(12.6, b, 0.6).add(LAB)], onDone: () => seatsReady(k) });
    return;
  }
  rig.fly(to, path ? { dur: path.dur, via: [...path.via, L(0, 3.4, 5.2), polar(2.2, mid, 3.6).add(LAB)], onDone: () => seatsReady(k) } : { dur: 3.6, via, onDone: () => seatsReady(k) });
}
let seatFocus = null;
function seatsReady(k) {
  if (store.state !== 'WORKSTATION_SELECTION') store.go('WORKSTATION_SELECTION');
  say(bookingOff ? t('bookingOff') : t('chooseSeat'));
  showDeptNav(k);
  const list = lab.seats[k];
  const info = (s) => (s.slot.status === 'free' ? t('freeStart', { d: date(s.slot.start) }) : t('occupied'));
  const items = list.map((s) => ({
    html: `<span class="dot"></span>${s.slot.id}`, cls: s.slot.status === 'free' && !bookingOff ? '' : 'busy', disabled: s.slot.status !== 'free' || bookingOff,
    label: `${t('seat')} ${s.slot.id}: ${info(s)}`, on: () => chooseSeat(s), hover: (v) => hoverSeat(s, v, info(s)),
  }));
  items.push({ html: t('departments'), cls: 'back', on: backToLobby });
  dock(items);
  picks = list.map((s) => ({ obj: s.hit, disabled: s.slot.status !== 'free' || bookingOff, on: () => chooseSeat(s), hover: (v) => hoverSeat(s, v, info(s)) }));
}
// passare da un reparto all'altro: swipe orizzontale, frecce della tastiera o i pulsanti ‹ ›
// i reparti stanno in cerchio; sullo schermo la destra corrisponde all'angolo che cresce
const DEPT_RING = Object.keys(DEPTS).sort((a, b) => (DEPTS[a].phi[0] + DEPTS[a].phi[1]) - (DEPTS[b].phi[0] + DEPTS[b].phi[1]));
const deptMid = (k) => (DEPTS[k].phi[0] + DEPTS[k].phi[1]) / 2;
function switchDept(dir) {
  if (store.state !== 'WORKSTATION_SELECTION' || rig.busy) return;
  const k = store.ctx.dept, i = DEPT_RING.indexOf(k), n = DEPT_RING[(i + dir + DEPT_RING.length) % DEPT_RING.length];
  showDeptNav(n); openDept(n, null, { from: deptMid(k) });
}
const deptNav = $('#deptNav');
function showDeptNav(k) {
  $('#dnName').textContent = cfg.packages[k].name; $('#dnHint').textContent = matchMedia('(pointer: coarse)').matches ? t('swipeDept') : t('arrowsDept');
  deptNav.hidden = false; requestAnimationFrame(() => deptNav.classList.add('on'));
}
store.on((st) => { if (st !== 'WORKSTATION_SELECTION' && st !== 'DEPARTMENT_INTERIOR') { deptNav.classList.remove('on'); deptNav.hidden = true; } });
for (const b of deptNav.querySelectorAll('.dn-btn')) b.addEventListener('click', () => switchDept(+b.dataset.dir));
addEventListener('keydown', (e) => { if (store.state === 'WORKSTATION_SELECTION' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest?.('input,textarea')) { e.preventDefault(); switchDept(e.key === 'ArrowRight' ? 1 : -1); } });
{ let sx = 0, sy = 0, st0 = 0;
  addEventListener('touchstart', (e) => { const t0 = e.touches[0]; sx = t0.clientX; sy = t0.clientY; st0 = performance.now(); }, { passive: true });
  addEventListener('touchend', (e) => { if (store.state !== 'WORKSTATION_SELECTION') return; const c = e.changedTouches[0], dx = c.clientX - sx, dy = c.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4 && performance.now() - st0 < 900) switchDept(dx < 0 ? 1 : -1); }, { passive: true }); } // dito verso sinistra: il reparto alla sua destra
function hoverSeat(s, on, info) { seatFocus = on ? s : null; s.badge.scale.setScalar(on ? 1.25 : 1); if (on) tagAt(s.g.localToWorld(new THREE.Vector3(0, 2.35, 0)), '', info); else tagAt(null); }
let seatScreenOld = null, seatActive = null;
function resetSeat() { if (seatActive) seatActive.badge.visible = true; if (seatActive && seatScreenOld) { seatActive.scr.material.map = seatScreenOld; } seatActive = seatScreenOld = null; }
function chooseSeat(s) {
  if (!store.go('BOARDING_PASS', { slot: s.slot })) return;
  picks = []; dock(null); say(null); tagAt(null); seatFocus = null;
  const k = store.ctx.dept, eye = s.g.localToWorld(new THREE.Vector3(0, 1.3, 0.95)), mon = s.scr.getWorldPosition(new THREE.Vector3());
  rig.fly(P(eye, mon, 46), {
    dur: 3.4, via: [s.g.localToWorld(new THREE.Vector3(2.3, 2.6, 3.4)), s.g.localToWorld(new THREE.Vector3(0.9, 1.8, 1.9))], lookVia: [s.g.localToWorld(new THREE.Vector3(0, 0.9, 0))],
    onDone: async () => {
      seatActive = s; seatScreenOld = s.scr.material.map;
      s.scr.material.map = siteScreen(DEPTS[k].color.getStyle(), t('yourSite')); sound.chime(988);
      await sleep(reduce ? 300 : 1300);
      if (store.state !== 'BOARDING_PASS') return;
      rig.fly(P(s.g.localToWorld(new THREE.Vector3(0, 1.85, 3.1)), s.g.localToWorld(new THREE.Vector3(0, 1.15, -0.3)), 50), { dur: 1.8, onDone: passOn });
    },
  });
}

// 6 - la carta d'imbarco
function passOn() {
  say(null); if (seatActive) seatActive.badge.visible = false; // la targhetta luminosa dietro la carta disturberebbe la lettura
  const { dept: k, slot } = store.ctx, p = cfg.packages[k];
  $('#fDept').textContent = p.name; $('#fSlot').textContent = slot.id;
  $('#fStart').textContent = date(slot.start); $('#fOnline').textContent = date(slot.online);
  $('#fPrice').textContent = p.priceLabel;
  const dep = deposit(p); $('#fDeposit').textContent = dep == null ? '—' : `CHF ${fmt(dep)}`;
  // il sito è già "suo": il nome della sua attività in testa alla carta
  const biz = (store.ctx.request?.business || '').trim();
  $('#passHead').textContent = biz ? t('passHead', { n: biz }) : t('passHeadAnon');
  // l'acconto in grande, il resto come informazione secondaria
  // tempi di costruzione: un fatto, e un buon argomento
  const days = cfg.buildDays; if (days && p.price != null) { const r = document.querySelector('#pass .route .r small'); if (r) { r.textContent = t('onlineIn', { n: days }); r.title = t('onlineInNote', { n: days }); } }
  $('#fOnline').title = days ? t('onlineInNote', { n: days }) : '';
  $('#depHero').hidden = dep == null;
  if (dep != null) { $('#depBig').textContent = t('lockFor', { d: fmt(dep) }); $('#depRest').textContent = t('rest', { r: fmt(p.price - dep) }); }
  // scarsità solo se vera: postazioni libere rimaste in questo reparto (in demo resta l'etichetta dei dati dimostrativi)
  const freeN = (slots[k] || []).filter((x) => x.status === 'free').length;
  $('#scarce').hidden = !(freeN > 0 && freeN <= 3 && p.price != null);
  $('#scarce').textContent = (freeN === 1 ? t('lastSeat') : t('lastSeats', { n: freeN })) + (slotsAreDemo ? ' ' + t('demoData') : '');
  // prove di fiducia: solo dati reali dalla configurazione
  const tr_ = cfg.trust || {}, proof = $('#proof'), parts = [];
  if (tr_.clientsCount) parts.push(`<p class="clients">${t('clients', { n: tr_.clientsCount })}</p>`);
  for (const q of (tr_.testimonials || []).slice(0, 2)) parts.push(`<blockquote>“${String(q.text).replace(/</g, '&lt;')}”<cite>${String(q.author || '').replace(/</g, '&lt;')}${q.business ? ' · ' + String(q.business).replace(/</g, '&lt;') : ''}</cite></blockquote>`);
  if (tr_.guarantee) parts.push(`<p class="guar">${String(tr_.guarantee).replace(/</g, '&lt;')}</p>`);
  proof.innerHTML = parts.join(''); proof.hidden = !parts.length;
  $('#demoNote').hidden = !slotsAreDemo;
  const req = store.ctx.request, fl = req?.features?.map((id) => { const f = cfg.features.find((x) => x.id === id); return f && tr('features', id, 'label', f.label); }).filter(Boolean) || [];
  $('#fFeat').hidden = !fl.length; $('#fFeat').textContent = fl.length ? t('yourSiteList', { l: fl.join(' · ') }) : '';
  $('#passShot').src = siteScreen(DEPTS[k].color.getStyle(), t('yourSite')).image.toDataURL();
  const go = $('#go');
  go.querySelector('.t span').textContent = p.price == null ? t('meet') : t('goLock', { d: fmt(dep) });
  go.querySelector('small').textContent = p.price == null ? t('meetSub') : t('goLockSub');
  // l'upgrade si presenta come differenza, non come prezzo pieno
  const up = $('#upgrade'), prem = cfg.packages.premium;
  up.textContent = (k === 'start' || k === 'business') && p.price != null ? t('toPremiumDiff', { d: fmt(prem.price - p.price) }) : t('changeDept');
  ui.pass.hidden = false; requestAnimationFrame(() => { fitPass(); passSlab.visible = true; ui.pass.classList.add('on'); go.focus({ preventScroll: true }); });
}
$('#pass').addEventListener('pointermove', (e) => { if (reduce || e.pointerType !== 'mouse') return; const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`); });
function passOff() { ui.pass.classList.remove('on'); ui.pass.hidden = true; passSlab.visible = false; }
$('#change').addEventListener('click', () => { const k = store.ctx.dept; if (!store.go('WORKSTATION_SELECTION', { slot: null })) return; passOff(); resetSeat(); rig.fly(deptPose(k), { dur: 2.6, onDone: () => seatsReady(k) }); });
$('#upgrade').addEventListener('click', () => { const k = store.ctx.dept; openDept(k === 'start' || k === 'business' ? 'premium' : KEYS[(KEYS.indexOf(k) + 1) % 4]); });

// 7 - pagamento: Stripe lato server in produzione, anteprima dichiarata in demo
$('#go').addEventListener('click', () => {
  if (!store.go('PAYMENT')) return;
  const { dept: k } = store.ctx, p = cfg.packages[k], dep = deposit(p);
  if (live && p.price != null) { checkout(true); return; } // meno passaggi = più pagamenti: si va dritti alla pagina sicura di Stripe
  const payGo = $('#payGo');
  if (p.price == null) {
    $('#payT').textContent = t('customTitle');
    $('#payTxt').textContent = t('customTxt');
    $('#payAmt').textContent = t('onRequest');
    const mail = cfg.contactEmail;
    payGo.hidden = !mail; payGo.querySelector('span').textContent = t('writeUs');
    payGo.onclick = () => { location.href = `mailto:${mail}?subject=${encodeURIComponent('Progetto su misura')}`; };
    $('#payFine').textContent = mail ? '' : t('noContact');
  } else if (!live) {
    $('#payT').textContent = t('demoTitle');
    $('#payTxt').textContent = t('demoTxt');
    $('#payAmt').textContent = `CHF ${fmt(dep)}`;
    payGo.hidden = false; payGo.querySelector('span').textContent = t('demoBtn');
    payGo.onclick = () => { closePay(); launch({ demoPreview: true }); };
    $('#payFine').textContent = t('demoFine');
  } else {
    $('#payT').textContent = t('liveTitle');
    $('#payTxt').textContent = t('liveTxt2');
    $('#payAmt').textContent = `CHF ${fmt(dep)}`;
    payGo.hidden = false; payGo.querySelector('span').textContent = t('payBtn');
    payGo.onclick = checkout; $('#payFine').textContent = t('payFine');
  }
  ui.pay.hidden = false; payGo.focus();
});
function closePay() { ui.pay.hidden = true; }
$('#payBack').addEventListener('click', () => { closePay(); store.go('BOARDING_PASS'); $('#go').focus({ preventScroll: true }); }); // il focus torna da dove si era partiti
// finestra modale: il tasto Tab resta dentro la finestra finché è aperta
ui.pay.addEventListener('keydown', (e) => { if (e.key !== 'Tab') return; const f = [...ui.pay.querySelectorAll('button:not([hidden]):not([disabled])')]; if (!f.length) return; const a = f[0], z = f[f.length - 1];
  if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!ui.pay.hidden) $('#payBack').click(); else if (store.state === 'WORKSTATION_SELECTION') backToLobby(); }
  if (store.state === 'INTRO' && ['ArrowDown', ' ', 'Enter', 'PageDown'].includes(e.key) && document.activeElement === document.body) suck();
});
async function checkout(direct) {
  const btn = direct ? $('#go') : $('#payGo'), note = (m) => (direct ? say(m, 5000) : ($('#payFine').textContent = m));
  btn.disabled = true; note(t('checking'));
  try {
    const r = await fetch(`${cfg.api}/checkout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: store.ctx.dept, slotId: store.ctx.slot.id, features: store.ctx.request?.features || [], sector: store.ctx.request?.sector || '' }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || t('payUnavailable'));
    location.href = j.url; // pagina Stripe; il ritorno porta ?session_id=…
  } catch (err) { note(err.message); btn.disabled = false; if (direct) store.go('BOARDING_PASS'); }
}

// 8 - lancio e orbita
const ROCKET_VIEW = () => P(L(12, 3.5, 36), L(31, 7.5, 7), 44);
// prima dell'acquisto: il sito appena assemblato decolla e arriva in orbita, poi in orbita arriva la proposta
function previewFlight(name) {
  if (!store.go('PREVIEW_FLIGHT')) return;
  panelFace.material.map = siteScreen(PALETTE.azure, name || t('yourSite')); panelFace.material.needsUpdate = true;
  flyToPad({ preview: true });
}
// dall'orbita al laboratorio: si torna giù verso la Luna e si rientra dall'ingresso
const returnVia = () => [cam.position.clone().add(new THREE.Vector3(0, 60, 220)), new THREE.Vector3(10, 260, -1700), L(0, 120, 260), L(0, 14, R_LAB + 30), L(0, 3.4, R_LAB + 4), L(0, 3.0, 9)];
function backToLab() {
  fx = null; impact.visible = false; orbitRing.visible = false; hideFinal(); trail.visible = false; panel.visible = false; comet.visible = false; dust.visible = false;
  const R = rk.rocket; rk.group.add(R); R.position.set(0, 0.5, 0); R.quaternion.identity(); R.scale.setScalar(1); R.visible = true;
  rk.flameMat.uniforms.k.value = 0; rk.engineLight.intensity = 0; for (const sm of rk.smoke) sm.s.material.opacity = 0;
  lab.lab.visible = true; renderer.setClearColor(0x1b2a47); rig.breath = 1; say(null);
}
function hideFinal() { ui.final.classList.remove('on'); setTimeout(() => { if (!ui.final.classList.contains('on')) ui.final.hidden = true; }, 900); }
function launch(patch) {
  if (!store.go('LAUNCH', patch)) return;
  flyToPad({});
}
function flyToPad({ preview }) {
  passOff(); picks = []; dock(null); tagAt(null); $('#skip').hidden = true;
  const k = store.ctx.dept, mid = k ? (DEPTS[k].phi[0] + DEPTS[k].phi[1]) / 2 : 90;
  const via = cam.position.distanceTo(LAB) < R_LAB ? [polar(6, mid, 3.2).add(LAB), L(0, 3.2, 9), L(0, 3.4, R_LAB + 4), L(5, 4, R_LAB + 14)] : [];
  dust.visible = true;
  rig.fly(ROCKET_VIEW(), { dur: via.length ? 6 : 0.01, via, lookVia: via.length ? [L(0, 2.6, R_LAB), L(20, 5, R_LAB + 6)] : null, onDone: () => ignite(preview) });
}
let fx = null;
// inquadratura finale: tutta la Terra, vista dall'alto e di lato (la Luna resta fuori campo), un po' in basso per lasciare spazio alla scritta
const ORBIT_CAM = EARTH.c.clone().add(new THREE.Vector3(2834, 3052, 1962).multiplyScalar(1.22)), ORBIT_LOOK = EARTH.c.clone().add(new THREE.Vector3(0, 1850, 0));
const ORBIT_POSE = () => (innerWidth / innerHeight < 1 ? P(ORBIT_CAM, ORBIT_LOOK, 54) : P(EARTH.c.clone().add(ORBIT_CAM.clone().sub(EARTH.c).multiplyScalar(1.12)), EARTH.c.clone().add(new THREE.Vector3(0, 700, 0)).addScaledVector(ORB.e1, -1500), 54)); // sugli schermi larghi: Terra a destra, scritta a sinistra
// dove il razzo arriva in orbita e diventa il sito: a destra della scritta (sopra, in verticale)
function finale() {
  const end = ORBIT_POSE(), f = end.t.clone().sub(end.p).normalize(), right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, f);
  const portrait = innerWidth / innerHeight < 1;
  return { end, f, right, up, portrait, at: end.p.clone().addScaledVector(f, 80).addScaledVector(right, portrait ? 0 : 42).addScaledVector(up, portrait ? 31 : 4) };
}
// l'orbita: un cerchio intorno alla Terra, inclinato verso la camera; il razzo ci entra da sinistra e la percorre all'infinito
// piano dell'orbita: orizzontale sullo schermo, inclinato come un anello (il lato vicino passa davanti, sotto il globo)
const ORB = (() => { const v = EARTH.c.clone().sub(ORBIT_CAM).normalize(), e1 = new THREE.Vector3().crossVectors(v, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(e1, v).normalize();
  return { r: EARTH.r * 1.16, e1, e2: up.multiplyScalar(-0.42).addScaledVector(v, -0.91).normalize(), a0: rad(112), w: (Math.PI * 2) / 20 }; })();
const orbPoint = (a, v = new THREE.Vector3()) => v.copy(EARTH.c).addScaledVector(ORB.e1, ORB.r * Math.cos(a)).addScaledVector(ORB.e2, ORB.r * Math.sin(a));
const orbTangent = (a, v = new THREE.Vector3()) => v.copy(ORB.e1).multiplyScalar(Math.sin(a)).addScaledVector(ORB.e2, -Math.cos(a)).normalize(); // verso di marcia: angolo decrescente
const orbitRing = new THREE.Mesh(new THREE.TubeGeometry(new (class extends THREE.Curve { getPoint(t, v = new THREE.Vector3()) { return orbPoint(t * Math.PI * 2, v); } })(), 720, 9, 8, true),
  new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { head: { value: ORB.a0 }, trav: { value: 0 }, k: { value: 0 }, c1: { value: C.blue.clone().multiplyScalar(2.2) }, c2: { value: C.teal.clone().multiplyScalar(2.4) } },
    vertexShader: 'varying float vA;void main(){vA=uv.x*6.2831853;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float head;uniform float trav;uniform float k;uniform vec3 c1;uniform vec3 c2;varying float vA;void main(){float d=fract((vA-head)/6.2831853);if(d>trav)discard;float tail=pow(1.-d,2.5);gl_FragColor=vec4(mix(c1,c2,tail)*(.9+2.*pow(1.-d,40.)),k*(.3+.7*tail));}' }));
orbitRing.visible = false; scene.add(orbitRing);
function orbitEntry() {
  // arriva da sinistra lungo la tangente dell'orbita: entra davanti al globo già nel verso giusto (verso destra)
  const e = orbPoint(ORB.a0), d = orbTangent(ORB.a0);
  return [e.clone().addScaledVector(d, -1100), e.clone().addScaledVector(d, -600), e.clone().addScaledVector(d, -250), e];
}
function ignite(preview) {
  say(preview ? t('takeoffYour') : store.ctx.demoPreview ? t('takeoffDemo') : t('takeoff'), 2500); sound.engine(); rig.breath = 0; rig.move = null;
  const R = rk.rocket; scene.attach(R); // il razzo lascia la rampa: da qui vive nel mondo
  const start = R.position.clone(), F = finale();
  // la rotta: sale in verticale, si inclina verso la Terra e la raggiunge in orbita (la Terra resta sempre davanti, dietro al razzo)
  const route = new THREE.CatmullRomCurve3([start, start.clone().add(new THREE.Vector3(0, 40, 0)), start.clone().add(new THREE.Vector3(-4, 135, -55)), start.clone().add(new THREE.Vector3(-14, 290, -430)),
    ...orbitEntry()], false, 'centripetal');
  trail.geometry.dispose(); trail.geometry = new THREE.TubeGeometry(route, 900, 0.2, 8, false); trail.visible = true; trail.material.uniforms.r.value = 0; trail.material.uniforms.dim.value = 1;
  panel.position.copy(F.at); panel.lookAt(F.end.p); if (!F.portrait) panel.rotateY(-0.3); panel.userData.y0 = panel.position.y; panel.scale.setScalar(0.001);
  fx = { t0: performance.now() / 1000, camFrom: cam.position.clone(), lookFrom: rig.look.clone(), route, F, o0: cam.position.clone().sub(start), o1: F.end.p.clone().sub(F.at), T: reduce ? 8 : 16, preview };
}
const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3();
function tickLaunch(now) {
  if (!fx) return;
  const t = now - fx.t0, R = rk.rocket, ign = smooth(t / 1.4);
  rk.flameMat.uniforms.k.value = ign * (0.85 + Math.sin(now * 40) * 0.08) * (fx.arrived ? 0 : 1); rk.flameMat.uniforms.t.value = now;
  rk.engineLight.intensity = ign * 900 * (fx.arrived ? 0 : 1);
  for (const sm of rk.smoke) {
    const tt = Math.max(0, t - sm.d), r = Math.min(16, sm.v * tt * 3.2);
    sm.s.position.set(Math.cos(sm.a) * r, 0.9 + tt * 0.35, Math.sin(sm.a) * r);
    const sc = 1.2 + tt * 1.7; sm.s.scale.set(sc, sc, sc); sm.s.material.opacity = ign * Math.max(0, 0.55 - tt * 0.04);
  }
  // avanzamento: parte da fermo, accelera, rallenta all'arrivo in orbita
  const tau = clamp01((t - 1.7) / fx.T), u = tau * tau * (3 - 2 * tau);
  const pos = fx.route.getPointAt(u), tan = fx.route.getTangentAt(Math.min(u, 0.999));
  if (!fx.arrived) { R.position.copy(pos); R.quaternion.copy(_q.setFromUnitVectors(_y, tan)); }
  trail.material.uniforms.r.value = u;
  if (t > 2 && t < 3.2) R.position.x += Math.sin(now * 70) * 0.03; // vibrazione del motore
  // camera: dalla posizione a terra passa all'inseguimento; la distanza cresce con la velocità; all'arrivo si mette nell'inquadratura finale
  // la camera insegue il razzo restando dal lato da cui guarda l'inquadratura finale: il razzo si muove sempre nello stesso verso sullo schermo
  const away = _v.copy(fx.F.end.p).sub(pos).normalize();
  const D = 26 + 520 * smooth(u * 1.5), chase = pos.clone().addScaledVector(away, D).add(new THREE.Vector3(0, 4 + 10 * smooth(u * 3), 0));
  const fin = smooth((u - 0.66) / 0.2); // il passaggio all'inquadratura finale avviene quando il razzo vi è già nella stessa posizione
  chase.lerp(fx.F.end.p, fin);
  const k = smooth((t - 1.9) / 3.2);
  cam.position.copy(fx.camFrom).lerp(chase, k);
  // il razzo resta nella parte sinistra dello schermo, come quando entra in orbita: nessuno spostamento all'indietro nel passaggio all'inquadratura finale
  const lookR = pos.clone().add(new THREE.Vector3(0, 2 + 4 * smooth(u * 3), 0)).addScaledVector(fx.F.right, D * 0.3 * smooth((t - 2.5) / 2.5)).addScaledVector(fx.F.up, D * 0.18 * smooth((t - 2.5) / 2.5));
  rig.look.copy(fx.lookFrom).lerp(lookR, smooth((t - 0.6) / 2.2)).lerp(fx.F.end.t, fin);
  if (t > 2 && t < 3.5) cam.position.y += Math.sin(now * 55) * 0.04 * (3.5 - t); // la camera sente il motore
  if (fx.arrived) { const d = now - fx.arrived; cam.position.copy(fx.F.end.p).add(drift(d)); rig.look.copy(fx.F.end.t).addScaledVector(drift(d), 0.4); }
  cam.lookAt(rig.look);
  if (u > 0.55 && lab.lab.visible) lab.lab.visible = false;
  // il razzo arriva e diventa il sito in orbita
  if (u >= 1 && !fx.arrived) {
    fx.arrived = now; say(null);
    orbitRing.visible = true; sound.chime(660); sound.arrive();
    if (fx.preview) { showFinal(true); setTimeout(() => { if (store.state === 'PREVIEW_FLIGHT') { hideFinal(); conf.proposal(); } }, reduce ? 2500 : 6000); }
    else { store.go('ORBIT'); showFinal(false); }
  }
  // in orbita: il razzo gira intorno alla Terra e disegna l'orbita dietro di sé
  R.scale.setScalar(1 + 5 * smooth((u - 0.5) / 0.5));
  let headTan = tan;
  if (fx.arrived) {
    const d = now - fx.arrived, a = ORB.a0 - ORB.w * d;
    orbPoint(a, R.position); headTan = orbTangent(a); R.quaternion.copy(_q.setFromUnitVectors(_y, headTan));
    const U = orbitRing.material.uniforms; U.head.value = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); U.trav.value = Math.min(1, (ORB.w * d) / (Math.PI * 2)); U.k.value = smooth(d / 1.5);
    rk.flameMat.uniforms.k.value = 0.55 + Math.sin(now * 40) * 0.05; // motore al minimo: il razzo resta acceso in orbita
  }
  if (fx.arrived) trail.material.uniforms.dim.value = Math.max(0.15, 1 - (now - fx.arrived) * 0.4); // la rotta dalla Luna sfuma, resta l'orbita
  // il bagliore del motore: da lontano il razzo resta un punto di luce che sale e si spegne
  const dist = cam.position.distanceTo(R.position);
  comet.visible = t > 1.7 && dist > 70; // da vicino basta la fiamma
  if (comet.visible) { comet.position.copy(R.position).addScaledVector(headTan, -6); comet.scale.setScalar(Math.max(4, dist * 0.032)); comet.material.opacity = 0.9 * smooth((dist - 70) / 120); }
}
// dopo l'arrivo non si sta fermi: la camera continua a scivolare in orbita
const drift = (d) => (reduce ? new THREE.Vector3() : new THREE.Vector3(Math.sin(d * 0.05) * 16, Math.sin(d * 0.07) * 5, -Math.sin(d * 0.035) * 22));
function flash(now) { fx.flashT = now; sound.chime(660); }
function showFinal(preview) {
  renderer.setClearColor(0x000000);
  ui.final.querySelector('.orbit-title').innerHTML = `${t('orbitA')}<br>${t('orbitB')} <span class="hl">${t('orbitC')}</span>`;
  for (const el of ui.final.querySelectorAll('.orbit-brand, .orbit-claim')) el.textContent = el.textContent;
  ui.final.querySelector('.demo')?.remove(); $('#again').hidden = !!preview;
  // ogni lettera entra da sola, poi il blocco galleggia
  ui.final.querySelectorAll('.orbit-title, .orbit-brand, .orbit-claim').forEach((el) => {
    let i = 0; const wrap = (node) => { for (const n of [...node.childNodes]) { if (n.nodeType === 3) { const frag = document.createDocumentFragment(); for (const part of n.textContent.split(/(\s+)/)) { if (!part) continue; if (/^\s+$/.test(part)) { frag.append(part); continue; } const w = document.createElement('span'); w.className = 'w'; for (const ch of part) { const sp = document.createElement('span'); sp.className = 'ch'; sp.textContent = ch; sp.style.setProperty('--i', i++); w.append(sp); } frag.append(w); } n.replaceWith(frag); } else if (n.nodeName !== 'BR') wrap(n); } };
    wrap(el);
  });
  if (!preview && store.ctx.demoPreview) ui.final.querySelector('.orbit-claim').insertAdjacentHTML('afterend', `<p class="demo">${t('demoOrder')}</p>`);
  ui.final.hidden = false; requestAnimationFrame(() => ui.final.classList.add('on'));
}
$('#again').addEventListener('click', () => { location.href = location.pathname; });

// ================= ritorno da Stripe =================
async function returnFromStripe() {
  const q = new URLSearchParams(location.search), sid = q.get('session_id');
  if (!sid) return false;
  history.replaceState(null, '', location.pathname);
  V.visible = tunnel.visible = false; portalShow(false); lab.lab.visible = moon.visible = moon.userData.rocks.visible = true; setMoon(1);
  renderer.setClearColor(0x1b2a47); rig.set(ROCKET_VIEW()); say(t('verifying'));
  try {
    const r = await fetch(`${cfg.api}/order?session_id=${encodeURIComponent(sid)}`, { cache: 'no-store' }), j = await r.json();
    if (j.paid) { say(null); launch({ paid: true, dept: j.dept, slot: { id: j.slotId } }); return true; }
    say(t('notConfirmed'));
  } catch { say(t('cantVerify')); }
  return false;
}

// ================= ciclo =================
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h;
  if (rig.at) cam.fov = rig.at.fov;
  cam.updateProjectionMatrix(); composer.setPixelRatio(dpr); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); if (fxaa) fxaa.uniforms.px.value.set(1 / (w * dpr), 1 / (h * dpr));
  if (!ui.pass.hidden) fitPass();
}
addEventListener('resize', () => { dprTarget = dprFor(); dpr = Math.min(dpr, dprTarget); renderer.setPixelRatio(dpr); resize(); });

const tmpC = new THREE.Color(), lastCam = new THREE.Vector3();
const LAB_STATES = new Set(['FEATURE_SELECTION', 'DEPARTMENT_SELECTION', 'DEPARTMENT_INTERIOR', 'WORKSTATION_SELECTION', 'BOARDING_PASS']);
let firstFrame = false, fastCount = 0;
let last = performance.now() / 1000, frames = 0, fpsT = last, slowCount = 0;
function frame() {
  const now = performance.now() / 1000, rdt = Math.min(0.5, now - last), dt = Math.min(0.05, rdt); last = now;
  if (store.state === 'INTRO' || (store.state === 'INITIAL' && vortex.visible)) {
    // oltre la soglia non si torna indietro: il portale risucchia da solo; sotto la soglia l'attrazione si allenta piano
    if (portal.target >= 0.3) portal.target = Math.min(1, portal.target + rdt * (0.5 + portal.target));
    else portal.target = Math.max(0, portal.target - rdt * 0.025);
    portal.pull += (portal.target - portal.pull) * Math.min(1, rdt * 4);
    if (!rig.busy && rig.at) { const shake = reduce ? 0 : portal.pull * portal.pull * 0.05; cam.position.set(rig.at.p.x + Math.sin(now * 37) * shake, rig.at.p.y + Math.cos(now * 29) * shake, rig.at.p.z - 13 * portal.pull); }
    lens.uniforms.ca.value = portal.pull * (mobile ? 0.008 : 0.014); lens.uniforms.warp.value = reduce ? 0 : portal.pull * portal.pull * 0.35;
    sound.portal(portal.pull);
    if (portal.pull > 0.9 && store.state === 'INTRO') enter();
  }
  portalU.t.value = now; portalU.pull.value = Math.max(portal.pull, store.state === 'PORTAL' ? 1 : 0);
  aura.scale.setScalar(24 + 4 * Math.sin(now * 0.8) + 22 * portal.pull);
  rig.update(now);
  // schede dei reparti: salgono o scendono nel pavimento, quella puntata si illumina
  for (const k of KEYS) {
    const c = cards[k], hot = glow.card === k;
    const target = cardsShown ? 1 : 0; c.vis = (c.vis ?? 1) + (target - (c.vis ?? 1)) * Math.min(1, rdt * 3); if (Math.abs(target - c.vis) < 0.01) c.vis = target; // tempo reale: anche a pochi fotogrammi al secondo le schede spariscono del tutto
    c.tag.visible = c.vis > 0.02; c.tag.position.y = c.base.y - (1 - c.vis) * 3.2 + Math.sin(now * 0.9 + KEYS.indexOf(k)) * 0.025;
    c.tag.userData.face.material.opacity = c.vis * (glow.card && !hot ? 0.45 : 1);
    c.tag.userData.edge.material.opacity = 0.35 + (hot ? 0.5 : 0);
    c.tag.scale.setScalar(1 + (hot ? 0.05 : 0));
    c.tag.userData.glow.material.opacity = c.vis * (hot ? 0.95 : glow.card ? 0.2 : 0.5);
  }
  // luce dei reparti: quello scelto o puntato è più intenso
  for (const k of KEYS) {
    const on = glow.dept === k || glow.card === k || glowLab, l = lab.lights[k];
    l.intensity += ((on ? 130 : 62) - l.intensity) * Math.min(1, dt * 3);
    DEPTS[k].arc.material.color.copy(tmpC.copy(DEPTS[k].color).multiplyScalar(on ? 3.4 : 1.8));
  }
  // postazioni libere: alone che respira; quella puntata più evidente
  if (store.state === 'WORKSTATION_SELECTION') {
    for (const s of lab.seats[store.ctx.dept]) s.halo.material.opacity = s.slot.status === 'free' && !bookingOff ? (seatFocus === s ? 0.8 : 0.2 + 0.1 * Math.sin(now * 2.4)) : 0;
  } else for (const k of KEYS) for (const s of lab.seats[k]) if (s.halo.material.opacity) s.halo.material.opacity = 0;
  for (const w of lab.walkers) { const a = now * 0.18 + w.userData.ph; w.position.set(Math.cos(a) * 2.6, 0.31, Math.sin(a) * 2.6 - 1.8); w.rotation.y = -a; }
  space.earth.rotation.y += dt * 0.004; space.earth.userData.city.rotation.y = space.earth.rotation.y;
  if (store.state === 'FEATURE_SELECTION' && conf.mode() === 'room' && curRoom) {
    const v = rooms.stations[curRoom].g.localToWorld(new THREE.Vector3(0, 0.5, 0.5)).project(cam), el = $('#cfg'), hh = el.offsetHeight || 220;
    conf.anchor(((v.x + 1) / 2) * innerWidth, Math.min(((1 - v.y) / 2) * innerHeight + 6, innerHeight - hh - 12));
  }
  people.tick(dt, lab.lab.visible);
  if (lab.lab.visible) { screenClock.value = now; const h = lab.lab.userData.holo; if (h) { h.rotation.y = now * 0.25; h.position.y = 2.0 + Math.sin(now * 0.9) * 0.05; } const hm = lab.lab.userData.holoMap; if (hm) hm.rotation.z = -now * 0.08; } // schermi verticali vivi e ologramma che ruota
  rooms.tick(dt, now); if (tunnel.visible) tunnel.userData.uniforms.time.value = now; lens.uniforms.time.value = now; tickLaunch(now); space.stars.position.copy(cam.position); if (space.stars.userData.twinkle) space.stars.userData.twinkle.value = reduce ? 0 : now; dust.material.uniforms.cam.value.copy(cam.position); dust.material.uniforms.off.value += dt * (store.state === 'ORBIT' ? 6 : 0); // il cielo è infinitamente lontano; la polvere segue la camera
  // nei voli dentro il laboratorio l'obiettivo "sente" la velocità: lieve separazione dei colori ai bordi e vignettatura più chiusa
  if (LAB_STATES.has(store.state)) { const sp = rdt > 0 ? cam.position.distanceTo(lastCam) / rdt : 0, tgt = reduce || !rig.busy ? 0 : Math.min(mobile ? 0.006 : 0.011, sp * 0.0009);
    lens.uniforms.ca.value += (tgt - lens.uniforms.ca.value) * Math.min(1, rdt * 4); lens.uniforms.vig.value = 0.32 + lens.uniforms.ca.value * 9; }
  lastCam.copy(cam.position);
  if (ui.tag._w) placeTag();
  composer.render(dt);
  // qualità adattiva: se il dispositivo fatica, si riduce la risoluzione
  if (!firstFrame) { firstFrame = true; $('#loading').style.opacity = 0; setTimeout(() => ($('#loading').hidden = true), 800); }
  // qualità adattiva: se il computer fatica si abbassa la risoluzione, poi si spegne il bagliore
  frames++; if (now - fpsT > 1.2) { const fps = frames / (now - fpsT); frames = 0; fpsT = now;
    // se il dispositivo fatica: prima si spegne il bagliore, poi si abbassa la risoluzione ma mai sotto quella nativa (sotto i testi diventano illeggibili)
    const dprFloor = Math.min(dprTarget, Math.max(1, (devicePixelRatio || 1) * 0.6)); // sugli schermi retina mai sotto il 60%: prima scendeva a un terzo e tutto si sgranava
    if (fps < 30 && bloom.enabled && ++slowCount > 1) { bloom.enabled = false; slowCount = 0; }
    else if (fps < 30 && dpr > dprFloor) { dpr = Math.max(dprFloor, dpr * 0.85); renderer.setPixelRatio(dpr); resize(); fastCount = 0; }
    else if (fps > 56 && dpr < dprTarget - 0.01 && ++fastCount > 2) { dpr = Math.min(dprTarget, dpr * 1.12); renderer.setPixelRatio(dpr); resize(); fastCount = 0; } } // se c'è margine, la nitidezza risale
  requestAnimationFrame(frame);
}

await document.fonts?.ready;
renderer.compile(scene, cam);
const paidReturn = await returnFromStripe();
if (!live && new URLSearchParams(location.search).get('scena') === 'lancio') { V.visible = tunnel.visible = false; portalShow(false); setMoon(1); renderer.setClearColor(0x1b2a47); store.ctx.dept = 'business'; launch({ demoPreview: true }); }
if (!paidReturn && store.state === 'INITIAL') intro();
requestAnimationFrame(frame);
if (Q.tex === 'hd') setTimeout(() => upgradeTexturesHD(), 2500); // computer potenti: texture a risoluzione piena dopo l'avvio
setTimeout(() => { $('#loading').style.opacity = 0; setTimeout(() => ($('#loading').hidden = true), 800); }, 5000); // di riserva: normalmente sparisce al primo fotogramma
})().catch((e) => { if (!/WebGL non disponibile/.test(String(e && e.message))) window.__vitraliaError?.('Errore: ' + ((e && e.message) || e)); });
