// Ingresso del laboratorio e squadra di astronauti, tutto costruito in codice (nessun modello esterno).
// - Camera stagna: portale bianco ad arco con filo di luce, volta di vetro su costoloni, porte scorrevoli che si aprono con uno sbuffo di vapore
//   quando si entra, pavimento in lamiera antiscivolo e passerella fino alla pista.
// - Astronauti articolati (anche, ginocchia, spalle, gomiti): uno cammina a balzi lenti, uno saltella, uno ha saltato troppo
//   e fluttua via, il collega lo trattiene per il tubo dell'aria.
import * as THREE from 'three';
import { PALETTE } from './palette.js';
import { canvasTex } from './world.js';

const now = () => performance.now() / 1000;
// lamiera antiscivolo: rombi in rilievo su acciaio scuro
let _grip = null;
const gripTex = () => _grip || (_grip = canvasTex(256, 256, (c, w) => {
  c.fillStyle = '#7d838b'; c.fillRect(0, 0, w, w);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const cx = x * 32 + 16 + (y % 2 ? 8 : -8), cy = y * 32 + 16, a = (x + y) % 2 ? 0.6 : -0.6;
    c.save(); c.translate(cx, cy); c.rotate(a); c.fillStyle = '#a3a9b1'; c.fillRect(-11, -3, 22, 6); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-11, 2, 22, 2); c.restore();
  }
}, { repeat: 1 }));

// profilo ad arco: pareti dritte fino a h, poi mezzo cerchio di raggio W
const arch = (W, h, n = 40) => { const p = [new THREE.Vector3(-W, 0, 0), new THREE.Vector3(-W, h, 0)];
  for (let i = 1; i < n; i++) { const a = Math.PI - (i / n) * Math.PI; p.push(new THREE.Vector3(Math.cos(a) * W, h + Math.sin(a) * W, 0)); }
  p.push(new THREE.Vector3(W, h, 0), new THREE.Vector3(W, 0, 0)); return new THREE.CatmullRomCurve3(p, false, 'catmullrom', 0.05); };

// vetro delle porte: un velo chiaro con un riflesso diagonale morbido (stabile su ogni telefono)
let _sheen = null;
const sheenMat = () => _sheen || (_sheen = new THREE.MeshBasicMaterial({ map: canvasTex(128, 256, (c, w, h) => { c.fillStyle = 'rgba(210,232,255,.16)'; c.fillRect(0, 0, w, h);
  const g = c.createLinearGradient(0, h, w, 0); g.addColorStop(0.25, 'rgba(255,255,255,0)'); g.addColorStop(0.42, 'rgba(255,255,255,.22)'); g.addColorStop(0.5, 'rgba(255,255,255,.06)'); g.addColorStop(0.62, 'rgba(255,255,255,.16)'); g.addColorStop(0.75, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }),
  transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
export function buildAirlock(lab, { R_LAB, mobile, sign }) {
  const g = new THREE.Group(); g.position.set(0, 0, R_LAB); lab.add(g);
  const W = 2.6, H = 2.4, Z0 = -0.3, Z1 = 3.4, F = 0.31;
  const white = new THREE.MeshStandardMaterial({ color: 0xeef0f3, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.9 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xdff0ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.12, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false });
  const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.teal).multiplyScalar(2.4), toneMapped: false });
  const frameM = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.4, metalness: 0.6 });
  // pavimento rialzato in lamiera, filo di luce sul bordo
  const gt = gripTex().clone(); gt.needsUpdate = true; gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(3, 2.2);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * W, F, Z1 - Z0), [white, white, new THREE.MeshStandardMaterial({ map: gt, color: 0xc4cad2, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.9 }), white, white, white]);
  floor.position.set(0, F / 2, (Z0 + Z1) / 2); floor.receiveShadow = true; g.add(floor);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(2 * W, 0.02, 0.03), led); edge.position.set(0, F - 0.03, Z1 + 0.005); g.add(edge);
  // volta di vetro e pareti laterali
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(W, W, Z1 - Z0, 48, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), glass); vault.position.set(0, F + H, (Z0 + Z1) / 2); vault.renderOrder = 3; g.add(vault);
  for (const s of [-1, 1]) { const wl = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0, H).rotateY(Math.PI / 2), glass); wl.position.set(s * W, F + H / 2, (Z0 + Z1) / 2); wl.renderOrder = 3; g.add(wl); }
  // costoloni bianchi e portale d'ingresso più spesso con il filo di luce all'interno
  const ribs = [];
  for (const z of [Z0 + 0.15, (Z0 + Z1) / 2 - 0.4, (Z0 + Z1) / 2 + 0.9]) { const r = new THREE.Mesh(new THREE.TubeGeometry(arch(W, H), 80, 0.1, 10, false), white); r.position.set(0, F, z); g.add(r); ribs.push(r); }
  const portal = new THREE.Mesh(new THREE.TubeGeometry(arch(W + 0.08, H), 96, 0.24, 14, false), white); portal.position.set(0, F, Z1); portal.castShadow = !mobile; g.add(portal);
  const halo = new THREE.Mesh(new THREE.TubeGeometry(arch(W - 0.2, H), 96, 0.028, 6, false), led); halo.position.set(0, F, Z1 + 0.06); g.add(halo);
  // insegna sotto la chiave dell'arco (la camera passa sotto: bordo inferiore oltre i 4 m)
  if (sign) { sign.position.set(0, F + H + 1.62, Z1 + 0.02); g.add(sign); }
  // porte scorrevoli di vetro con profilo nero sottile
  const doors = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Group(), DW = W, DH = 2.55;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(DW - 0.04, DH - 0.04), sheenMat()); pane.renderOrder = 3; d.add(pane);
    const fr = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(DW, DH, 0.02)), new THREE.LineBasicMaterial({ color: 0x20242a })); d.add(fr);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.05), frameM); bar.position.set(-s * (DW / 2 - 0.12), 0, 0.04); d.add(bar);
    d.position.set(s * DW / 2, F + DH / 2, Z1 - 0.12); d.userData = { s, x0: s * DW / 2 }; g.add(d); doors.push(d);
  }
  // vapore all'apertura: nuvole morbide che si allargano e svaniscono
  const puffTex = canvasTex(128, 128, (c) => { const gr = c.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(240,246,255,.75)'); gr.addColorStop(0.5, 'rgba(225,236,250,.25)'); gr.addColorStop(1, 'rgba(220,232,250,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); });
  const puffs = []; for (let i = 0; i < (mobile ? 7 : 12); i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; g.add(sp); puffs.push({ sp, a: (i / 12) * Math.PI * 2 + Math.random(), v: 0.6 + Math.random() * 0.9, y: 0.1 + Math.random() * 1.6 }); }
  // passerella in lamiera dalla porta alla pista, che sfuma nel suolo
  const wt = gripTex().clone(); wt.needsUpdate = true; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(2.4, 9);
  const fade = canvasTex(8, 256, (c) => { const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, '#fff'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, 8, 256); }, { srgb: false });
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wt, color: 0xc4cad2, alphaMap: fade, transparent: true, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.9, depthWrite: false }));
  walk.position.set(0, 0.135, Z1 + 7); walk.renderOrder = 1; walk.receiveShadow = true; g.add(walk);

  const st = { open: false, k: 0, puffAt: -9 };
  // una volta per fotogramma, appeso al rendering del portale
  let last = -1;
  portal.onBeforeRender = () => { const t = now(); if (t === last) return; const dt = Math.min(0.05, last < 0 ? 0 : t - last); last = t;
    const was = st.k; st.k += ((st.open ? 1 : 0) - st.k) * Math.min(1, dt * 2.6); const e = st.k * st.k * (3 - 2 * st.k);
    if (st.open && was < 0.02 && st.k >= 0.02) st.puffAt = t;
    for (const d of doors) d.position.x = d.userData.x0 + d.userData.s * e * (W - 0.15);
    const pk = (t - st.puffAt) / 2.4;
    for (const p of puffs) { const on = pk >= 0 && pk < 1; p.sp.visible = on; if (!on) continue;
      const r = 0.3 + pk * 2.2 * p.v; p.sp.position.set(Math.cos(p.a) * r * 0.9, F + p.y + pk * 0.6, Z1 + 0.4 + Math.abs(Math.sin(p.a)) * r * 0.7);
      p.sp.scale.setScalar(0.8 + pk * 2.2); p.sp.material.opacity = 0.55 * Math.sin(Math.min(1, pk * 1.4) * Math.PI) * (1 - pk * 0.4); }
    halo.material.color.setRGB(0.25, 0.88, 0.8).multiplyScalar(2 + 0.5 * Math.sin(t * 2)); };
  return st;
}

// ---------- astronauti ----------
const A_G = { torso: new THREE.CapsuleGeometry(0.26, 0.42, 6, 16), helmet: new THREE.SphereGeometry(0.235, 24, 18), visor: new THREE.SphereGeometry(0.19, 22, 16, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.26, Math.PI * 0.42),
  pack: new THREE.BoxGeometry(0.44, 0.56, 0.22), packTop: new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10), ring: new THREE.TorusGeometry(0.2, 0.035, 8, 24),
  upper: new THREE.CapsuleGeometry(0.085, 0.3, 4, 10), lower: new THREE.CapsuleGeometry(0.075, 0.28, 4, 10), glove: new THREE.SphereGeometry(0.085, 12, 10),
  thigh: new THREE.CapsuleGeometry(0.105, 0.32, 4, 10), shin: new THREE.CapsuleGeometry(0.095, 0.3, 4, 10), boot: new THREE.BoxGeometry(0.17, 0.12, 0.3), panel: new THREE.BoxGeometry(0.22, 0.14, 0.04) };
const A_M = { suit: new THREE.MeshStandardMaterial({ color: 0xeef1f4, roughness: 0.68, metalness: 0, envMapIntensity: 1 }), grey: new THREE.MeshStandardMaterial({ color: 0xb7bec8, roughness: 0.5, metalness: 0.3 }),
  visor: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.12, metalness: 1, envMapIntensity: 2 }), boot: new THREE.MeshStandardMaterial({ color: 0x5b626c, roughness: 0.8 }),
  panel: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.9, 0.85).multiplyScalar(1.6), toneMapped: false }) };
function astronaut(shadow) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const m = (geo, mat, x, y, z, parent = body) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; parent.add(o); return o; };
  m(A_G.torso, A_M.suit, 0, 1.25, 0); m(A_G.helmet, A_M.suit, 0, 1.84, 0); const v = m(A_G.visor, A_M.visor, 0, 1.845, 0.045); v.rotation.y = 0;
  m(A_G.ring, A_M.grey, 0, 1.62, 0).rotation.x = Math.PI / 2; const pack = m(A_G.pack, A_M.grey, 0, 1.33, -0.29); m(A_G.packTop, A_M.grey, 0, 1.66, -0.29).rotation.z = Math.PI / 2; m(A_G.panel, A_M.panel, 0, 1.3, 0.25);
  const limb = (x, y, a, b, end, endY, endZ) => { const j = new THREE.Group(); j.position.set(x, y, 0); body.add(j); m(a, A_M.suit, 0, -0.2, 0, j);
    const k = new THREE.Group(); k.position.set(0, -0.4, 0); j.add(k); m(b, A_M.suit, 0, -0.19, 0, k); m(end, end === A_G.boot ? A_M.boot : A_M.grey, 0, endY, endZ, k); return { j, k }; };
  const arms = [-1, 1].map((s) => limb(s * 0.34, 1.5, A_G.upper, A_G.lower, A_G.glove, -0.4, 0)), legs = [-1, 1].map((s) => limb(s * 0.13, 0.92, A_G.thigh, A_G.shin, A_G.boot, -0.42, 0.05));
  for (const [i, a] of arms.entries()) a.j.rotation.z = (i ? 1 : -1) * 0.14;
  return { root, body, arms, legs, pack };
}
const _v = new THREE.Vector3();
export function buildCrew(lab, { R_LAB, mobile, blob }) {
  const shadow = !mobile, Z = R_LAB;
  const walker = astronaut(shadow), hopper = astronaut(shadow), holder = astronaut(shadow), floater = astronaut(shadow);
  for (const a of [walker, hopper, holder, floater]) lab.add(a.root);
  for (const a of [walker, hopper, holder]) blob?.(a.root, 0, 0, 1.1, 0.9, 0.1);
  hopper.root.position.set(5.6, 0, Z + 7.5); hopper.root.rotation.y = -0.5;
  holder.root.position.set(-5.4, 0, Z + 11.8); holder.root.rotation.y = 2.16;
  // carrello dell'aria da cui parte il tubo
  const cart = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.5), A_M.grey); cart.position.set(-6.6, 0.3, Z + 12.6); cart.rotation.y = 0.4; cart.castShadow = shadow; lab.add(cart);
  const hoseM = new THREE.MeshStandardMaterial({ color: 0xe0962f, roughness: 0.5, metalness: 0.05 }); let hose = null; // tubo dell'aria arancione: si vede bene sul suolo grigio
  const hands = new THREE.Vector3(), pack = new THREE.Vector3(), cartP = new THREE.Vector3(-6.6, 0.55, Z + 12.6);
  const swing = (a, ph, amp) => { a.arms[0].j.rotation.x = Math.sin(ph) * amp; a.arms[1].j.rotation.x = -Math.sin(ph) * amp; a.arms[0].k.rotation.x = a.arms[1].k.rotation.x = -0.3;
    a.legs[0].j.rotation.x = -Math.sin(ph) * amp; a.legs[1].j.rotation.x = Math.sin(ph) * amp; a.legs[0].k.rotation.x = Math.max(0, Math.sin(ph + 1.2)) * amp * 1.3; a.legs[1].k.rotation.x = Math.max(0, -Math.sin(ph + 1.2)) * amp * 1.3; };
  let last = -1, frame = 0;
  walker.body.children[0].onBeforeRender = () => { const t = now(); if (t === last) return; last = t; frame++;
    // 1. cammina avanti e indietro a balzi lenti (gravità lunare): passi lunghi, il corpo galleggia tra un appoggio e l'altro
    { const T = 16, u = (t % T) / T, go = u < 0.5, k = go ? u * 2 : 2 - u * 2, x = -9.2 + 5.2 * (k * k * (3 - 2 * k)), turn = Math.min(1, Math.abs(u - 0.5) * 30, Math.min(u, 1 - u) * 30);
      walker.root.position.set(x, 0, Z + 8.6); walker.root.rotation.y = (go ? 1 : -1) * Math.PI / 2 * turn;
      const ph = t * 3.1; swing(walker, ph, 0.42 * turn); walker.body.position.y = Math.abs(Math.sin(ph)) * 0.16 * turn; walker.body.rotation.x = 0.06; }
    // 2. saltella sul posto: su lento, giù lento, ginocchia piegate all'atterraggio, braccia aperte in volo
    { const T = 2.1, u = (t % T) / T, air = u > 0.18 && u < 0.92, s = air ? (u - 0.18) / 0.74 : 0, y = 4 * s * (1 - s) * 1.05, crouch = air ? 0 : Math.sin((u < 0.18 ? u / 0.18 : (u - 0.92) / 0.08 * 0.5) * Math.PI) * 0.5;
      hopper.body.position.y = y - crouch * 0.18; for (const l of hopper.legs) { l.j.rotation.x = -crouch * 0.9 - (air ? 0.15 : 0); l.k.rotation.x = crouch * 1.6 + (air ? 0.4 : 0); }
      for (const [i, a] of hopper.arms.entries()) { a.j.rotation.z = (i ? 1 : -1) * (0.2 + (air ? 1.1 * Math.sin(s * Math.PI) : 0)); a.k.rotation.x = -0.2; } }
    // 3. il salto troppo forte: uno fluttua via a mezz'aria, agitando braccia e gambe; il collega puntato sui talloni lo trattiene per il tubo
    { const bob = Math.sin(t * 0.8), drift = Math.sin(t * 0.37);
      floater.root.position.set(-3.4 + drift * 0.5, 4.2 + bob * 0.55, Z + 10.6 + Math.cos(t * 0.43) * 0.4); floater.root.rotation.set(0.35 + 0.25 * Math.sin(t * 0.6), t * 0.25, 0.4 * Math.sin(t * 0.5));
      for (const [i, a] of floater.arms.entries()) { a.j.rotation.z = (i ? 1 : -1) * (1.2 + 0.6 * Math.sin(t * 5 + i)); a.k.rotation.x = -0.6 - 0.4 * Math.sin(t * 6 + i); }
      for (const [i, l] of floater.legs.entries()) { l.j.rotation.x = 0.5 * Math.sin(t * 4.2 + i * Math.PI); l.k.rotation.x = 0.6 + 0.4 * Math.sin(t * 4.2 + i * Math.PI + 1); }
      const tug = Math.max(0, bob); holder.body.rotation.x = -0.32 - tug * 0.12; holder.body.position.z = -0.08 - tug * 0.06;
      holder.legs[0].j.rotation.x = -0.55; holder.legs[0].k.rotation.x = 0.5; holder.legs[1].j.rotation.x = 0.4; holder.legs[1].k.rotation.x = 0.15;
      for (const a of holder.arms) { a.j.rotation.x = -2.2 + tug * 0.2; a.k.rotation.x = -0.35; a.j.rotation.z *= 0.98; } }
    // tubo: carrello → mani del collega → zaino di chi fluttua, con un po' di lasco (ogni due fotogrammi basta)
    if (frame % 2 === 0 || !hose) {
      holder.root.updateMatrixWorld(true); floater.root.updateMatrixWorld(true);
      holder.arms[0].k.children[1].getWorldPosition(hands); holder.arms[1].k.children[1].getWorldPosition(_v); hands.add(_v).multiplyScalar(0.5); floater.pack.getWorldPosition(pack);
      lab.worldToLocal(hands); lab.worldToLocal(pack);
      const m1 = cartP.clone().lerp(hands, 0.5); m1.y = 0.12; const m2 = hands.clone().lerp(pack, 0.5); m2.y -= 0.35;
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([cartP, m1, hands, m2, pack]), 48, 0.055, 7, false);
      if (hose) { hose.geometry.dispose(); hose.geometry = geo; } else { hose = new THREE.Mesh(geo, hoseM); hose.castShadow = shadow; hose.frustumCulled = false; lab.add(hose); }
    }
  };
  for (const a of [walker, hopper, holder, floater]) a.root.traverse((o) => { o.frustumCulled = false; });
  return { walker, hopper, holder, floater };
}
