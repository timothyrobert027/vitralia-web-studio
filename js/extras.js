// Dettagli che danno vita alle scene: il portale di energia della V e la base lunare attorno al laboratorio.
import * as THREE from 'three';
import { PALETTE } from './palette.js';
import { labTex } from './world.js';

const now = () => performance.now() / 1000;
const glow = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false });

// ---------- la V come portale spaziale ----------
// Tutto è figlio della V: sparisce con lei quando la camera l'ha attraversata.
export function buildPortal(V, mobile) {
  const P = new THREE.Group(); V.add(P);
  const cy = 0.65, coreZ = V.userData.coreZ, core = V.userData.core;
  const k = () => core.material.opacity / 0.92; // si spegne insieme al centro della V, mentre la camera lo attraversa
  // 1. cuore di energia: la sagoma del centro, accesa e in movimento (la luce in fondo al portale)
  const heart = new THREE.Mesh(core.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t;uniform float k;varying vec2 p;
      float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
      void main(){vec2 q=p-vec2(0.,-.75);float r=length(q),a=atan(q.y,q.x);
        float sw=n(vec2(a*2.+r*5.-t*1.6,r*4.-t*.9))*.6+n(vec2(a*5.-t*2.2,r*9.+t))*.4;           // vortice
        float c=exp(-r*r*1.6);
        vec3 col=mix(vec3(.2,.45,1.),vec3(.3,1.,.9),sw)+vec3(.8,.5,1.)*pow(sw,3.)*.6+vec3(1.)*c*.9;
        gl_FragColor=vec4(col*(1.1+.5*sin(t*2.3)),(.35+.65*sw)*k);}` }));
  heart.position.z = coreZ + 0.06; heart.renderOrder = 3; heart.visible = false; // tolta: durante l'ingresso risaltava come una seconda V, ora il passaggio è continuo
  // 2. bagliore dal fondo: una luce che filtra tra gli strati della V
  const auraTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(150,220,255,1)'); g.addColorStop(0.18, 'rgba(70,150,255,.6)'); g.addColorStop(0.45, 'rgba(110,70,255,.22)'); g.addColorStop(1, 'rgba(30,40,160,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: auraTex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  aura.position.set(0, cy - 1.2, coreZ - 1.5); aura.renderOrder = 1; P.add(aura);
  // 3. energia nel contorno: impulsi di luce che corrono lungo i bordi della V e scendono strato dopo strato verso il centro
  const edges = V.getObjectByName('VEdges'), morph = V.userData.morph;
  const eU = { t: { value: 0 }, k: { value: 1 }, morph };
  const flowVS = 'attribute vec3 target;attribute vec3 color;uniform float morph;varying vec3 vP;varying vec3 vC;void main(){vec3 p=mix(position,target,morph);vP=p;vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}';
  const edgeFlow = new THREE.Mesh(edges.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: eU, vertexShader: flowVS,
    fragmentShader: `uniform float t;uniform float k;varying vec3 vP;varying vec3 vC;
      void main(){float inw=pow(.5+.5*sin(vP.z*.21+t*2.7),5.);                        // onda che entra: dal bordo esterno verso il fondo
        float run=pow(.5+.5*sin((vP.y*1.6-abs(vP.x)*.9)*1.5+t*4.2+vP.z*.05),10.);      // scintille che scendono lungo i bracci
        float breathe=.55+.45*sin(t*1.5);
        vec3 c=vC*(1.4*inw+.35*breathe)+mix(vC,vec3(1.),.75)*run*1.6+vec3(.85,.95,1.)*inw*inw*.7;
        gl_FragColor=vec4(c,k);}` }));
  edgeFlow.renderOrder = 3; edgeFlow.frustumCulled = false; P.add(edgeFlow);
  // 4b. energia dentro la V: un plasma che scorre lungo i due bracci e converge nel punto d'ingresso
  const plasma = new THREE.Mesh(core.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, uniforms: eU,
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t;uniform float k;varying vec2 p;
      float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
      void main(){vec2 q=p-vec2(0.,-.4);float r=length(q);
        float flow=n(vec2(q.x*1.3,q.y*.9+t*1.5))*.55+n(vec2(q.x*3.1+t*.3,q.y*2.2+t*2.6))*.45;   // il plasma scende verso la punta
        float bands=pow(.5+.5*sin(r*2.4+t*3.2),3.);                                              // fronti d'onda che convergono
        flow=flow*.6+n(vec2(q.x*6.5-t*.4,q.y*5.+t*3.4))*.25+n(vec2(q.x*13.,q.y*11.+t*4.5))*.15;float e=smoothstep(.3,.9,flow)*.6+bands*.45;
        vec3 col=mix(vec3(.18,.42,1.),vec3(.25,.95,.88),clamp(p.x*.14+.5,0.,1.))+vec3(.7,.5,1.)*pow(flow,4.)*.5;
        float pull=1.+1.4*exp(-r*.55);                                                           // più luce verso l'ingresso
        gl_FragColor=vec4(col*pull,e*.34*k);}` }));
  plasma.position.z = 0.3; plasma.renderOrder = 2; P.add(plasma);
  // 4. particelle risucchiate: scendono a spirale dentro la V, verso il cuore
  const N = mobile ? 260 : 620, seed = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) seed[i] = Math.random();
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const parts = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { t: { value: 0 }, k: { value: 1 }, z1: { value: coreZ }, cy: { value: cy - 1.2 }, px: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `attribute vec4 seed;uniform float t;uniform float z1;uniform float cy;uniform float px;varying float vA;varying float vC;
      void main(){float u=fract(t*(.035+seed.z*.05)+seed.w);float e=u*u;float r=mix(3.+seed.y*5.,.2,pow(u,.6));float a=seed.x*6.2832+u*(5.+seed.z*4.);
        vec3 p=vec3(cos(a)*r,cy+sin(a)*r*.9,mix(7.,z1,e));vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        gl_PointSize=min(px*7.,px*(1.+seed.y*1.6)*(15./max(1.,-mv.z))*(1.+u));vA=smoothstep(0.,.08,u)*(1.-smoothstep(.9,1.,u));vC=seed.z;}`,
    fragmentShader: 'uniform float k;varying float vA;varying float vC;void main(){float d=length(gl_PointCoord-.5);float s=smoothstep(.5,.0,d);gl_FragColor=vec4(mix(vec3(.45,.75,1.),vec3(.45,1.,.9),vC)*1.8,s*s*vA*k);}' }));
  parts.frustumCulled = false; parts.renderOrder = 3; P.add(parts);
  parts.onBeforeRender = () => { const t = now(), kk = k(); heart.material.uniforms.t.value = t; heart.material.uniforms.k.value = kk; parts.material.uniforms.t.value = t; parts.material.uniforms.k.value = Math.min(1, kk * 1.4);
    aura.material.opacity = 0.85 * kk * (0.82 + 0.18 * Math.sin(t * 1.3));
    const inside = 1 - Math.min(1, V.userData.morph.value * 2.2); // entrando, l'energia sulla faccia della V si dissolve subito: resta la luce che arriva dal fondo
    eU.t.value = t; eU.k.value = Math.min(1, kk * 1.2) * inside; edgeFlow.visible = plasma.visible = kk * inside > 0.02; };
  return P;
}

// ---------- base lunare attorno al laboratorio ----------
// Tutto è figlio del laboratorio: sparisce con lui durante il volo verso l'orbita.
export function buildBase(lab, mats, mobile, R_LAB, ROCKET_AT) {
  const B = new THREE.Group(); lab.add(B);
  const dark = new THREE.MeshStandardMaterial({ map: labTex('metal-oscuro', mobile, { small: true }), color: 0xdfe6f2, roughness: 0.5, metalness: 0.7 }), white = new THREE.MeshStandardMaterial({ map: labTex('fachada-lab', mobile, { rep: [3, 1], small: true }), color: 0xe6eaf0, roughness: 0.55, metalness: 0.15 });
  const put = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = !mobile; m.receiveShadow = !mobile; B.add(m); return m; };
  // 1. corridoio pressurizzato dal laboratorio alla rampa: tubo di vetro con nervature e una fila di luci
  { const a = new THREE.Vector3(R_LAB + 0.6, 1.35, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(ROCKET_AT.z, ROCKET_AT.x)), b = new THREE.Vector3(ROCKET_AT.x, 1.35, ROCKET_AT.z).addScaledVector(new THREE.Vector3(ROCKET_AT.x, 0, ROCKET_AT.z).normalize(), -6.4);
    const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), dir = b.clone().sub(a).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const tube = put(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, len, 32, 1, true), new THREE.MeshPhysicalMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 })), mid.x, mid.y, mid.z); tube.quaternion.copy(q); tube.castShadow = false;
    const n = Math.max(3, Math.round(len / 1.6));
    for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n), rib = put(new THREE.Mesh(new THREE.TorusGeometry(1.17, 0.045, 8, 40), dark), p.x, p.y, p.z); rib.quaternion.copy(q); rib.rotateX(Math.PI / 2);
      const l = put(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), glow(PALETTE.teal, 3)), p.x, 0.32, p.z); l.castShadow = false; }
    const deck = put(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, len), dark), mid.x, 0.36, mid.z); deck.rotation.y = Math.atan2(dir.x, dir.z); }
  // 2. campo di pannelli solari, inclinati verso il sole
  { const panel = new THREE.BoxGeometry(3.4, 0.07, 1.9), pm = new THREE.MeshPhysicalMaterial({ color: 0x1a3a8c, emissive: 0x081a4a, roughness: 0.18, metalness: 0.85, clearcoat: 1, envMapIntensity: 1.6 }), post = new THREE.CylinderGeometry(0.06, 0.08, 1.1, 8);
    const rows = mobile ? 2 : 3, cols = 4, P = new THREE.InstancedMesh(panel, pm, rows * cols), S = new THREE.InstancedMesh(post, dark, rows * cols), F = new THREE.InstancedMesh(new THREE.BoxGeometry(3.46, 0.03, 1.96), dark, rows * cols), M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6, 0.3, 0));
    let i = 0; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) { const x = -44 + c * 4.3 + r * 0.8, z = 6 + r * 4.4;
      M.compose(new THREE.Vector3(x, 1.25, z), q, new THREE.Vector3(1, 1, 1)); P.setMatrixAt(i, M); M.compose(new THREE.Vector3(x, 1.215, z + 0.02), q, new THREE.Vector3(1, 1, 1)); F.setMatrixAt(i, M); M.compose(new THREE.Vector3(x, 0.55, z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)); S.setMatrixAt(i, M); }
    P.castShadow = S.castShadow = !mobile; B.add(P, S, F); }
  // 3. antenna parabolica che gira piano, con la luce di segnalazione che pulsa
  { const g = new THREE.Group(); g.position.set(-34, 0, -7); g.scale.setScalar(0.85); B.add(g);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 5.2, 12), dark); mast.position.y = 2.6; mast.castShadow = !mobile; g.add(mast);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.5, 24), dark); base.position.y = 0.25; g.add(base);
    const head = new THREE.Group(); head.position.y = 5.3; g.add(head);
    const dish = new THREE.Mesh(new THREE.LatheGeometry([[0.05, 0], [0.9, 0.12], [1.7, 0.45], [2.3, 0.95], [2.42, 1.0]].map(([r, y]) => new THREE.Vector2(r, y)), 48), new THREE.MeshStandardMaterial({ color: 0xe6eaf0, roughness: 0.35, metalness: 0.35, side: THREE.DoubleSide })); dish.rotation.x = -1.05; dish.castShadow = !mobile; head.add(dish);
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), dark); feed.position.set(0, 0.62, 1.08); feed.rotation.x = -1.05 + Math.PI / 2 - Math.PI / 2; head.add(feed);
    const bm = glow(0xff4a4a, 3); bm.transparent = true; const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bm); beacon.position.y = 5.75; g.add(beacon);
    beacon.onBeforeRender = () => { const t = now(); head.rotation.y = t * 0.12; bm.opacity = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.6), 6); }; }
  // 4. moduli abitativi: due cupole più piccole, illuminate da dentro e collegate al laboratorio
  for (const [x, z, r, col] of [[-23, -27, 4.6, PALETTE.teal], [24, -29, 3.6, PALETTE.azure]]) {
    const dome = put(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xa8d4ff, transparent: true, opacity: 0.2, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.5 })), x, 0.4, z); dome.castShadow = false;
    put(new THREE.Mesh(new THREE.CylinderGeometry(r + 0.25, r + 0.5, 0.45, 48), white), x, 0.2, z);
    const ring = put(new THREE.Mesh(new THREE.TorusGeometry(r + 0.05, 0.05, 8, 96), glow(col, 2.4)), x, 0.46, z); ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    const ribs = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2)), new THREE.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.35 })); ribs.position.set(x, 0.4, z); B.add(ribs);
    put(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, 1.6, 24), white), x, 1.2, z);
    const lamp = put(new THREE.Mesh(new THREE.SphereGeometry(r * 0.16, 16, 12), glow(0xfff0d0, 2.2)), x, 2.3, z); lamp.castShadow = false;
    if (!mobile) { const l = new THREE.PointLight(0xffe4b8, 30, r * 4, 2); l.position.set(x, 2.6, z); B.add(l); }
    // tubo di collegamento verso il laboratorio
    const a = new THREE.Vector3(x, 0, z), d = a.clone().normalize(), from = d.clone().multiplyScalar(R_LAB + 0.8), to = a.clone().addScaledVector(d, -(r + 0.3)), len = from.distanceTo(to), mid = from.clone().add(to).multiplyScalar(0.5);
    const t = put(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, len, 20), white), mid.x, 0.95, mid.z); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  }
  // 5. luci di pista: due file che lampeggiano in sequenza davanti all'ingresso, come un invito ad atterrare
  { const N = 14, g = new THREE.SphereGeometry(0.15, 10, 8), m = glow(PALETTE.azure, 3); m.transparent = true; const L = new THREE.InstancedMesh(g, m, N * 2), M = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) { M.setPosition(s * 3.2, 0.12, R_LAB + 4 + i * 2.6); L.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), M); }
    L.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 6), 3); B.add(L);
    L.onBeforeRender = () => { const t = now(); for (let i = 0; i < N; i++) { const v = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 2.2 - i * 0.55)), 4); col.setRGB(v, v, v); L.setColorAt(i * 2, col); L.setColorAt(i * 2 + 1, col); } L.instanceColor.needsUpdate = true; }; }
  return B;
}

// il rover gira piano davanti al laboratorio; la nave attraversa il cielo sopra la base
export function animateRover(m, R_LAB) {
  const fl = new THREE.Mesh(new THREE.ConeGeometry(1.5, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  const holder = m.parent; holder.add(fl);
  m.traverse((o) => { if (o.isMesh && !o.userData.hooked) { o.userData.hooked = true; o.onBeforeRender = () => { if (holder.userData.t === (holder.userData.t = Math.floor(now() * 60))) return; // una volta per fotogramma
    const a = now() * 0.035 + 1.2, cx = 2, cz = R_LAB + 8.5, rx = 16, rz = 3;
    holder.position.set(cx + Math.cos(a) * rx, 0, cz + Math.sin(a) * rz); const dx = -Math.sin(a) * rx, dz = Math.cos(a) * rz; holder.rotation.y = Math.atan2(dx, dz);
    fl.position.set(0, 1.0, 6.0); fl.rotation.x = -Math.PI / 2 - 0.12; }; } });
}
export function animateShip(m) {
  const holder = m.parent, eng = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.85, 1).multiplyScalar(3), toneMapped: false })); eng.position.set(0, 0.1, -4.5); holder.add(eng);
  eng.onBeforeRender = () => { const a = now() * 0.05 + 2.4, r = 78; holder.position.set(Math.cos(a) * r, 30 + Math.sin(a * 2.3) * 3, -18 + Math.sin(a) * r * 0.55);
    holder.rotation.set(0, Math.atan2(-Math.sin(a) * r, Math.cos(a) * r * 0.55), Math.sin(a * 2.3) * 0.12); eng.scale.setScalar(0.85 + 0.2 * Math.sin(now() * 30)); };
}
