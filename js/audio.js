// Audio opzionale: parte solo quando il visitatore lo accende (pulsante #sound).
// Musica lounge nel laboratorio, razzo e whoosh registrati (assets/audio); chime e ambiente intro sintetizzati.
// Se un file non arriva, resta il suono sintetizzato: l'esperienza non si rompe mai.
const FILES = { lounge: 'assets/audio/lounge.mp3', rocket: 'assets/audio/rocket.mp3', whoosh: 'assets/audio/whoosh.mp3' };
// quanto suona la musica in ogni stato (0 = spenta): nel viaggio iniziale c'è solo l'ambiente spaziale
const MUSIC = { INITIAL: 0, INTRO: 0, PORTAL: 0, LAB_EXTERIOR: 0.85, FEATURE_SELECTION: 0.85, PREVIEW_FLIGHT: 0.7, DEPARTMENT_SELECTION: 0.85,
  DEPARTMENT_INTERIOR: 0.85, WORKSTATION_SELECTION: 0.85, BOARDING_PASS: 0.75, PAYMENT: 0.55, LAUNCH: 0.7, ORBIT: 0.8 };
const XF = 3; // secondi di dissolvenza tra un giro della musica e il successivo

export class Sound {
  constructor() { this.on = false; this.ctx = null; this.buf = {}; this.state = 'INITIAL'; this.duckUntil = 0; }
  toggle() { this.on = !this.on; if (this.on) this.start(); else this.stop(); return this.on; }
  start() {
    this.unlock();
    if (!this.ctx) this.init();
    this.ctx.resume(); this.master.gain.setTargetAtTime(1, this.ctx.currentTime, 0.5); this.scene(this.state);
    setTimeout(() => this.chime(1046), 120); // conferma udibile: l'audio è acceso
  }
  // iPhone/iPad: con l'interruttore silenzioso attivo Safari zittisce Web Audio. Dichiarare la sessione come
  // riproduzione (Safari 17+) o far suonare un <audio> muto la sposta sul canale media, che il silenzioso non tocca.
  unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (!this.keep) { const a = this.keep = document.createElement('audio'); a.setAttribute('playsinline', ''); a.loop = true; a.src = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='; }
    const pr = this.keep.play(); if (pr && pr.catch) pr.catch(() => {});
  }
  stop() { if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25); if (this.keep) this.keep.pause(); }
  init() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    // catena finale: compressore morbido per un volume uniforme su ogni dispositivo
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3; const mk = c.createGain(); mk.gain.value = 1.5; comp.connect(mk); mk.connect(c.destination); // guadagno di compensazione: volume pieno anche su altoparlanti piccoli
    this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(comp);
    this.music = c.createGain(); this.music.gain.value = 0; this.music.connect(this.master);
    this.fx = c.createGain(); this.fx.gain.value = 0.9; this.fx.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.connect(this.master);
    // riverbero leggero per i chime: risposta all'impulso generata, nessun file
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(2.6); const vg = c.createGain(); vg.gain.value = 0.5; this.verb.connect(vg); vg.connect(this.fx);
    // vecchi Safari: il contesto si sblocca solo suonando qualcosa dentro il tocco dell'utente
    const z = c.createBufferSource(); z.buffer = c.createBuffer(1, 1, 22050); z.connect(c.destination); z.start(0);
    this.pad();
    for (const k in FILES) this.load(k);
    document.addEventListener('visibilitychange', () => { if (!this.on) return; if (document.hidden) c.suspend(); else c.resume(); });
  }
  load(k) {
    fetch(FILES[k]).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((ok, ko) => this.ctx.decodeAudioData(ab, ok, ko)))
      .then((b) => { this.buf[k] = b; if (k === 'lounge') this.loop(); })
      .catch(() => {}); // resta il sintetizzato
  }
  impulse(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    return b;
  }
  // la musica gira all'infinito: ogni giro parte prima della fine dell'altro e si incrociano, senza stacchi
  loop(at) {
    const c = this.ctx, b = this.buf.lounge; if (!b) return;
    const t0 = Math.max(at || 0, c.currentTime + 0.05), s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.connect(g); g.connect(this.music);
    g.gain.setValueAtTime(at ? 0 : 1, t0); if (at) g.gain.linearRampToValueAtTime(1, t0 + XF);
    const end = t0 + b.duration; g.gain.setValueAtTime(1, end - XF); g.gain.linearRampToValueAtTime(0, end);
    s.start(t0); s.stop(end + 0.05);
    clearTimeout(this.next); this.next = setTimeout(() => this.loop(end - XF), Math.max(0, (end - XF - c.currentTime - 1) * 1000));
  }
  // atmosfera per stato: musica lounge nel laboratorio, ambiente spaziale nel viaggio iniziale
  scene(state) {
    this.state = state; if (!this.ctx) return;
    const c = this.ctx, now = c.currentTime, lvl = MUSIC[state] || 0;
    if (now < this.duckUntil) return; // il razzo ha la precedenza: la musica torna dopo
    this.music.gain.setTargetAtTime(lvl, now, lvl ? 1.2 : 0.6);
    this.amb.gain.setTargetAtTime(lvl ? 0 : 1, now, lvl ? 1.5 : 0.8);
  }
  duck(sec, to = 0.12) {
    if (!this.ctx) return; const c = this.ctx, now = c.currentTime;
    this.duckUntil = now + sec; this.music.gain.setTargetAtTime(to, now, 0.4);
    clearTimeout(this.unduck); this.unduck = setTimeout(() => { this.duckUntil = 0; this.scene(this.state); }, sec * 1000);
  }
  arrive() { if (!this.ctx) return; clearTimeout(this.unduck); this.duckUntil = 0; this.scene(this.state); } // in orbita la musica riparte
  play(k, { gain = 1, rate = 1, delay = 0 } = {}) {
    if (!this.on || !this.ctx || !this.buf[k]) return false;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf[k]; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g); g.connect(this.fx); s.start(c.currentTime + delay); return true;
  }
  pad() { // ambiente spaziale dell'intro: accordo lento e filtrato che respira
    const c = this.ctx, f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.connect(this.amb);
    [55, 82.4, 110, 164.8, 220].forEach((hz, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = hz; o.detune.value = (i - 2) * 4; g.gain.value = 0.09 / (i + 1); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.05 + i * 0.02; lg.gain.value = 0.045 / (i + 1); l.connect(lg); lg.connect(g.gain); l.start(); o.connect(g); g.connect(f); o.start(); });
  }
  noise(dur, from, to, gain = 0.25, type = 'bandpass') { // soffio filtrato
    if (!this.on || !this.ctx) return; const c = this.ctx, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = type; f.Q.value = 0.8; f.frequency.setValueAtTime(from, c.currentTime); f.frequency.exponentialRampToValueAtTime(to, c.currentTime + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(gain, c.currentTime + dur * 0.3); g.gain.linearRampToValueAtTime(0, c.currentTime + dur); s.connect(f); f.connect(g); g.connect(this.fx); s.start();
  }
  // chime di vetro: due parziali armoniche più una inarmonica, attacco morbido e coda nel riverbero
  chime(hz = 880) {
    if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime;
    [[1, 0.12, 0], [2.0, 0.045, 0.012], [2.76, 0.03, 0.02], [1.5, 0.07, 0.07]].forEach(([m, a, dt]) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = hz * m;
      g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(a, t + dt + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 2.2);
      o.connect(g); g.connect(this.fx); g.connect(this.verb); o.start(t + dt); o.stop(t + dt + 2.3);
    });
  }
  // il portale: un ronzio grave che sale con l'avvicinamento (0 -> 1), poi si spegne nel passaggio
  portal(level) {
    if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime;
    if (!this.hum) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6; const g = c.createGain(); g.gain.value = 0; f.connect(g); g.connect(this.fx); g.connect(this.verb);
      const os = [55, 82.5, 110.4].map((hz, i) => { const o = c.createOscillator(); o.type = i ? 'sine' : 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(); return o; }); this.hum = { f, g, os }; }
    const h = this.hum, k = Math.max(0, Math.min(1, level));
    h.g.gain.setTargetAtTime(k * 0.16, t, 0.08); h.f.frequency.setTargetAtTime(180 + k * k * 2600, t, 0.08);
    h.os.forEach((o, i) => o.frequency.setTargetAtTime([55, 82.5, 110.4][i] * (1 + k * 0.6), t, 0.1));
  }
  tunnel() { this.portal(0); if (!this.play('whoosh', { gain: 1, rate: 1.05 })) this.noise(4, 300, 5000, 0.2); this.noise(1.6, 40, 140, 0.35, 'lowpass'); } // risucchio: soffio rapido e un colpo grave
  whoosh() { if (!this.play('whoosh', { gain: 0.45, rate: 1.25 })) this.noise(1.2, 400, 2500, 0.12); }
  // il razzo: ruggito registrato + un rombo grave che sostiene tutta la salita; la musica si abbassa e poi torna
  engine() {
    if (!this.on || !this.ctx) return; this.duck(20);
    if (!this.play('rocket', { gain: 1 })) this.noise(7, 60, 900, 0.45);
    this.noise(14, 45, 160, 0.22, 'lowpass');
  }
}
