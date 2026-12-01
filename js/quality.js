// Livelli di qualità: il sito riconosce il dispositivo e sceglie quanto spingere la grafica.
// ultra  schede dedicate e Mac con chip Apple: fino al 4K, texture HD, ombre 4096, vetro vero, antialiasing
// high   grafica integrata recente: tutto attivo, texture 2K, ombre 2048
// medium computer datati e telefoni: vetro semplificato, niente ombre
// low    computer molto vecchi o grafica software: l'essenziale, sempre fluido
// Si può forzare con ?q=ultra|high|medium|low (utile per prove e presentazioni).
export const TIERS = {
  ultra: { tier: 'ultra', glass: true, shadows: 4096, bloom: true, msaa: 4, pxBudget: 8.3e6, dprMax: 2, tex: 'hd', light: false },
  high: { tier: 'high', glass: true, shadows: 2048, bloom: true, msaa: 4, pxBudget: 4.2e6, dprMax: 2, tex: 'base', light: false },
  // iPhone e iPad recenti: la grafica Apple regge bordi lisci (MSAA 4x) e quasi la risoluzione piena dello schermo retina
  mobile: { tier: 'mobile', glass: false, shadows: 0, bloom: true, msaa: 4, pxBudget: 2.0e6, dprMax: 2.5, tex: 'base', light: true },
  medium: { tier: 'medium', glass: false, shadows: 0, bloom: true, msaa: 2, pxBudget: 3.4e6, dprMax: 2, tex: 'base', light: true },
  low: { tier: 'low', glass: false, shadows: 0, bloom: false, msaa: 0, pxBudget: 1.2e6, dprMax: 1, tex: 'm', light: true },
};

export function detectQuality({ coarse, forced }) {
  const pick = (t, why) => ({ ...TIERS[t], why });
  if (forced && TIERS[forced]) return pick(forced, 'scelto a mano');
  let gl = null, gl2 = false, renderer = '';
  try {
    const c = document.createElement('canvas');
    gl = c.getContext('webgl2'); gl2 = !!gl; if (!gl) gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (gl) { const ext = gl.getExtension('WEBGL_debug_renderer_info'); renderer = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '').toLowerCase(); }
  } catch (e) { /* nessuna grafica 3D */ }
  if (!gl) return pick('low', 'nessun WebGL');
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); // libera subito il contesto di prova
  if (/swiftshader|llvmpipe|software|basic render|microsoft basic/.test(renderer)) return pick('low', 'grafica software');
  if (!gl2) return pick('low', 'solo WebGL 1');
  if (coarse) { // telefoni e tablet
    if (mem <= 3 || /mali-4|mali-t|adreno \(tm\) [2-5]\d\d\b|powervr/.test(renderer)) return pick('low', 'telefono datato');
    if (/apple/.test(renderer)) return pick('mobile', 'iPhone / iPad');
    return pick('medium', 'telefono');
  }
  if (/intel.*(hd graphics ?([2-4]\d{3}|$)|gma)|mobile intel|radeon hd [2-7]\d{3}|geforce (8|9|[1-7]\d\d)\d* ?m?\b/.test(renderer) || mem <= 2) return pick('low', 'scheda grafica datata');
  if (/rtx|gtx (9[6-9]0|10[5-8]0|16\d0)|geforce .*(30|40|50)\d0|radeon rx|radeon pro|apple m\d|apple gpu|arc a\d/.test(renderer)) return pick(cores >= 6 ? 'ultra' : 'high', 'scheda grafica potente');
  if (/iris|uhd graphics (6[2-9]\d|7\d\d)|intel.*(xe|arc)|radeon\(tm\) graphics|vega|radeon \d{3}m/.test(renderer)) return pick('high', 'grafica integrata recente');
  if (/intel.*hd graphics (5|6)\d\d|uhd graphics 6[01]\d|radeon r[5-9]|geforce.*(mx|9\d0m)/.test(renderer)) return pick('medium', 'grafica integrata');
  // scheda non riconosciuta (alcuni browser la nascondono): si decide dai processori, poi l'adattamento in tempo reale corregge
  return pick(cores >= 8 && mem >= 8 ? 'high' : 'medium', 'scheda non riconosciuta');
}
