// Esplorazione libera: il visitatore prende la camera e gira per il laboratorio come vuole.
// Un dito (o il mouse) per guardarsi intorno, due dita o la rotella per avanzare, un tocco sul pavimento per andarci.
// Il percorso guidato resta com'era: da qui si esce con un tocco e si torna dove si era.
import * as THREE from 'three';

export function makeExplorer({ cam, canvas, floorY, center, radius, onGift, gifts = [] }) {
  const E = { active: false };
  const pos = new THREE.Vector3(), goal = new THREE.Vector3(); let yaw = 0, pitch = 0, yawT = 0, pitchT = 0, walking = false;
  const EYE = 1.7, MIN_Y = 0.95, MAX_Y = 5.6, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -floorY), hit = new THREE.Vector3(), fwd = new THREE.Vector3();
  const clampGoal = () => { const dx = goal.x - center.x, dz = goal.z - center.z, d = Math.hypot(dx, dz), R = radius - 1.1; if (d > R) { goal.x = center.x + (dx / d) * R; goal.z = center.z + (dz / d) * R; } goal.y = Math.min(floorY + MAX_Y, Math.max(floorY + MIN_Y, goal.y)); };
  const dirOf = (y, p, v) => v.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  E.enter = () => { pos.copy(cam.position); goal.copy(pos); const d = cam.getWorldDirection(fwd); yaw = yawT = Math.atan2(-d.x, -d.z); pitch = pitchT = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)); clampGoal(); walking = false; E.active = true; };
  E.exit = () => { E.active = false; pts.clear(); };
  E.update = (dt) => { const k = Math.min(1, dt * 7); yaw += (yawT - yaw) * k; pitch += (pitchT - pitch) * k; pos.lerp(goal, Math.min(1, dt * (walking ? 2.4 : 6))); if (walking && pos.distanceTo(goal) < 0.05) walking = false;
    cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(pos.x + dirOf(yaw, pitch, fwd).x, pos.y + fwd.y, pos.z + fwd.z); };
  const dolly = (m) => { dirOf(yawT, pitchT, fwd); goal.addScaledVector(fwd, m); clampGoal(); walking = false; };
  // --- gesti ---
  const pts = new Map(); let pinch = 0, moved = 0, downAt = 0, downX = 0, downY = 0;
  canvas.addEventListener('pointerdown', (e) => { if (!E.active) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; downAt = performance.now(); downX = e.clientX; downY = e.clientY; } pinch = 0; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
  canvas.addEventListener('pointermove', (e) => { if (!E.active || !pts.has(e.pointerId)) return; const p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) { moved += Math.abs(dx) + Math.abs(dy); const s = 0.0052 * (cam.fov / 50); yawT += dx * s; pitchT = THREE.MathUtils.clamp(pitchT + dy * s, -1.15, 1.25); }
    else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) dolly((d - pinch) * 0.03); pinch = d; moved = 99; } });
  const up = (e) => { if (!E.active) return; const was = pts.size; pts.delete(e.pointerId); pinch = 0;
    if (was === 1 && moved < 9 && performance.now() - downAt < 450) tap(downX, downY); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = 0; });
  canvas.addEventListener('wheel', (e) => { if (!E.active) return; e.preventDefault(); dolly(-e.deltaY * 0.006); }, { passive: false });
  addEventListener('keydown', (e) => { if (!E.active || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return; const m = { ArrowUp: 1, w: 1, ArrowDown: -1, s: -1 }[e.key]; if (m) { dolly(m * 0.9); e.preventDefault(); } const r = { ArrowLeft: 1, a: 1, ArrowRight: -1, d: -1 }[e.key]; if (r) { yawT += r * 0.18; e.preventDefault(); } });
  function tap(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
    // prima i regali nascosti: bisogna essere abbastanza vicini per raccoglierli
    const g = ray.intersectObjects(gifts.map((q) => q.hit), false)[0]; if (g && g.distance < 9) { onGift && onGift(gifts.find((q) => q.hit === g.object)); return; }
    if (ray.ray.intersectPlane(plane, hit) && hit.distanceTo(cam.position) < 60) { goal.set(hit.x, floorY + EYE, hit.z); // ci si ferma un passo prima del punto toccato
      const back = new THREE.Vector3(pos.x - hit.x, 0, pos.z - hit.z); if (back.length() > 1.2) goal.addScaledVector(back.normalize(), 0.9); clampGoal(); walking = true; }
  }
  return E;
}

// un regalo nascosto: un piccolo cristallo che ruota e pulsa piano, con un'area di tocco generosa
export function makeGift(parent, x, y, z, color = 0x3fe0cc) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), toneMapped: false })); g.add(m);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); g.add(halo);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); g.add(hit);
  m.onBeforeRender = () => { const t = performance.now() / 1000; m.rotation.y = t * 1.2; m.position.y = Math.sin(t * 1.6) * 0.05; halo.scale.setScalar(1 + 0.15 * Math.sin(t * 2.2)); };
  return { g, hit };
}
