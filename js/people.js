// Persone sedute alle postazioni occupate: personaggi 3D animati (generati con Higgsfield, rig e animazione "seduto" inclusi).
// Finché i modelli non sono arrivati, o se non arrivano, restano le figure semplici disegnate in codice.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { clone } from './vendor/jsm/utils/SkeletonUtils.js';

const FILES = ['p0', 'p1', 'p2', 'p3'];
const SEAT = new THREE.Vector3(0, 0.6, 0.6); // dove vanno le anche, nello spazio della postazione (sedia a z 0.55, seduta a 0.52)

export function seatPeople(seats) {
  const mixers = [];
  const occupied = [];
  for (const k of Object.keys(seats)) for (const s of seats[k]) if (s.person) occupied.push(s);
  if (!occupied.length) return { load() {}, tick() {} };
  let started = false;
  const load = () => { if (started) return; started = true;
  const loader = new GLTFLoader();
  const get = (f) => new Promise((ok) => loader.load(`assets/people/${f}.glb`, ok, undefined, () => ok(null)));
  Promise.all(FILES.map(get)).then((list) => {
    const models = list.filter((g) => g && g.animations && g.animations.length);
    if (!models.length) return;
    // per ogni modello: dove sono le anche durante l'animazione, per sedersi esattamente sulla sedia
    const protos = models.map((g) => {
      const root = g.scene, clip = g.animations[0], mx = new THREE.AnimationMixer(root);
      mx.clipAction(clip).play(); mx.update(clip.duration * 0.25); root.updateMatrixWorld(true);
      let hips = null; root.traverse((o) => { if (!hips && o.isBone && /hip|pelvis/i.test(o.name)) hips = o; });
      const hp = hips ? hips.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.55, 0);
      mx.stopAllAction(); mx.uncacheRoot(root);
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material) o.material.envMapIntensity = 0.9; } });
      return { root, clip, hp };
    });
    occupied.forEach((s, i) => {
      const P = protos[i % protos.length], m = clone(P.root);
      m.rotation.y = Math.PI; // i modelli guardano verso +z, la persona guarda il monitor (-z)
      m.position.set(SEAT.x + P.hp.x, SEAT.y - P.hp.y, SEAT.z + P.hp.z);
      const mx = new THREE.AnimationMixer(m), a = mx.clipAction(P.clip);
      a.play(); a.time = (i * 1.37) % P.clip.duration; a.timeScale = 0.85 + (i % 3) * 0.1; // ognuno respira e si muove con il suo ritmo
      mixers.push(mx); s.g.add(m); s.person.visible = false; s.model = m;
    });
  });
  };
  return { load, tick(dt, active) { if (!active) return; for (const m of mixers) m.update(dt); } };
}
