// Tipografia v2 (sistema di design UI UX Pro Max, profilo "space tech"):
// - Space Grotesk: titoli, insegne, marchio (carattere geometrico con personalità tecnica)
// - DM Sans: testi e interfaccia (molto leggibile anche piccolo)
// - JetBrains Mono: dati da strumento di bordo (codici, date, prezzi sulla carta d'imbarco)
export const FONT = {
  display: '"Space Grotesk", "DM Sans", ui-sans-serif, system-ui, sans-serif',
  body: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
};

// Le scritte dentro la scena 3D sono disegnate su canvas: i font devono essere già caricati,
// altrimenti resterebbero per sempre nel carattere di riserva. Si aspetta al massimo 2.5 secondi.
export async function fontsReady() {
  if (!document.fonts || !document.fonts.load) return;
  const want = ['300 40px "Space Grotesk"', '400 40px "Space Grotesk"', '500 40px "Space Grotesk"', '600 40px "Space Grotesk"',
    '400 40px "DM Sans"', '500 40px "DM Sans"', '400 40px "JetBrains Mono"', '500 40px "JetBrains Mono"'];
  await Promise.race([Promise.all(want.map((f) => document.fonts.load(f).catch(() => null))), new Promise((r) => setTimeout(r, 2500))]);
}
