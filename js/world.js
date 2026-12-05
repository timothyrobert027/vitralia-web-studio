// Il mondo unico: spazio, Terra, Luna, il laboratorio circolare, il razzo. Tutto nella stessa scena, nella stessa luce.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from './vendor/jsm/utils/BufferGeometryUtils.js';
import { buildV, buildTunnel, vShape } from './vgeometry.js';
import { Reflector } from './vendor/jsm/Reflector.js';
import { PALETTE, C, logoGradient } from './palette.js';
import { t, tr } from './i18n.js';
import { buildAirlock, buildCrew } from './airlock.js';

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
const PHONE_2K = new Set(['regolith', 'regolith-h', 'terrain', 'sky']); // sul telefono restano nitidi Luna e cielo (le superfici più grandi sullo schermo)
const _photoSrc = new Map(); // una sola immagine (e una sola copia sulla scheda grafica) per nome, anche se usata più volte
export function photoTex(name, mobile, { rep = [1, 1], srgb = true } = {}) {
  let e = _photoSrc.get(name), t;
  if (!e) { e = { all: [], ok: false }; _photoSrc.set(name, e); // telefono: versione 1K, la memoria dell'iPhone è limitata
    t = e.base = _ld.load(`assets/tex/${name}${TEXQ === 'm' || (mobile && !PHONE_2K.has(name)) ? '-m' : ''}.jpg`, () => { e.ok = true; for (const c of e.all) c.needsUpdate = true; });
  } else { t = e.base.clone(); if (e.ok) t.needsUpdate = true; }
  e.all.push(t);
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

// texture del laboratorio realistico (seconda serie Higgsfield): un solo file in memoria per nome, anche se usato con ripetizioni diverse;
// su telefono sempre la versione da 1K. Se il file manca, il materiale resta del suo colore.
const _shared = new Map();
export function labTex(name, mobile, { rep = [1, 1], srgb = true, wrap = true, small = false } = {}) {
  let e = _shared.get(name), t;
  if (!e) { e = { all: [], ok: false }; _shared.set(name, e);
    t = e.base = _ld.load(`assets/tex/${name}${mobile || TEXQ === 'm' ? (small ? '-s' : '-m') : ''}.jpg`, () => { e.ok = true; for (const c of e.all) c.needsUpdate = true; }, undefined, () => {});
  } else { t = e.base.clone(); if (e.ok) t.needsUpdate = true; }
  e.all.push(t);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep[0], rep[1]); t.anisotropy = 8;
  return t;
}
// schermate di siti veri sui monitor: quattro immagini condivise da tutte le postazioni
const SCREENS = ['pantalla-restaurante', 'pantalla-peluqueria', 'pantalla-taller', 'pantalla-tienda'];
let _scr = null;
export function screenPhoto(i, mobile) {
  if (!_scr) _scr = SCREENS.map((n) => labTex(n, mobile, { wrap: false }));
  return _scr[((i % 4) + 4) % 4];
}
// quando il monitor del modello 3D è più largo di 16:9, la schermata si ritaglia in altezza invece di deformarsi
export function cropScreens(aspect) { if (!_scr) return; const k = Math.min(1, (16 / 9) / aspect); for (const t of _scr) { t.repeat.set(1, k); t.offset.set(0, (1 - k) / 2); } }

// ---------- texture disegnate in codice ----------
export function canvasTex(w, h, draw, { srgb = true, repeat = 0 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function gradText(ctx, text, x, y, w) { const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, PALETTE.blue); g.addColorStop(0.5, PALETTE.azure); g.addColorStop(1, PALETTE.teal); return g; }
// schermata di un sito sui monitor
export const siteScreen = (accent = PALETTE.azure, title = '') => canvasTex(512, 320, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#0b1636'); g.addColorStop(1, '#0d2f4d'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, 0, w, 26); ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(16 + i * 14, 13, 4, 0, 7); c.fill(); });
  c.fillStyle = '#eef4ff'; c.font = '600 30px Inter, -apple-system, system-ui, sans-serif'; c.fillText(title || t('yourSite'), 28, 86);
  c.fillStyle = 'rgba(238,244,255,.5)'; c.fillRect(28, 104, 220, 8); c.fillRect(28, 120, 170, 8);
  const b = c.createLinearGradient(28, 0, 160, 0); b.addColorStop(0, PALETTE.blue); b.addColorStop(1, PALETTE.teal); c.fillStyle = b; c.beginPath(); c.roundRect(28, 140, 120, 30, 15); c.fill();
  const m = c.createLinearGradient(300, 50, 490, 180); m.addColorStop(0, accent); m.addColorStop(1, '#0d2f4d'); c.fillStyle = m; c.beginPath(); c.roundRect(300, 50, 186, 130, 10); c.fill();
  c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.moveTo(320, 165); c.lineTo(370, 100); c.lineTo(410, 140); c.lineTo(440, 110); c.lineTo(470, 165); c.fill();
  for (let i = 0; i < 3; i++) { c.fillStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.roundRect(28 + i * 156, 204, 140, 90, 8); c.fill(); }
});

// ---------- ambiente per i riflessi del vetro: studio scuro con strisce di luce blu, azzurro, verde acqua e bianco ----------
export function makeEnvironment(renderer, mobile, onPhoto) {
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
  // quando arriva il panorama fotografico del laboratorio, i riflessi si rifanno con quello (le strisce di luce del marchio restano sopra)
  if (onPhoto) _ld.load(`assets/tex/entorno-lab${mobile ? '-m' : ''}.jpg`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; room.material = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, color: new THREE.Color(1.2, 1.2, 1.2) }); room.scale.x = -1;
    const pm2 = new THREE.PMREMGenerator(renderer), e2 = pm2.fromScene(s, 0.02).texture; pm2.dispose(); t.dispose(); onPhoto(e2);
  }, undefined, () => {});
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
    facade: new THREE.MeshPhysicalMaterial({ color: 0xd2ebe6, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ map: photoTex('alu', mobile), color: 0xe6ebf2, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.2 }),
    white: new THREE.MeshStandardMaterial({ color: 0xd9dfe8, roughness: 0.3, metalness: 0.05, envMapIntensity: 1 }),
    // pavimento: pietra scura lucidata; è semitrasparente perché sotto c'è uno specchio vero che riflette il laboratorio
    floor: new THREE.MeshStandardMaterial({ map: labTex('suelo-lab', mobile, { rep: [5, 5] }), color: 0xd4d9e2, roughness: mobile ? 0.78 : 0.55, metalness: 0, envMapIntensity: mobile ? 0.3 : 0.5, transparent: !mobile, opacity: mobile ? 1 : 0.93 }), // riflesso appena accennato: deve dare profondità, non abbagliare
    dark: new THREE.MeshStandardMaterial({ color: 0x1b2135, roughness: 0.45, metalness: 0.2 }),
    // arredi realistici: rovere, tessuto, moquette, pannelli (texture generate con Higgsfield, assets/tex)
    oak: new THREE.MeshStandardMaterial({ map: photoTex('oak', mobile, { rep: [1, 1] }), color: 0xffffff, roughness: 0.48, metalness: 0, envMapIntensity: 0.8 }),
    fabric: new THREE.MeshStandardMaterial({ map: mobile ? null : labTex('tejido-sofa', mobile, { rep: [2, 2] }), color: 0xffffff, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }),
    carpet: new THREE.MeshStandardMaterial({ map: photoTex('carpet', mobile, { rep: [6, 6] }), color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.2 }),
    panel: new THREE.MeshStandardMaterial({ map: labTex('pared-lab', mobile, { rep: [26, 0.125], small: true }), color: 0xe9edf2, roughness: 0.6, metalness: 0.1, envMapIntensity: 0.9 }),
    // struttura in titanio scuro satinato (montanti, nervature della cupola), scafo ceramico esterno, metallo scuro spazzolato
    titan: new THREE.MeshStandardMaterial({ map: labTex('estructura-cupula', mobile, { rep: [6, 0.5], small: true }), color: 0xdfe6f0, roughness: 0.38, metalness: 0.8, envMapIntensity: 1.25 }),
    hull: new THREE.MeshStandardMaterial({ map: labTex('fachada-lab', mobile, { rep: [60, 0.111], small: true }), color: 0xe4e8ee, roughness: 0.62, metalness: 0.08, envMapIntensity: 0.8 }),
    hullB: new THREE.MeshStandardMaterial({ map: labTex('fachada-lab', mobile, { rep: [40, 0.222], small: true }), color: 0xe4e8ee, roughness: 0.62, metalness: 0.08, envMapIntensity: 0.8 }),
    darkMetal: new THREE.MeshStandardMaterial({ map: labTex('metal-oscuro', mobile, { rep: [1, 3], small: true }), color: 0xffffff, roughness: 0.42, metalness: 0.75, envMapIntensity: 1.2 }),
    satin: new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.38, metalness: 0, envMapIntensity: 0.9 }),
    screenBezel: new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.25, metalness: 0.4, envMapIntensity: 1.2 }),
    pot: new THREE.MeshStandardMaterial({ color: 0x5b5752, roughness: 0.85, metalness: 0 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x3f7a4a, roughness: 0.6, metalness: 0, side: THREE.DoubleSide }),
    navy: new THREE.MeshStandardMaterial({ color: 0x1b2a55, roughness: 0.65 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd9c4b4, roughness: 0.7 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f6b46, roughness: 0.85 }),
  };
}

// ---------- cielo: stelle, Terra con atmosfera, orbita e sito ----------
export function buildSpace(scene, mobile) {
  // il cielo: panorama a 360° con la Via Lattea (segue la camera, quindi è sempre "infinitamente" lontano)
  const sky = photoTex('sky', mobile); sky.wrapT = THREE.ClampToEdgeWrapping; if (mobile) { sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; } // telefono: il cielo occupa sempre lo sfondo intero, i livelli ridotti non servono (un quarto di memoria in meno)
  const stars = new THREE.Mesh(new THREE.SphereGeometry(9500, 64, 32), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, color: 0xd8d8d8 }));
  stars.renderOrder = -10; stars.frustumCulled = false; scene.add(stars);

  // Terra: NASA Blue Marble (giorno) e Earth at Night (città), immagini di pubblico dominio
  const ld = new THREE.TextureLoader(), sfx = mobile ? '-2k' : '';
  const tex = ld.load(`assets/earth/day${sfx}.jpg`), lights = ld.load(`assets/earth/night${sfx}.jpg`);
  tex.colorSpace = THREE.SRGBColorSpace; lights.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = lights.anisotropy = 8;
  // nuvole (si spostano piano) e maschera dei mari per il riflesso del sole: NASA, pubblico dominio (pacchetto three-globe)
  const clouds = ld.load(`assets/earth/clouds${mobile ? '-2k' : ''}.jpg`), water = ld.load('assets/earth/water.jpg'); clouds.wrapS = THREE.RepeatWrapping; clouds.anisotropy = 8;
  // un solo shader: giorno (Blue Marble) illuminato da un sole radente, città accese sul lato in ombra, bordo con riflesso atmosferico
  const ES = new THREE.Vector3(-0.62, 0.42, 0.66).normalize();
  const earthMat = new THREE.ShaderMaterial({ uniforms: { day: { value: tex }, night: { value: lights }, clouds: { value: clouds }, water: { value: water }, ct: { value: 0 }, sun: { value: ES }, k: { value: 1 }, rim: { value: new THREE.Color(PALETTE.azure) } },
    vertexShader: 'varying vec2 vUv;varying vec3 wn;varying vec3 wp;void main(){vUv=uv;wn=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D day;uniform sampler2D night;uniform sampler2D clouds;uniform sampler2D water;uniform float ct;uniform vec3 sun;uniform float k;uniform vec3 rim;varying vec2 vUv;varying vec3 wn;varying vec3 wp;
      void main(){vec3 n=normalize(wn);float d=dot(n,sun);float lit=smoothstep(-.12,.35,d);
        vec3 dc=texture2D(day,vUv).rgb;
        vec3 nc=texture2D(night,vUv).rgb*vec3(1.,.82,.6)*3.2*k;
        vec3 v=normalize(cameraPosition-wp);float f=pow(1.-max(dot(n,v),0.),3.);
        vec2 cu=vUv+vec2(ct,0.);float cl=texture2D(clouds,cu).r;float sh=texture2D(clouds,cu+vec2(.0035,.0015)).r; // nuvole e la loro ombra sul suolo
        float sea=texture2D(water,vUv).r;float sp=pow(max(dot(reflect(-sun,n),v),0.),38.)*sea*(1.-cl);           // il sole si specchia sui mari
        dc*=1.-.42*sh*lit;
        vec3 c=dc*(.02+1.15*lit)+vec3(1.,.93,.8)*sp*.9*lit+nc*(1.-smoothstep(-.25,.1,d))*(1.-.75*cl);
        c=mix(c,vec3(.9,.94,1.)*(.03+.78*lit)*(.72+.28*cl),smoothstep(.12,.95,cl)*.86); // nuvole con volume: mai bianco bruciato
        c+=rim*f*(.25+.9*lit);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH.r, 128, 64), earthMat); earth.position.copy(EARTH.c); earth.rotation.set(-0.3, -1.84, 0); scene.add(earth); // l'Europa (e la Svizzera) verso la camera nel finale
  earth.onBeforeRender = () => { earthMat.uniforms.ct.value = (performance.now() / 1000) * 0.0005; };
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
  // suolo vicino al laboratorio: regolite fotografica a grana fine, che sfuma nel terreno lontano; davanti all'ingresso, le tracce di rover e stivali
  { const patch = (w, l, sx, sz, cx, cz, tile, tex, alpha, lift) => {
      const g = new THREE.PlaneGeometry(w, l, sx, sz).rotateX(-Math.PI / 2).translate(cx, 0, cz), p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sqrt(MOON_R * MOON_R - x * x - z * z) - MOON_R + lift); uv.setXY(i, x / tile, z / tile); col.set([1, 1, 1, alpha(x, z)], i * 4); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: labTex(tex, mobile), bumpMap: mobile ? null : labTex(tex, mobile, { srgb: true }), bumpScale: 1.6, color: 0xa9acb3, roughness: 1, metalness: 0, vertexColors: true, transparent: true, depthWrite: false }));
      m.position.copy(LAB); m.receiveShadow = !mobile; m.renderOrder = -1; scene.add(m); return m; };
    const ss = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
    ground.userData.near = patch(104, 104, 40, 40, 0, 0, 4.5, 'suelo-lunar', (x, z) => 0.85 * (1 - ss(25, 50, Math.hypot(x, z))), 0.05);
    ground.userData.tracks = patch(11, 46, 6, 24, 0, R_LAB + 24, 5.5, 'suelo-lunar-huellas', (x, z) => (1 - ss(2.6, 5.4, Math.abs(x))) * ss(R_LAB + 1, R_LAB + 4, z) * (1 - ss(R_LAB + 30, R_LAB + 46, z)), 0.08); }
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
const D_G = (() => {
  const frame = [];
  for (const sx of [-0.69, 0.69]) { for (const sz of [-0.32, 0.32]) frame.push(box(0.04, 0.71, 0.04, sx, 0.36, sz)); frame.push(box(0.045, 0.025, 0.72, sx, 0.0125, 0)); frame.push(box(0.04, 0.03, 0.7, sx, 0.71, 0)); }
  frame.push(box(1.34, 0.03, 0.03, 0, 0.71, -0.3));
  frame.push(box(0.045, 0.24, 0.016, 0, 0.89, -0.31)); frame.push(box(0.23, 0.012, 0.17, 0, 0.766, -0.29, 0.005)); // piede del monitor
  frame.push(box(0.43, 0.012, 0.135, 0, 0.766, 0.03, 0.004)); // tastiera in alluminio
  const mouse = new THREE.SphereGeometry(0.035, 16, 10); mouse.scale(0.9, 0.45, 1.6); mouse.translate(0.32, 0.765, 0.04); frame.push(mouse);
  // sedia: base a cinque razze, colonna a gas, braccioli
  const ch = [], cz = 0.55, fab = [];
  ch.push(new THREE.CylinderGeometry(0.026, 0.03, 0.3, 14).translate(0, 0.27, cz));
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; const l = new THREE.BoxGeometry(0.3, 0.028, 0.045); l.translate(0.15, 0.085, 0); l.rotateY(a); l.translate(0, 0, cz); ch.push(l); const w = new THREE.SphereGeometry(0.03, 10, 8); w.translate(0.29 * Math.cos(a), 0.032, -0.29 * Math.sin(a) + cz); ch.push(w); }
  ch.push(box(0.4, 0.02, 0.38, 0, 0.43, cz)); ch.push(box(0.035, 0.38, 0.03, 0, 0.62, cz + 0.25));
  for (const sx of [-0.27, 0.27]) { ch.push(box(0.03, 0.2, 0.03, sx, 0.54, cz + 0.02)); ch.push(box(0.055, 0.025, 0.24, sx, 0.65, cz + 0.02, 0.01)); }
  fab.push(box(0.5, 0.08, 0.48, 0, 0.48, cz, 0.035));
  const back = new RoundedBoxGeometry(0.47, 0.52, 0.07, 3, 0.03); back.rotateX(-0.12); back.translate(0, 0.86, cz + 0.27); fab.push(back);
  return { frame: mergeAny(frame), chairMetal: mergeAny(ch), chairFabric: mergeAny(fab), top: new RoundedBoxGeometry(1.5, 0.035, 0.78, 2, 0.012), mon: new RoundedBoxGeometry(0.68, 0.41, 0.022, 2, 0.008) };
})();
// postazione da film: piano bianco curvo (fronte a mezzaluna verso chi siede), fianchi pieni, luce LED sotto il bordo,
// monitor sottilissimo su stelo, tastiera e mouse bianchi, lampada ad arco in ottone
const W_G = (() => {
  const sh = new THREE.Shape(); const W = 0.8, B = -0.37, F = 0.2, r = 0.05;
  sh.moveTo(-W + r, B); sh.lineTo(W - r, B); sh.quadraticCurveTo(W, B, W, B + r); sh.lineTo(W, F); sh.quadraticCurveTo(0, F + 0.36, -W, F); sh.lineTo(-W, B + r); sh.quadraticCurveTo(-W, B, -W + r, B);
  const top = new THREE.ExtrudeGeometry(sh, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 40 });
  top.rotateX(Math.PI / 2); top.translate(0, 0.762, 0);
  const body = [box(0.05, 0.725, 0.62, -0.69, 0.3625, -0.05, 0.02), box(0.05, 0.725, 0.62, 0.69, 0.3625, -0.05, 0.02), box(1.3, 0.34, 0.025, 0, 0.53, -0.3, 0.01)];
  body.push(box(0.42, 0.01, 0.13, 0, 0.77, 0.06, 0.004)); // tastiera
  const mouse = new THREE.SphereGeometry(0.033, 16, 10); mouse.scale(0.9, 0.42, 1.55); mouse.translate(0.33, 0.768, 0.07); body.push(mouse);
  // LED: segue la curva del bordo, appena sotto il piano
  const led = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-W + 0.03, 0.718, F - 0.01), new THREE.Vector3(0, 0.718, F + 0.33), new THREE.Vector3(W - 0.03, 0.718, F - 0.01)), 40, 0.006, 6, false);
  const mon = [box(0.92, 0.4, 0.012, 0, 1.13, -0.26, 0.005), box(0.03, 0.26, 0.012, 0, 0.88, -0.275, 0.004), box(0.22, 0.008, 0.14, 0, 0.766, -0.27, 0.004)];
  // lampada: base, stelo ad arco, testa; la luce calda è un disco sotto la testa
  const arc = new THREE.TubeGeometry(new THREE.CubicBezierCurve3(new THREE.Vector3(0.6, 0.77, -0.25), new THREE.Vector3(0.62, 1.3, -0.3), new THREE.Vector3(0.6, 1.36, 0.0), new THREE.Vector3(0.5, 1.24, 0.1)), 32, 0.008, 6, false);
  const lamp = mergeAny([new THREE.CylinderGeometry(0.07, 0.075, 0.016, 32).translate(0.6, 0.77, -0.25), arc, new THREE.CylinderGeometry(0.035, 0.075, 0.05, 32).translate(0.5, 1.22, 0.1)]);
  const bulb = new THREE.CircleGeometry(0.06, 24).rotateX(Math.PI / 2).translate(0.5, 1.194, 0.1);
  return { top, body: mergeAny(body), led, mon: mergeAny(mon), lamp, bulb };
})();
const W_M = {
  top: new THREE.MeshStandardMaterial({ color: 0xf1f2f3, roughness: 0.34, metalness: 0, envMapIntensity: 0.9 }), // composito bianco satinato
  body: new THREE.MeshStandardMaterial({ color: 0xe4e6e9, roughness: 0.45, metalness: 0, envMapIntensity: 0.8 }),
  mon: new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.3, metalness: 0.6, envMapIntensity: 1.1 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a46c, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.3 }),
  bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.86, 0.64).multiplyScalar(2.2), toneMapped: false }),
  ledFree: new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(2.2), toneMapped: false }),
  ledBusy: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.6).multiplyScalar(1.6), toneMapped: false }),
};
// tappeto tondo in lana sotto la sedia: grigio caldo con un bordo appena più scuro
let _rug = null;
const rugMat = () => _rug || (_rug = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c) => { c.fillStyle = '#5d5a57'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = 80 + Math.random() * 30; c.fillStyle = `rgba(${v},${v - 3},${v - 6},.35)`; c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  c.strokeStyle = 'rgba(30,28,26,.55)'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke(); }), roughness: 1, metalness: 0, envMapIntensity: 0.2 }));
const RUG_G = new THREE.CircleGeometry(1.05, 48).rotateX(-Math.PI / 2);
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
export function workstation(mats, { occupied, screen }) {
  const g = new THREE.Group(), M = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const top = M(W_G.top, W_M.top), body = M(W_G.body, W_M.body), mon = M(W_G.mon, W_M.mon), lamp = M(W_G.lamp, W_M.brass); M(W_G.bulb, W_M.bulb, false);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.38), new THREE.MeshBasicMaterial({ map: screen, toneMapped: false, color: 0xd9d9d9 })); scr.position.set(0, 1.13, -0.2535); g.add(scr);
  const rug = new THREE.Mesh(RUG_G, rugMat()); rug.position.set(0, 0.008, 0.5); rug.receiveShadow = true; g.add(rug);
  const cm = new THREE.Mesh(D_G.chairMetal, mats.dark), cf = new THREE.Mesh(D_G.chairFabric, mats.fabric); cm.castShadow = cf.castShadow = true; g.add(cm, cf);
  const person = occupied ? seatedPerson(0.55) : null; if (person) g.add(person); // chi lavora già al suo sito (sostituita dal personaggio 3D quando arriva)
  // la luce LED sotto il bordo dice lo stato: verde acqua se libera, calda se qualcuno ci lavora
  const ind = new THREE.Mesh(W_G.led, occupied ? W_M.ledBusy : W_M.ledFree); g.add(ind);
  // alone a terra per le libere
  const halo = new THREE.Mesh(new THREE.CircleGeometry(1.1, 48), new THREE.MeshBasicMaterial({ color: PALETTE.teal, transparent: true, opacity: 0, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2; halo.position.set(0, 0.02, 0.2); g.add(halo);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.6, 2.1), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 0.8, 0.3); g.add(hit);
  return { g, scr, ind, halo, hit, person, parts: { desk: [top, body, lamp], monitor: [mon], chair: [cm, cf] } };
}
// targhetta sopra la scrivania: codice, stato, lucchetto (verde acqua se libera, rosso discreto se occupata)
export function seatBadge(mats, id, free) {
  const badge = glassTag(mats, 0.62, 0.5, (c, w, h) => {
    const col = free ? '#3fe0cc' : '#ff7a7a';
    c.strokeStyle = free ? 'rgba(63,224,204,.9)' : 'rgba(255,122,122,.5)'; c.lineWidth = 6; c.shadowColor = col; c.shadowBlur = free ? 22 : 8; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 60); c.stroke(); c.shadowBlur = 0;
    c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.font = '500 96px Inter, -apple-system, system-ui, sans-serif'; c.fillText(id, w / 2, 140);
    c.fillStyle = col; c.font = '400 60px Inter, -apple-system, system-ui, sans-serif'; c.fillText(free ? t('free') : t('occupied'), w / 2, 230);
    c.strokeStyle = col; c.lineWidth = 7; const x = w / 2, y = 300; c.strokeRect(x - 26, y, 52, 40); c.beginPath(); free ? c.arc(x + 20, y, 18, Math.PI, 0) : c.arc(x, y, 18, Math.PI, 0); c.stroke();
  });
  badge.userData.free = free; return badge;
}

// targhetta di vetro con testo (postazioni e reparti)
export function glassTag(mats, w, h, draw, res = 512) {
  const g = new THREE.Group();
  const slab = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.05, 4, Math.min(w, h) * 0.18), mats.cardGlass); g.add(slab);
  const tex = canvasTex(res, Math.round(res * h / w), draw);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
  face.position.z = 0.03; g.add(face);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new RoundedBoxGeometry(w, h, 0.05, 2, Math.min(w, h) * 0.18), 30), new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35 }));
  g.add(edge);
  g.userData = { slab, face, tex, edge, redraw: () => { const c = tex.image.getContext('2d'); c.clearRect(0, 0, tex.image.width, tex.image.height); draw(c, tex.image.width, tex.image.height); tex.needsUpdate = true; } };
  return g;
}

// ---------- il laboratorio circolare ----------
export function buildLab(scene, mats, data, mobile) {
  const lab = new THREE.Group(); lab.position.copy(LAB); scene.add(lab);
  const add = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); lab.add(o); return o; };
  // basamento e pavimento lucido
  add(new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 0.8, R_LAB + 1.2, 0.3, 128), [mats.hull, mats.frame, mats.frame]), 0, 0.15, 0).receiveShadow = true;
  const fl = add(new THREE.Mesh(new THREE.CircleGeometry(R_LAB, 128), mats.floor), 0, 0.31, 0); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; fl.renderOrder = 1;
  // specchio sotto il pavimento: riflette davvero arredi, luci e persone (a metà risoluzione; acceso solo quando si è dentro)
  const mk = mobile ? 0.6 : 0.7, mirror = new Reflector(new THREE.CircleGeometry(R_LAB - 0.05, 96), { textureWidth: Math.round(innerWidth * Math.min(devicePixelRatio, 2) * mk), textureHeight: Math.round(innerHeight * Math.min(devicePixelRatio, 2) * mk), color: 0x5a6474, multisample: 0, clipBias: 0.003 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = 0.3; mirror.visible = false; lab.add(mirror); if (!mobile) lab.userData.mirror = mirror; // su telefono niente specchio: i riflessi davano fastidio e pesavano
  // facciata di vetro e montanti
  add(new THREE.Mesh(new THREE.CylinderGeometry(R_LAB, R_LAB, H_FACADE, 128, 1, true), mats.facade), 0, H_FACADE / 2 + 0.3, 0);
  const mull = [];
  for (let a = 0; a < 360; a += 7.5) { if (a > 82 && a < 98) continue; const b = new THREE.BoxGeometry(mobile ? 0.11 : 0.07, H_FACADE, 0.12); b.rotateY(-rad(a)); b.translate(R_LAB * Math.cos(rad(a)), H_FACADE / 2 + 0.3, R_LAB * Math.sin(rad(a))); mull.push(b); }
  add(new THREE.Mesh(mergeGeometries(mull), mats.titan));
  // dettaglio della facciata: cornicione ceramico sotto la cupola, traverso a mezza altezza, otto contrafforti in metallo scuro con un filo di luce, architrave dell'ingresso
  { const cor = add(new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 0.14, R_LAB + 0.1, 0.46, 160, 1, true), mats.hullB), 0, H_FACADE + 0.55, 0); cor.castShadow = !mobile;
    const lip = add(new THREE.Mesh(new THREE.TorusGeometry(R_LAB + 0.13, 0.045, 8, 160), mats.titan), 0, H_FACADE + 0.79, 0); lip.rotation.x = Math.PI / 2;
    const trv = add(new THREE.Mesh(new THREE.TorusGeometry(R_LAB + 0.01, 0.05, 8, 160), mats.titan), 0, 3.62, 0); trv.rotation.x = Math.PI / 2;
    const fins = [], lines = [], hF = H_FACADE + 0.5;
    for (let k = 0; k < 8; k++) { const a = 22.5 + 45 * k, c = Math.cos(rad(a)), s = Math.sin(rad(a));
      const b = new THREE.BoxGeometry(0.5, hF, 0.42); b.rotateY(-rad(a) + Math.PI / 2); b.translate((R_LAB + 0.3) * c, hF / 2 + 0.05, (R_LAB + 0.3) * s); fins.push(b);
      const f = new THREE.BoxGeometry(0.9, 0.5, 0.75); f.rotateY(-rad(a) + Math.PI / 2); f.translate((R_LAB + 0.42) * c, 0.3, (R_LAB + 0.42) * s); fins.push(f);
      const l = new THREE.BoxGeometry(0.035, hF - 1.4, 0.02); l.rotateY(-rad(a) + Math.PI / 2); l.translate((R_LAB + 0.52) * c, hF / 2 + 0.25, (R_LAB + 0.52) * s); lines.push(l); }
    const fm = add(new THREE.Mesh(mergeGeometries(fins), mats.darkMetal)); fm.castShadow = fm.receiveShadow = !mobile;
    add(new THREE.Mesh(mergeGeometries(lines), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(2.2), toneMapped: false })));
    add(new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 0.34), mats.darkMetal), 0, 3.38, R_LAB); }
  { const kick = new THREE.Mesh(new THREE.CylinderGeometry(R_LAB + 0.03, R_LAB + 0.03, 0.55, 160, 1, true), mats.panel); kick.position.y = 0.58; lab.add(kick); }
  for (const y of [0.32, H_FACADE + 0.3]) { const t = add(new THREE.Mesh(new THREE.TorusGeometry(R_LAB, 0.07, 8, 160), mats.titan), 0, y, 0); t.rotation.x = Math.PI / 2; }
  // cupola di vetro con nervature
  const h = 3.8, Rs = (R_LAB * R_LAB + h * h) / (2 * h), th = Math.asin(R_LAB / Rs), cy = H_FACADE + 0.3 + h - Rs;
  add(new THREE.Mesh(new THREE.SphereGeometry(Rs, 96, 24, 0, Math.PI * 2, 0, th), mats.facade), 0, cy, 0);
  const sp = (u, v) => new THREE.Vector3(Rs * Math.sin(v) * Math.cos(u), Rs * Math.cos(v), Rs * Math.sin(v) * Math.sin(u));
  const tubes = [];
  for (let k = 0; k < 24; k++) { const u = (k / 24) * Math.PI * 2, pts = []; for (let q = 0; q <= 16; q++) pts.push(sp(u, (q / 16) * th)); tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, mobile ? 0.075 : 0.045, 6, false)); } // su telefono le nervature sono più spesse: niente linee seghettate
  for (const f of [0.5, 0.75]) { const pts = []; for (let q = 0; q < 96; q++) pts.push(sp((q / 96) * Math.PI * 2, f * th)); tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, mobile ? 0.08 : 0.05, 6, true)); }
  const oculus = new THREE.TorusGeometry(Rs * Math.sin(0.25 * th) * 0.98, 0.09, 8, 96); oculus.rotateX(Math.PI / 2); oculus.translate(0, Rs * Math.cos(0.25 * th), 0); oculus.dispose(); // il cerchio in cima alla cupola è stato tolto: sotto la V restano solo le nervature
  add(new THREE.Mesh(mergeAny(tubes), mats.titan), 0, cy, 0);
  // la V originale sulla sommità
  // la V del logo sulla sommità: piatta e piena, con la sfumatura del marchio e un filo di luce sul bordo (niente strati in profondità)
  const topV = new THREE.Group(); topV.scale.setScalar(0.34); add(topV, 0, H_FACADE + h + 2.2, 0.0);
  { const vg = new THREE.ExtrudeGeometry(vShape(), { depth: 0.9, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3, curveSegments: 1 }); vg.translate(0, 0, -0.45);
    const pos = vg.attributes.position, col = new Float32Array(pos.count * 3), c1 = new THREE.Color(PALETTE.blue), c2 = new THREE.Color(PALETTE.azure), c3 = new THREE.Color(PALETTE.teal), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const u = THREE.MathUtils.clamp((pos.getX(i) + 5.05) / 10.1, 0, 1); u < 0.5 ? c.copy(c1).lerp(c2, u * 2) : c.copy(c2).lerp(c3, (u - 0.5) * 2); col.set([c.r, c.g, c.b], i * 3); }
    vg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // un solo solido con il colore pieno del marchio: niente strati sovrapposti né riflessi, così il logo resta fermo e non sfarfalla
    topV.add(new THREE.Mesh(vg, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))); }
  // insegna: VITRALIA / WEB STUDIO e THE WEBSITE LAB sopra l'ingresso
  const sign = (w, hh, draw, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: canvasTex(1024, Math.round(1024 * hh / w), draw), transparent: true, toneMapped: false })); return add(m, 0, y, z); };
  sign(9, 1.6, (c, w, hh) => { c.textAlign = 'center'; c.font = '500 118px Inter, -apple-system, system-ui, sans-serif'; c.letterSpacing = '34px'; c.fillStyle = gradText(c, '', w / 2, 0, 760); c.fillText('VITRALIA', w / 2 + 17, 116); c.font = '500 34px Inter, -apple-system, system-ui, sans-serif'; c.letterSpacing = '22px'; c.fillStyle = '#dfe9f8'; c.fillText('WEB STUDIO', w / 2 + 11, 172); }, H_FACADE - 0.75, R_LAB + 0.05);
  // ingresso: camera stagna con volta di vetro, porte scorrevoli e insegna THE WEBSITE LAB sotto la chiave dell'arco
  { const sg = new THREE.Group(), pl = new THREE.Mesh(new RoundedBoxGeometry(2.7, 0.5, 0.06, 3, 0.1), mats.dark); sg.add(pl);
    const tx = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 166, (c, w) => { c.textAlign = 'center'; c.font = '600 74px Sora, Inter, -apple-system, system-ui, sans-serif'; c.letterSpacing = '14px'; c.fillStyle = '#eef4ff'; c.fillText('THE WEBSITE LAB', w / 2 + 7, 108); }), transparent: true, toneMapped: false }));
    tx.position.z = 0.04; sg.add(tx); lab.userData.airlock = buildAirlock(lab, { R_LAB, mobile, sign: sg }); }
  // pareti di vetro tra i reparti (l'atrio centrale e il corridoio d'ingresso restano aperti)
  const wall = (len, ang, rIn) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.1), mats.facade); m.position.copy(polar(rIn + len / 2, ang, 1.85)); m.rotation.y = -rad(ang); lab.add(m); const e = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), mats.frame); e.position.copy(polar(rIn + len / 2, ang, 3.4)); e.rotation.y = -rad(ang); lab.add(e); };
  wall(R_LAB - 5.6, 0, 5.4); wall(R_LAB - 5.6, 180, 5.4); wall(R_LAB - 5.6, 270, 5.4);
  // atrio: anello di luce, banco circolare
  const ringL = add(new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.06, 12, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.white).multiplyScalar(2.2), toneMapped: false })), 0, 4.6, 0); ringL.rotation.x = Math.PI / 2;
  // banco dell'atrio: metallo cromato da astronave, con un filo di luce alla base e sul bordo, e la V del logo in ologramma sopra
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xdde6f2, metalness: 1, roughness: 0.16, envMapIntensity: 2.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  const desk = add(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.35, 24, 96, Math.PI * 1.4), chrome), 0, 0.85, -1.8); desk.rotation.x = Math.PI / 2; desk.rotation.z = Math.PI * 0.3; desk.castShadow = true;
  {
    const glowT = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(2.6), toneMapped: false }), glowB = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(2.4), toneMapped: false });
    for (const [r, y, m] of [[1.6, 0.53, glowT], [1.26, 1.03, glowB], [1.94, 1.03, glowB]]) { const l = add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 96, Math.PI * 1.4), m), 0, y, -1.8); l.rotation.x = Math.PI / 2; l.rotation.z = Math.PI * 0.3; }
    // ologramma: la V ruota piano sopra un disco di luce
    const vs = new THREE.Shape(); [[65, 278], [497, 278], [845, 1180], [1193, 278], [1625, 278], [1029, 1822], [662, 1822]].forEach(([x, y], i) => { const X = (x - 845) * 0.00062, Y = (1050 - y) * 0.00062; i ? vs.lineTo(X, Y) : vs.moveTo(X, Y); });
    const vg = new THREE.ExtrudeGeometry(vs, { depth: 0.1, bevelEnabled: false }); vg.translate(0, 0, -0.05);
    const holo = new THREE.Group(); holo.position.set(0, 2.05, -1.8); lab.add(holo);
    holo.add(new THREE.Mesh(vg, new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(1.3), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide })));
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(vg), new THREE.LineBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(2.6), toneMapped: false })); holo.add(edge);
    edge.onBeforeRender = () => { const t = performance.now() / 1000; holo.rotation.y = t * 0.45; holo.position.y = 2.05 + Math.sin(t * 1.1) * 0.04; };
    const stand = add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 48), chrome), 0, 0.76, -1.8); stand.castShadow = true;
  }
  // luci: una per reparto, calda come un ambiente vero (il colore del reparto resta negli archi), una calda nell'atrio
  const lights = {};
  for (const [k, d] of Object.entries(DEPTS)) {
    const mid = (d.phi[0] + d.phi[1]) / 2, l = new THREE.PointLight(d.color.clone().lerp(new THREE.Color(0xffe4c4), 0.5), mobile ? 40 : 55, 26, 2); l.position.copy(polar(11, mid, 5.2)); lab.add(l); lights[k] = l;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R_LAB - 0.5, 0.035, 8, 64, rad(d.phi[1] - d.phi[0])), new THREE.MeshBasicMaterial({ color: d.color.clone().multiplyScalar(2.4), toneMapped: false }));
    arc.rotation.x = -Math.PI / 2; arc.rotation.z = -rad(d.phi[1]); arc.position.y = H_FACADE + 0.1; lab.add(arc); d.arc = arc;
  }
  for (const k of ['start', 'business']) { const d = DEPTS[k], rg = new THREE.Mesh(new THREE.RingGeometry(8.4, 15.9, 72, 1, -rad(d.phi[1] - 3), rad(d.phi[1] - d.phi[0] - 6)), mats.carpet); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.315; rg.receiveShadow = true; lab.add(rg); }
  { const d = DEPTS.custom, rug = new THREE.Mesh(new THREE.CircleGeometry(3.3, 64), mats.carpet); rug.rotation.x = -Math.PI / 2; rug.position.copy(polar(11, (d.phi[0] + d.phi[1]) / 2, 0.315)); rug.receiveShadow = true; lab.add(rug); }
  const lobbyLight = new THREE.PointLight(0xffe9cf, mobile ? 16 : 24, 18, 2); lobbyLight.position.set(0, 5.4, 0); lab.add(lobbyLight);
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
  const plantsAt = [[-15.5, 6], [15.5, 6], [6, -15.5], [-6, -15.5]], plantMeshes = []; { const n0 = lab.children.length; plantsAt.forEach(([x, z], i) => plant(x, z, i * 1.7)); plantMeshes.push(...lab.children.slice(n0)); }
  lab.userData.plants = { at: plantsAt, meshes: plantMeshes };

  // suite Premium: ufficio di vetro vero (lastre chiare, profili neri sottili, fascia satinata ad altezza occhi), aperto verso l'atrio
  const POD = (() => { const H = 2.5, Z0 = -1.55, Z1 = 1.25, X = 1.8, fr = [], gl = [], band = [];
    const pane = (w, x, z, ry) => { const a = new THREE.PlaneGeometry(w, H).rotateY(ry).translate(x, H / 2, z); gl.push(a); band.push(new THREE.PlaneGeometry(w, 0.42).rotateY(ry).translate(x, 1.32, z)); };
    pane(2 * X, 0, Z0, 0); pane(Z1 - Z0, -X, (Z0 + Z1) / 2, Math.PI / 2); pane(Z1 - Z0, X, (Z0 + Z1) / 2, Math.PI / 2);
    const bar = (w, h, d, x, y, z) => fr.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
    bar(2 * X + 0.04, 0.045, 0.045, 0, H, Z0); bar(2 * X + 0.04, 0.03, 0.045, 0, 0.015, Z0);
    for (const sx of [-X, X]) { bar(0.045, 0.045, Z1 - Z0, sx, H, (Z0 + Z1) / 2); bar(0.045, 0.03, Z1 - Z0, sx, 0.015, (Z0 + Z1) / 2); bar(0.045, H, 0.045, sx, H / 2, Z0); bar(0.05, H, 0.05, sx, H / 2, Z1); bar(0.03, H, 0.03, sx, H / 2, (Z0 + Z1) / 2); }
    bar(0.03, H, 0.03, -0.6, H / 2, Z0); bar(0.03, H, 0.03, 0.6, H / 2, Z0);
    return { glass: mergeAny(gl), band: mergeAny(band), frame: mergeAny(fr),
      mGlass: new THREE.MeshPhysicalMaterial({ color: 0xe3f1ee, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, envMapIntensity: 1.8, side: THREE.DoubleSide, depthWrite: false }),
      mBand: new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
      mFrame: new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.4, metalness: 0.6, envMapIntensity: 1 }) }; })();
  const glassPod = () => { const g = new THREE.Group(), fm = new THREE.Mesh(POD.frame, POD.mFrame); fm.castShadow = true; const gm = new THREE.Mesh(POD.glass, POD.mGlass), bm = new THREE.Mesh(POD.band, POD.mBand); gm.renderOrder = bm.renderOrder = 3; g.add(fm, gm, bm); return g; };
  // ---------- postazioni, dai dati ----------
  const seats = {};
  const outward = (phi) => Math.atan2(-Math.cos(rad(phi)), -Math.sin(rad(phi)));
  const placeArc = (k, list, radii) => {
    const d = DEPTS[k], per = Math.ceil(list.length / radii.length); let i = 0;
    for (const r of radii) for (let j = 0; j < per && i < list.length; j++, i++) {
      const phi = d.phi[0] + (d.phi[1] - d.phi[0]) * ((j + 0.5) / per);
      const ws = workstation(mats, { occupied: list[i].status !== 'free', screen: screenPhoto(i + (k === 'business' ? 2 : 0), mobile) });
      ws.g.position.copy(polar(r, phi, 0.31)); ws.g.rotation.y = outward(phi); lab.add(ws.g);
      const b = seatBadge(mats, list[i].id, list[i].status === 'free'); b.position.set(0, 1.66, -0.24); ws.g.add(b);
      seats[k].push({ ...ws, k, slot: list[i], phi, r, badge: b });
    }
  };
  for (const k of Object.keys(DEPTS)) seats[k] = [];
  placeArc('start', data.slots.start || [], [9.6, 13.8]);
  placeArc('business', data.slots.business || [], [10.2, 14.2]);
  // Premium: suite di vetro private
  (data.slots.premium || []).forEach((slot, i, arr) => {
    const d = DEPTS.premium, phi = d.phi[0] + (d.phi[1] - d.phi[0]) * ((i + 0.5) / arr.length), c = polar(12.2, phi, 0.31);
    const pod = glassPod(); pod.position.copy(c); pod.rotation.y = outward(phi); lab.add(pod);
    const ws = workstation(mats, { occupied: slot.status !== 'free', screen: screenPhoto(i + 1, mobile) }); ws.g.position.copy(c); ws.g.rotation.y = outward(phi); lab.add(ws.g);
    const b = seatBadge(mats, slot.id, slot.status === 'free'); b.position.set(0, 1.66, -0.24); ws.g.add(b);
    seats.premium.push({ ...ws, k: 'premium', slot, phi, r: 12.2, badge: b });
  });
  // Su misura: salotto con grande schermo
  {
    const d = DEPTS.custom, mid = (d.phi[0] + d.phi[1]) / 2, c = polar(11, mid, 0.31);
    const sofa = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.42, 16, 80, Math.PI * 1.25), mats.fabric); sofa.rotation.x = -Math.PI / 2; sofa.rotation.z = rad(mid) + Math.PI * 0.38; sofa.position.copy(c).setY(0.75); lab.add(sofa);
    lab.userData.lounge = { c, sofa, parent: lab };
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 48), mats.oak); tb.position.copy(c).setY(0.85); lab.add(tb); lab.userData.lounge.table = tb;
    const scrP = polar(16.6, mid, 2.1), scr = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.4), new THREE.MeshBasicMaterial({ map: siteScreen(d.color.getStyle(), tr('packages', 'custom', 'name', 'Su misura')), toneMapped: false })); scr.position.copy(scrP); scr.lookAt(new THREE.Vector3(0, 2.1, 0)); lab.add(scr); lab.userData.lounge.yaw = Math.atan2(scrP.x - c.x, scrP.z - c.z);
    (data.slots.custom || []).forEach((slot, i) => {
      const phi = mid + (i - 0.5) * 16, ws = workstation(mats, { occupied: slot.status !== 'free', screen: siteScreen(d.color.getStyle(), tr('packages', 'custom', 'name', 'Su misura')) });
      ws.g.position.copy(polar(14.2, phi, 0.31)); ws.g.rotation.y = outward(phi); lab.add(ws.g); const b = seatBadge(mats, slot.id, slot.status === 'free'); b.position.set(0, 1.66, -0.24); ws.g.add(b); seats.custom.push({ ...ws, k: 'custom', slot, phi, r: 14.2, badge: b });
    });
  }
  cropScreens(0.9 / 0.38); // schermi dei monitor più larghi: la foto del sito si ritaglia al nuovo formato
  // ---------- luce da film: fasci dal soffitto, lampade calde sulle postazioni al lavoro, pozze di luce a terra ----------
  {
    const shaftMat = (col, k) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { c: { value: new THREE.Color(col) }, k: { value: k } },
      vertexShader: 'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 c;uniform float k;varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),2.2);float h=smoothstep(0.,.25,vUv.y)*pow(vUv.y,1.4);gl_FragColor=vec4(c,f*h*k);}' });
    // il grande fascio dell'atrio: scende dall'anello di luce e si allarga verso il pavimento
    const shaft = add(new THREE.Mesh(new THREE.CylinderGeometry(4.3, 5.4, 4.25, 96, 1, true), shaftMat(0xcfe4ff, mobile ? 0.05 : 0.075)), 0, 2.45, 0); shaft.renderOrder = 4;
    const poolTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,226,186,.9)'); g.addColorStop(0.5, 'rgba(255,214,170,.28)'); g.addColorStop(1, 'rgba(255,210,160,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const coneG = new THREE.CylinderGeometry(0.08, 1.15, 2.9, 32, 1, true), coneM = shaftMat(0xffdcb0, 0.11), poolG = new THREE.CircleGeometry(1.9, 40).rotateX(-Math.PI / 2);
    const shadeG = new THREE.CylinderGeometry(0.05, 0.2, 0.16, 24), cableG = new THREE.CylinderGeometry(0.008, 0.008, 6, 6), lampG = new THREE.CylinderGeometry(0.1, 0.16, 0.07, 24), lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.86, 0.66).multiplyScalar(3), toneMapped: false });
    let n = 0;
    for (const k of Object.keys(seats)) for (const st of seats[k]) {
      if (st.slot.status === 'free') continue;
      // chi lavora ha la sua lampada: un cono caldo dall'alto, la pozza di luce sul pavimento e la luce vera sulla persona
      const pool = new THREE.Mesh(poolG, poolMat); pool.position.set(0, 0.012, 0.35); pool.renderOrder = 2; st.g.add(pool);
      if (!mobile) { const cone = new THREE.Mesh(coneG, coneM); cone.position.set(0, 1.75, 0.35); cone.renderOrder = 4; st.g.add(cone); }
      const lamp = new THREE.Mesh(lampG, lampM); lamp.position.set(0, 3.22, 0.35); st.g.add(lamp);
      const shade = new THREE.Mesh(shadeG, mats.dark); shade.position.set(0, 3.31, 0.35); st.g.add(shade); const cable = new THREE.Mesh(cableG, mats.dark); cable.position.set(0, 3.4 + 3, 0.35); st.g.add(cable);
      if (n++ < (mobile ? 0 : 8)) { const l = new THREE.PointLight(0xffd9ae, 9, 5.2, 1.8); l.position.set(0, 2.5, 0.75); st.g.add(l); const fill = new THREE.PointLight(0x9fd4ff, 1.6, 2.4, 2); fill.position.set(0, 1.15, -0.05); st.g.add(fill); } // la seconda è il chiarore del monitor sul viso
    }
  }
  // ombre di contatto: sotto ogni mobile il pavimento si scurisce, come succede davvero (è ciò che "appoggia" gli oggetti a terra)
  { const sh = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(0,3,10,.62)'); g.addColorStop(0.55, 'rgba(0,3,10,.3)'); g.addColorStop(1, 'rgba(0,3,10,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const sm = new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, toneMapped: false }), sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const blob = (parent, x, z, w, d, y = 0.012) => { const m = new THREE.Mesh(sg, sm); m.position.set(x, y, z); m.scale.set(w, 1, d); m.renderOrder = 2; parent.add(m); return m; };
    for (const k of Object.keys(seats)) for (const st of seats[k]) { blob(st.g, 0, 0.02, 2.5, 1.5); blob(st.g, 0, 0.58, 1.15, 1.15); }
    blob(lab, 0, -1.8, 5.2, 5.2, 0.325); // banco dell'atrio
    if (lab.userData.lounge) blob(lab, lab.userData.lounge.c.x, lab.userData.lounge.c.z, 7, 7, 0.33);
    lab.userData.blob = blob; }
  // luce precalcolata sul pavimento: il perimetro sotto la facciata resta in ombra, l'atrio riceve la pozza di luce dell'anello
  { const bake = canvasTex(512, 512, (c) => { const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
      g.addColorStop(0, 'rgba(200,222,255,.10)'); g.addColorStop(0.2, 'rgba(200,222,255,.05)'); g.addColorStop(0.3, 'rgba(0,3,10,0)'); g.addColorStop(0.8, 'rgba(0,3,10,0)'); g.addColorStop(0.93, 'rgba(0,3,10,.3)'); g.addColorStop(1, 'rgba(0,3,10,.66)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); });
    const ao = add(new THREE.Mesh(new THREE.CircleGeometry(R_LAB - 0.02, 96), new THREE.MeshBasicMaterial({ map: bake, transparent: true, depthWrite: false, toneMapped: false })), 0, 0.322, 0); ao.rotation.x = -Math.PI / 2; ao.renderOrder = 2; }
  // ---------- esterno da film: la luce dell'interno si riversa sul suolo, l'ombra lunga del laboratorio, tre astronauti per dare la scala ----------
  { const spill = canvasTex(512, 512, (c) => { const g = c.createRadialGradient(256, 256, 256 * (R_LAB / (R_LAB + 17)), 256, 256, 256);
      g.addColorStop(0, 'rgba(150,205,255,.5)'); g.addColorStop(0.22, 'rgba(120,185,255,.24)'); g.addColorStop(0.6, 'rgba(90,150,255,.07)'); g.addColorStop(1, 'rgba(60,120,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); });
    const sp = add(new THREE.Mesh(new THREE.RingGeometry(R_LAB + 1.1, R_LAB + 17, 96, 1), new THREE.MeshBasicMaterial({ map: spill, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.75 })), 0, 0.12, 0); sp.rotation.x = -Math.PI / 2; sp.renderOrder = 1;
    // davanti all'ingresso: un ventaglio di luce calda che esce dalla porta
    const fan = canvasTex(256, 512, (c) => { c.translate(128, 0); c.scale(0.5, 1); const g = c.createRadialGradient(0, 0, 0, 0, 0, 480); g.addColorStop(0, 'rgba(255,226,190,.8)'); g.addColorStop(0.3, 'rgba(255,214,170,.32)'); g.addColorStop(0.7, 'rgba(255,208,165,.07)'); g.addColorStop(1, 'rgba(255,205,160,0)'); c.fillStyle = g; c.fillRect(-256, 0, 512, 512); });
    const fm = add(new THREE.Mesh(new THREE.PlaneGeometry(8, 13), new THREE.MeshBasicMaterial({ map: fan, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.34 })), 0, 0.14, R_LAB + 7.5); fm.rotation.x = -Math.PI / 2; fm.rotation.z = Math.PI; fm.renderOrder = 1;
    // senza ombre vere (telefoni) l'ombra del laboratorio è dipinta sul suolo, dalla parte opposta al Sole
    if (mobile) { const sh = canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(0,2,8,.6)'); g.addColorStop(0.6, 'rgba(0,2,8,.38)'); g.addColorStop(1, 'rgba(0,2,8,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); });
      const dx = -SUN_DIR.x, dz = -SUN_DIR.z, n = Math.hypot(dx, dz), len = 26;
      const sm = add(new THREE.Mesh(new THREE.PlaneGeometry(2 * R_LAB + 30, 2 * R_LAB + 8), new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, toneMapped: false })), (dx / n) * len * 0.5, 0.09, (dz / n) * len * 0.5); sm.rotation.x = -Math.PI / 2; sm.rotation.z = -Math.atan2(dz, dx); sm.renderOrder = 0; }
    lab.userData.crew = buildCrew(lab, { R_LAB, mobile, blob: lab.userData.blob }); }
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
  return { lab, seats, lights, walkers, lounge: lab.userData.lounge, plants: lab.userData.plants };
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
    // compatta (telefono in verticale, quattro in fila): icona e nome grandi; larga: anche a chi serve
    const st = { compact: false };
    const tag = glassTag(mats, 1.55, 2.0, (c, w, h) => { const u = w / 512;
      c.fillStyle = 'rgba(5,14,30,.66)'; c.beginPath(); c.roundRect(6 * u, 6 * u, w - 12 * u, h - 12 * u, 70 * u); c.fill(); // fondo fumé: le scritte si leggono anche davanti alla Terra
      c.strokeStyle = 'rgba(63,224,204,.85)'; c.lineWidth = 5 * u; c.shadowColor = '#3fe0cc'; c.shadowBlur = 26 * u; c.beginPath(); c.roundRect(6 * u, 6 * u, w - 12 * u, h - 12 * u, 70 * u); c.stroke(); c.shadowBlur = 18 * u;
      c.strokeStyle = '#7ff0e0'; c.lineWidth = (st.compact ? 14 : 9) * u; c.lineJoin = 'round'; ICON[k](c, w / 2, h * (st.compact ? 0.36 : 0.3), (st.compact ? 118 : 74) * u); c.shadowBlur = 0;
      c.textAlign = 'center'; c.fillStyle = '#ffffff'; const name = tr('packages', k, 'name', p.name);
      if (st.compact) { let fs = 112; c.font = `600 ${fs * u}px Sora, Inter, -apple-system, system-ui, sans-serif`; while (c.measureText(name).width > w - 60 * u && fs > 60) { fs -= 4; c.font = `600 ${fs * u}px Sora, Inter, -apple-system, system-ui, sans-serif`; } c.fillText(name, w / 2, h * 0.75); return; }
      // nome e a chi serve: il prezzo si scopre alla fine, quando si sa cosa serve davvero
      c.font = `600 ${72 * u}px Sora, Inter, -apple-system, system-ui, sans-serif`; c.fillText(name, w / 2, h * 0.57);
      c.fillStyle = 'rgba(235,242,255,.9)'; c.font = `400 ${38 * u}px Inter, -apple-system, system-ui, sans-serif`;
      const words = String(tr('packages', k, 'who', p.desc)).split(' '), lines = []; let ln = '';
      for (const wd of words) { const tt = ln ? ln + ' ' + wd : wd; if (c.measureText(tt).width > w - 90 * u && ln) { lines.push(ln); ln = wd; } else ln = tt; } if (ln) lines.push(ln);
      lines.slice(0, 3).forEach((l, j) => c.fillText(l, w / 2, h * 0.69 + j * 48 * u));
    }, 1024);
    tag.userData.setCompact = (v) => { if (st.compact === v) return; st.compact = v; tag.userData.redraw(); };
    const x = (i - 1.5) * 1.95, z = 2.4 - Math.abs(i - 1.5) * 0.55;
    tag.position.set(x, 1.75, z); tag.rotation.y = -(i - 1.5) * 0.16; lab.add(tag);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, 0.4), new THREE.MeshBasicMaterial({ visible: false })); tag.add(hit);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.1), new THREE.MeshBasicMaterial({ map: GLOW(), color: new THREE.Color(PALETTE.teal).multiplyScalar(0.9), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.position.z = -0.12; tag.add(glow); tag.userData.glow = glow;
    tag.traverse((o) => { o.renderOrder = 8; }); // le lavagne delle sale (disegnate sopra a tutto) non coprono le schede dei reparti
    cards[k] = { tag, hit, base: tag.position.clone(), row: { x, z, ry: tag.rotation.y }, s: 1 };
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
    c.save(); c.translate(w * 0.25, h * 0.655); c.rotate(-Math.PI / 2); c.font = '600 72px Inter, -apple-system, system-ui, sans-serif'; c.letterSpacing = '16px'; c.fillStyle = '#16203b'; c.textAlign = 'center'; c.fillText('DEPLOY WEBSITES', 0, 36); c.restore();
    // la V del logo (stessa sagoma, in scala) sopra la scritta
    const vs = 0.08, ox = w * 0.25 - 845 * vs, oy = h * 0.37 - 278 * vs; const vg = c.createLinearGradient(ox, 0, ox + 1690 * vs, 0); vg.addColorStop(0, PALETTE.blue); vg.addColorStop(0.5, PALETTE.azure); vg.addColorStop(1, PALETTE.teal);
    c.fillStyle = vg; c.beginPath(); [[65, 278], [497, 278], [845, 1180], [1193, 278], [1625, 278], [1029, 1822], [662, 1822]].forEach(([x, y], i) => (i ? c.lineTo(ox + x * vs, oy + y * vs) : c.moveTo(ox + x * vs, oy + y * vs))); c.closePath(); c.fill();
  };
  const tex = canvasTex(1024, 2048, drawHull);
  hullImg.onload = () => { drawHull(tex.image.getContext('2d'), 1024, 2048); tex.needsUpdate = true; };
  const prof = [[0, 0], [0.62, 0], [0.7, 0.4], [0.7, 6.2], [0.6, 7.2], [0.4, 8.1], [0.16, 8.8], [0, 9.0]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 })); body.position.y = 1.2; body.castShadow = true; rocket.add(body);
  const win = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.06, 10, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.azure).multiplyScalar(1.8), toneMapped: false })); win.rotation.x = Math.PI / 2; win.position.y = 7.6; rocket.add(win);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, f = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 1.0), new THREE.MeshStandardMaterial({ color: i % 2 ? PALETTE.blue : PALETTE.teal, roughness: 0.4 })); f.position.set(Math.cos(a) * 0.8, 2.2, Math.sin(a) * 0.8); f.rotation.y = -a; rocket.add(f); }
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.55, 0.6, 32, 1, true), mats.frame); noz.position.y = 0.95; rocket.add(noz);
  // campane dei motori: una centrale e quattro intorno, con l'interno incandescente quando il motore è acceso
  const bellGlow = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false, side: THREE.BackSide });
  for (const [x, z, k] of [[0, 0, 1], [0.34, 0, 0.62], [-0.34, 0, 0.62], [0, 0.34, 0.62], [0, -0.34, 0.62]]) {
    const g = new THREE.CylinderGeometry(0.1 * k, 0.26 * k, 0.5 * k, 24, 1, true);
    const bell = new THREE.Mesh(g, mats.frame); bell.position.set(x, 0.72 - 0.1 * k, z); rocket.add(bell);
    const inner = new THREE.Mesh(g, bellGlow); inner.scale.setScalar(0.96); bell.add(inner);
  }
  // anelli di giunzione sullo scafo: staccano i moduli e prendono la luce
  for (const y of [2.0, 4.4, 6.9]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.705, 0.018, 8, 96), mats.frame); r.rotation.x = Math.PI / 2; r.position.y = y + 1.2; rocket.add(r); }
  // fiamma del motore in due strati (cuore bianco, pennacchio azzurro): bordi morbidi, turbolenza che scorre, dischi d'urto vicino all'ugello
  const fU = { t: { value: 0 }, k: { value: 0 }, wide: { value: 0 } };
  const flameVS = 'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}';
  const flameFS = (core) => `uniform float t;uniform float k;varying vec2 vUv;varying vec3 vN;varying vec3 vV;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
    void main(){float s=vUv.y;float face=pow(abs(dot(normalize(vN),normalize(vV))),${core ? '1.1' : '1.9'});
      float turb=n(vec2(vUv.x*${core ? '10.' : '16.'},s*${core ? '7.' : '9.'}-t*${core ? '14.' : '9.'}))*.6+n(vec2(vUv.x*31.,s*22.-t*23.))*.4;
      float len=(1.-smoothstep(${core ? '.25' : '.1'},1.,s+(turb-.5)*${core ? '.22' : '.4'}))*smoothstep(0.,.03,s);
      float mach=pow(max(0.,sin(s*${core ? '46.' : '30.'}-1.2)),6.)*(1.-smoothstep(.0,.42,s));
      vec3 c=${core ? 'mix(vec3(1.,.98,.94),vec3(.62,.86,1.),smoothstep(.0,.75,s))' : 'mix(vec3(.5,.8,1.),vec3(.16,.34,1.),smoothstep(.0,.8,s))'};
      c+=vec3(1.,.9,.75)*mach*${core ? '1.4' : '.5'};
      float a=face*len*(${core ? '.95' : '.5'}+turb*${core ? '.25' : '.6'})*k;
      gl_FragColor=vec4(c*${core ? '2.6' : '1.7'},clamp(a,0.,1.));}`;
  const plumeGeo = (r0, r1, L) => new THREE.LatheGeometry([[r0, 0], [r1, -L * 0.14], [r1 * 0.92, -L * 0.34], [r1 * 0.6, -L * 0.62], [r1 * 0.26, -L * 0.86], [0.001, -L]].map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const mkFlame = (core, geo) => new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, uniforms: fU, vertexShader: flameVS, fragmentShader: flameFS(core) }));
  const flameOuter = mkFlame(false, plumeGeo(0.5, 1.15, 17)), flameCore = mkFlame(true, plumeGeo(0.3, 0.5, 11));
  const flame = new THREE.Group(); flame.add(flameOuter, flameCore); flame.position.y = 0.55;
  const proc = rocket.children.slice();                 // tutto lo scafo costruito in codice fin qui (il modello 3D lo sostituisce quando arriva)
  const flameWrap = new THREE.Group(); flameWrap.add(flame); rocket.add(flameWrap);
  const flameMat = flameCore.material; // gli uniform t e k sono condivisi dai due strati
  // fari della rampa, come nelle basi di lancio vere: illuminano lo scafo di notte
  for (const [x, z, c] of [[-9, 11, 0xfff2dd], [10, 9, 0xdfefff]]) { const f = new THREE.SpotLight(c, 260, 45, 0.42, 0.7, 1.6); f.position.set(x, 13, z); f.target.position.set(0, 5, 0); R.add(f, f.target); }
  const engineLight = new THREE.PointLight(0x9fd0ff, 0, 60, 2); engineLight.position.y = -0.5; rocket.add(engineLight);
  // fumo e polvere: sbuffi che corrono sul piazzale, più grandi e più numerosi vicino al motore
  const smokeTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(232,235,242,.9)'); g.addColorStop(0.45, 'rgba(226,230,238,.38)'); g.addColorStop(1, 'rgba(225,228,236,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const smoke = []; for (let i = 0; i < (mobile ? 50 : 150); i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false, color: 0xd8dde6, rotation: rnd(i + 7) * 6.28 })); s.position.set(0, 0.8, 0); R.add(s); smoke.push({ s, a: rnd(i) * Math.PI * 2, v: 0.5 + rnd(i + 1) * 1.3, d: rnd(i + 2) * 1.5, big: 0.7 + rnd(i + 3) * 1.1 }); }
  // onda d'urto: un anello di luce che si allarga sul piazzale all'accensione
  const blast = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 96, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, uniforms: { k: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float k;varying vec2 vUv;void main(){float r=length(vUv-.5)*2.;float e=smoothstep(.72,.93,r)*(1.-smoothstep(.93,1.,r));gl_FragColor=vec4(vec3(.7,.9,1.)*2.2,e*k);}' }));
  blast.rotation.x = -Math.PI / 2; blast.position.y = 0.56; blast.visible = false; R.add(blast);
  // scintille: frammenti incandescenti che schizzano via dal piazzale e ricadono piano (gravità lunare)
  const nSp = mobile ? 90 : 260, spPos = new Float32Array(nSp * 3), spSeed = [];
  for (let i = 0; i < nSp; i++) spSeed.push({ a: rnd(i * 3 + 11) * Math.PI * 2, v: 5 + rnd(i * 3 + 12) * 16, up: 1.2 + rnd(i * 3 + 13) * 3.6, d: rnd(i * 3 + 14) * 1.6 });
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: new THREE.Color(1.0, 0.82, 0.55).multiplyScalar(2.4), size: 0.09, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sparks.frustumCulled = false; sparks.visible = false; R.add(sparks);
  return { group: R, rocket, flameMat, engineLight, smoke, flame, flameWrap, proc, bellGlow, blast, sparks, spSeed };
}

export { vShape, buildV, buildTunnel };
