// Liquid Glass vero, dentro il motore 3D: ogni pannello dell'interfaccia è una lastra di vetro pieno
// (bordi arrotondati, faccia bombata) attraversata dalla luce. Il raggio entra, si piega, percorre il vetro,
// esce e cade sulla scena: per questo ai bordi lo sfondo si ingrandisce, si capovolge e si scompone nei colori.
// Il calcolo della lastra è adattato da liquid-glass di zerowing (licenza MIT, github.com/MuhammadaliMS/liquid-glass);
// qui lo sfondo non è un'immagine ma la scena viva appena disegnata, quindi il vetro piega davvero ciò che ha dietro.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from './vendor/jsm/postprocessing/Pass.js';

const VS = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';
const BLUR = `uniform sampler2D u_background;uniform vec2 u_size;uniform vec2 u_step;
vec3 lin(vec2 uv){return pow(clamp(texture2D(u_background,clamp(uv,.001,.999)).rgb,0.,1.),vec3(2.2));}
void main(){vec2 uv=gl_FragCoord.xy/u_size;vec3 c=vec3(0.);float t=0.;
  for(int y=-2;y<=2;y++){for(int x=-2;x<=2;x++){vec2 o=vec2(float(x),float(y));float w=exp(-dot(o,o)*.5);c+=lin(uv+o*u_step)*w;t+=w;}}
  gl_FragColor=vec4(pow(c/t,vec3(1./2.2)),1.);}`;
const GLASS = `uniform sampler2D u_scene;uniform sampler2D u_frost;uniform vec2 u_size;uniform float u_dpr;uniform int u_count;
uniform vec4 u_rect[MAX_PANES];uniform vec4 u_look[MAX_PANES];uniform vec4 u_tint[MAX_PANES];uniform vec4 u_profile[MAX_PANES];uniform vec4 u_extra[MAX_PANES];
uniform vec2 u_light;uniform vec2 u_pointer;uniform float u_time;uniform float u_dof;
const float CAMERA=780.;const float BACKGROUND=-190.;
vec4 R;vec4 L;vec4 T;vec4 P;vec4 X;vec2 pointerLocal;
vec3 sceneColor(vec2 px,float frost){vec2 uv=clamp(vec2(px.x/u_size.x,1.-px.y/u_size.y),.001,.999);
  return mix(pow(clamp(texture2D(u_scene,uv).rgb,0.,1.),vec3(2.2)),pow(clamp(texture2D(u_frost,uv).rgb,0.,1.),vec3(2.2)),clamp(frost,0.,1.));} // la scena può avere valori sotto zero (grana) o sopra uno: senza limiti la potenza dà rumore colorato su alcuni telefoni
// stelle dentro il vetro: punti minuscoli su una griglia irregolare, che brillano piano ognuno con il suo ritmo (due strati: vicine e lontane)
float starLayer(vec2 p,float cell,float keep){vec2 g=floor(p/cell);vec2 f=fract(p/cell)-.5;float h=fract(sin(dot(g,vec2(127.1,311.7)))*43758.5453);if(h<keep)return 0.;
  vec2 o=(vec2(fract(h*37.3),fract(h*91.7))-.5)*.7;float d=length(f-o)*cell;float tw=.55+.45*sin(u_time*(.6+h*2.4)+h*40.);return smoothstep(1.5,.0,d)*tw*(.35+.65*fract(h*13.7));}
float stars(vec2 p){return starLayer(p,13.,.9)+starLayer(p+vec2(31.,17.),27.,.82)*1.5;}
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}
float outline(vec2 p){float r=min(L.x,min(R.z,R.w));return box(p,R.zw,r);}
vec3 field(vec2 p){float d=outline(p);vec2 e=vec2(.5,0.);vec2 n=vec2(outline(p+e.xy)-outline(p-e.xy),outline(p+e.yx)-outline(p-e.yx));return vec3(d,normalize(n+1e-6));}
vec4 solid(vec3 p){vec3 b=field(p.xy);vec2 rad=max(R.zw,vec2(20.));float dome=P.z*exp(-1.5*dot(p.xy/rad,p.xy/rad));vec2 dg=-3.*dome*p.xy/(rad*rad);
  float ro=P.y;vec2 q=vec2(b.x+ro,abs(p.z)-P.x-dome+ro);vec2 o=max(q,0.);float ol=length(o);
  vec2 w=ol>.0001?o/ol:(q.x>q.y?vec2(1.,0.):vec2(0.,1.));float d=min(max(q.x,q.y),0.)+ol-ro;
  return vec4(d,w.x*vec3(b.yz,0.)+w.y*vec3(-dg,sign(p.z)));}
bool enterSolid(vec3 o,vec3 dir,out vec3 hit){vec3 bd=vec3(R.zw+6.,P.x+P.z+10.);vec3 inv=1./(dir+vec3(.000001));vec3 a=(-bd-o)*inv;vec3 b=(bd-o)*inv;vec3 nb=min(a,b);vec3 fb=max(a,b);
  float nd=max(max(nb.x,nb.y),nb.z);float fd=min(min(fb.x,fb.y),fb.z);float tr=max(0.,nd);if(fd<tr)return false;
  for(int i=0;i<STEPS_IN;i++){hit=o+dir*tr;float d=solid(hit).x;if(d<.12)return true;tr+=max(.06,d*.74);if(tr>fd)break;}return false;}
vec3 exitSolid(vec3 o,vec3 dir,out float traveled){float tr=.6;vec3 pt=o+dir*tr;float lim=2.*(R.z+R.w)+2.*P.x;
  for(int i=0;i<STEPS_OUT;i++){pt=o+dir*tr;float d=-solid(pt).x;if(i>1&&d<.12)break;tr+=max(.1,d*.74);if(tr>lim)break;}traveled=tr;return pt;}
vec3 environment(vec3 dir,vec2 px){vec2 rp=u_size*.5+dir.xy*u_size*.42;vec3 rs=sceneColor(rp,.9);
  float soft=exp(-pow((dir.x+.42)/.16,2.)-pow((dir.y+.58)/.28,4.));float fill=exp(-pow((dir.x-.7)/.1,2.)-pow(dir.y/.55,4.));
  return mix(rs,sceneColor(px,.65),.2)+vec3(.96,.98,1.)*(soft*1.65+fill*.32);}
void main(){vec2 pixel=vec2(gl_FragCoord.x,u_size.y*u_dpr-gl_FragCoord.y)/u_dpr;
  vec2 cq=(pixel/u_size-.5)*vec2(1.,1.15);float edge=smoothstep(.34,.74,length(cq));   // obiettivo vero: a fuoco al centro, morbido verso i bordi
  vec3 base=sceneColor(pixel,u_dof*edge);
  float nearest=1e5;float shade=0.;
  for(int i=0;i<MAX_PANES;i++){if(i>=u_count)break;vec4 r=u_rect[i];float rad=min(u_look[i].x,min(r.z,r.w));vec2 lc=pixel-r.xy;float d=box(lc,r.zw,rad);
    float lift=min(r.w,40.);float s=box(lc-vec2(2.,lift*.22),r.zw,rad);shade=max(shade,(1.-smoothstep(-lift*.3,lift*.8,s))*u_extra[i].y*u_extra[i].w);
    bool take=d<2.||(nearest>=2.&&d<nearest);if(take){nearest=d;R=r;L=u_look[i];T=u_tint[i];P=u_profile[i];X=u_extra[i];}}
  vec3 outside=base*(1.-shade*.3);
  if(nearest>2.||u_count==0){gl_FragColor=vec4(pow(outside,vec3(1./2.2)),1.);return;}
  vec2 local=pixel-R.xy;pointerLocal=u_pointer-R.xy;
  if(P.z<.001){                                                                   // lastra piatta (cartelli e tessere con testo): nessuna rifrazione, un solo bordo pulito
    vec3 col=mix(base,pow(T.rgb,vec3(2.2)),T.a);
    float up=clamp(-local.y/max(R.w,1.),-1.,1.);
    float rim=smoothstep(-2.4,-1.1,nearest)*(1.-smoothstep(-1.1,.2,nearest));    // filo di luce sottile, più chiaro in alto
    float bevel=smoothstep(-11.,-2.,nearest)*(1.-smoothstep(-2.,0.,nearest));    // smusso morbido appena dentro il bordo
    col+=vec3(.9,.97,1.)*(rim*(.62+.25*up)+bevel*.08*(1.+up));
    if(X.x<.5){col+=vec3(1.)*.2*smoothstep(.15,1.,up)*smoothstep(0.,-5.,nearest);col*=1.-.16*smoothstep(.2,1.,-up);}   // tessera accesa: lucida in alto, più piena in basso, come il pulsante principale
    col+=vec3(.82,.9,1.)*stars(local+R.zw)*L.w*smoothstep(0.,-6.,nearest);
    float cov=clamp(.5-nearest*u_dpr,0.,1.);col=mix(outside,col,max(cov,step(nearest,-1.))*X.w);
    gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(1./2.2)),1.);return;}
  vec3 origin=vec3(0.,0.,CAMERA);vec3 viewRay=normalize(vec3(local,-CAMERA));vec3 front;
  if(!enterSolid(origin,viewRay,front)){float contact=(1.-smoothstep(-2.,13.,outline(local-vec2(2.,7.))))*.045*X.w;gl_FragColor=vec4(pow(outside*(1.-contact),vec3(1./2.2)),1.);return;}
  vec3 normal=normalize(solid(front).yzw);float ior=P.w;vec3 inside=refract(viewRay,normal,1./ior);float pathLength;
  vec3 rear=exitSolid(front,inside,pathLength);vec3 rearNormal=normalize(solid(rear).yzw);vec3 outgoing=refract(inside,-rearNormal,ior);
  if(dot(outgoing,outgoing)<.01){inside=reflect(inside,rearNormal);float second;rear=exitSolid(rear,inside,second);pathLength+=second;rearNormal=normalize(solid(rear).yzw);
    outgoing=refract(inside,-rearNormal,ior);if(dot(outgoing,outgoing)<.01)outgoing=reflect(inside,rearNormal);}
  vec3 reflected=environment(reflect(viewRay,normal),pixel);vec3 transmitted;float frost=L.y;
  if(outgoing.z<-.045){float dist=(BACKGROUND-rear.z)/outgoing.z;vec2 bp=(rear.xy+outgoing.xy*dist)*CAMERA/(CAMERA-BACKGROUND);vec2 rayPixel=R.xy+bp;
    vec2 disp=clamp(rayPixel-pixel,vec2(-180.),vec2(180.));float grazing=1.-max(dot(normal,-viewRay),0.);
    float filt=clamp(grazing*grazing*1.6+length(disp)/300.+frost,.02,.92);float ch=L.z;
    if(P.z<.001){float inner=smoothstep(-1.,-7.,nearest);filt*=1.-inner;ch*=1.-inner;disp*=1.-inner;} // lastra piatta con testo: dentro il bordo l'immagine passa intatta, nitida
    transmitted=vec3(sceneColor(pixel+disp*(1.-ch),filt).r,sceneColor(pixel+disp,filt).g,sceneColor(pixel+disp*(1.+ch),filt).b);
  }else transmitted=environment(outgoing,pixel);
  transmitted*=exp(-vec3(.00032,.00015,.00007)*min(pathLength,250.));transmitted=mix(transmitted,pow(T.rgb,vec3(2.2)),T.a);
  float f0=pow((ior-1.)/(ior+1.),2.);float fresnel=f0+(1.-f0)*pow(1.-max(dot(normal,-viewRay),0.),5.);vec3 color=mix(transmitted,reflected,fresnel);
  vec3 toLight=normalize(vec3(u_light-R.xy-front.xy,500.));vec3 hv=normalize(toLight-viewRay);
  color+=vec3(.97,.985,1.)*pow(max(dot(normal,hv),0.),160.)*(.26+X.z*.1);
  color+=vec3(.75,.9,1.)*pow(1.-max(dot(normal,-viewRay),0.),2.2)*.2;            // luce che gira sul bordo: il vetro si legge anche su fondi scuri
  color+=vec3(1.)*clamp(-local.y/max(R.w,1.),0.,1.)*.05*(1.-X.x);                         // la metà alta prende più luce, come una lastra vera
  color+=vec3(.82,.9,1.)*stars(local+R.zw)*L.w*smoothstep(0.,-6.,nearest);       // il cielo dentro la lastra (L.w: quante stelle), lontano dal bordo
  if(X.x>.5){vec2 q=local/max(R.zw,vec2(1.));                                   // dettaglio del vetro fumé: un riflesso diagonale morbido e il basso un po' più scuro
    float streak=exp(-pow((q.x*.55-q.y*.8+.35)/.22,2.))*.06+exp(-pow((q.x*.55-q.y*.8-.5)/.1,2.))*.03;
    color=color*(1.-.12*clamp(q.y,0.,1.))+vec3(.8,.9,1.)*streak;}
  { float rim=smoothstep(-3.2,-1.,nearest)*(1.-smoothstep(-1.,.4,nearest));color+=vec3(.9,.96,1.)*rim*(.34-.2*clamp(local.y/max(R.w,1.),-1.,1.)); } // filo chiaro lungo il contorno, più forte in alto
  color*=1.06+X.z*.05;
  float coverage=clamp(.5-nearest*u_dpr,0.,1.);color=mix(outside,color,max(coverage,step(nearest,-1.))*X.w);
  gl_FragColor=vec4(pow(max(color,vec3(0.)),vec3(1./2.2)),1.);}`;

export class GlassPass extends Pass {
  constructor({ max = 12, light = false } = {}) {
    super();
    this.max = max; this.count = 0;
    const v4 = () => Array.from({ length: max }, () => new THREE.Vector4());
    this.u = { u_scene: { value: null }, u_frost: { value: null }, u_size: { value: new THREE.Vector2(1, 1) }, u_dpr: { value: 1 }, u_count: { value: 0 },
      u_rect: { value: v4() }, u_look: { value: v4() }, u_tint: { value: v4() }, u_profile: { value: v4() }, u_extra: { value: v4() }, u_light: { value: new THREE.Vector2() }, u_time: { value: 0 }, u_dof: { value: 0 }, u_pointer: { value: new THREE.Vector2(-9999, -9999) } };
    this.glass = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: GLASS, defines: { MAX_PANES: max, STEPS_IN: light ? 30 : 56, STEPS_OUT: light ? 26 : 48 }, depthTest: false, depthWrite: false }));
    this.bu = { u_background: { value: null }, u_size: { value: new THREE.Vector2(1, 1) }, u_step: { value: new THREE.Vector2() } };
    this.blur = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.bu, vertexShader: VS, fragmentShader: BLUR, depthTest: false, depthWrite: false }));
    const rt = () => new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.a = rt(); this.b = rt();
  }
  setSize(w, h) { const fw = Math.max(2, Math.round(w / 4)), fh = Math.max(2, Math.round(h / 4)); this.a.setSize(fw, fh); this.b.setSize(fw, fh); this.bw = w; this.bh = h; }
  render(renderer, writeBuffer, readBuffer) {
    // vetro smerigliato: la scena a un quarto di risoluzione, sfocata due volte
    const fw = this.a.width, fh = this.a.height; this.bu.u_size.value.set(fw, fh);
    this.bu.u_background.value = readBuffer.texture; this.bu.u_step.value.set(1.2 / fw, 1.2 / fh); renderer.setRenderTarget(this.a); this.blur.render(renderer);
    this.bu.u_background.value = this.a.texture; this.bu.u_step.value.set(2.6 / fw, 2.6 / fh); renderer.setRenderTarget(this.b); this.blur.render(renderer);
    this.u.u_scene.value = readBuffer.texture; this.u.u_frost.value = this.b.texture; this.u.u_size.value.set(innerWidth, innerHeight); this.u.u_dpr.value = (this.bw || readBuffer.width) / innerWidth;
    this.u.u_light.value.set(innerWidth * 0.3, -innerHeight * 0.2); this.u.u_time.value = (performance.now() / 1000) % 600;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.glass.render(renderer);
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.glass.dispose(); this.blur.dispose(); }
}

// Gli elementi dell'interfaccia che diventano lastre di vetro, in ordine di importanza (i primi vincono se sono troppi).
// frost: quanto il vetro è smerigliato (serve dove c'è testo da leggere); tint: colore e forza; pull: quanto si gonfia verso il dito.
const SPACE = [0.006, 0.011, 0.03]; // nero spaziale: il vetro è un pezzo di cielo notturno, con le sue stelle
const KINDS = [
  ['.cfg-main', { frost: 0.72, tint: [...SPACE, 0.91], depth: 0.9 }],
  ['#pass', { frost: 0.72, tint: [...SPACE, 0.91], depth: 0.9 }],
  ['#dock', { frost: 0.34, tint: [...SPACE, 0.78], depth: 1.25 }],
  ['.langs', { frost: 0.3, tint: [...SPACE, 0.76], depth: 1.25 }],
  ['#say.on', { frost: 0.34, tint: [...SPACE, 0.8], depth: 1.2 }],
  ['.tools .lnk', { frost: 0.3, tint: [...SPACE, 0.76], depth: 1.25 }],
  ['#tag.on b', { frost: 0.34, tint: [...SPACE, 0.8], depth: 1.2 }],
  // dentro i pannelli: pulsanti, tessere e campi sono a loro volta gocce di vetro (i pulsanti d'azione restano colorati)
  ['.btn:not([disabled])', { frost: 0.34, tint: [0.4, 0.95, 0.88, 0.8], depth: 1.2, stars: 0 }],
  ['.chip.on', { frost: 0.3, tint: [0.16, 0.96, 0.86, 0.86], depth: 1.25, stars: 0.15 }],
  ['.chip', { frost: 0.14, tint: [0.1, 0.16, 0.3, 0.26], depth: 1.5 }],
  ['.fld input, .fld textarea', { frost: 0.16, tint: [0.1, 0.16, 0.3, 0.28], depth: 1.2, stars: 0.4 }],
  ['.dep-hero', { frost: 0.3, tint: [0.1, 0.55, 0.55, 0.34], stars: 0.4 }],
  ['.pill', { frost: 0.14, tint: [0.1, 0.16, 0.3, 0.26], depth: 1.5 }],
  ['.feat.on', { frost: 0.3, tint: [0.16, 0.96, 0.86, 0.86], depth: 1.1, stars: 0.15 }],
  ['.feat', { frost: 0.14, tint: [0.1, 0.16, 0.3, 0.26], depth: 1.3 }],
];
const ROOTS = '#cfg,#pass,#dock,#pay,#final,#say,#tag,.bar';
const radiusOf = (v, w, h) => { const f = (v || '').trim().split(/\s+/)[0] || '', a = parseFloat(f); if (!(a > 0)) return 0; const s = Math.min(w, h); return Math.min(f.endsWith('%') ? (a / 100) * s : a, s / 2); };

export function glassPanes(pass, extra) {
  let marked = new Set(), pointer = { x: -9999, y: -9999, down: false };
  addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.down = true; }, { passive: true });
  addEventListener('pointerup', () => { pointer.down = false; }, { passive: true }); addEventListener('pointercancel', () => { pointer.down = false; pointer.x = pointer.y = -9999; }, { passive: true });
  document.documentElement.classList.add('lg-gl');
  const U = pass.u, opOf = new Map();
  return function update() {
    const now = new Set(), dom = []; opOf.clear();
    for (const [sel, k] of KINDS) {
      if (dom.length >= pass.max) break;
      for (const el of document.querySelectorAll(sel)) {
        if (dom.length >= pass.max) break; if (now.has(el) || el.closest('.lg-drop') || el.closest('.ov') || (el.id !== 'pass' && el.closest('#pass'))) continue; // la finestra del pagamento sta sopra altro testo: lì resta il vetro del browser
        const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        const root = el.closest(ROOTS) || el; let op = opOf.get(root);
        if (op === undefined) { const cs = getComputedStyle(root); op = cs.visibility === 'hidden' || cs.display === 'none' ? 0 : parseFloat(cs.opacity); if (root.hidden) op = 0; opOf.set(root, op); }
        if (!(op >= 0.02)) continue; // i figli seguono il loro contenitore (le animazioni dei pulsanti non devono spegnere il vetro)
        const cs = getComputedStyle(el), hw = r.width / 2, hh = r.height / 2;
        const over = pointer.x > r.left && pointer.x < r.right && pointer.y > r.top && pointer.y < r.bottom;
        dom.push({ x: r.left + hw, y: r.top + hh, hw, hh, radius: radiusOf(cs.borderTopLeftRadius, r.width, r.height), frost: k.frost, stars: k.stars ?? 0.75, tint: k.tint, depth: k.depth || 1, shadow: 1, press: over && pointer.down ? 0.6 : 0, alpha: op });
        now.add(el);
      }
    }
    // lastre che vivono nel mondo 3D (cartelli delle sale, tessere): arrivano già proiettate sullo schermo.
    // Stanno SOTTO l'interfaccia: prima loro, poi i pannelli (chi viene dopo è disegnato sopra), e solo nei posti rimasti liberi.
    const ex = extra ? extra().slice(0, Math.max(0, pass.max - dom.length)) : [];
    let n = 0;
    for (const e of ex.concat(dom)) {
      const half = Math.min(e.hw, e.hh), depth = Math.min(44, Math.max(half * 0.36, Math.min(half * 0.7, 14))) * (e.depth || 1);
      U.u_rect.value[n].set(e.x, e.y, e.hw, e.hh); U.u_look.value[n].set(Math.min(e.radius, half), e.frost, 0.008, e.stars ?? 0.35); // w: quante stelle porta il vetro
      U.u_tint.value[n].set(e.tint[0], e.tint[1], e.tint[2], e.tint[3]);
      // lastra piatta: il testo disegnato nella scena deve restare fermo e nitido al centro; il vetro piega lo sfondo solo sul bordo
      if (e.flat) { const d = Math.max(3, Math.min(9, half * 0.12)); U.u_profile.value[n].set(d, d * 0.85, 0, 1.38); } else U.u_profile.value[n].set(depth, Math.min(depth * 0.73, half * 0.9), depth * 0.48, 1.38);
      U.u_extra.value[n].set(e.flat && !e.glossy ? 1 : 0, e.shadow ?? 0.6, e.press || 0, e.alpha ?? 1); n++; // x=1: lastra con testo nella scena, niente velo chiaro sopra le scritte
    }
    // chi è disegnato come vetro vero lascia il vetro finto del CSS; chi non lo è più lo riprende
    for (const el of now) if (!marked.has(el)) el.setAttribute('data-lgp', '');
    for (const el of marked) if (!now.has(el)) el.removeAttribute('data-lgp');
    marked = now; U.u_count.value = n; U.u_pointer.value.set(pointer.x, pointer.y); pass.enabled = n > 0 || U.u_dof.value > 0.01;
  };
}
