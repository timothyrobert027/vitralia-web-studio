// Modelli 3D di dettaglio (generati con Higgsfield: immagine → modello con texture e materiali fisici).
// Si caricano all'arrivo al laboratorio; finché non ci sono, o se non arrivano, restano le forme costruite in codice.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { PALETTE } from './palette.js';
import { animateRover, animateShip } from './extras.js';
import { cropScreens } from './world.js';

const prep = (root, env = 1.15) => root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.envMapIntensity = env; if (o.material.map) o.material.map.anisotropy = 8; } } });
// raggio dello scafo a metà altezza (le pinne e gli ugelli stanno in basso, quindi non contano)
function hullRadius(root) {
  let r = 0; const v = new THREE.Vector3(); root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), y0 = box.min.y + (box.max.y - box.min.y) * 0.45, y1 = box.min.y + (box.max.y - box.min.y) * 0.6, inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.y > y0 && v.y < y1) { v.applyMatrix4(inv); r = Math.max(r, Math.hypot(v.x, v.z)); } } });
  return r;
}

// molte copie dello stesso modello in una sola chiamata di disegno: place = matrici (nello spazio del laboratorio) dove metterle
function instances(gltf, parent, place, env = 1.0) {
  gltf.scene.updateMatrixWorld(true); const out = [];
  gltf.scene.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, place.length), M = new THREE.Matrix4();
    o.material.envMapIntensity = env; if (o.material.map) o.material.map.anisotropy = 8; naturalize(o.material);
    place.forEach((P, i) => im.setMatrixAt(i, M.multiplyMatrices(P, o.matrixWorld))); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; parent.add(im); out.push(im); });
  return out;
}
// i modelli generati portano la luce "dipinta" nella texture (emissiva al 100%): brillano da soli e sembrano di ghiaccio.
// Se ne lascia appena un velo (le ombre dipinte aiutano), il resto lo fanno le luci vere del laboratorio.
function naturalize(m) { if (!m || m.userData.nat) return; m.userData.nat = true;
  if (m.emissiveMap) m.emissiveIntensity = 0.16;
  if (m.metalnessMap || m.metalness > 0.35) { m.metalness = Math.min(m.metalness, 0.35); m.roughness = Math.max(m.roughness, 0.5); } // niente specchi frastagliati
  if (m.normalScale) m.normalScale.set(0.8, 0.8); m.needsUpdate = true; }
const TRS = (x, y, z, yaw, s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));

export function loadModels({ rk, lounge, canvasTex, base, R_LAB, mobile, lab, ready = (r, f) => f() }) {
  const L0 = new GLTFLoader();
  // ogni modello, appena scaricato, passa da ready(): shader e texture pronti prima che compaia (niente scatti)
  const L = { load: (url, cb, p, err) => L0.load(url, (g) => ready(g.scene, () => cb(g), /desk2|chair|plant|column/.test(url)), p, err) };
  // --- arredo del laboratorio: scrivanie, sedie, piante e colonne di dettaglio (modelli generati con Higgsfield) ---
  if (lab) {
    const seats = Object.values(lab.seats).flat(); for (const st of seats) st.g.updateMatrix();
    // scrivania con monitor: il fronte del modello guarda +z come le postazioni; piano a 0,72 m
    // le texture generate di scrivania e sedia sono un mosaico di riflessi (sembrano cristallo): forma tenuta, materiali veri e opachi
    const dress = (g, mat) => g.scene.traverse((o) => { if (o.isMesh) { o.material = mat; o.geometry.computeVertexNormals(); } });
    // sedia vera (Poly Haven, CC0): rete grafite e base cromata; lo schienale verso chi guarda, la persona siede rivolta al monitor
    L.load('assets/models/modern_arm_chair_01.glb', (g) => {
      instances(g, lab.lab, seats.map((st, i) => st.g.matrix.clone().multiply(TRS(0, 0, st.person ? 0.6 : 0.72, (st.person ? 0 : ((i * 37) % 9 - 4) * 0.06), 1))), 0.9);
      for (const st of seats) for (const m of st.parts.chair) m.visible = false;
    }, undefined, () => {});
    // una piantina vera su ogni scrivania, nell'angolo opposto alla lampada
    L.load('assets/models/potted_plant_04.glb', (g) => {
      instances(g, lab.lab, seats.map((st, i) => st.g.matrix.clone().multiply(TRS(-0.6, 0.768, -0.22, i * 1.3, 1.25))), 1.0);
    }, undefined, () => {});
    // piante vere al posto di quelle stilizzate, più qualcuna in più tra i reparti
    L.load('assets/models/plant.glb', (g) => { const s = 1.16, at = lab.plants.at.concat([[11.5, 11.5], [-11.5, 11.5], [12.8, -9.5], [-12.8, -9.5]]);
      instances(g, lab.lab, at.map(([x, z], i) => TRS(x, 0.31 + 0.95 * s, z, i * 1.9, s * (0.9 + (i % 3) * 0.08))), 1.0);
      for (const m of lab.plants.meshes) m.visible = false;
    }, undefined, () => {});
    // colonne ad albero lungo la facciata: danno struttura e scala alla sala
    L.load('assets/models/column.glb', (g) => { const s = 3.5, P = [];
      for (let k = 0; k < 8; k++) { const a = ((22.5 + 45 * k) * Math.PI) / 180, r = R_LAB - 1.5; P.push(TRS(Math.cos(a) * r, 0.31 + 0.95 * s, Math.sin(a) * r, -a + Math.PI / 4, s)); }
      // colonne: la texture generata è un mosaico di riflessi (sembra ghiaccio rotto). Si tiene la forma e si veste di metallo satinato chiaro,
      // come la struttura vera di una cupola: le luci del laboratorio la modellano in modo naturale
      const sat = new THREE.MeshStandardMaterial({ color: 0xc9d3e0, metalness: 0.55, roughness: 0.32, envMapIntensity: 1.1 });
      g.scene.traverse((o) => { if (o.isMesh) { o.material = sat; o.geometry.computeVertexNormals(); } });
      instances(g, lab.lab, P, 1.1);
    }, undefined, () => {});
  }
  // --- razzo ---
  L.load('assets/models/rocket.glb', (g) => {
    const m = g.scene; prep(m, 0.8);
    m.traverse((o) => { if (o.isMesh && o.material) o.material.color.multiplyScalar(0.78); }); // lo scafo bianco sotto i fari non deve bruciarsi
    const box = new THREE.Box3().setFromObject(m), h = box.max.y - box.min.y, s = 9.9 / h;
    const rHull = hullRadius(m) * s;
    m.scale.setScalar(s); m.position.y = 0.42 - box.min.y * s;
    for (const o of rk.proc) o.visible = false;        // lo scafo costruito in codice lascia il posto al modello
    rk.rocket.add(m);
    rk.flameWrap.scale.set(1.5, 1.2, 1.5); rk.flameWrap.position.y = -0.05;
    // la scritta e la V del logo restano sullo scafo: una fascia trasparente appena sopra la superficie, su due lati
    const tex = canvasTex(512, 1024, (c, w, hh) => {
      c.clearRect(0, 0, w, hh);
      const vs = 0.2, ox = w / 2 - 845 * vs, oy = 10; const vg = c.createLinearGradient(ox, 0, ox + 1690 * vs, 0); vg.addColorStop(0, PALETTE.blue); vg.addColorStop(0.5, PALETTE.azure); vg.addColorStop(1, PALETTE.teal);
      c.fillStyle = vg; c.beginPath(); [[65, 278], [497, 278], [845, 1180], [1193, 278], [1625, 278], [1029, 1822], [662, 1822]].forEach(([x, y], i) => (i ? c.lineTo(ox + x * vs, oy + y * vs) : c.moveTo(ox + x * vs, oy + y * vs))); c.closePath(); c.fill();
      c.save(); c.translate(w / 2, 720); c.rotate(-Math.PI / 2); c.font = '600 54px Inter, -apple-system, system-ui, sans-serif'; try { c.letterSpacing = '10px'; } catch (e) { /* non supportato: resta la spaziatura normale */ } c.fillStyle = '#16203b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DEPLOY WEBSITES', 0, 0); c.restore();
    });
    const arc = 0.95, dm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const a of [-0.58, -0.58 + Math.PI]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(rHull * 1.03, rHull * 1.03, rHull * arc * 2, 24, 1, true, a - arc / 2, arc), dm); d.position.y = 0.42 + 9.9 * 0.5; d.renderOrder = 1; rk.rocket.add(d); }
    rk.model = m;
  }, undefined, () => {});
  // --- rover lunare e nave da carico: la base è abitata ---
  if (false) L.load('assets/models/rover.glb', (g) => {
    const m = g.scene; prep(m, 1.0); const box = new THREE.Box3().setFromObject(m), s = 5.2 / Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    m.scale.setScalar(s); m.position.y = -box.min.y * s; m.rotation.y = Math.PI / 2;
    const holder = new THREE.Group(); holder.add(m); base.add(holder); animateRover(m, R_LAB);
  }, undefined, () => {});
  if (base && !mobile) L.load('assets/models/ship.glb', (g) => {
    const m = g.scene; prep(m, 1.2); const box = new THREE.Box3().setFromObject(m), s = 9 / Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    m.scale.setScalar(s); m.rotation.y = Math.PI / 2;
    const holder = new THREE.Group(); holder.add(m); base.add(holder); animateShip(m);
  }, undefined, () => {});
  // salotto della sala Su misura: divano, due poltrone e tavolino veri (Poly Haven, CC0), rivolti al grande schermo
  if (lounge) {
    const dir = new THREE.Vector3(Math.sin(lounge.yaw), 0, Math.cos(lounge.yaw)), side = new THREE.Vector3(dir.z, 0, -dir.x), c = lounge.c;
    const put = (url, p, yaw, s = 1) => L.load(url, (g) => { const m = g.scene; prep(m, 1.0); m.traverse((o) => o.isMesh && naturalize(o.material)); m.scale.setScalar(s); m.position.copy(p); m.rotation.y = yaw; lounge.parent.add(m); lounge.sofa.visible = lounge.table.visible = false; }, undefined, () => {});
    put('assets/models/sofa_03.glb', c.clone().addScaledVector(dir, -1.35), lounge.yaw, 1.05);
    put('assets/models/modern_coffee_table_01.glb', c.clone(), lounge.yaw + Math.PI / 2, 1.1);
    for (const sg of [-1, 1]) { const p = c.clone().addScaledVector(side, sg * 1.75).addScaledVector(dir, 0.15); put('assets/models/mid_century_lounge_chair.glb', p, Math.atan2(c.x - p.x, c.z - p.z) - sg * 0.35); }
  }
}
