// Sostituti per browser meno recenti (Chrome 64–98): funzioni che il sito usa ma che lì non esistono ancora.
if (!Object.fromEntries) {
  Object.fromEntries = (entries) => { const o = {}; for (const [k, v] of entries) o[k] = v; return o; };
}
// rettangoli con angoli arrotondati sul canvas (nativo solo da Chrome 99): usato per insegne, schede e targhette 3D
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r = 0) {
    let rr = Array.isArray(r) ? r[0] : r; if (typeof rr === 'object' && rr) rr = rr.x || 0;
    rr = Math.max(0, Math.min(Number(rr) || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr); this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr); this.arcTo(x, y, x + w, y, rr);
    this.closePath();
    return this;
  };
}
if (typeof globalThis === 'undefined') window.globalThis = window;
