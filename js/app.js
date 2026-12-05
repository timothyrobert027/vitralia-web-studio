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
import { buildV, buildTunnel } from './vgeometry.js';
import { LAB, EARTH, SUN_DIR, R_LAB, ROCKET_AT, DEPTS, canvasTex, siteScreen, makeEnvironment, makeMaterials, buildSpace, buildMoon, buildLab, buildCards, buildRocket, setTextureQuality, upgradeTexturesHD } from './world.js';
import { detectQuality } from './quality.js';
import { t, tr, lang, locale, LANGS } from './i18n.js';
import { CameraRig } from './camera.js';
import { Sound } from './audio.js';
import { seatPeople } from './people.js';
import { loadModels } from './models.js';
import { liquidMove, liquidPress } from './liquid.js';
import { buildPortal, buildBase } from './extras.js';
import { GlassPass, glassPanes } from './glasspass.js';
import { makeExplorer, makeGift } from './explore.js';
import { configurator } from './configurator.js';
import { buildRooms, ROOMS, ROOM_ORDER } from './rooms.js';

// Immagini decodificate in sottofondo (img.decode) prima di salire sulla scheda grafica: senza, il browser le decodifica
// nell'istante in cui servono e il disegno si ferma (le texture grandi della Terra e del laboratorio facevano scattare l'intro).
// Poi ogni immagine arrivata entra nella coda di preparazione (texArrived, più sotto) e sale sulla scheda un po' per volta.
let texArrived = (tex, cb) => { tex.needsUpdate = true; if (cb) cb(tex); };
THREE.TextureLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  const tex = new THREE.Texture(), il = new THREE.ImageLoader(this.manager);
  il.setCrossOrigin(this.crossOrigin); il.setPath(this.path);
  il.load(url, (img) => { const fin = () => { tex.image = img; texArrived(tex, onLoad); };
    if (img && img.decode) img.decode().then(fin, fin); else fin(); }, onProgress, onError);
  return tex;
};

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
// La versione leggera vale solo per la versione del sito in cui il problema è capitato: a ogni aggiornamento si riprova con la grafica piena.
const BUILD = (document.querySelector('script[src*="app.bundle"]')?.src.match(/[?&]v=([^&]+)/) || [])[1] || 'dev';
const lite = store_.get('vitralia-lite') === BUILD;
if (new URLSearchParams(location.search).has('lite')) { try { const u = new URL(location.href); u.searchParams.delete('lite'); history.replaceState(null, '', u); } catch (e) { /* resta l'indirizzo com'è */ } }
// livello di qualità: dipende dalla scheda grafica, dai processori e dalla memoria del dispositivo
const Q = detectQuality({ coarse: matchMedia('(pointer: coarse)').matches, forced: lite ? 'low' : new URLSearchParams(location.search).get('q') });
const mobile = Q.light; document.documentElement.classList.toggle('q-light', !!Q.light); // materiali e geometrie leggeri (telefoni e computer meno potenti)
setTextureQuality(Q.tex === 'hd' ? 'base' : Q.tex); // le texture HD arrivano dopo l'avvio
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
liquidPress();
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
for (const b of document.querySelectorAll('.langs [data-lang]')) {
  b.setAttribute('aria-pressed', b.dataset.lang === lang);
  if (b.dataset.lang === lang) b.addEventListener('click', () => b.parentElement.classList.toggle('open')); // in copertina il selettore è chiuso: un tocco lo apre
  b.addEventListener('click', () => { if (b.dataset.lang === lang) return; try { localStorage.setItem('vitralia-lang', b.dataset.lang); } catch (e) {} const u = new URL(location.href); u.searchParams.set('lang', b.dataset.lang);
    const host = b.parentElement, prev = host.querySelector('[aria-pressed="true"]'); if (prev) prev.setAttribute('aria-pressed', 'false');
    liquidMove(host, prev, b, () => { b.setAttribute('aria-pressed', 'true'); setTimeout(() => { location.href = u.toString(); }, 340); }); }); // la goccia arriva sulla nuova lingua, poi la pagina cambia
}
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
window.vitralia.renderer = renderer;
// risoluzione limitata a un numero di pixel sostenibile: su schermi grandi e retina il disegno a piena risoluzione bloccava la grafica
const pxBudget = () => Q.pxBudget;
const dprFor = () => Math.min(devicePixelRatio || 1, Q.dprMax, Math.max(1, Math.sqrt(pxBudget() / (innerWidth * innerHeight))));
let dpr = dprFor(), dprTarget = dpr;
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = Q.shadows > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
if (Q.light && Q.shadows) { renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; } // telefoni: ombre vere (danno profondità al laboratorio), ma ricalcolate solo qualche volta al secondo, non a ogni fotogramma
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); goLite('La grafica 3D si è interrotta.', 'contesto perso (memoria?) in ' + store.state); });
// se un effetto non si compila su questa scheda grafica, si riparte nella versione leggera (una sola volta)
function goLite(why, detail) {
  if (lite) { window.__vitraliaError?.(why); return; }
  store_.set('vitralia-lite', BUILD); store_.set('vitralia-lite-why', `${BUILD} · ${Q.tier} · ${detail || why}`.slice(0, 400)); window.__vitraliaError?.(why + ' Carico la versione leggera…');
  setTimeout(() => location.reload(), 1600);
}
renderer.debug.onShaderError = (gl, prog, vs, fs) => { let d = 'shader'; try { d = 'shader: ' + (gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(prog) || '').replace(/\s+/g, ' '); } catch (e) { /* senza dettagli */ } goLite('Questo computer non supporta alcuni effetti grafici.', d); };
// ?diag mostra perché, l'ultima volta, si è passati alla versione leggera (per l'assistenza)
if (new URLSearchParams(location.search).has('diag')) { const d = document.createElement('pre'); d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99;margin:0;padding:10px;font:12px/1.4 monospace;white-space:pre-wrap;color:#fff;background:rgba(0,0,0,.8);border-radius:10px'; d.textContent = `build ${BUILD} · qualità ${Q.tier} (${Q.why}) · leggera: ${lite ? 'sì' : 'no'}\nultimo problema: ${store_.get('vitralia-lite-why') || 'nessuno'}`; document.body.append(d); }

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.night);
scene.environment = makeEnvironment(renderer, Q.light, (e) => { const old = scene.environment; scene.environment = e; old?.dispose(); });
scene.fog = new THREE.FogExp2(PALETTE.night, 0.0009); // la superficie lunare sfuma nel buio verso l'orizzonte
const cam = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.08, 12000);
scene.add(cam);
const rig = new CameraRig(cam);
// in verticale si allarga il campo per tenere la stessa inquadratura orizzontale
const adj = (f) => { const a = innerWidth / innerHeight; if (a >= 1.2) return f; return Math.min(74, (2 * Math.atan((Math.tan(rad(f) / 2) * 1.45) / a) * 180) / Math.PI); };
const P = (p, t, fov) => ({ p: p.clone ? p.clone() : new THREE.Vector3(...p), t: t.clone ? t.clone() : new THREE.Vector3(...t), fov: adj(fov) });

let composer = null, bloom = null, lens = null, glassPass = null, updateGlass = null;
function makeComposer() {
  composer = new EffectComposer(renderer);
  if (Q.msaa && renderer.capabilities.isWebGL2) { composer.renderTarget1.samples = Q.msaa; composer.renderTarget2.samples = Q.msaa; } // bordi lisci anche con gli effetti
  composer.addPass(new RenderPass(scene, cam));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), mobile ? 0.45 : 0.6, 0.55, 0.86);
  composer.addPass(bloom); bloom.enabled = Q.bloom;
  composer.addPass(new OutputPass());
  // finitura da obiettivo cinematografico: grana fine, vignettatura morbida, lieve separazione dei colori ai bordi (più forte in velocità)
  lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / 1000, 1 / 1000) }, aa: { value: Q.msaa ? 0 : 1 }, time: { value: 0 }, ca: { value: 0 }, vig: { value: 0.32 }, flash: { value: 0 }, warp: { value: 0 }, grain: { value: mobile ? 0.025 : 0.035 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 px;uniform float aa;uniform float time;uniform float ca;uniform float vig;uniform float flash;uniform float warp;uniform float grain;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float lm(vec3 c){return dot(c,vec3(.299,.587,.114));}
      vec3 fxaa(vec2 uv){                                                    // bordi lisci dove non c'è l'antialiasing vero (telefoni): costa pochi campioni
        vec3 m=texture2D(tDiffuse,uv).rgb;float lM=lm(m);
        float lNW=lm(texture2D(tDiffuse,uv+vec2(-1.,-1.)*px).rgb),lNE=lm(texture2D(tDiffuse,uv+vec2(1.,-1.)*px).rgb),lSW=lm(texture2D(tDiffuse,uv+vec2(-1.,1.)*px).rgb),lSE=lm(texture2D(tDiffuse,uv+vec2(1.,1.)*px).rgb);
        float mn=min(lM,min(min(lNW,lNE),min(lSW,lSE))),mx=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
        if(mx-mn<.035)return m;
        vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),((lNW+lSW)-(lNE+lSE)));
        float red=max((lNW+lNE+lSW+lSE)*.03125,.0078125);float rcp=1./(min(abs(dir.x),abs(dir.y))+red);
        dir=clamp(dir*rcp,-8.,8.)*px;
        vec3 a=.5*(texture2D(tDiffuse,uv+dir*(1./3.-.5)).rgb+texture2D(tDiffuse,uv+dir*(2./3.-.5)).rgb);
        vec3 b=a*.5+.25*(texture2D(tDiffuse,uv-dir*.5).rgb+texture2D(tDiffuse,uv+dir*.5).rgb);
        float lB=lm(b);return (lB<mn||lB>mx)?a:b;}
      void main(){vec2 d=vUv-.5;float r=length(d);vec2 o=d*ca*r;
        vec3 c;if(aa>.5&&ca<.0006)c=fxaa(vUv);else c=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);
        if(warp>.002){                                                         // salto dimensionale nel tunnel: lo spazio si stira verso il centro
          vec3 acc=vec3(0.);float ws=0.;
          for(int i=0;i<7;i++){float f=float(i)/7.;float w=1.-f*.55;acc+=texture2D(tDiffuse,.5+d*(1.-warp*.26*f)).rgb*w;ws+=w;}
          c=mix(c,acc/ws,min(1.,warp*1.15));
          float ang=atan(d.y,d.x);float rays=pow(.5+.5*sin(ang*34.+sin(ang*7.+time*2.2)*3.),12.)*smoothstep(.1,.75,r); // raggi di luce che fuggono ai bordi
          c+=warp*rays*vec3(.4,.55,1.)*.07;
          float lum=dot(c,vec3(.3,.59,.11));
          c=mix(c,c*vec3(.86,.8,1.28)+lum*vec3(.1,.0,.22)*(.5+.5*sin(time*1.7+r*6.)),warp*.65);                  // i colori virano verso il viola: un altro spazio
        }
        c*=mix(1.,smoothstep(.95,.22,r),vig);
        c+=flash*vec3(.55,.85,1.)*(1.-smoothstep(0.,.75,r));                 // lampo quando si attraversa il vetro della V
        { float lu=dot(c,vec3(.299,.587,.114));                                // finitura cinematografica: contrasto morbido, ombre fredde e luci calde
          c=mix(c,c*c*(3.-2.*c),.3);
          c+=.04*mix(vec3(-.3,.08,.5),vec3(.5,.2,-.4),smoothstep(.12,.78,lu));
          c=mix(vec3(lu),c,1.05); }
        c+=(h(vUv*vec2(1731.,977.)+fract(time*7.3))-.5)*grain;
        gl_FragColor=vec4(c,1.);}` });
  composer.addPass(lens);
  // Liquid Glass vero: i pannelli dell'interfaccia sono lastre di vetro che piegano la scena dietro di loro
  const qs = new URLSearchParams(location.search); // telefoni: niente vetro calcolato nel motore 3D (troppo pesante a ogni fotogramma), resta il vetro del browser, uno per pannello
  if (Q.tier !== 'low' && !qs.has('noglass') && (!Q.light || qs.has('glass'))) { glassPass = new GlassPass({ max: mobile ? 18 : 22, light: mobile || Q.tier === 'medium' }); composer.addPass(glassPass); updateGlass = glassPanes(glassPass, () => panes3d()); }
}
makeComposer();

// ================= luci =================
scene.add(new THREE.HemisphereLight(0x8fa8ff, 0x1a1510, 0.2)); // ambiente basso: le ombre restano ombre, il rimbalzo dal suolo è caldo come la regolite
// luce della Terra: un chiarore azzurro dal lato del pianeta, senza ombre, che apre le zone in ombra (crateri, lato buio del laboratorio)
{ const es = new THREE.DirectionalLight(0x7fa6ff, 0.38); es.position.copy(EARTH.c); es.target.position.copy(LAB); scene.add(es, es.target); }
const sun = new THREE.DirectionalLight(0xfff2e0, 1.85); // sole senza atmosfera: luce dura e quasi bianca, contrasti netti come nelle foto lunari
sun.position.copy(LAB).addScaledVector(SUN_DIR, 120); sun.target.position.copy(LAB); scene.add(sun, sun.target);
if (Q.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(Q.shadows, Q.shadows); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 300 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; }

// ================= mondo =================
const mats = makeMaterials(mobile);
const space = buildSpace(scene, mobile);
const moon = buildMoon(scene, mats, mobile);
const lab = buildLab(scene, mats, { slots }, mobile);
const people = seatPeople(lab.seats); // persone 3D animate alle postazioni occupate
// Liquid Glass sui cartelli 3D delle sale: ogni lastra viene proiettata sullo schermo e passata al vetro vero
let glass3d = null, overlayOn = false; // raccolte al primo fotogramma, quando le sale esistono già
const _g = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], _gn = new THREE.Vector3(), _gp = new THREE.Vector3();
function panes3d() {
  if (!glass3d) { glass3d = []; lab.lab.traverse((o) => { if (o.userData.glass) glass3d.push(o); }); }
  const out = []; const here = lab.lab.visible && cam.position.distanceTo(LAB) <= R_LAB + 1 && !cardsShown; // con le schede dei reparti in scena le lavagne delle sale restano sullo sfondo, senza vetro sopra
  for (const o of glass3d) { if (!here) break;
    const G = o.userData.glass; let vis = true; for (let a = o.parent; a; a = a.parent) if (!a.visible) { vis = false; break; } if (!vis) continue;
    o.getWorldPosition(_gp); _gn.set(0, 0, 1).transformDirection(o.matrixWorld); if (_gn.dot(_gp.clone().sub(cam.position).normalize()) > -0.86) continue; // solo quasi di fronte
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, ok = true;
    for (let i = 0; i < 4; i++) { const v = _g[i].set((i % 2 ? 1 : -1) * G.w / 2, (i < 2 ? 1 : -1) * G.h / 2, 0).applyMatrix4(o.matrixWorld).project(cam); if (v.z > 1 || v.z < -1) { ok = false; break; }
      const X = (v.x + 1) / 2 * innerWidth, Y = (1 - v.y) / 2 * innerHeight; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    if (!ok) continue; const w = x1 - x0, h = y1 - y0; if (w < 46 || h < 22 || x1 < 0 || x0 > innerWidth || y1 < 0 || y0 > innerHeight) continue;
    const k = G.on && G.on.visible ? G.on.material.opacity : 0, on = k > 0.5, mixT = (a, b) => a.map((v, i) => v + (b[i] - v) * k);
    out.push({ o, kind: G.kind, area: w * h, x: x0 + w / 2, y: y0 + h / 2, hw: w / 2, hh: h / 2, radius: (G.r / G.h) * h, flat: true, frost: 0.0, glossy: on, depth: G.kind === 'slab' ? 0.55 : 0.8, shadow: 1,
      tint: G.kind === 'slab' ? [0.03, 0.05, 0.12, 0.88] : mixT([0.09, 0.14, 0.27, 0.975], [0.33, 0.9, 0.83, 0.96]), k }); // l'opacità lavora sulla luce: per un fondo pieno serve un valore vicino a uno // vetro fumé: scuro quanto basta perché le scritte si leggano sempre, ma si intuisce ancora ciò che c'è dietro
  }
  // prima i cartelli, poi le tessere (stanno sopra); i più grandi vincono se sono troppi
  out.sort((a, b) => (a.kind === b.kind ? b.area - a.area : a.kind === 'slab' ? -1 : 1));
  const slabs = out.filter((e) => e.kind === 'slab').slice(0, 1), tiles = out.filter((e) => e.kind === 'tile').slice(0, 4), chosen = slabs.concat(tiles);
  // chi è vetro vero in questo fotogramma lascia il suo fondo disegnato (un solo strato); gli altri lo riprendono
  const set = new Set(chosen.map((e) => e.o));
  for (const o of glass3d) { const is = set.has(o); if (o.userData.isPane === is) continue; o.userData.isPane = is; const G = o.userData.glass;
    if (G.kind === 'slab') { o.visible = !is; if (o.userData.edge) o.userData.edge.visible = !is; if (o.userData.back) o.userData.back.visible = is; }
    else { o.material.colorWrite = !is; G.on.material.colorWrite = !is; for (const l of o.userData.labels || []) l.visible = is; }
    if (G.kind === 'slab') { if (o.userData.back) o.userData.back.visible = false; o.userData.title.visible = !is; o.userData.titleTop.visible = is; } }
  // le etichette seguono l'accensione della tessera: bianca da spenta, scura da accesa
  for (const e of chosen) if (e.kind === 'tile' && e.o.userData.labels) { e.o.userData.labels[0].material.opacity = 1 - e.k; e.o.userData.labels[1].material.opacity = e.k; }
  overlayOn = chosen.length > 0;
  return chosen;
}
let modelsAsked = false;
store.on((st) => { if (st === 'LAB_EXTERIOR' || st === 'LAUNCH') { people.load(ready); if (!modelsAsked) { modelsAsked = true; loadModels({ rk, lounge: lab.lounge, canvasTex, base, R_LAB, mobile, lab, ready }); } } }); // si scaricano quando si arriva al laboratorio, non durante l'intro
if (!mobile) Object.assign(mats.cardGlass, { color: new THREE.Color(0xd8fff8), attenuationColor: new THREE.Color(0x3aa7b4), attenuationDistance: 1.4, thickness: 0.5, roughness: 0.22, emissive: new THREE.Color(0x0c3a44), emissiveIntensity: 0.6 });
else Object.assign(mats.cardGlass, { color: new THREE.Color(0x1a2c52), opacity: 0.7 });
const cards = buildCards(lab.lab, mats, cfg.packages);
const rk = buildRocket(lab.lab, mats, mobile);
const base = buildBase(lab.lab, mats, mobile, R_LAB, ROCKET_AT); // la base lunare attorno al laboratorio
const rooms = buildRooms({ lab: lab.lab, mats, features: cfg.features || [], seats: lab.seats, mobile });
store.on((st) => { const v = ROOMS_VISIBLE.has(st); for (const x of Object.values(rooms.stations)) x.g.visible = v; });

// La V: a 20 unità gli strati in profondità si sommano e ricompongono esattamente il logo.
const V_DEPTH = 20, ANCHOR_Y = -(1271 - 1150) / 154.4; // asse di convergenza degli strati (vgeometry.js)
const V = buildV({ glass: mats.heroGlass, depth: V_DEPTH, tunnel: 0, edgeR: 0.05 });
scene.add(V);
buildPortal(V, mobile); // la V è un portale: cuore di energia, anelli che ruotano, particelle risucchiate
// wordmark di vetro sotto la V
const word = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.25), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, map: canvasTex(2048, 305, (c, w, h) => {
  c.textAlign = 'center';
  const g = c.createLinearGradient(w * 0.18, 0, w * 0.82, 0); g.addColorStop(0, '#a9c6ff'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#a4f4e8');
  c.font = '400 150px Inter, -apple-system, system-ui, sans-serif'; c.letterSpacing = '62px';
  c.shadowColor = 'rgba(0,6,22,.95)'; c.shadowBlur = 46; c.fillStyle = 'rgba(0,6,22,.9)'; for (let i = 0; i < 3; i++) { c.fillText('VITRALIA', w / 2 + 31, 160); c.save(); c.font = '400 52px Inter, -apple-system, system-ui, sans-serif'; c.letterSpacing = '40px'; c.fillText('WEB STUDIO', w / 2 + 20, 265); c.restore(); }
  c.shadowColor = 'rgba(80,170,255,.55)'; c.shadowBlur = 30; c.fillStyle = g; c.fillText('VITRALIA', w / 2 + 31, 160);
  c.shadowBlur = 0; c.globalCompositeOperation = 'source-atop';
  const hl = c.createLinearGradient(0, 40, 0, 170); hl.addColorStop(0, 'rgba(255,255,255,.75)'); hl.addColorStop(0.45, 'rgba(255,255,255,0)'); c.fillStyle = hl; c.fillRect(0, 0, w, 175);
  c.globalCompositeOperation = 'source-over'; c.font = '400 52px Inter, -apple-system, system-ui, sans-serif'; c.letterSpacing = '40px'; c.fillStyle = 'rgba(225,236,255,.85)'; c.fillText('WEB STUDIO', w / 2 + 20, 265);
}) }));
word.position.set(0, -5.55, 0.4); scene.add(word); word.visible = false; // il nome ora sta in alto, nella pagina (leggibile su ogni schermo)

// Il percorso: dal fronte della V, lungo l'asse di convergenza, dentro il centro scuro, giù nel tunnel fino sopra il laboratorio.
const OVER = P(L(0, 8.6, 50), L(0, 6.4, 0), 42); // arrivo da film: camera bassa e vicina, il laboratorio riempie l'inquadratura e la Terra spunta dall'orizzonte
const route = [[0, ANCHOR_Y, V_DEPTH], [0, ANCHOR_Y, 0], [0, ANCHOR_Y, -66], [0, -4, -140], [0, -30, -250], [0, -115, -400], [0, -240, -555], [0, -326, -690], [0, -360, -790], [OVER.p.x, OVER.p.y, OVER.p.z]].map((a) => new THREE.Vector3(...a));
const journey = new THREE.CatmullRomCurve3(route, false, 'centripetal');
const lift = new THREE.Vector3(0, -ANCHOR_Y, 0); // il tunnel ha l'origine delle cornici sopra l'asse, come gli strati della V
const tunCurve = new THREE.CatmullRomCurve3(route.map((p) => p.clone().add(lift)), false, 'centripetal');
const uAt = (test) => { for (let i = 0; i <= 2000; i++) { const u = i / 2000; if (test(journey.getPointAt(u))) return u; } return 1; };
const uT0 = uAt((p) => p.z < -68), uT1 = uAt((p) => p.y < -318);
// il tunnel comincia subito dietro la faccia della V (prima partiva molto più in là: per un lungo tratto si attraversavano solo linee nel vuoto)
const uW0 = uAt((p) => p.z < -1.2);
const tunnel = buildTunnel(tunCurve, { count: Math.round((journey.getLength() * (uT1 - uW0)) / 9), from: uW0, to: uT1, edgeR: 0.07 });
scene.add(tunnel);
// orizzonte degli eventi: un disco nero con un anello di luce che ti precede nel tunnel e nasconde l'uscita fino all'ultimo;
// più in là un velo nero copre tutto ciò che resta. All'arrivo si apre con un lampo.
const horizon = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
  uniforms: { time: { value: 0 }, k: { value: 0 }, c1: { value: C.blue.clone().multiplyScalar(1.8) }, c2: { value: C.teal.clone().multiplyScalar(1.9) } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float time;uniform float k;uniform vec3 c1;uniform vec3 c2;varying vec2 vUv;
    void main(){vec2 q=vUv-.5;float r=length(q)*2.;float a=atan(q.y,q.x);
      float core=1.-smoothstep(.5,.55,r);
      float thin=exp(-pow((r-.585)/.02,2.));                                              // filo incandescente sul bordo
      float disk=exp(-pow((r-.67)/.11,2.))*(.55+.45*sin(a*3.-time*3.4+r*9.))*(.7+.3*sin(a*7.+time*5.)); // disco di luce che ruota
      vec3 col=mix(c1,c2,.5+.5*sin(a+time*.8))*disk*1.9+mix(vec3(1.),vec3(.8,.5,1.6),.35)*thin*1.5;
      float al=max(core,clamp(disk+thin,0.,1.))*(1.-smoothstep(.9,1.,r));
      gl_FragColor=vec4(col*(1.-core),al*k);}` }));
horizon.scale.setScalar(5.2); horizon.renderOrder = 5; horizon.visible = false; scene.add(horizon);
const veil = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x00030a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false }));
veil.scale.setScalar(13); veil.renderOrder = 4; veil.visible = false; scene.add(veil);
const JOURNEY_LEN = journey.getLength();

// Carta d'imbarco: lastra di vetro vero agganciata alla camera, dietro al testo HTML.
const passMat = mobile
  ? new THREE.MeshPhysicalMaterial({ color: 0x14223f, roughness: 0.25, transparent: true, opacity: 0.86, clearcoat: 1, envMapIntensity: 1.3, depthWrite: false })
  : new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.36, thickness: 1.6, ior: 1.5, attenuationColor: new THREE.Color(0x24406e), attenuationDistance: 0.9, clearcoat: 0.4, clearcoatRoughness: 0.1, envMapIntensity: 1.1, specularIntensity: 0.25 });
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
  map: canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(210,255,248,.95)'); g.addColorStop(0.35, 'rgba(63,224,204,.55)'); g.addColorStop(0.7, 'rgba(35,146,210,.18)'); g.addColorStop(1, 'rgba(35,146,210,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }) })); impact.visible = false; scene.add(impact); window.vitralia.impact = impact; // il lampo dove il razzo cade sull'Europa window.vitralia.comet = comet;
space.orbit.material.color = new THREE.Color(PALETTE.teal).multiplyScalar(2.2);
space.orbit.visible = false;

// ================= interfaccia =================
const ui = { say: $('#say'), tag: $('#tag'), dock: $('#dock'), pass: $('#pass'), pay: $('#pay'), final: $('#final') };
let sayT = 0;
function say(t, ms = 0) { clearTimeout(sayT); ui.say.classList.remove('on'); if (!t) return; setTimeout(() => { ui.say.textContent = t; ui.say.classList.add('on'); }, 250); if (ms) sayT = setTimeout(() => ui.say.classList.remove('on'), ms); }
function dock(items) {
  ui.dock.innerHTML = ''; if (!items) { ui.dock.classList.remove('on'); return; }
  for (const it of items) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'opt' + (it.cls ? ' ' + it.cls : ''); b.innerHTML = it.html;
    if (it.label) b.setAttribute('aria-label', it.label);
    if (it.disabled) b.setAttribute('aria-disabled', 'true');
    b.addEventListener('click', () => { if (!it.disabled) it.on(); else if (it.why) say(it.why, 3600); }); // anche una scelta non disponibile risponde, e dice perché
    if (it.hover) { for (const [ev, v] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) b.addEventListener(ev, () => it.hover(v)); }
    ui.dock.append(b);
  }
  ui.dock.classList.add('on');
}
const sound = new Sound();
window.vitralia.sound = sound; window.vitralia.lab = lab; window.vitralia.people = people; window.vitralia.openDept = (k) => openDept(k);
store.on((next) => sound.scene(next)); // musica lounge nel laboratorio, ambiente nel viaggio
$('#sound').addEventListener('click', (e) => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', on); e.currentTarget.textContent = on ? t('audioOn') : t('audio'); });

// ================= scelta con il puntatore =================
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let picks = [], hovered = null, explorer = null;
function pickAt(e) {
  if (!picks.length || rig.busy) return null;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
  const hit = ray.intersectObjects(picks.map((p) => p.obj), false)[0];
  return hit ? picks.find((p) => p.obj === hit.object) : null;
}
canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' || explorer?.active) return; const p = pickAt(e); if (p !== hovered) { hovered?.hover?.(false); hovered = p; p?.hover?.(true); } canvas.style.cursor = p && !p.disabled ? 'pointer' : ''; });
canvas.addEventListener('click', (e) => { if (explorer?.active) return; const p = pickAt(e); if (p && !p.disabled) p.on(); else if (p?.why) say(p.why, 3600); else if (store.state === 'INTRO') enter(); });

// ---------- guida gentile: nessuno resta bloccato ----------
// se per qualche secondo non succede niente, il prossimo passo si illumina e una nuvoletta dice dove toccare.
// Vale per tutto il percorso, dalla copertina al pagamento: basta seguire la luce.
{ const NUDGE = [ // dal più vicino alla fine al più vicino all'inizio: vince il primo visibile
    ['#payGo'], ['#pass.on #go'], ['#cfg .cfg-acts.book .btn'], ['[data-welcome]'],
    ['#cfg[data-mode="intro"] .chips', 'nudgeChip', () => !document.querySelector('#cfg .chip.on')], ['#cfg[data-mode="intro"] .cfg-acts [data-room="0"]'],
    ['#cfg[data-mode="room"] .room-foot .nav .btn:last-child'],
    ['#dock .hot'], ['#dock .opt:not(.busy):not(.back)'],
  ];
  const bubble = document.createElement('div'); bubble.id = 'nudge'; bubble.setAttribute('aria-hidden', 'true'); document.body.append(bubble);
  const shown = (el) => { if (!el || !el.getClientRects().length) return false; const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight || r.width < 8) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity < 0.5 || e.hidden) return false; } return true; };
  let idleAt = performance.now(), cur = null;
  const clear = () => { idleAt = performance.now(); if (cur) cur.classList.remove('nudge'); cur = null; bubble.classList.remove('on'); };
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, clear, { passive: true, capture: true });
  setInterval(() => {
    if (rig.busy || performance.now() - idleAt < (cur ? 0 : 7000)) return; // mai mentre la camera vola: si guarda il film
    let el = null, key = 'nudgeTap';
    for (const [sel, k, ok] of NUDGE) { const c = document.querySelector(sel); if (shown(c) && (!ok || ok())) { el = c; key = k || 'nudgeTap'; break; } }
    if (el !== cur) { if (cur) cur.classList.remove('nudge'); cur = el; if (el) el.classList.add('nudge'); }
    if (!el) { bubble.classList.remove('on'); return; }
    const r = el.getBoundingClientRect(); bubble.textContent = t(key);
    const above = r.top > 70; bubble.style.left = `${Math.min(innerWidth - 12, Math.max(12, r.left + r.width / 2))}px`; bubble.style.top = `${above ? r.top - 12 : r.bottom + 12}px`;
    bubble.classList.toggle('below', !above); bubble.classList.add('on');
  }, 500);
}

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
// prepara in anticipo materiali e texture del laboratorio: così, quando compare durante il tunnel, non c'è nessuno scatto
// Importante: la scena si disegna dentro il buffer degli effetti (bagliore, vetro), non direttamente sullo schermo,
// e three.js usa per quel buffer una variante diversa di ogni shader. Si preparano quindi proprio quelle varianti.
function warmCompile() {
  const rt = renderer.getRenderTarget(); renderer.setRenderTarget(composer.readBuffer);
  try { if (renderer.compileAsync) renderer.compileAsync(scene, cam).catch(() => {}); else renderer.compile(scene, cam); } finally { renderer.setRenderTarget(rt); }
}
// coda di preparazione: le texture salgono sulla scheda grafica una per fotogramma, invece che tutte insieme (un blocco visibile)
const warmQ = [], warmSeen = new Set(), TEXK = ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];
function queueTextures(root) { // solo ciò che si vede: le tessere accese e i pezzi nascosti salgono quando servono
  root.traverseVisible((o) => { for (const m of [].concat(o.material || [])) for (const k of TEXK) { const t = m && m[k]; if (t && t.image && !warmSeen.has(t) && (t.image.complete !== false) && (t.image.width || t.image.videoWidth)) { warmSeen.add(t); warmQ.push(t); } } });
}
texArrived = (tex, cb) => warmQ.unshift({ up: () => { tex.needsUpdate = true; try { renderer.initTexture(tex); } catch (e) { /* si caricherà al primo uso */ } if (cb) cb(tex); } });
function warmStep() { // al massimo ~4 ms per fotogramma, almeno un pezzo: sui dispositivi veloci la coda si svuota prima
  const t0 = performance.now();
  do { const x = warmQ.shift(); if (!x) return;
    if (typeof x === 'function') { try { x(); } catch (e) { console.error(e); } return; } // un modello che compare: basta per questo fotogramma
    if (x.up) { try { x.up(); } catch (e) { console.error(e); } continue; }
    try { renderer.initTexture(x); } catch (e) { /* solo un'ottimizzazione */ }
  } while (performance.now() - t0 < 4);
}
// modelli 3D appena scaricati: prima si preparano shader e texture, poi compaiono (così l'arrivo al laboratorio non scatta)
// telefoni: le immagini dentro i modelli 3D (scrivanie, sedie, piante) scendono a 1024 px: da vicino non si nota, in memoria pesano un quarto
function shrinkTextures(root) {
  root.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k of TEXK) { const t = m && m[k], im = t && t.image;
    if (!im || t.userData.shrunk || !(im.width > 1024 || im.height > 1024)) continue;
    try { const f = 1024 / Math.max(im.width, im.height), c = document.createElement('canvas'); c.width = Math.round(im.width * f); c.height = Math.round(im.height * f);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); t.image = c; t.userData.shrunk = true; t.needsUpdate = true; } catch (e) { /* resta com'è */ } } });
}
function ready(root, done, instanced = false) {
  try {
    const rt = renderer.getRenderTarget(); renderer.setRenderTarget(composer.readBuffer);
    try { const tmp = new THREE.Group();
      if (instanced) root.traverse((o) => { if (o.isMesh) { const im = new THREE.InstancedMesh(o.geometry, o.material, 1); im.castShadow = im.receiveShadow = true; tmp.add(im); } }); // le copie multiple usano una variante a parte
      const all = new THREE.Group(); all.children.push(root, tmp); // solo un contenitore per la preparazione: non sposta il modello
      if (renderer.compileAsync) renderer.compileAsync(all, cam, scene).catch(() => {}); else renderer.compile(all, cam, scene);
    } finally { renderer.setRenderTarget(rt); }
    if (Q.light) shrinkTextures(root); queueTextures(root);
  } catch (e) { /* solo un'ottimizzazione */ }
  warmQ.push(done);
}
// geometrie e disegni del laboratorio caricati sulla scheda grafica una volta sola, dietro la schermata di caricamento:
// così, quando il laboratorio compare a metà tunnel, il telefono non deve caricare centinaia di pezzi in quell'istante
function preupload() {
  let rt = null; const prev = renderer.getRenderTarget(), was = lab.lab.visible, culled = [];
  try { rt = new THREE.WebGLRenderTarget(4, 4, { type: composer.readBuffer.texture.type }); lab.lab.visible = true;
    lab.lab.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
  } catch (e) { /* solo un'ottimizzazione */ } finally { renderer.setRenderTarget(prev); for (const o of culled) o.frustumCulled = true; lab.lab.visible = was; if (rt) rt.dispose(); }
}
function prewarm() {
  const was = lab.lab.visible; lab.lab.visible = true;
  try { warmCompile(); queueTextures(scene); } catch (e) { /* solo un'ottimizzazione */ } // le immagini salgono una alla volta durante l'intro, non tutte a metà tunnel
  lab.lab.visible = was;
}
function intro() {
  store.go('INTRO'); prewarm(); setTimeout(() => { if (store.state === 'INTRO') prewarm(); }, 1800); // una seconda passata quando le immagini sono arrivate
  rig.set(P([0, ANCHOR_Y + 1.2, 46], [0, 0.6, 0], 44));
  rig.fly(P([0, ANCHOR_Y, V_DEPTH], [0, 0.55, 0], 46), { dur: 6.5, ease: (x) => 1 - Math.pow(1 - x, 3) });
  tunnel.userData.setAlpha(0); V.userData.morph.value = 0; // davanti alla V si vede solo il logo, il tunnel non esiste ancora
  lab.lab.visible = false; // la Luna c'è sempre: è la nebbia della distanza a farla emergere dal buio mentre ci si avvicina
  setTimeout(() => { if (store.state !== 'INTRO') return; const seen = store_.get('vitralia-seen') === '1'; // chi è già stato qui trova la scorciatoia in evidenza
    dock([{ html: t('enterV'), on: enter, cls: 'hot' }]); const d = $('#direct'); d.innerHTML = t('goDirect') + ' <span aria-hidden="true">›</span>'; d.classList.toggle('seen', seen); document.body.classList.add('intro-ui'); }, reduce ? 300 : 3600);
  introT0 = performance.now() / 1000;
}
// 2 - portale e tunnel
function enter() {
  if (store.state !== 'INTRO') return;
  dock(null); say(null); store.go('PORTAL'); sound.tunnel();
  rig.breath = 0;
  // (la risoluzione non cambia più all'ingresso del tunnel: ridimensionare tutti i buffer costava un blocco proprio al tocco e di nuovo all'arrivo)
  rig.path(journey, {
    dur: reduce ? 3.4 : 3.8, lookAhead: 0.035, endPose: OVER, blendFrom: 0.8,
    speed: (k) => window.__tu ?? (0.22 * k + 0.78 * (k * k * k * (k * (k * 6 - 15) + 10))), // parte subito in movimento, accelera nel tunnel, rallenta dolcemente all'arrivo
    onProgress: (u) => {
      const z = cam.position.z;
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
      lens.uniforms.flash.value = reduce ? 0 : 0.5 * Math.exp(-Math.pow((z - 0.3) / 2.2, 2)) + 0.85 * Math.exp(-Math.pow((u - uT1) / 0.03, 2)); // lampo entrando nella V e uscendo dal tunnel, sulla Luna
      const ta = u < uT1 + 0.08 ? smooth((19.5 - z) / 7) : 0; tunnel.userData.setAlpha(ta); // le pareti sono già piene quando si attraversa la V
      { // l'orizzonte ti precede di una sessantina di metri; arrivato alla bocca del tunnel resta lì e si dissolve
        const open = 1 - smooth((u - (uT1 - 0.075)) / 0.06), hk = ta * open; horizon.visible = veil.visible = hk > 0.004;
        if (horizon.visible) { const ua = Math.min(uT1 + 0.004, u + 62 / JOURNEY_LEN), ub = Math.min(uT1 + 0.012, u + 150 / JOURNEY_LEN);
          horizon.position.copy(journey.getPointAt(ua)); horizon.lookAt(cam.position); horizon.material.uniforms.k.value = hk; horizon.material.uniforms.time.value = performance.now() / 1000;
          veil.position.copy(journey.getPointAt(ub)); veil.lookAt(cam.position); veil.material.opacity = hk; } }
      const tk = Math.sin(Math.PI * clamp01((u - uT0 + 0.02) / (uT1 - uT0 + 0.04))), now = performance.now() / 1000;
      if (!reduce) {
        cam.fov += (portraitNow() ? 13 : 22) * tk; cam.updateProjectionMatrix();
        const roll = 0.045 * tk * Math.sin(now * 0.55); cam.up.set(Math.sin(roll), Math.cos(roll), 0);
      }
      lens.uniforms.ca.value = (mobile ? 0.01 : 0.02) * tk; lens.uniforms.warp.value = reduce ? 0 : tk;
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
  if (Q.light && dpr < dprTarget) { dpr = dprTarget; renderer.setPixelRatio(dpr); resize(); }
  renderer.setClearColor(0x1b2a47); cam.up.set(0, 1, 0); lens.uniforms.ca.value = 0; lens.uniforms.flash.value = 0; lens.uniforms.warp.value = 0;
  V.visible = tunnel.visible = false; horizon.visible = veil.visible = false; setMoon(1); rig.breath = 1;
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
function skip(quiet) {
  if (!['INTRO', 'PORTAL'].includes(store.state)) return;
  store.go('LAB_EXTERIOR');
  rig.move = null; dock(null);
  V.visible = tunnel.visible = false; horizon.visible = veil.visible = false; lab.lab.visible = moon.visible = moon.userData.rocks.visible = true; setMoon(1);
  cam.up.set(0, 1, 0); lens.uniforms.ca.value = 0; lens.uniforms.flash.value = 0; lens.uniforms.warp.value = 0; tunnel.userData.setAlpha(0);
  rig.set(OVER); rig.breath = 1; renderer.setClearColor(0x1b2a47); if (quiet !== true) say('The Website Lab');
  labReady();
}
$('#skip').addEventListener('click', skip);
// scorciatoia dalla copertina: niente tunnel né arrivo, si apre subito il configuratore dentro il laboratorio
function direct() {
  if (store.state !== 'INTRO') return;
  skip(true); picks = []; dock(null); say(null); glowLab = false; canvas.style.cursor = '';
  store.go('FEATURE_SELECTION');
  rig.set(P(L(0, 2.9, R_LAB + 5), L(0, 1.9, 2.0), 50));
  rig.fly(WELCOME(), { dur: 1.8, onDone: () => conf.open(true) });
  showCards(true);
}
store.on((st) => { if (st === 'LAB_EXTERIOR') store_.set('vitralia-seen', '1'); document.body.dataset.st = st; if (st !== 'INTRO') document.body.classList.remove('intro-ui'); });
document.body.dataset.st = store.state; $('#direct').addEventListener('click', direct);
{ const lead = $('#lead'); lead.textContent = t('lead'); const hero = $('#hero'), sm = hero.querySelector('small'); let i = 0; // il nome compare lettera per lettera
  const split = (el, txt) => { el.textContent = ''; for (const ch of txt) { const s = document.createElement('span'); s.className = 'ch'; s.style.setProperty('--i', i++); s.textContent = ch === ' ' ? '\u00a0' : ch; el.append(s); } };
  const a = document.createElement('span'); split(a, 'VITRALIA'); i += 3; split(sm, 'WEB STUDIO'); hero.textContent = ''; hero.append(a, sm); }
// la copertina vive: la scena segue appena il dito o il mouse, e deriva piano da sola
const par = { x: 0, y: 0, tx: 0, ty: 0, off: new THREE.Vector3() };
addEventListener('pointermove', (e) => { par.tx = (e.clientX / innerWidth - 0.5) * 2; par.ty = (e.clientY / innerHeight - 0.5) * 2; }, { passive: true });
// bagliore del Sole che spunta dietro il bordo della Terra, alle spalle della V: si accende all'apertura, come un'alba
const flare = (() => { const tex = canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'lighter';
    let g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h / 2); g.addColorStop(0, 'rgba(255,250,240,1)'); g.addColorStop(0.12, 'rgba(210,230,255,.75)'); g.addColorStop(0.4, 'rgba(90,150,255,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w / 2, h / 2); c.scale(1, 0.06); g = c.createRadialGradient(0, 0, 0, 0, 0, w / 2); g.addColorStop(0, 'rgba(200,225,255,.9)'); g.addColorStop(0.5, 'rgba(110,170,255,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-w / 2, -h * 8, w, h * 16); c.restore();
    c.globalCompositeOperation = 'source-over'; g = c.createLinearGradient(0, h * 0.5, 0, h * 0.64); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = g; c.fillRect(0, h * 0.5, w, h * 0.5); }); // sotto il bordo della Terra il bagliore si spegne: il Sole sta dietro
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
  m.scale.set(2600, 1300, 1); m.visible = false; m.renderOrder = -5; scene.add(m); return m; })();
let introT0 = 0; const _fd = new THREE.Vector3(), _fu = new THREE.Vector3();
// alone attorno al laboratorio visto da fuori: lo stacca dal buio, come il controluce di un set
const halo = (() => { const tex = canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(120,180,255,.55)'); g.addColorStop(0.35, 'rgba(80,150,255,.2)'); g.addColorStop(1, 'rgba(40,110,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); });
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
  m.position.copy(L(0, 7, 0)); m.scale.set(84, 44, 1); m.visible = false; m.renderOrder = -4; scene.add(m); return m; })();
{ const hero = $('#hero'), sync = (st) => hero.classList.toggle('on', st === 'INTRO'); store.on(sync); sync(store.state); }
// cosa vendiamo e da quanto, subito: una riga in apertura e i prezzi sempre a un tocco
{ const P = cfg.packages || {}, esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const least = Math.min(...Object.values(P).map((p) => p.price).filter((n) => n > 0));
  const pitch = $('#pitch'); pitch.textContent = t('pitchShort', { p: fmt(least) }); pitch.setAttribute('aria-label', pitch.textContent + ' — ' + t('prices')); pitch.addEventListener('click', () => $('#prices').click());
  store.on((st) => pitch.classList.toggle('on', st === 'INTRO')); pitch.classList.toggle('on', store.state === 'INTRO' || store.state === 'INITIAL');
  $('#priceList').innerHTML = Object.keys(P).map((k) => { const p = P[k], price = p.price == null ? t('onRequest') : `${p.from ? t('from') + ' ' : ''}CHF ${fmt(p.price)}`;
    return `<li><div><b>${esc(tr('packages', k, 'name', p.name))}</b><small>${esc(tr('packages', k, 'desc', p.desc))}</small></div><div class="r"><b>${esc(price)}</b>${p.deposit ? `<small>${esc(t('depositLine', { d: fmt(p.deposit) }))}</small>` : ''}</div></li>`; }).join('');
  $('#priceNote').textContent = cfg.buildDays ? t('onlineInSub', { n: cfg.buildDays }) : '';
  const ov = $('#priceOv'), shut = () => { ov.hidden = true; };
  $('#prices').addEventListener('click', () => { ov.hidden = false; $('#priceClose').focus(); });
  $('#priceClose').addEventListener('click', shut); $('#priceGo').addEventListener('click', shut);
  ov.addEventListener('click', (e) => { if (e.target === ov) shut(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ov.hidden) shut(); }); }
addEventListener('wheel', (e) => { if (e.deltaY > 8) { if (store.state === 'INTRO') enter(); else if (store.state === 'LAB_EXTERIOR') enterLab(e.timeStamp); } }, { passive: true });
let ty = 0; addEventListener('touchstart', (e) => { ty = e.touches[0].clientY; }, { passive: true });
addEventListener('touchmove', (e) => { if (ty - e.touches[0].clientY > 30) { if (store.state === 'INTRO') enter(); else if (store.state === 'LAB_EXTERIOR') enterLab(e.timeStamp); } }, { passive: true });

// 4 - i quattro reparti
const portraitNow = () => innerWidth / innerHeight < 1;
// in verticale i quattro reparti stanno in una sola fila, in alto; la camera arretra quanto serve perché entrino tutti
const PORTRAIT_ROW = { y: 3.45, half: 3.45, z: 2.4 };
const gridPose = () => { const a = innerWidth / innerHeight, fov = adj(50), tv = Math.tan(rad(fov) / 2), G = PORTRAIT_ROW;
  const d = G.half / (tv * a), ey = 1.9, ang = Math.atan((G.y - ey) / d) - Math.atan(0.5 * tv); // le schede a metà della parte alta dello schermo
  return P(L(0, ey, G.z + d), L(0, ey + Math.tan(ang) * d, G.z), 50); };
const LOBBY = () => (portraitNow() ? gridPose() : P(L(0, 2.25, 8.4), L(0, 1.7, 2.0), 50));
// benvenuto: le schede dei reparti in alto, la spiegazione sotto
const WELCOME = () => (portraitNow() ? gridPose() : P(L(0, 1.45, 8.9), L(0, 0.55, 2.0), 50));
function layoutCards() {
  const pt = portraitNow();
  KEYS.forEach((k, i) => { const c = cards[k], col = i % 2, row = i >> 1;
    c.tag.userData.setCompact(pt);
    if (pt) { c.tag.position.x = (i - 1.5) * 1.68; c.tag.position.z = PORTRAIT_ROW.z - Math.abs(i - 1.5) * 0.2; c.base.y = PORTRAIT_ROW.y; c.tag.rotation.y = -(i - 1.5) * 0.07; c.s = 1; }
    else { c.tag.position.x = c.row.x; c.tag.position.z = c.row.z; c.base.y = 1.75; c.tag.rotation.y = c.row.ry; c.s = 1; } });
}
layoutCards(); addEventListener('resize', layoutCards);
document.fonts?.load('600 40px Sora').then(() => { for (const k of KEYS) cards[k].tag.userData.redraw(); }).catch(() => {}); // le schede si ridisegnano col carattere vero appena arriva
function toLobby() {
  store.go('FEATURE_SELECTION');
  rig.fly(WELCOME(), { dur: 5.2, via: [L(0, 9, 36), L(0, 3.2, R_LAB + 3.5), L(0, 2.4, R_LAB - 2.5)], lookVia: [L(0, 2.8, R_LAB), L(0, 2, 6)], onDone: () => conf.open(true) });
  showCards(true); // i reparti salgono dal pavimento mentre si entra
}
// 4a - il configuratore: cosa serve al tuo business
// la camera davanti alla postazione della sala: la lastra in alto, sotto il pannello delle scelte
const roomPose = (k) => { const mid = rooms.midOf(k), pt = portraitNow(); return P(polar(pt ? 1.6 : 1.4, mid, pt ? 2.4 : 2.3).add(LAB), polar(6.9, mid, pt ? 1.0 : 1.55).add(LAB), 52); };
let pickFn = null, curRoom = null;
const conf = configurator({
  cfg, slots, slotsAreDemo, fmt, reduce, rooms: ROOMS, order: ROOM_ORDER,
  onRecommend: (k) => { glow.card = k; },
  // benvenuto: le schede dei reparti restano in scena e si possono toccare per leggere a chi servono; poi scendono e si parte
  onWelcome: (v) => {
    if (v) { showCards(true); if (store.state === 'FEATURE_SELECTION' && !rig.busy) rig.fly(WELCOME(), { dur: 1.2 }); picks = KEYS.map((k) => ({ obj: cards[k].hit, on: () => hoverCard(k, glow.card !== k), hover: (h) => hoverCard(k, h) })); }
    else if (store.state === 'FEATURE_SELECTION' && cardsShown && !curRoom) { showCards(false); picks = []; hoverCard('start', false); }
  },
  onToggle: (id, on, silent) => { rooms.set(id, on, silent); if (on && !silent) sound.chime(1175); },
  picker: (fn) => { pickFn = fn; },
  onRoom: (k) => {
    curRoom = k;
    const fromOrbit = store.state === 'PREVIEW_FLIGHT'; if (fromOrbit) { backToLab(); store.go('FEATURE_SELECTION'); }
    rooms.hideAssembly(); glow.dept = k; showCards(false); sound.whoosh();
    picks = rooms.picks().filter((p) => rooms.tiles[p.id].k === k).map((p) => ({ obj: p.obj, on: () => pickFn?.(p.id) }));
    for (const t of Object.values(rooms.tiles)) { const tx = t.k === k && t.on.material.map; if (tx && !warmSeen.has(tx)) { warmSeen.add(tx); warmQ.push(tx); } } // le tessere accese di questa sala salgono subito sulla scheda: il primo tocco non scatta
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
  if (on) tagAt(cards[k].tag.localToWorld(new THREE.Vector3(0, -1.22, 0)), '', tr('packages', k, 'who', cfg.packages[k].desc)); else tagAt(null);
}
function showCards(v) { cardsShown = v ? 1 : 0; }
function backToLobby() {
  if (!store.go('DEPARTMENT_SELECTION')) return;
  passOff(); picks = []; dock(null); say(null); tagAt(null); resetSeat();
  showCards(true);
  rig.fly(LOBBY(), { dur: 3, via: [L(0, 3.6, 3)], onDone: lobbyReady });
}

// 5 - dentro il reparto, le postazioni
const deptPose = (k) => { const d = DEPTS[k], mid = (d.phi[0] + d.phi[1]) / 2; return P(polar(2.2, mid, 4.3).add(LAB), polar(12.6, mid, 0.5).add(LAB), 54); };
function openDept(k, path) {
  const from = store.state;
  if (!store.go('DEPARTMENT_INTERIOR', { dept: k, slot: null })) return;
  picks = []; dock(null); say(null); tagAt(null); passOff(); resetSeat(); sound.whoosh();
  glow.dept = k; showCards(false);
  const to = deptPose(k), mid = (DEPTS[k].phi[0] + DEPTS[k].phi[1]) / 2;
  const via = from === 'DEPARTMENT_SELECTION' || from === 'FEATURE_SELECTION' ? [L(0, 3.4, 5.2), polar(2.2, mid, 3.6).add(LAB)] : [polar(4.5, mid + 25, 3.3).add(LAB), L(0, 3.8, 0)];
  rig.fly(to, path ? { dur: path.dur, via: [...path.via, L(0, 3.4, 5.2), polar(2.2, mid, 3.6).add(LAB)], onDone: () => seatsReady(k) } : { dur: 3.6, via, onDone: () => seatsReady(k) });
}
let seatFocus = null;
function seatsReady(k) {
  if (store.state !== 'WORKSTATION_SELECTION') store.go('WORKSTATION_SELECTION');
  say(bookingOff ? t('bookingOff') : t('chooseSeat'));
  const list = lab.seats[k];
  const info = (s) => (s.slot.status === 'free' ? t('freeStart', { d: date(s.slot.start) }) : t('occupied'));
  const items = list.map((s) => ({
    html: `<span class="dot"></span>${s.slot.id} <small>${s.slot.status === 'free' ? t('seatFreeS') : t('seatBusyS')}</small>`, cls: s.slot.status === 'free' && !bookingOff ? '' : 'busy', disabled: s.slot.status !== 'free' || bookingOff, why: bookingOff ? t('bookingOff') : t('seatTaken'),
    label: `${t('seat')} ${s.slot.id}: ${info(s)}`, on: () => chooseSeat(s), hover: (v) => hoverSeat(s, v, info(s)),
  }));
  items.push({ html: t('departments'), cls: 'back', on: backToLobby });
  dock(items);
  picks = list.map((s) => ({ obj: s.hit, disabled: s.slot.status !== 'free' || bookingOff, why: bookingOff ? t('bookingOff') : t('seatTaken'), on: () => chooseSeat(s), hover: (v) => hoverSeat(s, v, info(s)) }));
}
function hoverSeat(s, on, info) { seatFocus = on ? s : null; s.badge.scale.setScalar(on ? 1.25 : 1); if (on) tagAt(s.g.localToWorld(new THREE.Vector3(0, 2.35, 0)), '', info); else tagAt(null); }
let seatScreenOld = null, seatActive = null;
function resetSeat() { if (seatActive && seatScreenOld) { seatActive.scr.material.map = seatScreenOld; } seatActive = seatScreenOld = null; }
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
  say(null);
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
$('#payBack').addEventListener('click', () => { closePay(); store.go('BOARDING_PASS'); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!ui.pay.hidden) $('#payBack').click(); else if (store.state === 'WORKSTATION_SELECTION') backToLobby(); }
  if (store.state === 'INTRO' && ['ArrowDown', ' ', 'Enter', 'PageDown'].includes(e.key) && document.activeElement === document.body) enter();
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
  rk.flameMat.uniforms.k.value = 0; rk.engineLight.intensity = 0; for (const sm of rk.smoke) sm.s.material.opacity = 0; rk.blast.visible = rk.sparks.visible = false; rk.bellGlow.color.setRGB(0, 0, 0); rk.flame.scale.setScalar(1);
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
const ORBIT_CAM = EARTH.c.clone().add(new THREE.Vector3(2834, 3052, 1962).multiplyScalar(1.22)), ORBIT_LOOK = EARTH.c.clone().add(new THREE.Vector3(0, 1000, 0)); // in verticale la Terra sta poco sotto il centro, le scritte sopra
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
  // l'interno delle campane si arroventa; nel vuoto il pennacchio si allarga e si allunga con la quota
  rk.bellGlow.color.setRGB(1.0, 0.72, 0.42).multiplyScalar(ign * 2.2 * (fx.arrived ? 0.5 : 1));
  const alt = smooth((t - 2.2) / 5); rk.flame.scale.set(1 + alt * 0.9, 0.55 + 0.45 * smooth(t / 2.2) + alt * 0.5, 1 + alt * 0.9);
  for (const sm of rk.smoke) {
    const tt = Math.max(0, t - sm.d), r = Math.min(26, 0.6 + sm.v * tt * 4.4 / (1 + tt * 0.12));
    sm.s.position.set(Math.cos(sm.a) * r, 0.9 + tt * 0.3 * sm.big + r * 0.03, Math.sin(sm.a) * r);
    const sc = (1.4 + tt * 2.3) * sm.big; sm.s.scale.set(sc, sc, sc); sm.s.material.opacity = ign * Math.max(0, 0.36 - tt * 0.03) * (t > sm.d ? 1 : 0);
    // vicino al motore il fumo è illuminato a caldo, poi torna grigio lunare
    const warm = Math.max(0, 1 - r / 9) * Math.max(0, 1 - (t - 1.7) / 3); sm.s.material.color.setRGB(0.85 + 0.15 * warm, 0.87 + 0.02 * warm, 0.9 - 0.25 * warm);
  }
  // onda d'urto sul piazzale all'accensione
  { const bt = t - 0.25, B = rk.blast; B.visible = bt > 0 && bt < 2.6 && !reduce; if (B.visible) { B.scale.setScalar(1 + bt * 13); B.material.uniforms.k.value = Math.pow(Math.max(0, 1 - bt / 2.6), 1.6) * 0.5; } }
  // scintille
  { const S = rk.sparks, P = S.geometry.attributes.position.array; S.visible = t > 0.2 && t < 5.5 && !reduce;
    if (S.visible) { for (let i = 0; i < rk.spSeed.length; i++) { const q = rk.spSeed[i], tt = Math.max(0, t - 0.2 - q.d), r = q.v * tt / (1 + tt * 0.25); P[i * 3] = Math.cos(q.a) * r; P[i * 3 + 1] = Math.max(0.56, 0.6 + q.up * tt - 0.81 * tt * tt); P[i * 3 + 2] = Math.sin(q.a) * r; }
      S.geometry.attributes.position.needsUpdate = true; S.material.opacity = ign * Math.max(0, 1 - (t - 2.5) / 3); } }
  // avanzamento: parte da fermo, accelera, rallenta all'arrivo in orbita
  const tau = clamp01((t - 1.7) / fx.T), u = tau * tau * (3 - 2 * tau);
  const pos = fx.route.getPointAt(u), tan = fx.route.getTangentAt(Math.min(u, 0.999));
  if (!fx.arrived) { R.position.copy(pos); R.quaternion.copy(_q.setFromUnitVectors(_y, tan)); }
  trail.material.uniforms.r.value = u;
  if (t > 0.5 && t < 3.2) R.position.x += Math.sin(now * 70) * 0.03 * smooth((t - 0.5) / 1.2); // vibrazione del motore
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
  if (t > 0.4 && t < 4.5 && !reduce) { const sh = smooth((t - 0.4) / 1.2) * smooth((4.5 - t) / 1.6) * 0.085; cam.position.y += Math.sin(now * 55) * sh; cam.position.x += Math.sin(now * 43 + 1.3) * sh * 0.7; } // la camera sente il motore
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
  V.visible = tunnel.visible = false; lab.lab.visible = moon.visible = moon.userData.rocks.visible = true; setMoon(1);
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
  cam.updateProjectionMatrix(); composer.setPixelRatio(dpr); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); if (lens) lens.uniforms.px.value.set(1 / (w * dpr), 1 / (h * dpr));
  if (!ui.pass.hidden) fitPass();
}
addEventListener('resize', () => { dprTarget = dprFor(); dpr = Math.min(dpr, dprTarget); renderer.setPixelRatio(dpr); resize(); });

// ---- esplorazione libera del laboratorio (e un primo regalo nascosto, di prova) ----
const gifts = [Object.assign(makeGift(lab.lab, -16.3, 0.62, 7.3), { code: 'VITRALIA-EXPLORA' })]; // dietro la pianta, vicino alla vetrata
explorer = makeExplorer({ cam, canvas, floorY: LAB.y + 0.31, center: LAB, radius: R_LAB, gifts, onGift: (g) => { $('#giftCode').textContent = g.code; $('#giftOv').hidden = false; sound.chime?.(880); } });
{ const btn = $('#explore'), hint = $('#xhint'), CAN = new Set(['FEATURE_SELECTION', 'DEPARTMENT_INTERIOR', 'WORKSTATION_SELECTION']); let saved = null, hintT = 0;
  const label = () => { btn.textContent = explorer.active ? t('backTour') : t('explore'); };
  const sync = () => { btn.hidden = !(explorer.active || CAN.has(store.state)); label(); };
  store.on(() => { if (explorer.active) leave(true); sync(); });
  function leave(silent) { explorer.exit(); document.body.classList.remove('exploring'); hint.classList.remove('on'); cam.fov = saved.fov; cam.updateProjectionMatrix();
    if (!silent) rig.fly(P(saved.p, saved.t, saved.fov0), { dur: 1.5 }); sync(); }
  btn.addEventListener('click', () => { if (explorer.active) { leave(false); return; } if (rig.busy) return;
    saved = { p: cam.position.clone(), t: rig.look.clone(), fov: cam.fov, fov0: rig.at?.fov ?? cam.fov }; rig.move = null; explorer.enter(); document.body.classList.add('exploring');
    hint.textContent = t('exploreHint'); hint.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => hint.classList.remove('on'), 6500); sync(); });
  $('#giftClose').addEventListener('click', () => { $('#giftOv').hidden = true; }); $('#giftOv').addEventListener('click', (e) => { if (e.target.id === 'giftOv') $('#giftOv').hidden = true; });
  sync(); }
const tmpC = new THREE.Color();
let firstFrame = false, fastCount = 0, shadowT = -9;
let last = performance.now() / 1000, frames = 0, fpsT = last, slowCount = 0, frameT0 = last; const frameDts = [];
function frame() {
  const now = performance.now() / 1000, dt = Math.min(0.05, now - last); last = now;
  if (lab.lab.userData.airlock) lab.lab.userData.airlock.open = !['INTRO', 'PORTAL', 'LAB_EXTERIOR'].includes(store.state); // le porte si aprono quando si entra
  cam.position.sub(par.off);
  if (explorer.active) explorer.update(dt); else rig.update(now);
  { const on = store.state === 'INTRO', k = on ? Math.min(1, Math.max(0, (now - introT0) / 3.4)) : 1, e = k * k * (3 - 2 * k); // apertura: dal buio alla luce piena
    renderer.toneMappingExposure = 1.06 * (reduce ? 1 : 0.1 + 0.9 * e);
    const ext = store.state === 'LAB_EXTERIOR' && !rig.move, xk = ext ? Math.min(1, Math.max(0, (performance.now() - labReadyAt) / 3000)) : 0;
    const fk = on ? Math.min(1, Math.max(0, (now - introT0 - 0.9) / 2.8)) : 0; flare.material.opacity += ((on ? fk * (0.8 + 0.08 * Math.sin(now * 0.7)) : ext ? 0.55 : 0) - flare.material.opacity) * Math.min(1, dt * 3); flare.visible = flare.material.opacity > 0.004;
    if (flare.visible) { _fd.copy(EARTH.c).sub(cam.position).normalize(); _fu.set(0, 1, 0).addScaledVector(_fd, -_fd.y).normalize(); flare.position.copy(EARTH.c).addScaledVector(_fu, EARTH.r * 0.992); } // il punto più alto del bordo della Terra, da dove si guarda
    halo.material.opacity += ((store.state === 'LAB_EXTERIOR' ? 0.42 : 0) - halo.material.opacity) * Math.min(1, dt * 1.5); halo.visible = halo.material.opacity > 0.004;
    par.x += (par.tx - par.x) * Math.min(1, dt * 2.2); par.y += (par.ty - par.y) * Math.min(1, dt * 2.2);
    if (on && !reduce && !explorer.active) { par.off.set(par.x * 0.9 + Math.sin(now * 0.21) * 0.35, -par.y * 0.5 + Math.cos(now * 0.17) * 0.2, 0).multiplyScalar(e); cam.position.add(par.off); cam.lookAt(rig.look); }
    else if (ext && !reduce && !explorer.active) { par.off.set(par.x * 2.2 + Math.sin(now * 0.13) * 3.2, -par.y * 0.8 + Math.sin(now * 0.09) * 0.5, -(0.5 - 0.5 * Math.cos(now * 0.1)) * 3.5).multiplyScalar(xk * xk * (3 - 2 * xk)); cam.position.add(par.off); cam.lookAt(rig.look); } // all'esterno la camera non sta mai ferma: scivola piano di lato e si avvicina
    else par.off.set(0, 0, 0); }
  // schede dei reparti: salgono o scendono nel pavimento, quella puntata si illumina
  for (const k of KEYS) {
    const c = cards[k], hot = glow.card === k;
    const target = cardsShown ? 1 : 0; c.vis = (c.vis ?? 1) + (target - (c.vis ?? 1)) * Math.min(1, dt * 3);
    c.tag.visible = c.vis > 0.02; c.tag.position.y = c.base.y - (1 - c.vis) * 2.2 + Math.sin(now * 0.9 + KEYS.indexOf(k)) * 0.025;
    c.tag.userData.face.material.opacity = c.vis * (glow.card && !hot ? 0.45 : 1);
    c.tag.userData.edge.material.opacity = 0.35 + (hot ? 0.5 : 0);
    c.tag.scale.setScalar((c.s || 1) * (1 + (hot ? 0.05 : 0)));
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
    for (const s of lab.seats[store.ctx.dept]) s.halo.material.opacity = s.slot.status === 'free' && !bookingOff ? (seatFocus === s ? 0.42 : 0.1 + 0.06 * Math.sin(now * 2.4)) : 0;
  } else for (const k of KEYS) for (const s of lab.seats[k]) if (s.halo.material.opacity) s.halo.material.opacity = 0;
  for (const w of lab.walkers) { const a = now * 0.18 + w.userData.ph; w.position.set(Math.cos(a) * 2.6, 0.31, Math.sin(a) * 2.6 - 1.8); w.rotation.y = -a; }
  space.earth.rotation.y += dt * 0.004; space.earth.userData.city.rotation.y = space.earth.rotation.y;
  if (store.state === 'FEATURE_SELECTION' && conf.mode() === 'room' && curRoom) {
    const v = rooms.stations[curRoom].g.localToWorld(new THREE.Vector3(0, 0.5, 0.5)).project(cam), el = $('#cfg'), hh = el.offsetHeight || 220;
    conf.anchor(((v.x + 1) / 2) * innerWidth, Math.min(((1 - v.y) / 2) * innerHeight + 6, innerHeight - hh - 12));
  }
  warmStep();
  people.tick(dt, lab.lab.visible);
  if (!renderer.shadowMap.autoUpdate && lab.lab.visible && now - shadowT > 0.3) { renderer.shadowMap.needsUpdate = true; shadowT = now; }
  rooms.tick(dt, now); if (tunnel.visible) tunnel.userData.uniforms.time.value = now; lens.uniforms.time.value = now; tickLaunch(now); space.stars.position.copy(cam.position); // il cielo è infinitamente lontano dust.material.uniforms.cam.value.copy(cam.position); dust.material.uniforms.off.value += dt * (store.state === 'ORBIT' ? 6 : 0);
  if (ui.tag._w) placeTag();
  { // dentro il laboratorio: pavimento a specchio acceso e messa a fuoco da obiettivo (sfocatura morbida ai bordi)
    const inside = lab.lab.visible && cam.position.distanceTo(LAB) < R_LAB + 1.5 && cam.position.y - LAB.y < 9;
    if (lab.lab.userData.mirror) lab.lab.userData.mirror.visible = inside && Q.tier !== 'low';
    if (bloom) bloom.strength += (((mobile ? 0.45 : 0.6) * (inside ? 0.45 : 1)) - bloom.strength) * Math.min(1, dt * 3); // dentro, meno alone attorno alle luci
    if (glassPass) { const U = glassPass.u.u_dof, target = inside && !reduce ? 0.38 : 0; U.value += (target - U.value) * Math.min(1, dt * 2.5); } }
  if (updateGlass) updateGlass();
  composer.render(dt);
  if (overlayOn) { // testi dei cartelli: disegnati per ultimi, alla risoluzione piena, sopra il vetro
    const ac = renderer.autoClear, bg = scene.background; renderer.autoClear = false; scene.background = null; // con uno sfondo a tinta unita three.js cancellerebbe lo schermo
    cam.layers.set(1); renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(scene, cam); cam.layers.set(0); scene.background = bg; renderer.autoClear = ac; }
  // qualità adattiva: se il dispositivo fatica, si riduce la risoluzione
  if (!firstFrame) { firstFrame = true; $('#loading').style.opacity = 0; setTimeout(() => ($('#loading').hidden = true), 800); }
  // qualità adattiva: se il computer fatica si abbassa la risoluzione, poi si spegne il bagliore
  frames++; frameDts.push(now - frameT0); frameT0 = now;
  if (now - fpsT > 1.2) { // velocità misurata sul fotogramma "tipico" (mediana): un singolo intoppo non deve far credere che il dispositivo sia lento
    frameDts.sort((a, b) => a - b); const fps = 1 / Math.max(1e-3, frameDts[frameDts.length >> 1] || 0.016); frames = 0; fpsT = now; frameDts.length = 0;
    // se il dispositivo fatica: prima si spegne il bagliore, poi si abbassa la risoluzione ma mai sotto quella nativa (sotto i testi diventano illeggibili)
    const dprFloor = Math.min(dprTarget, Q.light && (devicePixelRatio || 1) >= 2 ? 2 : 1, devicePixelRatio || 1); // telefoni: mai sotto 2x, altrimenti tutto (testi compresi) diventa sfocato
    if (fps >= 30) slowCount = 0; // il bagliore si spegne solo se la lentezza dura due misure di fila
    if (fps < 30 && bloom.enabled && ++slowCount > 1) { bloom.enabled = false; slowCount = 0; }
    else if (fps < 30 && dpr > dprFloor) { dpr = Math.max(dprFloor, dpr * 0.85); renderer.setPixelRatio(dpr); resize(); fastCount = 0; }
    else if (fps > 50 && dpr < dprTarget - 0.01 && !rig.move && ++fastCount > 2) { // la nitidezza risale solo a camera ferma: il ridimensionamento non cade mai in mezzo a un movimento
      dpr = Math.min(dprTarget, dpr * 1.12); renderer.setPixelRatio(dpr); resize(); fastCount = 0; } } // se c'è margine, la nitidezza risale
  requestAnimationFrame(frame);
}

await document.fonts?.ready;
warmCompile(); preupload();
const paidReturn = await returnFromStripe();
if (!live && new URLSearchParams(location.search).get('scena') === 'lancio') { V.visible = tunnel.visible = false; setMoon(1); renderer.setClearColor(0x1b2a47); store.ctx.dept = 'business'; launch({ demoPreview: true }); }
if (!paidReturn && store.state === 'INITIAL') intro();
requestAnimationFrame(frame);
if (Q.tex === 'hd') setTimeout(() => upgradeTexturesHD(), 2500); // computer potenti: texture a risoluzione piena dopo l'avvio
setTimeout(() => { $('#loading').style.opacity = 0; setTimeout(() => ($('#loading').hidden = true), 800); }, 5000); // di riserva: normalmente sparisce al primo fotogramma
})().catch((e) => { if (!/WebGL non disponibile/.test(String(e && e.message))) window.__vitraliaError?.('Errore: ' + ((e && e.message) || e)); });
