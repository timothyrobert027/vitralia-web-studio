// Il mondo unico: spazio, Terra, Luna, il laboratorio circolare, il razzo. Tutto nella stessa scena, nella stessa luce.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from './vendor/jsm/utils/BufferGeometryUtils.js';
import { buildV, buildTunnel, vShape } from './vgeometry.js';
import { PALETTE, C, logoGradient } from './palette.js';
import { t, tr } from './i18n.js';

export const LAB = new THREE.Vector3(0, -400, -900);       // centro del laboratorio sulla Luna
export const ROCKET_AT = new THREE.Vector3(31, 0, 7);       // posizione del razzo, relativa al laboratorio (non si sposta mai)
export const EARTH = { c: new THREE.Vector3(0, -1417, -5000), r: 1500 };
export const R_LAB = 18, H_FACADE = 6.6;
// direzione della luce del Sole (notte lunare: luce radente e fredda; la Terra è illuminata di lato e mostra le città sul lato in ombra)
export const SUN_DIR = new THREE.Vector3(-0.85, 0.42, -0.32).normalize();
// I quattro reparti: settore (angoli in gradi, da +x verso +z) e colore della luce, sul gradiente del logo.
export const DEPTS = {
  start: { phi: [108, 168], color: logoGradient(0.0) },
  business: { phi: [12, 72], color: logoGradient(0.33) },
  premium: { phi: [-78, -12], color: logoGradient(0.66) },
  custom: { phi: [192, 258], color: logoGradient(1.0) },
};
const rad = (d) => (d * Math.PI) / 180;
const polar = (r, deg, y = 0) => new THREE.Vector3(r * Math.cos(rad(deg)), y, r * Math.sin(rad(deg)));
const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------- texture fotorealistiche (generate con Higgsfield, assets/tex) ----------
const _ld = new THREE.TextureLoader();
// qualità delle texture: 'm' (1K), 'base' (2K), 'hd' (risoluzione piena, caricata dopo l'avvio)
let TEXQ = 'base';
const _photo = [];
export function setTextureQuality(q) { TEXQ = q; }
// nitidezza degli schermi disegnati in codice (1 = 512×320): più alta solo dove la memoria grafica lo permette
let SCREEN_S = 1.5;
export function setScreenScale(s) { SCREEN_S = s; }
export function photoTex(name, mobile, { rep = [1, 1], srgb = true } = {}) {
  const t = _ld.load(`assets/tex/${name}${TEXQ === 'm' ? '-m' : ''}.jpg`);
  _photo.push({ t, name });
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 8;
  return t;
}
// sui computer più potenti, dopo l'avvio si sostituiscono le texture con le versioni a risoluzione piena (una alla volta)
const HD = new Set(['regolith', 'regolith-h', 'terrain', 'floor', 'alu', 'pad', 'sky']);
export async function upgradeTexturesHD() {
  const done = new Map();
  for (const { t, name } of _photo) {
    if (!HD.has(name)) continue;
    let img = done.get(name);
    if (!img) { img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `assets/tex/${name}-hd.jpg`; }); done.set(name, img); }
    if (img) { t.image = img; t.needsUpdate = true; }
  }
}

// ---------- texture disegnate in codice ----------
export function canvasTex(w, h, draw, { srgb = true, repeat = 0 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function gradText(ctx, text, x, y, w) { const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, PALETTE.blue); g.addColorStop(0.5, PALETTE.azure); g.addColorStop(1, PALETTE.teal); return g; }
// schermata di un sito sui monitor.
// v2: un sito vero in miniatura (browser, menu, titolo, pulsanti, immagine, schede), a doppia risoluzione
// sui dispositivi che la reggono; le coordinate restano quelle di uno schermo 512×320.
export const siteScreen = (accent = PALETTE.azure, title = '') => { const S = TEXQ === 'm' ? 1 : SCREEN_S; return canvasTex(512 * S, 320 * S, (c) => {
  c.scale(S, S); const w = 512, h = 320, rr = (x, y, ww, hh, r) => { c.beginPath(); c.roundRect(x, y, ww, hh, r); };
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#081230'); g.addColorStop(1, '#0c2a46'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const glow = c.createRadialGradient(400, 120, 10, 400, 120, 260); glow.addColorStop(0, accent); glow.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = 0.33; c.fillStyle = glow; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
  // barra del browser
  c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(0, 0, w, 22); ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(12 + i * 11, 11, 3.2, 0, 7); c.fill(); });
  c.fillStyle = 'rgba(255,255,255,.1)'; rr(150, 5, 212, 12, 6); c.fill();
  // menu
  const lg = c.createLinearGradient(24, 0, 40, 0); lg.addColorStop(0, PALETTE.blue); lg.addColorStop(1, PALETTE.teal); c.fillStyle = lg; c.beginPath(); c.arc(30, 40, 6, 0, 7); c.fill();
  c.fillStyle = 'rgba(238,244,255,.55)'; for (let i = 0; i < 4; i++) { rr(250 + i * 46, 37, 32, 5, 2.5); c.fill(); }
  c.fillStyle = accent; rr(440, 31, 50, 17, 8.5); c.fill();
  // titolo su due righe al massimo
  const tt = title || t('yourSite'); c.fillStyle = '#f4f8ff'; let fs = 30; c.font = `600 ${fs}px "Space Grotesk", sans-serif`;
  while (fs > 18 && c.measureText(tt).width > 480) { fs -= 2; c.font = `600 ${fs}px "Space Grotesk", sans-serif`; }
  const lines = ['']; for (const wd of tt.split(' ')) { const cur = lines[lines.length - 1], tl = cur ? cur + ' ' + wd : wd; if (cur && c.measureText(tl).width > 250) lines.push(wd); else lines[lines.length - 1] = tl; }
  lines.slice(0, 2).forEach((l, i) => c.fillText(l, 24, 92 + i * (fs + 4)));
  const ty = 92 + Math.min(2, lines.length) * (fs + 4) - fs + 14;
  c.fillStyle = 'rgba(238,244,255,.42)'; rr(24, ty, 210, 6, 3); c.fill(); rr(24, ty + 12, 160, 6, 3); c.fill();
  const b = c.createLinearGradient(24, 0, 130, 0); b.addColorStop(0, PALETTE.blue); b.addColorStop(1, PALETTE.teal); c.fillStyle = b; rr(24, ty + 28, 92, 24, 12); c.fill();
  c.strokeStyle = 'rgba(238,244,255,.4)'; c.lineWidth = 1; rr(124.5, ty + 28.5, 78, 23, 11.5); c.stroke();
  // immagine: paesaggio con sole, nell'accento del reparto
  c.save(); rr(290, 62, 198, 136, 12); c.clip();
  const m = c.createLinearGradient(290, 62, 488, 198); m.addColorStop(0, accent); m.addColorStop(1, '#0b2440'); c.fillStyle = m; c.fillRect(290, 62, 198, 136);
  c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(448, 96, 13, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.moveTo(290, 198); c.lineTo(345, 128); c.lineTo(385, 168); c.lineTo(425, 132); c.lineTo(488, 198); c.fill();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(290, 198); c.lineTo(330, 158); c.lineTo(372, 198); c.fill(); c.restore();
  // schede in basso
  for (let i = 0; i < 3; i++) { const x = 24 + i * 158; c.fillStyle = 'rgba(255,255,255,.06)'; rr(x, 222, 146, 80, 10); c.fill(); c.strokeStyle = 'rgba(160,230,255,.14)'; rr(x + 0.5, 222.5, 145, 79, 10); c.stroke();
    c.fillStyle = i === 1 ? accent : 'rgba(127,240,224,.6)'; c.beginPath(); c.arc(x + 20, 244, 8, 0, 7); c.fill();
    c.fillStyle = 'rgba(238,244,255,.6)'; rr(x + 14, 262, 90, 5, 2.5); c.fill(); c.fillStyle = 'rgba(238,244,255,.3)'; rr(x + 14, 274, 110, 4, 2); c.fill(); rr(x + 14, 284, 70, 4, 2); c.fill(); }
}); };

// ---------- ambiente per i riflessi del vetro: studio scuro con strisce di luce blu, azzurro, verde acqua e bianco ----------
export function makeEnvironment(renderer) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x05080f, side: THREE.BackSide }));
  s.add(room);
  const strip = (w, h, col, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  strip(60, 4, new THREE.Color(PALETTE.white).multiplyScalar(4), 0, 30, -10, 0, Math.PI / 2);
  strip(4, 30, new THREE.Color(PALETTE.blue).multiplyScalar(3), -40, 5, 0, Math.PI / 2);
  strip(4, 30, new THREE.Color(PALETTE.teal).multiplyScalar(3), 40, 5, 0, -Math.PI / 2);
  strip(30, 3, new THREE.Color(PALETTE.azure).multiplyScalar(2), 0, 8, -40);
  strip(20, 2, new THREE.Color(PALETTE.white).multiplyScalar(2), 0, 4, 40, Math.PI);
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromScene(s, 0.02).texture; pm.dispose();
  return env;
}

// ---------- materiali ----------
export function makeMaterials(mobile) {
  // Vetro "eroe" (V, schede, carta d'imbarco): trasmissione con rifrazione della scena dietro (screen-space), spessore, fresnel e riflessi.
  const heroGlass = mobile
    ? new THREE.MeshPhysicalMaterial({ color: 0xeaf4ff, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.32, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false })
    : new THREE.MeshPhysicalMaterial({ color: 0xf3f9ff, roughness: 0.05, metalness: 0, transmission: 1, thickness: 0.55, ior: 1.46, attenuationColor: new THREE.Color(0xbfe0ff), attenuationDistance: 2.5, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4, specularIntensity: 1 });
  return {
    heroGlass,
    cardGlass: heroGlass.clone(),
    facade: new THREE.MeshPhysicalMaterial({ color: 0xcfe6ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ map: photoTex('alu', mobile), color: 0xe6ebf2, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.2 }),
    white: new THREE.MeshStandardMaterial({ color: 0xd9dfe8, roughness: 0.3, metalness: 0.05, envMapIntensity: 1 }),
    floor: new THREE.MeshStandardMaterial({ map: photoTex('floor', mobile, { rep: [6, 6] }), color: 0xb9bdc4, roughness: 0.34, metalness: 0, envMapIntensity: 1.0 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b2135, roughness: 0.45, metalness: 0.2 }),
    // arredi realistici: rovere, tessuto, moquette, pannelli (texture generate con Higgsfield, assets/tex)
    oak: new THREE.MeshStandardMaterial({ map: photoTex('oak', mobile, { rep: [1, 1] }), color: 0xffffff, roughness: 0.48, metalness: 0, envMapIntensity: 0.8 }),
    fabric: new THREE.MeshStandardMaterial({ map: photoTex('fabric', mobile, { rep: [2, 2] }), color: 0xffffff, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }),
    carpet: new THREE.MeshStandardMaterial({ map: photoTex('carpet', mobile, { rep: [6, 6] }), color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.2 }),
    panel: new THREE.MeshStandardMaterial({ map: photoTex('panel', mobile, { rep: [51, 1] }), color: 0xe9edf2, roughness: 0.6, metalness: 0.1, envMapIntensity: 0.9 }),
    satin: new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.38, metalness: 0, envMapIntensity: 0.9 }),
    screenBezel: new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.25, metalness: 0.4, envMapIntensity: 1.2 }),
    pot: new THREE.MeshStandardMaterial({ color: 0x5b5752, roughness: 0.85, metalness: 0 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x3f7a4a, roughness: 0.6, metalness: 0, side: THREE.DoubleSide }),
    navy: new THREE.MeshStandardMaterial({ color: 0x1b2a55, roughness: 0.65 }),
    // v2.1 arredi da film: pelle tecnica nera, accenti nei colori del logo, metallo grafite satinato, cuscini in tessuto chiaro
    leather: new THREE.MeshPhysicalMaterial({ color: 0x262a33, roughness: 0.38, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(0x6a7fa0), envMapIntensity: 1.2 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x17b8a6, roughness: 0.4, metalness: 0.1, emissive: new THREE.Color(0x0b6f66), emissiveIntensity: 0.6 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.34, metalness: 0.8, envMapIntensity: 1.1 }),
    cushion: new THREE.MeshPhysicalMaterial({ map: photoTex('fabric', mobile, { rep: [2, 2] }), color: 0xc9ced8, roughness: 0.9, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xdfe8ff), envMapIntensity: 0.5 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3fe0cc).multiplyScalar(1.8), toneMapped: false }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd9c4b4, roughness: 0.7 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f6b46, roughness: 0.85 }),
  };
}

// ---------- cielo: stelle, Terra con atmosfera, orbita e sito ----------
export function buildSpace(scene, mobile) {
  // il cielo: panorama a 360° con la Via Lattea (segue la camera, quindi è sempre "infinitamente" lontano)
  const sky = photoTex('sky', mobile); sky.wrapT = THREE.ClampToEdgeWrapping;
  const stars = new THREE.Mesh(new THREE.SphereGeometry(9500, 64, 32), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, color: 0xd8d8d8 }));
  stars.renderOrder = -10; stars.frustumCulled = false; scene.add(stars);
  // v2: stelle vere davanti al panorama, che scintillano piano (danno profondità e vita al cielo fermo)
  {
    const n = mobile ? 1400 : 3200, pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n), col = new Float32Array(n * 3), cc = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = rnd(i * 3.1 + 7) * 2 - 1, a = rnd(i * 5.7 + 3) * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos.set([9000 * r * Math.cos(a), 9000 * u, 9000 * r * Math.sin(a)], i * 3);
      sz[i] = 0.6 + Math.pow(rnd(i * 1.3 + 11), 6) * 3.2; ph[i] = rnd(i * 9.1) * 6.283;
      const k = rnd(i * 2.2 + 5); cc.set(k < 0.15 ? 0xbcd4ff : k > 0.92 ? 0xffe6c8 : 0xf4f7ff); col.set([cc.r, cc.g, cc.b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const tw = { value: 0 }, px = { value: Math.min(2, window.devicePixelRatio || 1) };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: { time: tw, px },
      vertexShader: 'attribute float size;attribute float phase;attribute vec3 color;uniform float time;uniform float px;varying float a;varying vec3 vc;void main(){vc=color;a=.55+.45*sin(time*(.6+fract(phase)*1.4)+phase*7.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*px*(.85+.3*a);}',
      fragmentShader: 'varying float a;varying vec3 vc;void main(){vec2 d=gl_PointCoord-.5;float r=length(d);if(r>.5)discard;float core=smoothstep(.5,0.,r);gl_FragColor=vec4(vc*(core*core*1.6),core*a);}' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = -9; stars.add(pts); stars.userData.twinkle = tw;
  }

  // Terra: NASA Blue Marble (giorno) e Earth at Night (città), immagini di pubblico dominio
  const ld = new THREE.TextureLoader(), sfx = mobile ? '-2k' : '';
  const tex = ld.load(`assets/earth/day${sfx}.jpg`), lights = ld.load(`assets/earth/night${sfx}.jpg`);
  tex.colorSpace = THREE.SRGBColorSpace; lights.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = lights.anisotropy = 8;
  // un solo shader: giorno (Blue Marble) illuminato da un sole radente, città accese sul lato in ombra, bordo con riflesso atmosferico
  const ES = new THREE.Vector3(-0.62, 0.42, 0.66).normalize();
  const earthMat = new THREE.ShaderMaterial({ uniforms: { day: { value: tex }, night: { value: lights }, sun: { value: ES }, k: { value: 1 }, rim: { value: new THREE.Color(PALETTE.azure) } },
    vertexShader: 'varying vec2 vUv;varying vec3 wn;varying vec3 wp;void main(){vUv=uv;wn=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D day;uniform sampler2D night;uniform vec3 sun;uniform float k;uniform vec3 rim;varying vec2 vUv;varying vec3 wn;varying vec3 wp;
      void main(){vec3 n=normalize(wn);float d=dot(n,sun);float lit=smoothstep(-.12,.35,d);
        vec3 dc=texture2D(day,vUv).rgb;
        vec3 nc=texture2D(night,vUv).rgb*vec3(1.,.82,.6)*3.2*k;
        vec3 v=normalize(cameraPosition-wp);float f=pow(1.-max(dot(n,v),0.),3.);
        vec3 c=dc*(.02+1.15*lit)+nc*(1.-smoothstep(-.25,.1,d))+rim*f*(.25+.9*lit);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH.r, 128, 64), earthMat); earth.position.copy(EARTH.c); earth.rotation.set(-0.3, -1.84, 0); scene.add(earth); // l'Europa (e la Svizzera) verso la camera nel finale
  earth.userData.city = { material: { uniforms: { k: earthMat.uniforms.k } }, rotation: new THREE.Euler() };
  // atmosfera: solo un alone oltre il bordo
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(EARTH.r * 1.04, 96, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
    uniforms: { c1: { value: new THREE.Color(PALETTE.azure) }, c2: { value: new THREE.Color(PALETTE.teal) }, R: { value: EARTH.r }, C: { value: EARTH.c } },
    vertexShader: 'varying vec3 wn;varying vec3 wp;void main(){wn=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform vec3 c1;uniform vec3 c2;uniform float R;uniform vec3 C;varying vec3 wn;varying vec3 wp;void main(){vec3 v=normalize(wp-cameraPosition);vec3 oc=cameraPosition-C;float b=dot(oc,v);float h=b*b-dot(oc,oc)+R*R;if(h>0.)discard;float dm=sqrt(max(dot(oc,oc)-b*b,0.));float t=clamp((dm-R)/(R*.04),0.,1.);float f=pow(1.-t,2.6);gl_FragColor=vec4(mix(c2,c1,t)*1.6*f,f);}' }));
  atmo.position.copy(EARTH.c); scene.add(atmo);
  // orbita luminosa e il sito in orbita (visibili solo nel finale)
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(EARTH.r * 1.18, 5, 12, 360), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(2.2), transparent: true, opacity: 0, toneMapped: false }));
  orbit.position.copy(EARTH.c); orbit.rotation.set(Math.PI / 2 - 0.42, 0.18, 0); scene.add(orbit);
  return { stars, earth, atmo, orbit };
}

// ---------- Luna ----------
export const MOON_R = 2800;                                     // la Luna è una sfera: si vede la curvatura e l'orizzonte
export const MOON_C = new THREE.Vector3(LAB.x, LAB.y - MOON_R, LAB.z);
const onMoon = (x, z, lift = 0) => { const d = new THREE.Vector3(x - MOON_C.x, 0, z - MOON_C.z); d.y = Math.sqrt(Math.max(0, MOON_R * MOON_R - d.x * d.x - d.z * d.z)); d.normalize(); return { p: MOON_C.clone().addScaledVector(d, MOON_R + lift), n: d }; };
export function buildMoon(scene, mats, mobile) {
  // superficie: terreno lunare a grande scala (mari e crateri visti dall'alto) moltiplicato per la regolite in dettaglio;
  // il rilievo viene dalla regolite (crateri piccoli, sassi). Texture fotorealistiche generate con Higgsfield.
  const map = photoTex('terrain', mobile, { rep: [9, 4.5] });
  const detail = photoTex('regolith', mobile);
  const bump = photoTex('regolith-h', mobile, { rep: [110, 55], srgb: false });
  const mat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 3.2, roughness: 1, metalness: 0, color: 0xe2e4ea });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: detail }; sh.uniforms.detailScale = { value: 110 / 9 };
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D detailMap;uniform float detailScale;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\ndiffuseColor.rgb *= texture2D(detailMap, vMapUv * detailScale).rgb * 2.05;\n#endif');
  };
  const cm = new THREE.MeshStandardMaterial({ map: photoTex('regolith', mobile, { rep: [2, 2] }), bumpMap: photoTex('regolith-h', mobile, { rep: [2, 2], srgb: false }), bumpScale: 2.5, roughness: 1, color: 0xc4c6cc });
  const ground = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, mobile ? 192 : 320, mobile ? 96 : 160), mat);
  ground.position.copy(MOON_C); ground.rotation.z = Math.PI / 2; ground.receiveShadow = !mobile; scene.add(ground);
  // crateri 3D attorno al laboratorio: pareti interne in ombra, bordi in luce radente
  const craters = new THREE.Group(); scene.add(craters);
  for (let i = 0; i < (mobile ? 10 : 18); i++) {
    const a = rnd(i + 50) * Math.PI * 2, r = 55 + rnd(i + 51) * 380, cr = 5 + Math.pow(rnd(i + 52), 2) * 38;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < 0.5 && r < 160) continue; // libera la vista davanti all'ingresso
    const prof = [[0, 0.02], [0.7, 0.02], [0.86, 0.06], [1, 0.16], [1.12, 0.11], [1.5, 0.02], [1.75, -0.03]].map(([x, y]) => new THREE.Vector2(x * cr, y * cr));
    const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), cm); const at = onMoon(LAB.x + Math.cos(a) * r, LAB.z + Math.sin(a) * r);
    m.position.copy(at.p); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at.n); m.receiveShadow = m.castShadow = !mobile; craters.add(m);
  }
  // sassi
  // sassi irregolari: sfera deformata con la stessa regolite (niente poliedri regolari)
  const rg = mergeVertices(new THREE.IcosahedronGeometry(1, 3).deleteAttribute('normal').deleteAttribute('uv')), rp = rg.attributes.position;
  for (let i = 0; i < rp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(rp, i), n = 0.72 + 0.28 * Math.abs(Math.sin(v.x * 3.1 + 1.7) * Math.cos(v.y * 2.3 - v.z * 2.9)) + 0.12 * Math.sin(v.x * 9 + v.z * 7); v.multiplyScalar(n); v.y *= 0.78; rp.setXYZ(i, v.x, v.y, v.z); }
  rg.computeVertexNormals();
  { const uv = new Float32Array(rp.count * 2); for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i); uv[i * 2] = 0.5 + Math.atan2(z, x) / (2 * Math.PI); uv[i * 2 + 1] = 0.5 + y * 0.5; } rg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const rocks = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ map: photoTex('regolith', mobile, { rep: [0.6, 0.6] }), bumpMap: photoTex('regolith-h', mobile, { rep: [0.6, 0.6], srgb: false }), bumpScale: 2, roughness: 1, color: 0xc9ccd2 }), mobile ? 140 : 420);
  const mm = new THREE.Matrix4();
  for (let i = 0; i < rocks.count; i++) { const a = rnd(i) * Math.PI * 2, r = 26 + rnd(i + 1) * 300, sc = 0.2 + Math.pow(rnd(i + 2), 3) * 2.4, at = onMoon(LAB.x + Math.cos(a) * r, LAB.z + Math.sin(a) * r, sc * 0.25); mm.compose(at.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(i + 3) * 3, rnd(i + 4) * 3, 0)), new THREE.Vector3(sc, sc * 0.6, sc)); rocks.setMatrixAt(i, mm); }
  rocks.castShadow = !mobile; rocks.receiveShadow = !mobile; scene.add(rocks);
  ground.userData.rocks = rocks; ground.userData.craters = craters;
  return ground;
}

// ---------- persone stilizzate, da plastico di architettura ----------
const P_G = { torso: new THREE.CapsuleGeometry(0.19, 0.42, 4, 12), head: new THREE.SphereGeometry(0.12, 20, 14), arm: new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), leg: new THREE.CapsuleGeometry(0.075, 0.5, 4, 8) };
export function person(mats, { seated = true } = {}) {
  const p = new THREE.Group();
  const torso = new THREE.Mesh(P_G.torso, mats.navy); torso.position.y = seated ? 0.92 : 1.16; p.add(torso);
  const head = new THREE.Mesh(P_G.head, mats.skin); head.position.y = torso.position.y + 0.45; p.add(head);
  for (const sx of [-1, 1]) {
    const a = new THREE.Mesh(P_G.arm, mats.navy); a.position.set(sx * 0.24, torso.position.y + 0.02, seated ? -0.18 : 0); a.rotation.x = seated ? -1.0 : 0.05; p.add(a);
    const l = new THREE.Mesh(P_G.leg, mats.dark); if (seated) { l.position.set(sx * 0.1, 0.52, -0.25); l.rotation.x = Math.PI / 2; } else l.position.set(sx * 0.1, 0.42, 0); p.add(l);
  }
  p.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return p;
}

// ---------- postazione ----------
// scrivanie: piano in rovere su telaio in alluminio, monitor sottile con piede, tastiera, mouse, sedia ergonomica.
// Le parti di ogni materiale sono fuse in una sola geometria condivisa: tante postazioni, poche chiamate di disegno.
const mergeAny = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
const box = (w, h, d, x, y, z, r = 0) => { const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
// piano piegato ad arco (schermo curvo): concavo verso chi guarda (+z)
const bent = (w, h, R, seg = 32) => { const g = new THREE.PlaneGeometry(w, h, seg, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R; p.setXYZ(i, R * Math.sin(a), p.getY(i), R * (1 - Math.cos(a))); } g.computeVertexNormals(); return g; };
const MON = { w: 0.94, h: 0.37, R: 1.05, x: -0.1, y: 1.1, z: -0.24 };   // ultrawide curvo 21:9
const VMON = { w: 0.23, h: 0.41, x: 0.63, y: 1.1, z: -0.2, ry: -0.42 }; // secondo schermo in verticale
// lo schermo curvo è 21:9, il sito disegnato è 16:10: si mostra la parte alta (barra, menu, titolo), senza deformarlo
const wideUv = (g) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 0.32 + 0.68 * uv.getY(i)); return g; };
const D_G = (() => {
  // scrivania: due gambe a lastra in grafite, traversa, piano in rovere
  const metal = [];
  for (const sx of [-0.74, 0.74]) { metal.push(box(0.05, 0.71, 0.66, sx, 0.365, -0.02, 0.012)); metal.push(box(0.09, 0.03, 0.74, sx, 0.015, -0.02, 0.01)); }
  metal.push(box(1.42, 0.12, 0.025, 0, 0.62, -0.32, 0.008));
  // braccio del monitor curvo e del verticale
  metal.push(box(0.05, 0.36, 0.05, MON.x, 0.92, -0.36, 0.012)); metal.push(box(0.04, 0.04, 0.16, MON.x, 1.06, -0.3, 0.01)); metal.push(box(0.2, 0.014, 0.12, MON.x, 0.768, -0.34, 0.006));
  metal.push(box(0.035, 0.28, 0.035, VMON.x, 0.89, -0.3, 0.01)); metal.push(box(0.15, 0.014, 0.1, VMON.x, 0.768, -0.3, 0.006));
  // retro degli schermi
  const backs = [];
  const mb = bent(MON.w + 0.03, MON.h + 0.03, MON.R); mb.translate(0, 0, -0.012); mb.scale(1, 1, 1); mb.translate(MON.x, MON.y, MON.z); backs.push(mb);
  const sh = new RoundedBoxGeometry(0.5, 0.26, 0.05, 2, 0.02); sh.translate(MON.x, MON.y, MON.z - 0.04); backs.push(sh);
  const vb = new RoundedBoxGeometry(VMON.w + 0.025, VMON.h + 0.025, 0.02, 2, 0.006); vb.translate(0, 0, -0.012); vb.rotateY(VMON.ry); vb.translate(VMON.x, VMON.y, VMON.z); backs.push(vb);
  // tastiera, tappetino, mouse, cuffie sul supporto
  const peri = [];
  peri.push(box(0.46, 0.018, 0.15, -0.08, 0.772, 0.06, 0.005));
  const mouse = new THREE.SphereGeometry(0.035, 16, 10); mouse.scale(0.9, 0.45, 1.6); mouse.translate(0.3, 0.772, 0.07); peri.push(mouse);
  const pad = new RoundedBoxGeometry(0.9, 0.004, 0.32, 2, 0.002); pad.translate(0, 0.765, 0.07);
  const kbLight = new THREE.BoxGeometry(0.46, 0.003, 0.004); kbLight.translate(-0.08, 0.766, 0.137); // luce sotto la tastiera
  // sedia da gaming: base a cinque razze in alluminio, colonna a gas, seduta con fianchetti, schienale sagomato con poggiatesta e ali
  const cz = 0.55, ch = [], lth = [], acc = [];
  ch.push(new THREE.CylinderGeometry(0.028, 0.034, 0.3, 14).translate(0, 0.27, cz));
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; const l = new THREE.BoxGeometry(0.31, 0.03, 0.05); l.translate(0.155, 0.09, 0); l.rotateY(a); l.translate(0, 0, cz); ch.push(l); const w = new THREE.SphereGeometry(0.032, 10, 8); w.translate(0.3 * Math.cos(a), 0.034, -0.3 * Math.sin(a) + cz); ch.push(w); }
  ch.push(box(0.3, 0.03, 0.3, 0, 0.43, cz, 0.01));
  for (const sx of [-0.29, 0.29]) { ch.push(box(0.035, 0.2, 0.035, sx, 0.55, cz + 0.03)); lth.push(box(0.075, 0.035, 0.26, sx, 0.665, cz + 0.02, 0.014)); }
  lth.push(box(0.46, 0.08, 0.48, 0, 0.49, cz, 0.035));
  for (const sx of [-0.235, 0.235]) { const b2 = new RoundedBoxGeometry(0.09, 0.11, 0.46, 3, 0.035); b2.rotateZ(sx < 0 ? 0.25 : -0.25); b2.translate(sx, 0.53, cz); lth.push(b2); }
  // schienale da corsa: spalle larghe, vita stretta, poggiatesta con feritoie
  const bs = new THREE.Shape(); bs.moveTo(-0.2, 0); bs.lineTo(0.2, 0); bs.quadraticCurveTo(0.27, 0.25, 0.25, 0.5); bs.quadraticCurveTo(0.24, 0.68, 0.17, 0.74); bs.lineTo(0.15, 0.94); bs.quadraticCurveTo(0, 1.0, -0.15, 0.94); bs.lineTo(-0.17, 0.74); bs.quadraticCurveTo(-0.24, 0.68, -0.25, 0.5); bs.quadraticCurveTo(-0.27, 0.25, -0.2, 0);
  for (const x of [-0.075, 0.055]) { const h = new THREE.Path(); h.moveTo(x, 0.76); h.lineTo(x + 0.02, 0.76); h.lineTo(x + 0.02, 0.86); h.lineTo(x, 0.86); h.lineTo(x, 0.76); bs.holes.push(h); } // feritoie per le cinture, come sulle sedie da corsa
  const back = new THREE.ExtrudeGeometry(bs, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3, curveSegments: 10 });
  back.translate(0, 0, -0.045); back.rotateX(-0.1); back.translate(0, 0.53, cz + 0.27); lth.push(back);
  // strisce colorate sullo schienale, davanti e dietro (la sedia si vede quasi sempre di spalle)
  for (const zz of [0.178, 0.362]) for (const sx of [-1, 1]) { const st = new THREE.BoxGeometry(0.03, 0.6, 0.01); st.translate(sx * 0.115, 0.36, 0); st.rotateX(-0.1); st.translate(0, 0.53, cz + zz); acc.push(st); }
  { const em = new THREE.BoxGeometry(0.16, 0.02, 0.01); em.translate(0, 0.7, 0); em.rotateX(-0.1); em.translate(0, 0.53, cz + 0.362); acc.push(em); }
  return { metal: mergeAny(metal), backs: mergeAny(backs), peri: mergeAny(peri), pad, kbLight, chairMetal: mergeAny(ch), chairLeather: mergeAny(lth), chairAccent: mergeAny(acc),
    top: new RoundedBoxGeometry(1.6, 0.04, 0.8, 2, 0.014), scr: wideUv(bent(MON.w, MON.h, MON.R)), vscr: new THREE.PlaneGeometry(VMON.w, VMON.h), scrUv: true };
})();
// lo schermo verticale: grafico che scorre e righe di codice, disegnati dalla scheda grafica (nessuna texture da aggiornare)
export const screenClock = { value: 0 };
const _vmat = {};
const vScreen = (hex, phase) => { const key = hex + ':' + phase; return _vmat[key] || (_vmat[key] = new THREE.ShaderMaterial({ toneMapped: false, uniforms: { t: screenClock, c: { value: new THREE.Color(hex) }, ph: { value: phase } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float t;uniform vec3 c;uniform float ph;varying vec2 vUv;float h(float n){return fract(sin(n*91.7+ph*13.1)*43758.5453);}
    void main(){vec2 u=vUv;float T=t+ph*7.;vec3 col=vec3(.018,.03,.06);
      if(u.y>.94)col=vec3(.05,.09,.15);
      if(u.y>.955&&u.y<.985&&u.x>.06&&u.x<.12)col=c;
      if(u.y>.6&&u.y<.9){float gx=u.x*7.+T*.5;float g=.75+.05*sin(gx*1.7)+.04*sin(gx*3.3+1.)+.025*sin(gx*7.3);if(abs(u.y-g)<.006)col=c*1.5;else if(u.y<g)col+=c*.09;
        if(fract(u.x*6.)<.02||fract((u.y-.6)*20.)<.03)col+=vec3(.02,.03,.05);}
      if(u.y>.5&&u.y<.57){float bx=floor(u.x*10.);float bh=h(bx+floor(T*.7));if(fract(u.x*10.)<.7&&(u.y-.5)/.07<bh)col=mix(c,vec3(.4,.55,1.),bh)*.8;}
      if(u.y<.46&&u.y>.04){float s=(u.y+T*.035)*34.;float r=floor(s),ly=fract(s);float ind=.07+.1*floor(h(r*3.1)*3.);float len=.15+.55*h(r*1.7);
        if(ly>.32&&ly<.68&&u.x>ind&&u.x<ind+len)col=mix(vec3(.32,.45,.66),c,step(.72,h(r*9.)));}
      gl_FragColor=vec4(col,1.);}` })); };
// ---------- persone sedute alle postazioni occupate ----------
// Una persona = una sola geometria con i colori nei vertici (vestiti, pelle, capelli, scarpe): una chiamata di disegno.
const SHIRT = [0xe9ecef, 0x8a94a6, 0x2f6f68, 0x8c3b4a, 0x4a6aa8, 0xc9b79c, 0xf2e6d0, 0x5a606b];
const PANTS = [0x26282d, 0x1e2740, 0x3a3f47, 0x5a4a3a];
const SKIN = [0xf1c7a5, 0xe0ac86, 0xc68a62, 0x9c6644, 0x6b4430];
const HAIR = [0x1b1714, 0x3b2618, 0x6b4a2b, 0xb08a5a, 0x8d8d8d];
let _seated = 0;
const personMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 1.3 });
function seatedPerson(cz) {
  const n = _seated++, pick = (arr, k) => arr[Math.floor(rnd(n * 7.3 + k) * arr.length)];
  const shirt = pick(SHIRT, 1), pants = pick(PANTS, 2), skin = pick(SKIN, 3), hair = pick(HAIR, 4), long = rnd(n + 9.1) > 0.6;
  const parts = [], col = new THREE.Color();
  const put = (g, hex) => { g = g.index ? g.toNonIndexed() : g; col.setHex(hex); const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = col.r; c[i + 1] = col.g; c[i + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); parts.push(g); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z + cz);
  const limb = (a, b, r, hex) => { const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, Math.max(0.01, d.length() - r * 0.6), 4, 10); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); put(g, hex); };
  const lean = (rnd(n + 3.3) - 0.5) * 0.08, tw = (rnd(n + 5.5) - 0.5) * 0.3;
  put(new RoundedBoxGeometry(0.34, 0.15, 0.3, 2, 0.06).translate(0, 0.6, cz + 0.04), pants);
  for (const sx of [-0.1, 0.1]) {
    limb(V(sx, 0.6, 0.02), V(sx * 1.05, 0.6, -0.36), 0.075, pants);   // coscia
    limb(V(sx * 1.05, 0.6, -0.36), V(sx * 1.1, 0.12, -0.4), 0.06, pants); // gamba
    put(new RoundedBoxGeometry(0.1, 0.07, 0.25, 2, 0.03).translate(sx * 1.1, 0.04, cz - 0.45), 0x16171a); // scarpa
  }
  const torso = new THREE.CapsuleGeometry(0.16, 0.3, 4, 14); torso.scale(1.18, 1, 0.78); torso.rotateX(-0.1 + lean); torso.translate(0, 0.93, cz + 0.06); put(torso, shirt);
  put(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 12).translate(0, 1.21, cz + 0.05), skin);
  const hy = 1.34, hz = cz + 0.02;
  const head = new THREE.SphereGeometry(0.105, 20, 16); head.scale(0.9, 1.1, 1); head.rotateY(tw); head.translate(0, hy, hz); put(head, skin);
  const hairG = new THREE.SphereGeometry(0.113, 20, 12, 0, Math.PI * 2, 0, Math.PI * (long ? 0.6 : 0.42)); hairG.scale(0.92, 1.1, 1.02); hairG.rotateX(0.75); hairG.translate(0, hy + 0.01, hz + 0.01); put(hairG, hair);
  if (long) put(new RoundedBoxGeometry(0.2, 0.2, 0.06, 2, 0.03).translate(0, hy - 0.12, hz + 0.09), hair);
  // naso e orecchie: bastano pochi dettagli perché la testa si legga come un volto
  put(new THREE.SphereGeometry(0.022, 10, 8).scale(0.8, 1.2, 1).translate(Math.sin(tw) * -0.1, hy - 0.01, hz - Math.cos(tw) * 0.1), skin);
  for (const sx of [-1, 1]) put(new THREE.SphereGeometry(0.024, 8, 6).scale(0.5, 1.1, 0.9).translate(sx * 0.094 * Math.cos(tw), hy, hz + sx * 0.094 * Math.sin(tw)), skin);
  put(new THREE.TorusGeometry(0.065, 0.018, 6, 16).rotateX(Math.PI / 2).translate(0, 1.165, cz + 0.05), shirt); // colletto
  for (const sx of [-1, 1]) {
    const sh = V(sx * 0.21, 1.09, 0.06), el = V(sx * 0.25, 0.86, -0.12), hd = V(sx * 0.13, 0.79, -0.47);
    limb(sh, el, 0.047, shirt); limb(el, hd, 0.038, rnd(n + sx) > 0.5 ? shirt : skin);
    put(new THREE.SphereGeometry(0.045, 10, 8).scale(1, 0.6, 1.3).translate(hd.x, hd.y, hd.z - 0.03), skin);
  }
  const m = new THREE.Mesh(mergeGeometries(parts), personMat); m.castShadow = true; return m;
}
let _halo = null;
const HALO = () => _halo || (_halo = canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.55, 'rgba(255,255,255,.35)'); g.addColorStop(0.86, 'rgba(255,255,255,.55)'); g.addColorStop(0.9, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }));
export function workstation(mats, { occupied, screen, accent = 0x3fe0cc, phase = 0 }) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(D_G.top, mats.oak); top.position.y = 0.745; top.castShadow = top.receiveShadow = true; g.add(top);
  const mt = new THREE.Mesh(D_G.metal, mats.graphite); mt.castShadow = true; g.add(mt);
  const bk = new THREE.Mesh(D_G.backs, mats.screenBezel); bk.castShadow = true; g.add(bk);
  g.add(new THREE.Mesh(D_G.peri, mats.screenBezel), new THREE.Mesh(D_G.pad, mats.dark), new THREE.Mesh(D_G.kbLight, mats.glow));
  const scr = new THREE.Mesh(D_G.scr, new THREE.MeshBasicMaterial({ map: screen, toneMapped: false })); scr.position.set(MON.x, MON.y, MON.z); g.add(scr);
  const vs = new THREE.Mesh(D_G.vscr, vScreen(accent, phase)); vs.position.set(VMON.x, VMON.y, VMON.z); vs.rotation.y = VMON.ry; vs.translateZ(0.002); g.add(vs);
  const cm = new THREE.Mesh(D_G.chairMetal, mats.frame), cl = new THREE.Mesh(D_G.chairLeather, mats.leather), ca = new THREE.Mesh(D_G.chairAccent, mats.accent); cm.castShadow = cl.castShadow = true; g.add(cm, cl, ca);
  const person = occupied ? seatedPerson(0.55) : null; if (person) g.add(person); // chi lavora già al suo sito (sostituita dal personaggio 3D quando arriva)
  // striscia LED sul bordo della scrivania: verde acqua se libera, rosso discreto se occupata
  const ind = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.008, 0.012), new THREE.MeshBasicMaterial({ color: occupied ? new THREE.Color(0xff5a5a).multiplyScalar(1.4) : new THREE.Color(PALETTE.teal).multiplyScalar(2), toneMapped: false }));
  ind.position.set(0, 0.742, 0.402); g.add(ind);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48), new THREE.MeshBasicMaterial({ map: HALO(), color: new THREE.Color(PALETTE.teal).multiplyScalar(1.6), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); // alone morbido, non un disco piatto
  halo.rotation.x = -Math.PI / 2; halo.position.set(0, 0.02, 0.2); g.add(halo);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.6, 2.1), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 0.8, 0.3); g.add(hit);
  return { g, scr, ind, halo, hit, person };
}
// targhetta sopra la scrivania: codice, stato, lucchetto (verde acqua se libera, rosso discreto se occupata)
export function seatBadge(mats, id, free) {
  const badge = glassTag(mats, 0.62, 0.5, (c, w, h) => {
    const col = free ? '#3fe0cc' : '#ff7a7a';
    c.fillStyle = 'rgba(6,14,30,.7)'; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 60); c.fill(); // fondo scuro: codice leggibile anche controluce
    c.strokeStyle = free ? 'rgba(63,224,204,.9)' : 'rgba(255,122,122,.5)'; c.lineWidth = 6; c.shadowColor = col; c.shadowBlur = free ? 22 : 8; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 60); c.stroke(); c.shadowBlur = 0;
    c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.font = '500 92px "JetBrains Mono", monospace'; c.fillText(id, w / 2, 140);
    c.fillStyle = col; c.font = '400 60px "Space Grotesk", sans-serif'; c.fillText(free ? t('free') : t('occupied'), w / 2, 230);
    c.strokeStyle = col; c.lineWidth = 7; const x = w / 2, y = 300; c.strokeRect(x - 26, y, 52, 40); c.beginPath(); free ? c.arc(x + 20, y, 18, Math.PI, 0) : c.arc(x, y, 18, Math.PI, 0); c.stroke();
  });
  badge.userData.free = free; return badge;
}

// targhetta di vetro con testo (postazioni e reparti)
export function glassTag(mats, w, h, draw) {
  const g = new THREE.Group();
  const slab = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.05, 4, Math.min(w, h) * 0.18), mats.cardGlass); g.add(slab);
  const tex = canvasTex(512, Math.round(512 * h / w), draw);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
  face.position.z = 0.03; g.add(face);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new RoundedBoxGeometry(w, h, 0.05, 2, Math.min(w, h) * 0.18), 30), new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35 }));
  g.add(edge);
  g.userData = { slab, face, tex, edge };
  return g;
}

// ---------- il laboratorio circolare ----------
export function buildLab(scene, mats, data, mobile) {
  const lab = new THREE.Group(); lab.position.copy(LAB); scene.add(lab);
  const add = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); lab.add(o); return o; };
  // basamento e pavimento lucido
  add(new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 0.8, R_LAB + 1.2, 0.3, 128), mats.frame), 0, 0.15, 0).receiveShadow = true;
  const fl = add(new THREE.Mesh(new THREE.CircleGeometry(R_LAB, 128), mats.floor), 0, 0.31, 0); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  // facciata di vetro e montanti
  add(new THREE.Mesh(new THREE.CylinderGeometry(R_LAB, R_LAB, H_FACADE, 128, 1, true), mats.facade), 0, H_FACADE / 2 + 0.3, 0);
  const mull = [];
  for (let a = 0; a < 360; a += 7.5) { if (a > 82 && a < 98) continue; const b = new THREE.BoxGeometry(0.07, H_FACADE, 0.12); b.rotateY(-rad(a)); b.translate(R_LAB * Math.cos(rad(a)), H_FACADE / 2 + 0.3, R_LAB * Math.sin(rad(a))); mull.push(b); }
  add(new THREE.Mesh(mergeGeometries(mull), mats.frame));
  { const kick = new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 0.03, R_LAB + 0.03, 0.55, 160, 1, true), mats.panel); kick.position.y = 0.58; lab.add(kick); }
  for (const y of [0.32, H_FACADE + 0.3]) { const t = add(new THREE.Mesh(new THREE.TorusGeometry(R_LAB, 0.07, 8, 160), mats.frame), 0, y, 0); t.rotation.x = Math.PI / 2; }
  // cupola di vetro con nervature
  const h = 3.8, Rs = (R_LAB * R_LAB + h * h) / (2 * h), th = Math.asin(R_LAB / Rs), cy = H_FACADE + 0.3 + h - Rs;
  add(new THREE.Mesh(new THREE.SphereGeometry(Rs, 96, 24, 0, Math.PI * 2, 0, th), mats.facade), 0, cy, 0);
  const sp = (u, v) => new THREE.Vector3(Rs * Math.sin(v) * Math.cos(u), Rs * Math.cos(v), Rs * Math.sin(v) * Math.sin(u));
  const tubes = [];
  for (let k = 0; k < 24; k++) { const u = (k / 24) * Math.PI * 2, pts = []; for (let q = 0; q <= 16; q++) pts.push(sp(u, (q / 16) * th)); tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.045, 6, false)); }
  for (const f of [0.25, 0.5, 0.75]) { const pts = []; for (let q = 0; q < 96; q++) pts.push(sp((q / 96) * Math.PI * 2, f * th)); tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.05, 6, true)); }
  const oculus = new THREE.TorusGeometry(Rs * Math.sin(0.25 * th) * 0.98, 0.09, 8, 96); oculus.rotateX(Math.PI / 2); oculus.translate(0, Rs * Math.cos(0.25 * th), 0); tubes.push(oculus);
  add(new THREE.Mesh(mergeAny(tubes), mats.frame), 0, cy, 0);
  // la V originale sulla sommità
  const topV = buildV({ glass: mats.heroGlass, depth: 3, tunnel: 0, edgeR: 0.06 }); topV.scale.setScalar(0.34); add(topV, 0, H_FACADE + h + 2.2, 0.0);
  // insegna: VITRALIA / WEB STUDIO e THE WEBSITE LAB sopra l'ingresso
  const sign = (w, hh, draw, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: canvasTex(1024, Math.round(1024 * hh / w), draw), transparent: true, toneMapped: false })); return add(m, 0, y, z); };
  // fascia di metallo anodizzato in cima alla facciata: l'insegna si legge su un fondo pieno (prima galleggiava sopra l'interno visto attraverso il vetro)
  const fasciaM = new THREE.MeshStandardMaterial({ color: 0x2a3a5c, roughness: 0.26, metalness: 0.85, envMapIntensity: 1.5 });
  add(new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 0.06, R_LAB + 0.06, 1.45, 192, 1, true), fasciaM), 0, H_FACADE + 0.3 - 0.725, 0);
  for (const y of [H_FACADE + 0.3 - 1.45, H_FACADE + 0.28]) { const ln = add(new THREE.Mesh(new THREE.TorusGeometry(R_LAB + 0.08, 0.018, 6, 240), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(1.6), toneMapped: false })), 0, y, 0); ln.rotation.x = Math.PI / 2; }
  // insegna curva, segue la facciata
  { const W = 8.4, a = W / (R_LAB + 0.1), tex = canvasTex(2048, 330, (c, w, hh) => { c.textAlign = 'center'; c.shadowColor = 'rgba(63,200,255,.55)'; c.shadowBlur = 24; c.font = '500 190px "Space Grotesk", sans-serif'; c.letterSpacing = '60px'; c.fillStyle = gradText(c, '', w / 2, 0, 1400); c.fillText('VITRALIA', w / 2 + 30, 200); c.shadowBlur = 0; c.font = '500 54px "Space Grotesk", sans-serif'; c.letterSpacing = '40px'; c.fillStyle = '#dfe9f8'; c.fillText('WEB STUDIO', w / 2 + 20, 292); });
    tex.anisotropy = 8; add(new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 0.1, R_LAB + 0.1, 1.35, 64, 1, true, -a / 2, a), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false })), 0, H_FACADE + 0.3 - 0.725, 0); }
  const panel = add(new THREE.Mesh(new RoundedBoxGeometry(5.2, 0.7, 0.08, 3, 0.12), mats.dark), 0, 3.55, R_LAB + 0.08);
  sign(5, 0.6, (c, w, hh) => { c.textAlign = 'center'; c.font = '500 64px "Space Grotesk", sans-serif'; c.letterSpacing = '16px'; c.fillStyle = '#eef4ff'; c.fillText('THE WEBSITE LAB', w / 2 + 8, 82); }, 3.55, R_LAB + 0.14);
  // dall'interno il pannello non è più un rettangolo vuoto: porta il motto dello studio
  { const m = sign(5, 0.6, (c, w, hh) => { c.textAlign = 'center'; c.font = '400 40px "JetBrains Mono", monospace'; c.letterSpacing = '12px'; c.fillStyle = '#7ff0e0'; c.fillText('STAY AHEAD · BUILD BEYOND', w / 2 + 6, 74); }, 3.55, R_LAB + 0.02); m.rotation.y = Math.PI; }
  // ingresso
  for (const x of [-1.9, 1.9]) add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 3, 0.18), mats.frame), x, 1.8, R_LAB);
  // pareti di vetro tra i reparti (l'atrio centrale e il corridoio d'ingresso restano aperti)
  const wall = (len, ang, rIn) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.1), mats.facade); m.position.copy(polar(rIn + len / 2, ang, 1.85)); m.rotation.y = -rad(ang); lab.add(m); const e = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), mats.frame); e.position.copy(polar(rIn + len / 2, ang, 3.4)); e.rotation.y = -rad(ang); lab.add(e); };
  wall(R_LAB - 5.6, 0, 5.4); wall(R_LAB - 5.6, 180, 5.4); wall(R_LAB - 5.6, 270, 5.4);
  // atrio: anello di luce, banco circolare
  const ringL = add(new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.018, 8, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(1.3), toneMapped: false })), 0, 4.6, 0); ringL.rotation.x = Math.PI / 2;
  // isola di comando al centro: piedistallo in grafite, piano di vetro con anello di luce, ologramma della Terra che ruota
  const isle = new THREE.Group(); isle.position.set(0, 0.31, -1.8); lab.add(isle);
  { const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 0.78, 72), mats.graphite); ped.position.y = 0.39; ped.castShadow = ped.receiveShadow = true; isle.add(ped);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.22, 0.08, 72), mats.dark); foot.position.y = 0.04; isle.add(foot);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.12, 0.1, 96), new THREE.MeshPhysicalMaterial({ color: 0x0a1222, roughness: 0.18, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 })); top.position.y = 0.83; isle.add(top);
    // mappa olografica sul piano: anelli concentrici, tacche, settori
    const map = new THREE.Mesh(new THREE.CircleGeometry(1.16, 96), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, map: canvasTex(1024, 1024, (c, w) => { c.translate(w / 2, w / 2); c.strokeStyle = 'rgba(95,230,215,.75)';
      for (const [r, lw] of [[480, 4], [400, 2], [300, 2], [190, 3], [90, 2]]) { c.lineWidth = lw; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); }
      for (let i = 0; i < 120; i++) { const a = (i / 120) * Math.PI * 2, l = i % 10 ? 14 : 34; c.lineWidth = i % 10 ? 2 : 4; c.beginPath(); c.moveTo(Math.cos(a) * 480, Math.sin(a) * 480); c.lineTo(Math.cos(a) * (480 - l), Math.sin(a) * (480 - l)); c.stroke(); }
      c.strokeStyle = 'rgba(95,170,255,.55)'; c.lineWidth = 26; for (const [a0, a1] of [[0.2, 1.1], [2.2, 2.9], [3.6, 5.2]]) { c.beginPath(); c.arc(0, 0, 350, a0, a1); c.stroke(); }
      c.fillStyle = 'rgba(160,240,255,.9)'; for (let i = 0; i < 14; i++) { const a = i * 2.39, r = 120 + (i * 37) % 260; c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 7, 0, Math.PI * 2); c.fill(); } }) }));
    map.rotation.x = -Math.PI / 2; map.position.y = 0.885; isle.add(map); isle.userData.map = map;
    for (const [y, r] of [[0.885, 1.255], [0.085, 1.2]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 160), mats.glow); ring.rotation.x = Math.PI / 2; ring.position.y = y; isle.add(ring); }
    // feritoie luminose verticali sulla colonna
    const slit = new THREE.BoxGeometry(0.018, 0.5, 0.01), sl = []; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, g2 = slit.clone(); g2.rotateX(-0.31); g2.translate(0, 0, 0.79); g2.rotateY(a); g2.translate(0, 0.4, 0); sl.push(g2); }
    isle.add(new THREE.Mesh(mergeAny(sl), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(1.4), toneMapped: false })));
    const holo = new THREE.Group(); holo.position.y = 2.0; isle.add(holo);
    holo.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.62, 2)), new THREE.LineBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(1.6), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    const dots = new THREE.BufferGeometry(), dp = [], gold = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < 700; i++) { const y = 1 - (i / 699) * 2, r = Math.sqrt(1 - y * y), a = i * gold; dp.push(Math.cos(a) * r * 0.6, y * 0.6, Math.sin(a) * r * 0.6); } dots.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
    holo.add(new THREE.Points(dots, new THREE.PointsMaterial({ color: new THREE.Color(0x9fe8ff).multiplyScalar(1.4), size: 0.022, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    for (const [r, tilt] of [[0.86, 0.35], [1.0, -0.5]]) { const o = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 4, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(1.8), transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false })); o.rotation.set(Math.PI / 2 + tilt, 0, tilt); holo.add(o); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.1, 1.1, 48, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { c: { value: new THREE.Color(PALETTE.teal) } },
      vertexShader: 'varying float vY;void main(){vY=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying float vY;void main(){gl_FragColor=vec4(c*1.3,.16*(1.-vY)*(1.-vY));}' }));
    beam.position.y = 1.44; isle.add(beam); lab.userData.holo = holo; lab.userData.holoMap = isle.userData.map; }
  // luci: una per reparto con il suo colore, una bianca nell'atrio
  const lights = {};
  for (const [k, d] of Object.entries(DEPTS)) {
    const mid = (d.phi[0] + d.phi[1]) / 2, l = new THREE.PointLight(d.color, mobile ? 40 : 55, 26, 2); l.position.copy(polar(11, mid, 5.2)); lab.add(l); lights[k] = l;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R_LAB - 0.5, 0.035, 8, 64, rad(d.phi[1] - d.phi[0])), new THREE.MeshBasicMaterial({ color: d.color.clone().multiplyScalar(2.4), toneMapped: false }));
    arc.rotation.x = -Math.PI / 2; arc.rotation.z = -rad(d.phi[1]); arc.position.y = H_FACADE + 0.1; lab.add(arc); d.arc = arc;
  }
  // fasci di luce dalla cupola su ogni reparto (scenografia): cono additivo che sfuma verso il basso e ai bordi
  const shaftMat = (col) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { c: { value: col.clone() } },
    vertexShader: 'varying vec2 vU;varying vec3 vN;varying vec3 vV;void main(){vU=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 c;varying vec2 vU;varying vec3 vN;varying vec3 vV;void main(){float e=pow(abs(dot(vN,vV)),1.6);gl_FragColor=vec4(c,.075*e*smoothstep(0.,.9,vU.y));}' });
  for (const [k, d] of Object.entries(DEPTS)) { const mid = (d.phi[0] + d.phi[1]) / 2, sh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 3.4, 6.4, 40, 1, true), shaftMat(d.color)); sh.position.copy(polar(11.4, mid, 3.5)); lab.add(sh); }
  for (const k of ['start', 'business']) { const d = DEPTS[k], rg = new THREE.Mesh(new THREE.RingGeometry(8.4, 15.9, 72, 1, -rad(d.phi[1] - 3), rad(d.phi[1] - d.phi[0] - 6)), mats.carpet); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.315; rg.receiveShadow = true; lab.add(rg); }
  { const d = DEPTS.custom, rug = new THREE.Mesh(new THREE.CircleGeometry(3.3, 64), mats.carpet); rug.rotation.x = -Math.PI / 2; rug.position.copy(polar(11, (d.phi[0] + d.phi[1]) / 2, 0.315)); rug.receiveShadow = true; lab.add(rug); }
  const lobbyLight = new THREE.PointLight(0xeaf2ff, mobile ? 30 : 45, 18, 2); lobbyLight.position.set(0, 4.2, 0); lab.add(lobbyLight);
  // piante, poche
  const leafG = (() => { const g = new THREE.SphereGeometry(0.5, 10, 6); g.scale(0.15, 0.014, 0.5); g.translate(0, 0, 0.5); return g; })();
  const plant = (x, z, seed) => {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.19, 0.6, 40), mats.pot), x, 0.61, z);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.24, 24).rotateX(-Math.PI / 2), mats.dark), x, 0.9, z);
    const lv = [];
    for (let k = 0; k < 30; k++) { const g = leafG.clone(), a = k * 2.39996 + seed, up = 0.35 + rnd(k + seed * 7) * 0.9, len = 0.7 + rnd(k * 3 + seed) * 0.6;
      g.scale(1, 1, len); g.rotateX(-up); g.rotateY(a); g.translate(0, 0.02 * k, 0); lv.push(g); }
    const m = add(new THREE.Mesh(mergeAny(lv), mats.leaf), x, 0.9, z); m.castShadow = true;
  };
  [[-15.5, 6], [15.5, 6], [6, -15.5], [-6, -15.5]].forEach(([x, z], i) => plant(x, z, i * 1.7));

  // ---------- postazioni, dai dati ----------
  const seats = {};
  const outward = (phi) => Math.atan2(-Math.cos(rad(phi)), -Math.sin(rad(phi)));
  const placeArc = (k, list, radii) => {
    const d = DEPTS[k], per = Math.ceil(list.length / radii.length); let i = 0;
    for (const r of radii) for (let j = 0; j < per && i < list.length; j++, i++) {
      const phi = d.phi[0] + (d.phi[1] - d.phi[0]) * ((j + 0.5) / per);
      const ws = workstation(mats, { occupied: list[i].status !== 'free', screen: siteScreen(d.color.getStyle()), accent: d.color.getHex(), phase: i % 3 });
      ws.g.position.copy(polar(r, phi, 0.31)); ws.g.rotation.y = outward(phi); lab.add(ws.g);
      const b = seatBadge(mats, list[i].id, list[i].status === 'free'); b.position.set(0, 1.72, 0.35); ws.g.add(b);
      seats[k].push({ ...ws, k, slot: list[i], phi, r, badge: b });
    }
  };
  for (const k of Object.keys(DEPTS)) seats[k] = [];
  placeArc('start', data.slots.start || [], [9.6, 13.8]);
  placeArc('business', data.slots.business || [], [10.2, 14.2]);
  // Premium: suite di vetro private
  (data.slots.premium || []).forEach((slot, i, arr) => {
    const d = DEPTS.premium, phi = d.phi[0] + (d.phi[1] - d.phi[0]) * ((i + 0.5) / arr.length), c = polar(12.2, phi, 0.31);
    const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3, 3.6), mats.facade); box.position.copy(c).setY(1.85); box.rotation.y = outward(phi); lab.add(box);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.4 })); e.position.copy(box.position); e.rotation.copy(box.rotation); lab.add(e);
    const ws = workstation(mats, { occupied: slot.status !== 'free', screen: siteScreen(d.color.getStyle()), accent: d.color.getHex(), phase: i % 3 }); ws.g.position.copy(c); ws.g.rotation.y = outward(phi); lab.add(ws.g);
    const b = seatBadge(mats, slot.id, slot.status === 'free'); b.position.set(0, 1.72, 0.35); ws.g.add(b);
    seats.premium.push({ ...ws, k: 'premium', slot, phi, r: 12.2, badge: b });
  });
  // Su misura: salotto con grande schermo
  {
    const d = DEPTS.custom, mid = (d.phi[0] + d.phi[1]) / 2, c = polar(11, mid, 0.31);
    // divano modulare curvo: basamento in grafite sospeso con luce sotto, cuscini di seduta e schienale in tessuto chiaro
    const n = 7, span = 168, baseG = [], cushG = [], backG = [];
    for (let i = 0; i < n; i++) {
      const th = mid + 180 + (i - (n - 1) / 2) * (span / (n - 1)), m = new THREE.Matrix4().compose(polar(2.25, th, 0.31).add(c).setY(0.31), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), outward(th)), new THREE.Vector3(1, 1, 1));
      baseG.push(box(1.02, 0.2, 0.84, 0, 0.17, 0, 0.03).applyMatrix4(m));
      cushG.push(box(0.98, 0.16, 0.7, 0, 0.35, 0.05, 0.07).applyMatrix4(m));
      backG.push(box(1.12, 0.46, 0.22, 0, 0.6, -0.33, 0.09).applyMatrix4(m));
      if (i === 0 || i === n - 1) backG.push(box(0.2, 0.32, 0.82, (i ? 1 : -1) * 0.56, 0.47, 0, 0.08).applyMatrix4(m)); // braccioli alle estremità
    }
    const sb = new THREE.Mesh(mergeAny(baseG), mats.graphite), sc = new THREE.Mesh(mergeAny(cushG), mats.cushion), sbk = new THREE.Mesh(mergeAny(backG), mats.cushion); sb.castShadow = sc.castShadow = sbk.castShadow = true; lab.add(sb, sc, sbk);
    const under = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.02, 6, 120, rad(span + 14)), mats.glow); under.rotation.x = -Math.PI / 2; under.rotation.z = -rad(mid + 180 + (span + 14) / 2); under.position.copy(c).setY(0.33); lab.add(under);
    // tavolino: piano di vetro su piedistallo in grafite, bordo luminoso
    const tp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.4, 32), mats.graphite); tp.position.copy(c).setY(0.51); lab.add(tp);
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.035, 64), mats.facade); tb.position.copy(c).setY(0.73); lab.add(tb);
    const tr2 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.012, 6, 120), mats.glow); tr2.rotation.x = Math.PI / 2; tr2.position.copy(c).setY(0.73); lab.add(tr2);
    const scrP = polar(16.6, mid, 2.1), scr = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.4), new THREE.MeshBasicMaterial({ map: siteScreen(d.color.getStyle(), tr('packages', 'custom', 'name', 'Su misura')), toneMapped: false })); scr.position.copy(scrP); scr.lookAt(new THREE.Vector3(0, 2.1, 0)); lab.add(scr);
    (data.slots.custom || []).forEach((slot, i) => {
      const phi = mid + (i - 0.5) * 16, ws = workstation(mats, { occupied: slot.status !== 'free', screen: siteScreen(d.color.getStyle(), tr('packages', 'custom', 'name', 'Su misura')), accent: d.color.getHex(), phase: i % 3 });
      ws.g.position.copy(polar(14.2, phi, 0.31)); ws.g.rotation.y = outward(phi); lab.add(ws.g); const b = seatBadge(mats, slot.id, slot.status === 'free'); b.position.set(0, 1.72, 0.35); ws.g.add(b); seats.custom.push({ ...ws, k: 'custom', slot, phi, r: 14.2, badge: b });
    });
  }
  // persone che camminano nell'atrio
  const walkers = [];
  // luci a terra attorno al basamento e anello luminoso sotto le schede: il laboratorio si legge di notte
  const dotG = new THREE.SphereGeometry(0.09, 10, 8), dotM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xcfe6ff).multiplyScalar(3), toneMapped: false });
  const dots = new THREE.InstancedMesh(dotG, dotM, 48); const mm = new THREE.Matrix4();
  for (let i = 0; i < 48; i++) { mm.setPosition(polar(R_LAB + 2.2, i * 7.5 + 3.75, 0.1)); dots.setMatrixAt(i, mm); } lab.add(dots);
  const crown = add(new THREE.Mesh(new THREE.TorusGeometry(R_LAB - 0.15, 0.05, 8, 200), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(2.6), toneMapped: false })), 0, H_FACADE + 0.15, 0); crown.rotation.x = Math.PI / 2;
  const base = add(new THREE.Mesh(new THREE.TorusGeometry(R_LAB + 1.05, 0.04, 8, 200), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(2.2), toneMapped: false })), 0, 0.3, 0); base.rotation.x = Math.PI / 2;
  const stage = add(new THREE.Mesh(new THREE.RingGeometry(3.05, 3.12, 160, 1, Math.PI * 0.2, Math.PI * 0.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(2.5), toneMapped: false, side: THREE.DoubleSide })), 0, 0.33, -0.6); stage.rotation.x = -Math.PI / 2;
  lab.traverse((o) => { if (o.isMesh && !mobile) { o.castShadow = o.castShadow || false; } });
  return { lab, seats, lights, walkers };
}

// ---------- le quattro schede di vetro nell'atrio ----------
const ICON = {
  start: (c, x, y, s) => { c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x + s * 0.45, y - s * 0.4, x + s * 0.3, y + s * 0.4); c.lineTo(x - s * 0.3, y + s * 0.4); c.quadraticCurveTo(x - s * 0.45, y - s * 0.4, x, y - s); c.stroke(); c.beginPath(); c.arc(x, y - s * 0.2, s * 0.14, 0, 7); c.stroke(); },
  business: (c, x, y, s) => { [0.35, 0.65, 1].forEach((hh, i) => c.strokeRect(x - s * 0.6 + i * s * 0.45, y + s * 0.5 - s * hh, s * 0.28, s * hh)); },
  premium: (c, x, y, s) => { c.beginPath(); c.moveTo(x - s * 0.7, y - s * 0.25); c.lineTo(x - s * 0.35, y - s * 0.6); c.lineTo(x + s * 0.35, y - s * 0.6); c.lineTo(x + s * 0.7, y - s * 0.25); c.lineTo(x, y + s * 0.6); c.closePath(); c.moveTo(x - s * 0.7, y - s * 0.25); c.lineTo(x + s * 0.7, y - s * 0.25); c.stroke(); },
  custom: (c, x, y, s) => { [-0.35, 0, 0.35].forEach((o) => { c.beginPath(); c.moveTo(x - s * 0.6, y + o * s); c.lineTo(x, y + o * s - s * 0.3); c.lineTo(x + s * 0.6, y + o * s); c.lineTo(x, y + o * s + s * 0.3); c.closePath(); c.stroke(); }); },
};
let _glow = null;
const GLOW = () => _glow || (_glow = canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.45, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }));
export function buildCards(lab, mats, packages) {
  const keys = ['start', 'business', 'premium', 'custom'], cards = {};
  keys.forEach((k, i) => {
    const p = packages[k];
    const tag = glassTag(mats, 1.55, 2.0, (c, w, h) => {
      // fondo scuro sfumato: il testo si legge sempre, qualunque cosa ci sia dietro il vetro
      const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, 'rgba(10,26,46,.62)'); bg.addColorStop(1, 'rgba(6,14,30,.78)'); c.fillStyle = bg; c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 70); c.fill();
      c.strokeStyle = 'rgba(63,224,204,.85)'; c.lineWidth = 5; c.shadowColor = '#3fe0cc'; c.shadowBlur = 26; c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 70); c.stroke();
      // mirini agli angoli, come la carta d'imbarco
      c.shadowBlur = 0; c.strokeStyle = 'rgba(127,240,224,.7)'; c.lineWidth = 4; const m = 46, L = 34;
      for (const [x, y, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { c.beginPath(); c.moveTo(x, y + sy * L); c.lineTo(x, y); c.lineTo(x + sx * L, y); c.stroke(); }
      c.textAlign = 'center'; c.fillStyle = 'rgba(127,240,224,.9)'; c.font = '500 30px "JetBrains Mono", monospace'; c.letterSpacing = '8px'; c.fillText(`0${i + 1}`, w / 2 + 4, h * 0.13); c.letterSpacing = '0px';
      c.shadowColor = '#3fe0cc'; c.shadowBlur = 18; c.strokeStyle = '#7ff0e0'; c.lineWidth = 9; c.lineJoin = 'round'; ICON[k](c, w / 2, h * 0.32, 70); c.shadowBlur = 0;
      c.fillStyle = '#ffffff'; c.font = '500 72px "Space Grotesk", sans-serif'; c.fillText(p.name, w / 2, h * 0.6);
      const ln = c.createLinearGradient(w * 0.3, 0, w * 0.7, 0); ln.addColorStop(0, 'rgba(47,107,255,0)'); ln.addColorStop(0.5, 'rgba(63,224,204,.9)'); ln.addColorStop(1, 'rgba(47,107,255,0)'); c.fillStyle = ln; c.fillRect(w * 0.3, h * 0.655, w * 0.4, 3);
      c.fillStyle = 'rgba(235,242,255,.92)'; c.font = '500 40px "JetBrains Mono", monospace'; c.fillText(p.priceLabel, w / 2, h * 0.75);
    });
    const x = (i - 1.5) * 1.95, z = 2.4 - Math.abs(i - 1.5) * 0.55;
    tag.position.set(x, 1.75, z); tag.rotation.y = -(i - 1.5) * 0.16; lab.add(tag);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, 0.4), new THREE.MeshBasicMaterial({ visible: false })); tag.add(hit);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.1), new THREE.MeshBasicMaterial({ map: GLOW(), color: new THREE.Color(PALETTE.teal).multiplyScalar(0.9), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.position.z = -0.12; tag.add(glow); tag.userData.glow = glow;
    cards[k] = { tag, hit, base: tag.position.clone() };
  });
  return cards;
}

// ---------- razzo DEPLOY WEBSITES e torre di lancio ----------
export function buildRocket(lab, mats, mobile) {
  const R = new THREE.Group(); R.position.copy(ROCKET_AT); lab.add(R);
  const padSide = new THREE.MeshStandardMaterial({ color: 0x5a5d63, roughness: 0.85, metalness: 0.1 }), padTop = new THREE.MeshStandardMaterial({ map: photoTex('pad', mobile), roughness: 0.9, metalness: 0.05, color: 0xd6d8dc });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.6, 1.2, 96), [padSide, padTop, padSide]); pad.position.y = -0.1; pad.receiveShadow = true; R.add(pad);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.05, 8, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(2), toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.52; R.add(ring);
  // torre a traliccio
  const tw = new THREE.Group(); tw.position.set(-3.2, 0.5, 0); R.add(tw); const tg = [];
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const b = new THREE.BoxGeometry(0.12, 14, 0.12); b.translate(x, 7, z); tg.push(b); }
  for (let y = 1; y < 14; y += 1.4) { for (const [ax, az, len, rot] of [[0, -0.6, 1.2, 0], [0, 0.6, 1.2, 0], [-0.6, 0, 1.2, Math.PI / 2], [0.6, 0, 1.2, Math.PI / 2]]) { const b = new THREE.BoxGeometry(len, 0.06, 0.06); b.rotateY(rot); b.translate(ax, y, az); tg.push(b); } const d = new THREE.BoxGeometry(1.6, 0.05, 0.05); d.rotateZ(0.9); d.translate(0, y + 0.7, -0.6); tg.push(d); }
  for (const y of [5, 9.5]) { const a = new THREE.BoxGeometry(2.4, 0.1, 0.1); a.translate(1.6, y, 0); tg.push(a); }
  tw.add(new THREE.Mesh(mergeGeometries(tg), mats.frame));
  // il razzo
  const rocket = new THREE.Group(); rocket.position.y = 0.5; R.add(rocket);
  const hullImg = new Image(); hullImg.src = `assets/tex/hull${mobile ? '-m' : ''}.jpg`;
  const drawHull = (c, w, h) => {
    c.fillStyle = '#eef1f5'; c.fillRect(0, 0, w, h);
    if (hullImg.complete && hullImg.naturalWidth) {
      // pannelli in tessere quasi quadrate; la fuliggine solo nell'ultima fila in basso
      const tw = w / 2, th = h / 4, sw = hullImg.naturalWidth, sh = hullImg.naturalHeight;
      for (let r = 0; r < 4; r++) for (let q = 0; q < 2; q++) { const last = r === 3; c.drawImage(hullImg, 0, last ? 0 : 0, sw, last ? sh : sh * 0.74, q * tw, r * th, tw, th); }
    }
    const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, PALETTE.blue); g.addColorStop(1, PALETTE.teal); c.fillStyle = g; c.fillRect(0, h * 0.9, w, 40); c.fillRect(0, h * 0.345, w, 16);
    c.save(); c.translate(w * 0.25, h * 0.655); c.rotate(-Math.PI / 2); c.font = '600 72px "Space Grotesk", sans-serif'; c.letterSpacing = '16px'; c.fillStyle = '#16203b'; c.textAlign = 'center'; c.fillText('DEPLOY WEBSITES', 0, 36); c.restore();
    // la V del logo (stessa sagoma, in scala) sopra la scritta
    const vs = 0.08, ox = w * 0.25 - 845 * vs, oy = h * 0.37 - 278 * vs; const vg = c.createLinearGradient(ox, 0, ox + 1690 * vs, 0); vg.addColorStop(0, PALETTE.blue); vg.addColorStop(0.5, PALETTE.azure); vg.addColorStop(1, PALETTE.teal);
    c.fillStyle = vg; c.beginPath(); [[65, 278], [497, 278], [845, 1180], [1193, 278], [1625, 278], [1029, 1822], [662, 1822]].forEach(([x, y], i) => (i ? c.lineTo(ox + x * vs, oy + y * vs) : c.moveTo(ox + x * vs, oy + y * vs))); c.closePath(); c.fill();
  };
  const tex = canvasTex(1024, 2048, drawHull);
  hullImg.onload = () => { drawHull(tex.image.getContext('2d'), 1024, 2048); tex.needsUpdate = true; };
  const prof = [[0, 0], [0.62, 0], [0.7, 0.4], [0.7, 6.2], [0.6, 7.2], [0.4, 8.1], [0.16, 8.8], [0, 9.0]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 })); body.position.y = 1.2; body.castShadow = true; rocket.add(body);
  const win = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.06, 10, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(1.8), toneMapped: false })); win.rotation.x = Math.PI / 2; win.position.y = 7.6; rocket.add(win);
  // alette a freccia, profilate e smussate (prima erano scatole piatte)
  { const sh = new THREE.Shape(); sh.moveTo(0, 0.25); sh.lineTo(0, 3.1); sh.quadraticCurveTo(0.55, 2.1, 1.05, 0.55); sh.lineTo(1.12, -0.05); sh.quadraticCurveTo(0.6, 0.02, 0, 0.25);
    const fg = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 16 }); fg.translate(0, 0, -0.035);
    const finMat = [new THREE.MeshPhysicalMaterial({ color: PALETTE.blue, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12 }), new THREE.MeshPhysicalMaterial({ color: PALETTE.teal, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12 })];
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4, f = new THREE.Mesh(fg, finMat[i % 2]); f.position.set(Math.cos(a) * 0.62, 1.0, Math.sin(a) * 0.62); f.rotation.y = -a; f.castShadow = true; rocket.add(f); } }
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.55, 0.6, 32, 1, true), mats.frame); noz.position.y = 0.95; rocket.add(noz);
  // fiamma e luce del motore
  const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float t;uniform float k;varying vec2 vUv;void main(){float y=vUv.y;float n=sin(y*40.-t*30.)*.06+sin(y*13.+t*17.)*.05;float core=smoothstep(.0,.9,y)*(1.-abs(vUv.x-.5)*2.);vec3 c=mix(vec3(.45,.75,1.),vec3(1.,.97,.9),pow(y,3.));gl_FragColor=vec4(c*1.8,clamp(core+n,0.,1.)*k*pow(y,.6));}' });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.62, 9, 32, 1, true), flameMat); flame.rotation.x = Math.PI; flame.position.y = -3.8; rocket.add(flame);
  // fari della rampa, come nelle basi di lancio vere: illuminano lo scafo di notte
  for (const [x, z, c] of [[-9, 11, 0xfff2dd], [10, 9, 0xdfefff]]) { const f = new THREE.SpotLight(c, 260, 45, 0.42, 0.7, 1.6); f.position.set(x, 13, z); f.target.position.set(0, 5, 0); R.add(f, f.target); }
  const engineLight = new THREE.PointLight(0x9fd0ff, 0, 60, 2); engineLight.position.y = -0.5; rocket.add(engineLight);
  // fumo
  const smokeTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(225,228,236,.85)'); g.addColorStop(1, 'rgba(225,228,236,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const smoke = []; for (let i = 0; i < (mobile ? 40 : 90); i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false, color: 0xd8dde6 })); s.position.set(0, 0.8, 0); R.add(s); smoke.push({ s, a: rnd(i) * Math.PI * 2, v: 0.5 + rnd(i + 1) * 1.3, d: rnd(i + 2) * 0.8 }); }
  return { group: R, rocket, flameMat, engineLight, smoke };
}

export { vShape, buildV, buildTunnel };
