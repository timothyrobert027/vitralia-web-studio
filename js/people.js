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
  const load = (ready = (r, f) => f()) => { if (started) return; started = true;
  const loader = new GLTFLoader();
  const get = (f) => new Promise((ok) => loader.load(`assets/people/${f}.glb`, ok, undefined, () => ok(null)));
  Promise.all(FILES.map(get)).then((list) => {
    const ok = list.filter((g) => g && g.animations && g.animations.length);
    if (!ok.length) return;
    let left = ok.length; for (const g of ok) ready(g.scene, () => { if (--left === 0) place(ok); }); // prima si preparano shader e texture, poi si siedono
  });
  const place = (models) => {
    // per ogni modello: dove sono le anche durante l'animazione, per sedersi esattamente sulla sedia
    const protos = models.map((g) => {
      const root = g.scene, clip = g.animations[0], mx = new THREE.AnimationMixer(root), act = mx.clipAction(clip);
      act.play();
      let hips = null, head = null; root.traverse((o) => { if (o.isBone && /^hips$/i.test(o.name)) hips = o; if (o.isBone && /^head$/i.test(o.name)) head = o; });
      const at = (t) => { act.time = t; mx.update(0); root.updateMatrixWorld(true); return { h: hips.getWorldPosition(new THREE.Vector3()), d: head.getWorldPosition(new THREE.Vector3()) }; };
      // l'animazione "seduto" ha momenti in cui il personaggio si piega in avanti e sparisce dietro al monitor:
      // si tiene il tratto più lungo in cui sta dritto e lo si riproduce avanti e indietro (senza scatti)
      const N = 90, lean = [], dur = clip.duration;
      for (let i = 0; i < N; i++) { const q = at((i / (N - 1)) * dur); lean.push(q.d.z - q.h.z); }
      const lim = Math.min(...lean) + 0.08; let best = [0, 0], cur = -1;
      for (let i = 0; i <= N; i++) { if (i < N && lean[i] <= lim) { if (cur < 0) cur = i; } else if (cur >= 0) { if (i - 1 - cur > best[1] - best[0]) best = [cur, i - 1]; cur = -1; } }
      const t0 = (best[0] / (N - 1)) * dur, t1 = (best[1] / (N - 1)) * dur;
      const use = t1 - t0 > 1.5 ? THREE.AnimationUtils.subclip(clip, 'dritto', Math.round(t0 * 30), Math.round(t1 * 30), 30) : clip;
      const hp = at(t0 + (t1 - t0) / 2).h;
      mx.stopAllAction(); mx.uncacheRoot(root);
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material) o.material.envMapIntensity = 0.9; } });
      return { root, clip: use, hp, win: [t0, t1] };
    });
    api.protos = protos;
    occupied.forEach((s, i) => {
      const P = protos[i % protos.length], m = clone(P.root);
      m.rotation.y = Math.PI; // i modelli guardano verso +z, la persona guarda il monitor (-z)
      m.position.set(SEAT.x + P.hp.x, SEAT.y - P.hp.y, SEAT.z + P.hp.z);
      const mx = new THREE.AnimationMixer(m), a = mx.clipAction(P.clip);
      a.setLoop(THREE.LoopPingPong, Infinity); a.play(); a.time = (i * 1.37) % P.clip.duration; a.timeScale = 0.85 + (i % 3) * 0.1; // ognuno respira e si muove con il suo ritmo
      mixers.push(mx); s.g.add(m); s.person.visible = false; s.model = m;
    });
  };
  };
  const api = { load, protos: null, tick(dt, active) { if (!active) return; for (const m of mixers) m.update(dt); } };
  return api;
}
