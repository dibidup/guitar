// Piano Grooves: motor común (libro + app). Patrones en rejilla de semicorcheas, cifrado americano,
// expansión a notas con ortografía correcta, transposición y maquetación de gran pentagrama como lista de dibujo.
(function (root) {
'use strict';
const LET = 'CDEFGAB', NAT = [0, 2, 4, 5, 7, 9, 11];
const pcL = l => NAT[LET.indexOf(l)];
const mod = (a, n) => ((a % n) + n) % n;
const midiOf = p => 12 * (p.o + 1) + pcL(p.l) + p.a;
function spell(letter, midi, aug2) {                // letra fija → octava y alteración (aug2: segunda/novena aumentada → sin doble sostenido)
  const o = Math.round((midi - pcL(letter)) / 12) - 1, a = midi - (12 * (o + 1) + pcL(letter));
  if (aug2 && a >= 2) return spell(LET[(LET.indexOf(letter) + 1) % 7], midi);   // #9 de E7#9 = G (b10), no F𝄪; el resto de dobles sostenidos se respeta
  return {l: letter, o, a, m: midi};
}
function parseRoot(s) { const m = /^([A-G])(bb|b|##|#)?/.exec(s); if (!m) throw new Error('raíz ' + s);
  const acc = m[2] || ''; return [{l: m[1], a: acc === 'b' ? -1 : acc === 'bb' ? -2 : acc === '#' ? 1 : acc === '##' ? 2 : 0}, m[0].length]; }
const MAJ = {1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12, 9: 14, 10: 16, 11: 17, 12: 19, 13: 21};

function parseChord(sym) {
  let [rt, n] = parseRoot(sym); let q = sym.slice(n), bass = null;
  const sl = q.search(/\/[A-G]/); if (sl >= 0) { bass = parseRoot(q.slice(sl + 1))[0]; q = q.slice(0, sl); }
  const iv = {1: [0, 0], 3: [2, 4], 5: [4, 7]};
  const minor = /^m(?!aj)/.test(q) || /^-/.test(q);
  if (minor) iv[3] = [2, 3];
  if (/dim|°|m7b5|ø/.test(q)) { iv[3] = [2, 3]; iv[5] = [4, 6]; }
  if (/aug|\+/.test(q) || /#5/.test(q)) iv[5] = [4, 8];
  if (/b5/.test(q)) iv[5] = [4, 6];
  if (/sus2/.test(q)) iv[3] = [1, 2]; else if (/sus/.test(q)) iv[3] = [3, 5];
  if (/maj7|maj9|maj13|M7|Δ/.test(q)) iv[7] = [6, 11];
  else if (/dim7|°7/.test(q)) iv[7] = [6, 9];
  else if (/7|9|11|13/.test(q) && !/add|6\/?9/.test(q)) iv[7] = [6, 10];
  if (/6/.test(q) && !/13/.test(q)) iv[6] = [5, 9];
  if (/b9/.test(q)) iv[9] = [8, 13]; else if (/#9/.test(q)) iv[9] = [8, 15]; else if (/9|11|13/.test(q)) iv[9] = [8, 14];
  if (/add9|add2/.test(q)) iv[9] = [8, 14];
  if (/#11/.test(q)) iv[11] = [10, 18]; else if (/11/.test(q)) iv[11] = [10, 17];
  if (/b13/.test(q)) iv[13] = [12, 20]; else if (/13/.test(q)) iv[13] = [12, 21];
  return {sym, root: rt, q, bass, iv, minor};
}
// grado → [pasos, semitonos] respecto a la fundamental del acorde
function degree(tok, ch) {
  let oct = 0; while (/[+-]$/.test(tok)) { oct += tok.endsWith('+') ? 1 : -1; tok = tok.slice(0, -1); }
  let r;
  const m = /^(b|#|n)?(\d+)$/.exec(tok === 'R' ? '1' : tok);   // n = intervalo natural de la escala mayor (n7 = 7ª mayor, n3 = 3ª mayor)
  if (!m) throw new Error('grado ' + tok);
  const d = +m[2];
  if (m[1] === 'n') r = [d - 1, MAJ[d]];
  else if (m[1] === '#' && d === 7) r = [6, 11];                 // '#7' = séptima elevada (sensible), como n7
  else if (m[1]) r = [d - 1, MAJ[d] + (m[1] === 'b' ? -1 : 1)];
  else if (d === 8) r = [7, 12];
  else if (ch.iv[d]) r = ch.iv[d].slice();
  else if (d === 7) r = ch.iv[6] ? ch.iv[6].slice() : [6, 10];
  else if (d === 6) r = [5, ch.minor ? 9 : 9];
  else r = [d - 1, MAJ[d]];
  return [r[0] + 7 * oct, r[1] + 12 * oct];
}
const SHAPES = {T: '~1 3 5', C: '~1 3 5 7', G: '~3 7', K: '~3 5 7 9', O: '1 8', F: '1 5', S: '1 7', Q: '1 3+', P: '1 5 8', D: '~1 3 5 8'};
let BASSLOW = 28;            // nota más grave del bajo (E1); con 5 y 6 cuerdas, B0
const RANGES = {rh: [58, 69], lh: [40, 51], bs: [28, 39], gt: [40, 51], tp: [60, 71]};       // dónde cae la fundamental de referencia
const VL = {tp: [66, 55, 84], rh: [66, 55, 81], lh: [52, 40, 64], gt: [60, 48, 76], bs: [40, 28, 52], keys: [66, 55, 81]};                  // centro inicial, mínimo y máximo de los acordes enlazados

function chordsOf(str, nb, n) {           // 'C G | Am F' → [{s, ch}] por semicorchea absoluta
  const bars = str.split('|').map(b => b.trim().split(/\s+/).filter(Boolean));
  while (bars.length < nb) bars.push(bars[bars.length - 1]);
  const out = [];
  bars.slice(0, nb).forEach((b, bi) => b.forEach((sym, k) => {
    if (sym === '%') return; let early = 0; const m = /<(\d+)$/.exec(sym); if (m) { early = +m[1]; sym = sym.slice(0, m.index); }
    out.push({s: bi * n + Math.round(k * n / b.length) - early, sym, ch: parseChord(sym)}); }));
  return out.sort((a, b) => a.s - b.s);
}
function chordAt(cs, s) { let c = cs[0]; for (const x of cs) if (x.s <= s) c = x; return c; }

function refRoot(ch, hand, useBass) {
  const r = (useBass && ch.bass) ? ch.bass : ch.root, pc = mod(pcL(r.l) + r.a, 12), [lo] = RANGES[hand];
  let m = lo + mod(pc - lo, 12); return {r, m};
}
function toneAt(ch, hand, tok, useBass) {
  const ab = /^([A-G])(bb|b|##|#)?(-?\d)$/.exec(tok);    // nota absoluta (trompeta): 'C4', 'Bb4', 'F#5'
  if (ab) { const a = {bb: -2, b: -1, '#': 1, '##': 2}[ab[2]] || 0; return [spell(ab[1], 12 * (+ab[3] + 1) + pcL(ab[1]) + a)]; }
  const om = /^([^+-]+)([+-]*)$/.exec(tok), base = om ? om[1] : tok, oc = om ? (om[2].split('+').length - om[2].split('-').length) * 12 : 0;
  if (base === 'B' || (base === '1' && hand !== 'rh' && ch.bass)) { const {r, m} = refRoot(ch, hand, true); return [spell(r.l, m + oc)]; }
  if (base === '8' && hand !== 'rh' && ch.bass) { const {r, m} = refRoot(ch, hand, true); return [spell(r.l, m + 12 + oc)]; }
  const {r, m} = refRoot(ch, hand, false); const [st, se] = degree(tok, ch);
  return [spell(LET[mod(LET.indexOf(r.l) + st, 7)], m + se, mod(st, 7) === 1 && mod(se, 12) === 3)];
}
function voiceLed(ch, hand, toks, prev) {
  const {r, m: rm} = refRoot(ch, hand, false);
  let tones = toks.map(t => { const [st, se] = degree(t, ch); return {l: LET[mod(LET.indexOf(r.l) + st, 7)], pc: mod(rm + se, 12), se: mod(se, 12), a2: mod(st, 7) === 1 && mod(se, 12) === 3}; });
  // notas repetidas (p. ej. la octava de D = 1-3-5-8): se doblan una octava por encima de esa misma nota
  const dbl = []; tones = tones.filter((t, i) => { if (tones.findIndex(u => u.pc === t.pc) !== i) { dbl.push(t.pc); return false; } return true; });
  tones.sort((a, b) => a.se - b.se);               // posición cerrada, en orden de altura
  const [c0, lo, hi] = VL[hand]; const cands = [];
  for (let rot = 0; rot < tones.length; rot++) {
    const ord = tones.slice(rot).concat(tones.slice(0, rot));
    for (let base = lo - 12; base <= hi; base++) {
      if (mod(base, 12) !== ord[0].pc) continue;
      const ms = [base]; for (let i = 1; i < ord.length; i++) { let x = ms[i - 1] + 1; while (mod(x, 12) !== ord[i].pc) x++; ms.push(x); }
      const vs = ord.map((t, i) => spell(t.l, ms[i], t.a2));
      for (let k = 0; k < dbl.length; k++) vs.push(spell(vs[k].l, vs[k].m + 12));   // dobla la nota más grave: acorde de octava
      vs.sort((a, b) => a.m - b.m);
      if (vs[0].m < lo || vs[vs.length - 1].m > hi + (dbl.length ? 12 : 0)) continue;
      cands.push(vs);
    }
  }
  let best = null, bs = 1e9;
  for (const c of cands) {
    const ms = c.map(p => p.m); let sc;
    if (prev && prev.length === ms.length) sc = ms.reduce((a, x, i) => a + Math.abs(x - prev[i]), 0);
    else if (prev && prev.length) { const pm = prev.reduce((a, b) => a + b) / prev.length; sc = Math.abs(ms.reduce((a, b) => a + b) / ms.length - pm) * 2 + Math.abs(ms[ms.length - 1] - prev[prev.length - 1]); }
    else sc = Math.abs(ms.reduce((a, b) => a + b) / ms.length - c0);
    if (sc < bs) { bs = sc; best = c; }
  }
  return best;
}
function toneAtAll(cd, hand, def, c) {
  if (!def) return toneAt(cd, hand, c);
  const all = def.replace('~', '').trim().split(/\s+/).filter(t => !t.endsWith('^')); const ps = [];
  for (const t of all) ps.push(...toneAt(cd, hand, t)); return ps; }
// nov 2026: bends nuevos: W = bend + vibrato arriba, Y = bend y soltar, Z = pre-bend y soltar (la nota escrita es la alta; se pisa un tono más abajo)
const BND = a => a === 'b' || a === 'W' || a === 'Y' || a === 'Z', BDS = a => BND(a) ? 2 : a === 'q' || a === 'N' || a === 'K' ? 1 : a === 'G' ? 3 : a === 'J' ? 4 : a === 'O' ? 2 : a === 'o' ? 1 : 0;
// nov 2026 (libro de improvisación, técnicas nuevas): semitonos que suena cada nota por encima del traste pisado.
//  G = bend de tono y medio · J = dos tonos · N = bend de ½ por detrás de la cejuela (cuerda al aire) · O / o = solo la PRIMERA nota del double stop se dobla (tono / ½), la otra queda quieta
//  K = double stop doblado (las dos ½) · H = armónico natural (nodo 12, 7, 5…) · A = armónico artificial (+12) · I = armónico pinch (+19) · Q = dip de palanca · R = dive bomb · w = vibrato de palanca · F = volume swell
const HARMN = {12: 12, 7: 19, 19: 19, 5: 24, 24: 24, 4: 28, 9: 28, 16: 28};
const ADDN = (a, f, k) => a === 'O' ? (k === 0 ? 2 : 0) : a === 'o' ? (k === 0 ? 1 : 0) : a === 'H' ? (HARMN[f] || 12) - f : a === 'A' || a === 'I' ? 0 : BDS(a);   // 20/11/2026: armónicos artificial y pinch se escriben en la nota pisada (cabeza normal; A.H./P.H. en la TAB); la app los sube al sonar
const HRM = a => a === 'H' || a === 'A' || a === 'I';
// 22/11/2026 (Álex: «como lo suelen hacer los libros de guitarra»): bend en el pentagrama = nota de adorno con la nota pisada, ligada a la nota de llegada
const GRB = a => BDS(a) > 0 && a !== 'Z';
const BSTY = (P, o) => (o && o.bst) || P.bst || (typeof BEND_STYLE !== 'undefined' ? BEND_STYLE : 'arrow');   // grace | arrow | paren · 22/11/2026 (Álex): la 1, nota pisada con flecha
let _BFF = false, _BFS = {};   // 23/11/2026: en tonalidades con bemoles el medio tono se escribe con bemol (Db→D, no C#→D)
function bendFrom(p, k) {     // p: nota de llegada {l,o,a,m}; k: semitonos del bend → nota pisada bien escrita
  const m = p.m - k, li = LET.indexOf(p.l);
  const sp_ = _BFS[mod(m, 12)];   // la grafía que el lick ya usa para esa nota (Bb en todo el lick → Bb también en el bend)
  const tries = k === 1 ? (p.a > 0 || (p.a === 0 && (sp_ === -1 || (sp_ == null && _BFF))) ? [0, 1] : [1, 0]) : k === 2 ? [1] : [2, 1];
  for (const d of tries) { const L2 = LET[mod(li - d, 7)], q = spell(L2, m); if (Math.abs(q.a) <= 1) return q; }
  return spell(LET[mod(li - 1, 7)], m); }
   // 21/11/2026: rombo en la cabeza (natural a la altura que suena; A.H. y P.H. en la nota pisada)
function cleanHand(s) { return (s || '').replace(/[|\s]/g, ''); }
// compases: n = semicorcheas por compás, beat = semicorcheas por pulso
const METERS = {'4/4': {n: 16, beat: 4, sig: [4, 4]}, '4/4F': {n: 32, beat: 8, sig: [4, 4], fine: 1}, '3/4': {n: 12, beat: 4, sig: [3, 4]}, '2/4': {n: 8, beat: 4, sig: [2, 4]},
                '12/8': {n: 24, beat: 6, sig: [12, 8]}, '4/4T': {n: 24, beat: 6, sig: [4, 4], trip: 1}, '4/4X': {n: 48, beat: 12, sig: [4, 4], x: 1}, '6/8': {n: 12, beat: 6, sig: [6, 8]}, '9/8': {n: 18, beat: 6, sig: [9, 8]}};
// 21/11/2026: compases de amalgama y otros en la rejilla X (12 por negra); grp = pulsos del compás (corcheas agrupadas 2+2+3, etc.)
Object.assign(METERS, {'3/4X': {n: 36, beat: 12, sig: [3, 4], x: 1, grp: [12, 12, 12]}, '5/4X': {n: 60, beat: 12, sig: [5, 4], x: 1, grp: [12, 12, 12, 12, 12]},
  '7/4X': {n: 84, beat: 12, sig: [7, 4], x: 1, grp: [12, 12, 12, 12, 12, 12, 12]}, '5/8X': {n: 30, beat: 12, sig: [5, 8], x: 1, grp: [12, 18]},
  '7/8X': {n: 42, beat: 12, sig: [7, 8], x: 1, grp: [12, 12, 18]}, '9/8X': {n: 54, beat: 12, sig: [9, 8], x: 1, grp: [18, 18, 18]},
  '11/8X': {n: 66, beat: 12, sig: [11, 8], x: 1, grp: [12, 12, 18, 12, 12]}, '6/8X': {n: 36, beat: 12, sig: [6, 8], x: 1, grp: [18, 18]}});
function gInfo(M, s) { let a = 0, k = 0; for (const g of M.grp) { if (s < a + g) return [a, g, k]; a += g; k++; } return [a, 0, k]; }
const BIX = (M, s) => M.grp ? gInfo(M, s)[2] : Math.floor(s / M.beat);
const GBND = (M, p) => { let a = 0; if (p === 0) return true; for (const g of M.grp) { a += g; if (a === p) return true; } return false; };
function okNoteG(s, d, M) {
  if (s + d > M.n) return false; const [a, g] = gInfo(M, s), r = s - a;
  if (r === 0 && d >= g) return GBND(M, s + d) && [12, 18, 24, 36, 48].includes(d);
  if (r + d > g) return false;
  if (g === 12) { if (d === 12) return r === 0; if (d === 9) return r === 0 || r === 3; if (d === 6) return r === 0 || r === 6; if (d === 3) return r % 3 === 0;
    if (d === 8) return r === 0 || r === 4; if (d === 4) return r % 4 === 0; if (d === 2) return r % 2 === 0; return d === 1; }
  if (d === 18) return r === 0; if (d === 12) return r === 0 || r === 6; if (d === 9) return r % 3 === 0; if (d === 6) return r % 6 === 0; if (d === 3) return r % 3 === 0;
  if (d === 4 || d === 8) return r % 6 === 0 && r + d <= r - r % 6 + 12 ? r % 4 === 0 || r === 6 : false; if (d === 2) return r % 2 === 0; return d === 1;
}
function okRestG(s, d, M) {
  if (s + d > M.n) return false; if (d === M.n) return s === 0 && [36, 48].includes(d); const [a, g] = gInfo(M, s), r = s - a;
  if (r + d > g) return false; if (d === g) return r === 0 && [12, 18].includes(d);
  if (d === 12) return r === 0 || r === 6; if (d === 6) return r % 6 === 0; if (d === 9) return false; if (d === 3) return r % 3 === 0; if (d === 4) return r % 4 === 0; if (d === 8) return r % 4 === 0; if (d === 2) return r % 2 === 0; return d === 1;
}
const meterOf = P => METERS[P.meter || '4/4'] || METERS['4/4'];
const DYNV = {ppp: .32, pp: .42, p: .55, mp: .7, mf: .85, f: 1.0, ff: 1.18, fff: 1.3};
const HPV = {'cresc.': '<', 'dim.': '>', 'smorz.': '>', 'perdendosi': '>'};
function parseDyn(str, L) {        // '0:mp 16:< 28:f' → marcas y factor de volumen por semicorchea
  const marks = []; (str || '').trim().split(/\s+/).filter(Boolean).forEach(t => { const m = /^(\d+):(.+)$/.exec(t); if (m) marks.push({s: +m[1], m: m[2]}); });
  marks.sort((a, b) => a.s - b.s);
  const vel = new Array(L).fill(DYNV.mf); let cur = DYNV.mf;
  for (let i = 0; i < marks.length; i++) {
    const mk = marks[i];
    if (DYNV[mk.m]) { cur = DYNV[mk.m]; for (let j = mk.s; j < L; j++) vel[j] = cur; }
    else if (HPV[mk.m] || mk.m === '<' || mk.m === '>') { const mm_ = HPV[mk.m] || mk.m;
      const nx = marks.slice(i + 1).find(x => DYNV[x.m]); const end = nx ? nx.s : L; const to = nx ? DYNV[nx.m] : cur * (mm_ === '<' ? 1.3 : 0.7);
      for (let j = mk.s; j < end && j < L; j++) vel[j] = cur + (to - cur) * (j - mk.s) / Math.max(1, end - mk.s);
    }
  }
  return {marks, vel};
}

// patrón → notas por mano: {s, d, ps:[pitch]}  (s,d en semicorcheas absolutas)
// trompeta: melodía en notas absolutas ESCRITAS → rejilla + leyenda.  mel = 'C4:4 D4:4 E4:8 | G4:2. G4:2. r:4 C5:8>'
//   nota:duración en semicorcheas (por defecto 4); 'r' = silencio; sufijos: '.' picado, '>' acento, '_' tenuto, '^' marcato;
//   '(' empieza una ligadura de expresión en esa nota y ')' la termina (p. ej. 'G3:8( C4:8)');
//   '@12' fuerza los pistones impresos (ligados de labio: 'E5:4@12', '@0' = al aire)
//   una nota puede cruzar la barra (se liga sola); cada compás debe sumar lo que pide el compás
function melGrid(P) {
  const M = meterOf(P), n = M.n, leg = Object.assign({}, P.leg || {}), used = {}; let grid = '', art = '', letters = 'abcdefghijklmnopqrstuvwyz'.split('').filter(l => !leg[l]);
  const bars = P.mel.split('|'); let carry = 0, pos = 0, slOpen = null; const slur = [], vfx = {};
  bars.forEach((b, bi) => { let len = carry; carry = 0;
    for (const t of b.trim().split(/\s+/).filter(Boolean)) {
      const m = /^([A-G](?:bb|b|##|#)?-?\d|r)(?::(\d+))?([.>_^()]*)(?:@([0-3]+))?([.>_^()]*)$/.exec(t); if (!m) throw new Error('mel: ' + t);
      if (m[4]) vfx[pos] = m[4]; m[3] = (m[3] || '') + (m[5] || '');
      const d = +(m[2] || 4), a = m[3] || ''; let ch = '.';
      if (m[1] !== 'r') { ch = used[m[1]] || (used[m[1]] = letters.shift()); leg[ch] = m[1]; }
      grid += ch + (m[1] === 'r' ? '.' : '-').repeat(d - 1);
      const ac = a.includes('>') && a.includes('.') ? 'a' : a.includes('>') ? '>' : a.includes('.') ? 's' : a.includes('_') ? 't' : a.includes('^') ? '^' : '.';
      if (a.includes('(')) slOpen = pos; if (a.includes(')') && slOpen != null) { slur.push([slOpen, pos]); slOpen = null; }
      art += (m[1] === 'r' ? '.' : ac) + '.'.repeat(d - 1); len += d; pos += d; }
    if (bi < bars.length - 1 && len % n) { if (len > n) carry = len - n; else throw new Error('mel: el compás ' + (bi + 1) + ' suma ' + len + ' y no ' + n); }
    else if (len > n) carry = len - n; });
  return Object.assign({}, P, {tpt: grid, leg, slur, vfx, art: Object.assign({}, P.art || {}, {tp: art})});
}
function expand(P, opt) {
  opt = opt || {};
  if (P.mel && !P.tpt) P = melGrid(P);
  const M = meterOf(P), n = M.n, ch0 = P.ch, nb = P.bars || Math.max(1, (P.ch || '').split('|').length, ...['rh', 'lh', 'bass', 'tpt'].map(h => Math.ceil(cleanHand(P[h]).length / n)));
  const tr = opt.tr || 0;
  const chStr = tr ? transposeChords(ch0, P.key || 'C', tr) : ch0;
  const cs = chordsOf(chStr, nb, n);
  const legend = Object.assign({}, SHAPES, P.leg || {});
  const dyn = parseDyn(P.dyn, nb * n);
  const hands = {};
  for (const hand of ['rh', 'lh', 'rh2', 'lh2', 'bs', 'gt', 'tp']) {   // rh2/lh2: segunda voz de cada mano (Hanon 58)
    const src = cleanHand(hand === 'bs' ? P.bass : hand === 'gt' ? P.gtr : hand === 'tp' ? P.tpt : P[hand]); if (!src) continue; let gprev = null;
    const L = nb * n, str = src.padEnd(L, '.').slice(0, L), out = []; let prev = null;
    for (let i = 0; i < L; i++) {
      const c = str[i]; if (c === '.' || c === '-') continue;
      let e = i + 1; while (e < L && str[e] === '-') e++;
      const cd = chordAt(cs, i).ch; let ps;
      const def = legend[c];
      let gr = [], gfr = null, vfr = null;
      if (hand === 'gt' && def && def[0] === '@') {                 // punteo por cuerdas sobre la forma del acorde: '@51' = cuerdas 5 y 1 (numeración de la TAB, 1 = la más aguda)
        const uk = P.inst === 'uke', NSg = uk ? 4 : 6, v = (uk ? ukVoicing : gVoicing)(cd, 'chord', gprev, P.lv || 1, P); gprev = v; vfr = v.fr;
        const want = def.slice(1).split('').map(d => NSg - +d); const on = [];
        for (const w of want) { const q = v.fr.find(([st]) => st === w) || v.fr.filter(x => !on.includes(x)).sort((x, y) => Math.abs(x[0] - w) - Math.abs(y[0] - w))[0];   // cuerda que no está en la forma: la más cercana que suena
          if (q && !on.includes(q)) on.push(q); }
        gfr = on; ps = on.map(([st, f]) => gSpell(cd, (uk ? UKSTR : GSTR)[st] + f)); }
      else if (hand === 'gt' && P.inst === 'uke' && UKPICK[c]) {        // ukelele: punteo por cuerdas sobre la forma del acorde (W = Sol, X = Do, Y = Mi, Z = La; V = Sol y La a la vez)
        const v = ukVoicing(cd, 'chord', gprev, P.lv || 1, P); gprev = v; vfr = v.fr;
        const on = v.fr.filter(([st]) => UKPICK[c].includes(st));
        gfr = on; ps = on.map(([st, f]) => gSpell(cd, UKSTR[st] + f)); }
      else if (hand === 'gt' && (P.inst === 'uke' || P.inst === 'fs') && P.frx && P.frx[i] && !tr) { gfr = P.frx[i].map(q => q.slice()); const art_ = cleanHand((P.art || {})[hand]).padEnd(L, '.')[i]; let tp = []; try { tp = toneAtAll(cd, hand, def, c); } catch (e) {}   // la ortografía de la tablatura (tonalidad), la altura de los trastes
        ps = gfr.map(([st, f], k_) => { const m = (P.inst === 'uke' ? UKSTR : GSTR)[st] + f + ADDN(art_, f, k_), q = tp.find(t => mod(t.m - m, 12) === 0); return q ? spell(q.l, m) : gSpell(cd, m); }); }   // acorde exacto de tablatura (ukelele): cuerdas y trastes fijados
      else if (hand === 'gt' && GSHAPE[c]) { const v = (P.inst === 'uke' ? ukVoicing : gVoicing)(cd, GSHAPE[c], gprev, P.lv || 1, P); ps = v.ps; gfr = v.fr; gprev = v; }
      else if (def) {
        const vl = def.startsWith('~'), all = def.replace('~', '').trim().split(/\s+/);
        const toks = all.filter(t => !t.endsWith('^')), gts = all.filter(t => t.endsWith('^')).map(t => t.slice(0, -1));
        if (vl) { ps = voiceLed(cd, hand === 'bs' ? 'lh' : hand, toks, prev); prev = ps.map(p => p.m); }
        else { ps = []; for (const t of toks) ps.push(...toneAt(cd, hand, t)); }
        for (const t of gts) gr.push(...toneAt(cd, hand, t));
      } else ps = toneAt(cd, hand, c);
      if (hand === 'bs') ps = ps.map(p => p.m < BASSLOW ? spell(p.l, p.m + 12) : p);
      if (hand === 'gt' && !gfr) ps = ps.map(p => p.m < 40 ? spell(p.l, p.m + 12) : p);
      if (hand === 'gt' && gfr && P.frx && P.frx[i] && gfr.length === ps.length) {   // nov 2026: trastes fijados (improvisación): sin quitar unísonos y con los trastes en el mismo orden que las notas
        const zz = ps.map((p, k) => [p, gfr[k]]).sort((a, b) => a[0].m - b[0].m); ps = zz.map(z => z[0]); gfr = zz.map(z => z[1]); }
      else { const seen = new Set(); ps = ps.filter(p => !seen.has(p.m) && seen.add(p.m)).sort((a, b) => a.m - b.m); }
      const art = cleanHand((P.art || {})[hand]).padEnd(L, '.')[i];
      const fgs = tr ? null : (P.fing || {})[hand]; let fg = '';     // la digitación solo vale en la tonalidad escrita
      if (fgs && typeof fgs === 'object' && !Array.isArray(fgs)) fg = String(fgs[i] || '');           // {posición: '135'} para acordes
      else if (fgs) { const c2 = cleanHand(fgs).padEnd(L, '.')[i]; if (/[0-5ABCZ]/.test(c2)) fg = c2; }      // un dígito por ataque
      const sts = (P.str || {})[hand]; let sn = 0;   // cuerda fijada: 1 = la más aguda (str={'gt': '6.5.4...'}), como en la TAB
      if (sts) { const c3 = cleanHand(sts).padEnd(L, '.')[i]; if (/[1-6]/.test(c3)) sn = +c3; }
      const pfc = cleanHand((P.pf || {})[hand]).padEnd(L, '.')[i], pf = 'pima'.includes(pfc) && pfc !== '.' ? pfc : '';   // dedos de la mano que pulsa (p i m a)
      out.push({s: i, d: e - i, ps, gr, art: (/[>sat^xhp\/TPvDUmbqWYZGJNOoKHAIQRwFL]/.test(art) || (art === "c" && P.imp)) ? art : '', v: dyn.vel[i], fg, fr: gfr, sn, vfr, pf});
    }
    // la cadena empieza con '-': la última nota del patrón sigue sonando al volver al principio (p. ej. el tumbao, que anticipa en el 4)
    const w = (str.match(/^-+/) || [''])[0].length, lastN = out[out.length - 1];
    if (w && lastN && lastN.s + lastN.d === L) { lastN.wrap = w; out.unshift({s: 0, d: w, ps: lastN.ps, gr: [], art: '', v: lastN.v, wrapIn: true}); }
    if (hand === 'gt' && P.inst === 'uke') {     // ukelele: el patrón entero sube de octava hasta caber desde el Do 4 (las notas de tablatura ya caen ahí)
      const free = out.filter(o => !o.fr && o.ps.length), lo = free.length ? Math.min(...free.flatMap(o => o.ps.map(q => q.m))) : 60;
      const sh = lo < 60 ? 12 * Math.ceil((60 - lo) / 12) : 0;
      if (sh) for (const o of free) o.ps = o.ps.map(q => spell(q.l, q.m + sh)); }
    hands[hand] = out;
  }
  // si la mano izquierda llega a la misma tecla (o más arriba) que la derecha en el mismo golpe, baja una octava
  // (se mira lo que suena en la derecha durante toda la nota, y la decisión vale para todas las repeticiones del mismo acorde: registro estable)
  if (hands.lh && hands.rh) { const key = l => l.ps.map(q => q.m).join(','), drop = new Set();
    for (const l of hands.lh) { const r = hands.rh.filter(x => x.s < l.s + l.d && l.s < x.s + x.d); if (!r.length) continue;
      const lo = Math.min(...r.flatMap(x => x.ps.map(q => q.m)));
      if (Math.max(...l.ps.map(q => q.m)) >= lo && Math.min(...l.ps.map(q => q.m)) - 12 >= 28) drop.add(key(l)); }
    for (const l of hands.lh) if (drop.has(key(l))) l.ps = l.ps.map(q => spell(q.l, q.m - 12)); }
  // bajo: cada tónica sabe si su acorde es menor o mayor, y cada nota si empieza un acorde nuevo (digitación por cajas)
  if (hands.bs) { let pc = null; for (const nt of hands.bs) { const c = cs.filter(q => q.s <= nt.s).pop(); nt.cc = !!c && c !== pc; pc = c;
    if (c && c.ch && c.ch.root && nt.ps.length && mod(nt.ps[0].m - pcL(c.ch.root.l) - c.ch.root.a, 12) === 0) nt.rt = c.ch.minor ? 'm' : 'M'; } }
  // el consejo del patrón habla de cuerdas, trastes o dedos concretos, o lleva números de dedo impresos: se conserva la digitación de siempre
  if (hands.bs && ((P.fing && P.fing.bs) || /\b(frets?|strings?|positions?|open|index|middle finger|ring finger|pinky|fingers?|shift(s|ing|ed)?|box|reach(es)?)\b/i.test(P.tip || ''))) for (const nt of hands.bs) nt.keepf = true;
  return {nb, n, M, cs, hands, dyn, key: tr ? transposeKey(P.key || 'C', tr) : (P.key || 'C')};
}

// ---------------- tonalidades y transposición
const KEYS_MAJ = {C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7, 'C#': 7};
const PREF = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PREFm = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
function keyInfo(k) {   // 'Am' → armadura de Do mayor
  const minor = /m$/.test(k); const t = minor ? k.slice(0, -1) : k; const [r] = parseRoot(t);
  let name = t;
  if (minor) { const l = LET[mod(LET.indexOf(r.l) + 2, 7)]; const a = mod(pcL(r.l) + r.a + 3 - pcL(l) + 6, 12) - 6; name = nameOf({l, a}); }
  return {root: r, minor, fifths: KEYS_MAJ[name] ?? 0};
}
function transposeKey(k, tr) {
  const minor = /m$/.test(k); const t = minor ? k.slice(0, -1) : k; const [r] = parseRoot(t);
  const pc = mod(pcL(r.l) + r.a + tr, 12); return (minor ? PREFm : PREF)[pc] + (minor ? 'm' : '');
}
function nameOf(p) { return p.l + (p.a === -1 ? 'b' : p.a === -2 ? 'bb' : p.a === 1 ? '#' : p.a === 2 ? '##' : ''); }
function transposeChords(str, key, tr) {
  const k0 = keyInfo(key).root, k1n = transposeKey(key, tr), k1 = parseRoot(k1n.replace(/m$/, ''))[0];
  const steps = mod(LET.indexOf(k1.l) - LET.indexOf(k0.l), 7);
  const mv = r => { const l = LET[mod(LET.indexOf(r.l) + steps, 7)]; const target = mod(pcL(r.l) + r.a + tr, 12);
    let a = mod(target - pcL(l) + 6, 12) - 6; return {l, a}; };
  return str.split(/(\s+|\|)/).map(tok => {
    if (!/^[A-G]/.test(tok)) return tok;
    const [r, n] = parseRoot(tok); let rest = tok.slice(n); const sl = rest.search(/\/[A-G]/);
    if (sl >= 0) { const [b, nb2] = parseRoot(rest.slice(sl + 1)); rest = rest.slice(0, sl) + '/' + nameOf(mv(b)) + rest.slice(sl + 1 + nb2); }
    return nameOf(mv(r)) + rest;
  }).join('');
}

// ---------------- de notas a figuras (reglas de escritura en 4/4)
const LEGAL = [24, 16, 12, 8, 6, 4, 3, 2, 1];
function okNote(s, d, M) {        // s: posición dentro del compás (semicorcheas)
  if (M.grp) return okNoteG(s, d, M);
  if (M.fine) { if (s + d > M.n) return false; if (d === 24) return s === 0 || s === 8; if (d === 12) return s % 8 === 0; return [32, 16, 8, 4, 2, 1].includes(d) && s % d === 0; }
  const n = M.n, B = M.beat; if (s + d > n) return false;
  if (M.x) { const r = s % 12;        // 4/4X: 12 por negra; semicorchea 3, corchea 6, corchea de tresillo 4, negra de tresillo 8, seisillo 2
    if (d === 48) return s === 0; if (d === 36) return s === 0; if (d === 24) return s % 24 === 0; if (d === 18) return s % 24 === 0 || s % 24 === 6;
    if (d === 12) return r === 0 || s % 24 === 6; if (d === 9) return r === 0 || r === 3; if (d === 6) return r === 0 || r === 6; if (d === 3) return r % 3 === 0;
    if (d === 8) return r === 0 || r === 4 || s % 24 === 8 || s % 24 === 16; if (d === 4) return r % 4 === 0; if (d === 2) return r % 2 === 0; return d === 1; }
  if (M.trip) { if (d % 6 === 0) return d === 24 ? s === 0 : d === 18 ? s % 12 === 0 : d === 12 ? s % 12 === 0 : s % 6 === 0;
    const r = s % 6; if (r + d > 6) return false; if (d === 9) return false;
    if (d === 3) return r === 0 || r === 3; if (d === 2 || d === 4) return r % 2 === 0; return d === 1; }
  if (B === 6) {                   // compases compuestos: pulso = negra con puntillo
    if (d === n) return s === 0 && (n === 24 || n === 12);
    if (s % 6 === 0) { if (d === 24) return false; if (d === 18) return s === 0; if (d === 12) return s % 12 === 0; if (d === 16 || d === 8) return false; return d <= 6; }
    const r = s % 6, left = 6 - r;          // dentro del pulso: no cruzar
    if (d > left) return false;
    if (r % 2 === 0) return d === 4 || d === 2 || d === 1 || d === 3;
    return d === 1 || (d === 3 && r === 3);
  }
  if (s % 4 === 0) {
    if (d === 16) return s === 0 && n === 16; if (d === 12) return s === 0 || (n === 12 && false);
    if (d === 8) return n === 16 ? s % 8 === 0 : true; if (d === 6) return n === 16 ? s % 8 === 0 : s % 4 === 0;
    return d <= 4;
  }
  if (s % 4 === 2) return d === 2 || d === 1 || ((d === 4 || d === 6) && s % 8 === 2 && n === 16);
  if (s % 4 === 1) return d === 1 || d === 2 || d === 3;
  return d === 1;
}
function okRest(s, d, M) {
  if (M.grp) return okRestG(s, d, M);
  const n = M.n, B = M.beat; if (s + d > n) return false;
  if (d === n) return s === 0;
  if (M.x) { const r = s % 12; if (d === 24) return s % 24 === 0; if (d === 12) return r === 0; if (d === 9) return r === 0; /* 23/11/2026: silencio de corchea con puntillo (no negra de tresillo + 1) */ if (d === 6) return r === 0 || r === 6; if (d === 3) return r % 3 === 0;
    if (d === 8) return r === 0 || r === 4; if (d === 4) return r % 4 === 0; if (d === 2) return r % 2 === 0; return d === 1; }
  if (M.trip) { if (d === 12) return s % 12 === 0; if (d === 6) return s % 6 === 0; const r = s % 6; if (r + d > 6) return false; if (d === 3) return r === 0 || r === 3; if (d === 2) return r % 2 === 0; return d === 1; }
  if (B === 6) { if (d === 12) return s % 12 === 0; if (d === 6) return s % 6 === 0; if (d === 4) return false; if (d === 2) return s % 2 === 0; return d === 1; }
  if (d === 16 && n === 32) return s % 16 === 0;   // Hanon 60: silencio de blanca (c62)
  if (d === 16 || d === 12) return false; if (d === 8) return n === 16 ? s % 8 === 0 : s % 4 === 0; if (d === 6) return false;
  if (d === 4) return s % 4 === 0; if (d === 3) return false; if (d === 2) return s % 2 === 0; return d === 1;
}
const LEGALT = [24, 18, 12, 6, 4, 3, 2, 1], LEGALX = [48, 36, 24, 18, 12, 9, 8, 6, 4, 3, 2, 1];
function pieces(s, d, ok, M) { const out = []; while (d > 0) { const c = (M && M.x ? LEGALX : M && M.trip ? LEGALT : LEGAL).find(v => v <= d && ok(s, v, M)) || 1; out.push([s, c]); s += c; d -= c; } return out; }
function figures(notes, nb, n, M) {   // → por compás: [{s(abs), d, k:'n'|'r', ps, tie, cont}]
  M = M || METERS['4/4'];
  const bars = []; for (let b = 0; b < nb; b++) bars.push([]);
  const occ = new Array(nb * n).fill(null);
  for (const nt of notes) for (let i = nt.s; i < Math.min(nb * n, nt.s + nt.d); i++) occ[i] = nt;
  for (let b = 0; b < nb; b++) {
    let i = 0;
    while (i < n) {
      const a = b * n + i, nt = occ[a];
      let j = i + 1; while (j < n && occ[b * n + j] === nt && !(nt && nt.s === b * n + j)) j++;
      if (nt) {
        const cont = nt.s < a || !!nt.wrapIn; const tieOut = nt.s + nt.d > b * n + j || (!!nt.wrap && nt.s + nt.d === b * n + j);
        const pcs = pieces(i, j - i, okNote, M);
        pcs.forEach(([ps, pd], k) => bars[b].push({s: b * n + ps, d: pd, k: 'n', ps: nt.ps, gr: (k === 0 && !cont) ? nt.gr : [], art: (k === 0 && !cont) ? nt.art : '', oart: nt.art, fg: (k === 0 && !cont) ? nt.fg : '', tie: k < pcs.length - 1 || tieOut, cont: k > 0 || cont, tieIn: k === 0 && !!nt.wrapIn && a === nt.s}));
      } else {
        for (const [ps, pd] of pieces(i, j - i, okRest, M)) bars[b].push({s: b * n + ps, d: pd, k: 'r'});
      }
      i = j;
    }
  }
  return bars;
}

// ---------------- maquetación del gran pentagrama
const DUR = {24: ['w', 1], 16: ['w', 0], 12: ['h', 1], 8: ['h', 0], 6: ['q', 1], 4: ['q', 0], 3: ['e', 1], 2: ['e', 0], 1: ['s', 0]};
// 4/4 con tresillos (rejilla de 6 por negra): 3 = corchea, 2 = corchea de tresillo, 4 = negra de tresillo, 1 = semicorchea de seisillo
const DURT = {24: ['w', 0], 18: ['h', 1], 12: ['h', 0], 9: ['q', 1], 6: ['q', 0], 4: ['q', 0], 3: ['e', 0], 2: ['e', 0], 1: ['s', 0]};
const DURF = {32: ['w', 0], 24: ['h', 1], 16: ['h', 0], 12: ['q', 1], 8: ['q', 0], 6: ['e', 1], 4: ['e', 0], 3: ['s', 1], 2: ['s', 0], 1: ['t', 0]};   // 4/4F: rejilla de fusas (32 por compás)
let FINEM = false;
const DURX = {48: ['w', 0], 36: ['h', 1], 24: ['h', 0], 18: ['q', 1], 12: ['q', 0], 9: ['e', 1], 8: ['q', 0], 6: ['e', 0], 4: ['e', 0], 3: ['s', 0], 2: ['s', 0], 1: ['s', 0]};
let TRIPM = false, MIXM = false; const DURf = d => (MIXM ? DURX : TRIPM ? DURT : FINEM ? DURF : DUR)[d];
const BMf = d => { const k = DURf(d); return !!k && (k[0] === 'e' || k[0] === 's' || k[0] === 't'); };          // lleva barra
const SXf = d => { const k = DURf(d); return !!k && (k[0] === 's' || k[0] === 't'); };
const TXf = d => { const k = DURf(d); return !!k && k[0] === 't'; };                             // segunda barra (semicorchea o seisillo)
const H16f = d => { const k = DURf(d); return !!k && (k[0] === 's' || k[0] === 't' || (k[0] === 'e' && k[1] === 1)); };
const HEAD = {w: 0xE0A2, h: 0xE0A3, q: 0xE0A4, e: 0xE0A4, s: 0xE0A4, t: 0xE0A4};
const REST = {w: 0xE4E3, h: 0xE4E4, q: 0xE4E5, e: 0xE4E6, s: 0xE4E7};
const ACC = {'-2': 0xE264, '-1': 0xE260, 0: 0xE261, 1: 0xE262, 2: 0xE263};
const SHARPS = [8, 5, 9, 6, 3, 7, 4], FLATS = [4, 7, 3, 6, 2, 5, 1];
const ORD_S = 'FCGDAEB', ORD_F = 'BEADGCF';
// ---------------- espaciado horizontal sin choques (QA de grabado)
// Cada columna (semicorchea) tiene extensiones a la izquierda (alteraciones, cabezas desplazadas, notas de adorno) y a la derecha
// (cabeza, segundas, puntillo, corchete, silencio, números de TAB). Los huecos de la rejilla son proporcionales al ritmo, pero se
// ensanchan donde hace falta y se encogen un poco en los demás (relleno por nivel de agua).
const RESTW = {w: 1.13, h: 1.13, q: 1.08, e: 0.99, s: 1.2};          // ancho de los silencios en espacios
const RESTV = {e: [-1.0, 0.7], s: [-2.0, 0.7], q: [-1.5, 1.5], h: [0, 0.54], w: [-0.54, 0]};   // alto (espacios) respecto a la línea central
function headShift(f) {     // segundas en un acorde → 1 (cabeza a la derecha), -1 (a la izquierda), 0
  const ps = f.pos.slice().sort((a, b) => a - b); for (let i = 1; i < ps.length; i++) if (ps[i] - ps[i - 1] === 1) return f.up !== false ? 1 : -1; return 0; }
function accColsOf(f) {
  const ord = f.pos.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]); const accN = ord.filter(([p, i]) => f.accs[i] !== null).reverse(), cols = [];
  for (const [p] of accN) { const c = cols.findIndex(last => last - p >= 6); if (c < 0) cols.push(p); else cols[c] = p; } return cols.length; }
function figExt(f, sp, hw, n) {    // → [izquierda, derecha] en puntos respecto a la x de la columna
  const [kind, dots] = DURf(f.d);
  if (f.k === 'r') return f.d === n ? null : [0, RESTW[kind] * sp + (dots ? sp * 1.9 : 0)];
  const hwK = kind === 'w' ? sp * 1.69 : hw, sh = headShift(f);
  let L = accColsOf(f) * sp * 1.15 + (sh < 0 ? hwK : 0) + (f.accs.some(a => a !== null) ? sp * 0.1 : 0), R = hwK * (sh > 0 ? 2 : 1);
  if (dots) R = Math.max(R, hwK + sp * (sh > 0 ? 1.7 : 0.6) + sp * 0.45);
  if (!f.grp && (kind === 'e' || kind === 's')) R = Math.max(R, f.up ? hw + sp * 1.15 : sp * 1.55);
  if (f.gr && f.gr.length) L = Math.max(L, sp * 1.9 + (f.accs.some(a => a !== null) ? sp * 1.2 : 0) + (f.gr.some(g => g.a) ? sp * 1.0 : 0) + sp * 0.2);
  return [L, R];
}
function spaceCols(o) {   // o: {N, n, sp, U, pad, barGap, L[], R[], occ[], chords:[[col, ancho]]} → {lead, g[], Lbar(col)}
  const {N, n, sp, pad, barGap} = o, isBar = c => c > 0 && c < N && c % n === 0;
  const fixed = (i, j) => { let k = 0; for (let t = i + 1; t <= j; t++) if (isBar(t)) k++; return k * barGap; };
  const m = new Array(N).fill(0), add = (i, j, need) => { if (j <= i) return; const e = (need - fixed(i, j)) / (j - i); for (let t = i; t < j; t++) m[t] = Math.max(m[t], e); };
  const Ldef = pad * 0.55 + barGap * 0.2, Lbar = c => Math.max(Ldef, o.occ[c] ? o.L[c] + sp * 0.45 : 0);
  const ev = []; for (let c = 0; c < N; c++) if (o.occ[c]) ev.push(c);
  const lead = ev.length && ev[0] === 0 ? Math.max(pad, o.L[0] + sp * 0.6) : pad;
  if (ev.length && ev[0] > 0) add(0, ev[0], o.L[ev[0]] + sp * 0.6 - lead);
  for (let k = 1; k < ev.length; k++) { const a = ev[k - 1], b = ev[k]; let bs = -1, be = -1; for (let t = a + 1; t <= b; t++) if (isBar(t)) { if (bs < 0) bs = t; be = t; }
    if (bs < 0) add(a, b, o.R[a] + o.L[b] + sp * 0.35);
    else { add(a, bs, o.R[a] + sp * 0.45 + Lbar(bs)); if (b > be) add(be, b, o.L[b] + sp * 0.4 - Lbar(be)); } }
  if (ev.length) { const z = ev[ev.length - 1]; add(z, N, o.R[z] + sp * 0.3 - sp * 0.8); }
  const chs = (o.chords || []).slice().sort((a, b) => a[0] - b[0]);
  for (let k = 1; k < chs.length; k++) add(chs[k - 1][0], chs[k][0], chs[k - 1][1] + sp * 0.8);
  const U = o.U - (lead - pad), sm = m.reduce((a, b) => a + b, 0); let g;
  const al = o.alpha || 1, wt = new Array(N).fill(1);   // espaciado no lineal (al < 1): las figuras cortas reciben proporcionalmente más sitio, como en el grabado tradicional
  if (al !== 1) { const bd = new Set(ev); for (let c = 0; c <= N; c += n) bd.add(c); bd.add(N); const B = [...bd].filter(c => c >= 0 && c <= N).sort((a, b) => a - b);
    for (let k = 1; k < B.length; k++) { const a = B[k - 1], b = B[k], Lq = (b - a) / 12, w = Math.pow(Lq, al) / Lq; for (let t = a; t < b; t++) wt[t] = w; } }
  for (const t of o.sq || []) if (t >= 0 && t < N) wt[t] = 0.04;   // columnas vacías de compás de media duración (Hanon 57)
  if (sm >= U) g = m.map(v => v * U / sm);
  else { let lo = 0, hi = U * 4; for (let it = 0; it < 60; it++) { const mid = (lo + hi) / 2, s = m.reduce((a, v, t) => a + Math.max(mid * wt[t], v), 0); if (s > U) hi = mid; else lo = mid; } g = m.map((v, t) => Math.max(lo * wt[t], v)); }
  return {lead, g, Lbar, crowd: sm / U};
}
function restsInBeams(bars) {     // silencios bajo una barra: se apartan de la barra (máx. 2 espacios) y, si no basta, se alargan las plicas
  for (const bar of bars) { const seen = new Set();
    for (const f of bar) { const g = f.grp; if (!g || seen.has(g) || g._y === undefined) continue; seen.add(g);
      const s0 = g[0].s, s1 = g[g.length - 1].s, rs = bar.filter(r => r.k === 'r' && r.s > s0 && r.s < s1); if (!rs.length) continue;
      const lv = g.some(q => H16f(q.d)) ? 2.5 : 1;
      for (const r of rs) { const [vb, vt] = RESTV[DURf(r.d)[0]] || [-1, 1];
        if (g[0].up) { const over = 4 + vt * 2 + 0.8 - (g._y - lv); if (over > 0) { const mv = Math.min(4, Math.ceil(over / 2) * 2); r.ry = -mv; if (over > mv) g._y += over - mv; } }
        else { const over = g._y + lv + 0.8 - (4 + vb * 2); if (over > 0) { const mv = Math.min(4, Math.ceil(over / 2) * 2); r.ry = mv; if (over > mv) g._y -= over - mv; } } }
      g.forEach(q => { q.sy = g._y; }); } }
}
function chordW(sym, size) { return 0.6 * size * sym.replace(/(^[A-G]|\/[A-G])[b#]/g, '$1x').length; }
const posOf = (p, clef) => 7 * p.o + LET.indexOf(p.l) - (clef === 'treble' ? 30 : 18);

function layout(P, o) {
  o = o || {};
  const X = expand(P, {tr: o.tr || 0});
  const {nb, n, M} = X, sp = (o.sp || 5.4) * (P.spmul || 1), W = o.W || 480, ki = keyInfo(X.key), ks = ki.fifths; TRIPM = !!M.trip || !!M.x; MIXM = !!M.x; FINEM = !!M.fine;
  if (P.xstaff && P.hanon && !P.beamn && !P.nobeam8 && n === 16) P = Object.assign({}, P, {beamn: 8});   // Schirmer: en 4/4 la barra une 8 semicorcheas (2 grupos de 4), no el compás entero
  const b0 = o.bars ? o.bars[0] : 0, b1 = o.bars ? o.bars[1] : nb, first = b0 === 0, last = b1 === nb, nbs = b1 - b0;
  const inSys = s => s >= b0 * n && s < b1 * n;
  const items = []; P._acc = [];
  const G = (x, y, cp, size) => items.push(['g', x, y, cp, size || 4 * sp]);
  const L = (x1, y1, x2, y2, w) => items.push(['l', x1, y1, x2, y2, w]);
  const PO = pts => items.push(['p', pts]);
  const DOT = (x, y, r) => items.push(['o', x, y, r]);
  const hw = sp * 1.18 * (P.hs || 1);
  // eje horizontal
  let x0 = sp * 1.6;                              // llave + línea del sistema
  const xClef = x0 + sp * 0.8; let x = x0 + sp * 4.2;
  const ksw = Math.abs(ks) * sp * 1.05; const xKey = x; x += ksw + (ks ? sp * 0.8 : 0);
  const two = M.sig[0] > 9;
  const xTime = x + sp * 0.2, showT = first && !P.notime; if (showT) x += sp * (two ? 4.0 : 3.0);
  const xRep = x; if (first || (P.reps || []).includes(b0)) x += sp * 1.6; else x += sp * 0.4;
  const endw = sp * 1.6, barGap = sp * 1.5, pad = sp * 1.9;
  const usable = W - x - endw - pad - (nbs - 1) * barGap - sp * 0.8;
  const slotw = usable / (nbs * n);
  const slotX = [], barX = {};
  const barStart = b => b === b0 ? slotX[b0 * n] - pad * 0.8 : barX[b], barEnd = b => b + 1 < b1 ? barX[b + 1] : W - endw;
  // figuras por mano
  // dic 2026 (Hanon): clave de fa en la mano derecha cuando el sistema va grave (P.autoclef) o forzada por compases (P.rhclef = 'tttbbb…', una letra por compás: t = sol, b = fa)
  let rhClef = 'treble';
  if (P.rhclef) rhClef = P.rhclef[b0] === 'b' ? 'bass' : 'treble';
  else if (P.autoclef) { const rn = (X.hands.rh || []).filter(q => inSys(q.s)).flatMap(q => q.ps.map(p => p.m)); const rp = (X.hands.rh || []).filter(q => inSys(q.s)).flatMap(q => q.ps);
    const cost = cl => rp.reduce((u, p) => { const k = posOf(p, cl); return u + (k < -1 ? Math.ceil((-1 - k) / 2) + 1 : k > 9 ? Math.ceil((k - 9) / 2) + 1 : 0); }, 0);
    if (rn.length && cost('bass') < cost('treble')) rhClef = 'bass'; }
  let staffs = [{hand: 'rh', clef: rhClef}, {hand: 'lh', clef: 'bass'}];
  // dic 2026 (Hanon, P.xstaff): como en Schirmer, cada mano escribe en el pentagrama que le toca (la derecha baja al de fa cuando va grave
  // y la izquierda sube al de sol cuando va aguda); plicas: derecha arriba, izquierda abajo. Cuatro «pentagramas lógicos» sobre los dos reales.
  if (P.xstaff) {
    const asg = h => { const res = new Map(), groups = {}; (X.hands[h] || []).forEach(q => { const g = Math.floor(q.s / n); (groups[g] = groups[g] || []).push(q); });   // por compás, con histéresis
      let prev = h.startsWith('rh') ? 'T' : 'B';
      for (const gk of Object.keys(groups).map(Number).sort((a, b) => a - b)) { const g = groups[gk], ps = g.flatMap(q => q.ps);
        const c = cl => ps.reduce((u, p) => { const k = posOf(p, cl); return u + (k < -1 ? -1 - k : k > 9 ? k - 9 : 0); }, 0);
        const cs = {T: c('treble'), B: c('bass')}, oth = prev === 'T' ? 'B' : 'T';
        const fx = P.xfix && P.xfix[h] && P.xfix[h][gk];
        const st = fx || (cs[oth] + (h === 'lh' ? 45 : 2) < cs[prev] ? oth : prev); prev = st; g.forEach(q => res.set(q, st)); }
      const xn = (P.xnote || {})[h] || {}; for (const q of X.hands[h] || []) if (xn[q.s]) res.set(q, xn[q.s]);   // nota a nota, como en el original
      return res; };
    const A = {rh: asg('rh'), lh: asg('lh')}; if (P.voices) { A.rh2 = asg('rh2'); A.lh2 = asg('lh2'); }
    staffs = [{hand: 'rh', clef: 'treble', phys: 'T', force: 'up', sel: 'T'}, {hand: 'lh', clef: 'bass', phys: 'B', force: 'down', sel: 'B'},
              {hand: 'lh', clef: 'treble', phys: P.lhB ? 'B' : 'T', force: 'down', sel: 'T'}, {hand: 'rh', clef: 'bass', phys: 'B', force: 'up', sel: 'B'}];
    if (P.voices) staffs.push({hand: 'rh2', clef: 'treble', phys: 'T', force: 'down', sel: 'T'}, {hand: 'lh2', clef: 'bass', phys: 'B', force: 'up', sel: 'B'});
    staffs.forEach(S => S.filt = q => A[S.hand].get(q) === S.sel);
    // como en Schirmer: plicas forzadas (derecha arriba, izquierda abajo) solo cuando las dos manos comparten pentagrama en ese compás; si no, la regla normal
    const occ = {}; for (const h of (P.voices ? ['rh', 'lh', 'rh2', 'lh2'] : ['rh', 'lh'])) for (const q of X.hands[h] || []) { const k = A[h].get(q) + Math.floor(q.s / n); (occ[k] = occ[k] || new Set()).add(h); }
    staffs.forEach(S => S.shared = s0 => (occ[S.phys + Math.floor(s0 / n)] || new Set()).size > 1);
  }
  const keyAcc = {}; (ks > 0 ? ORD_S.slice(0, ks) : ORD_F.slice(0, -ks)).split('').forEach(l => keyAcc[l] = ks > 0 ? 1 : -1);
  const kcAcc = {}; for (const [bk, kn] of Object.entries(P.keychg || {})) { const fq = keyInfo(kn).fifths, oo = {}; (fq > 0 ? ORD_S.slice(0, fq) : ORD_F.slice(0, -fq)).split('').forEach(l => oo[l] = fq > 0 ? 1 : -1); kcAcc[+bk] = oo; }   // Hanon 53: cambio de armadura a mitad de sistema
  const kaOf = bi => { let r = keyAcc; for (const bk of Object.keys(kcAcc).map(Number).sort((p, q) => p - q)) if (bi >= bk) r = kcAcc[bk]; return r; };
  const ext = {};
  for (const S of staffs) {
    const notes = (X.hands[S.hand] || []).filter(q => !S.filt || S.filt(q));
    S.bars = figures(notes, nb, n, M);
    if (S.filt && (!/2$/.test(S.hand) || P.voices === 'norest')) { const kr = (P.keeprest || {})[S.hand] || {};
      S.bars = S.bars.map((bar, bi) => { const lastN = Math.max(-1, ...bar.filter(f => f.k === 'n').map(f => f.s));
        if (P.keeprestMin && kr[bi] === S.sel) bar.forEach(f => { if (f.k === 'r' && f.d === n && lastN < 0) { f.s += P.keeprestMin; f.d = n - P.keeprestMin; } });   // compás vacío en este pentagrama: solo el silencio final (negra), como en Schirmer
        return bar.filter(f => f.k !== 'r' || (kr[bi] === S.sel && f.s > lastN && (!P.keeprestMin || f.s % n >= P.keeprestMin))); }); }   // keeprest {mano:{compás:'T'|'B'}}: silencio final de compás en el pentagrama indicado
    if (P.norestlast && S.bars[nb - 1]) S.bars[nb - 1] = S.bars[nb - 1].filter(f => f.k !== 'r');
    for (const bi of ((P.hiderest || {})[S.hand] || [])) if (S.bars[bi]) S.bars[bi] = S.bars[bi].filter(f => f.k !== 'r');   // Hanon 39: sin silencio, como en Schirmer   // Hanon: blanca final sin silencio
    let lo = 0, hi = 8;
    for (const [bi_, bar] of S.bars.entries()) {
      const state = {};
      for (const f of bar) {
        if (f.k !== 'n') continue;
        let cl_ = S.clef; if (S.phys === 'B' && (P.clefB0 || {})[b0] === 'treble') cl_ = 'treble'; if (S.phys === 'T' && (P.clefT0 || {})[b0] === 'bass') cl_ = 'bass';   // Hanon: clave de sol en la mano izquierda (clefB0 al empezar el sistema, clefmarks a mitad)
        for (const cm of (P.clefmarks || []).filter(m => m[1] === S.phys && m[0] >= b0 * n && m[0] <= f.s).sort((x, y) => x[0] - y[0])) cl_ = cm[2];
        f.pos = f.ps.map(p => posOf(p, cl_));
        const oo_ = (P.ott || []).find(o => o.h === S.hand && f.s >= o.s0 && f.s < o.s1); if (oo_) { const dn_ = oo_.dir === 'down'; f.pos = f.pos.map(p => p + (dn_ ? 7 : -7)); f.ott = dn_ ? -1 : 1; }   // Hanon: 8va, como en Schirmer
        f.accs = f.ps.map((p, i) => { const k = p.l + p.o; const cur = k in state ? state[k] : (kaOf(bi_)[p.l] || 0);
          state[k] = p.a; return (f.cont || (cur === p.a && !(P.cacc && (P.cacc.includes(f.s) || P.cacc.includes(f.s + ':' + p.l))))) ? null : p.a; });
        lo = Math.min(lo, Math.min(...f.pos) - 1); hi = Math.max(hi, Math.max(...f.pos) + 1);
      }
    }
    S.lo = lo; S.hi = hi; if (S.bars.some(bar => bar.some(f => f.ott < 0))) S.lo = Math.min(S.lo, lo - 5);
  }
  // grupos de barra (por pulso) y dirección de plicas
  for (const S of staffs) {
    for (const bar of S.bars) {
      let grp = [];
      const flush = () => { if (grp.length) { const all = grp.flatMap(f => f.pos); const up = (S.force && S.shared && S.shared(grp[0].s)) ? S.force === 'up' : S.force ? (() => { const bi = Math.floor(grp[0].s / n), ps = S.bars[bi].filter(f => f.k === 'n').flatMap(f => f.pos); const av = ps.reduce((u, v) => u + v, 0) / ps.length; return S.hand === 'rh' ? av < 3.5 : av < 2.5; })() : (Math.max(...all) - 4) < (4 - Math.min(...all)) || (Math.max(...all) - 4) === (4 - Math.min(...all)) && S.clef === 'treble' && false ? true : (Math.max(...all) - 4) <= (4 - Math.min(...all));
        let so_ = ((P.stems || {})[S.hand] || {})[Math.floor(grp[0].s / n)]; if (so_ && so_.length > 1) so_ = so_[grp[0].s % n]; const up2 = (so_ === 'u' || so_ === 'd') ? so_ === 'u' : up;   // plicas por compás, como en Schirmer
        if (typeof process !== 'undefined' && process.env.HN_DBGN && grp.length > 1) require('fs').appendFileSync('/tmp/gl.log', [P.hanon, S.hand, Math.floor(grp[0].s / n), grp.length, n].join(' ') + '\n');
        grp.forEach(f => { f.up = up2; f.grp = grp.length > 1 ? grp : null; }); } grp = []; };
      let beat = -1;
      for (const f of bar) {
        const b = P.beamn ? Math.floor((f.s % n) / P.beamn) : P.xstaff ? 0 : BIX(M, f.s % n);   // Hanon: una barra por compás, como en Schirmer (beamn: grupos fijos, ej. 37)
        const beamable = f.k === 'n' && BMf(f.d);
        if (f.k === 'r' && BMf(f.d) && b === beat) continue;      // silencio corto dentro del pulso: la barra pasa por encima
        if (!beamable || b !== beat) flush();
        if (beamable) { grp.push(f); beat = b; } else { beat = -1; if (f.k === 'n') { grp.push(f); flush(); } }
      }
      flush();
    }
    // altura de plicas
    for (const bar of S.bars) for (const f of bar) {
      if (f.k !== 'n' || DURf(f.d)[0] === 'w') continue;
      if (f.grp) { if (f.grp._y === undefined) { const all = f.grp.flatMap(g => g.pos); const sixteenth = f.grp.some(g => H16f(g.d)) ? (f.grp.some(g => TXf(g.d)) ? 2 : 1) : 0;
          const SL_ = P.xstaff && P.stemlen ? P.stemlen : 7; f.grp._y = f.up ? Math.max(Math.max(...all) + SL_, 4 + sixteenth) : Math.min(Math.min(...all) - SL_, 4 - sixteenth);
          if (P.gslope && f.grp.length > 2) {   // Schirmer: la barra se inclina siguiendo las notas (así no pisa a la otra mano)
            const bgs_ = P.gline ? [...new Set(bar.filter(z => z.k === 'n' && z.grp && z.up === f.up).map(z => z.grp))] : [f.grp], g_ = P.gline ? bgs_.flat() : f.grp, up_ = f.up, rp = q => up_ ? Math.max(...q.pos) : Math.min(...q.pos), ds = g_[g_.length - 1].s - g_[0].s;
            if (ds > 0) { const mS = g_.reduce((u, q) => u + q.s, 0) / g_.length, mP = g_.reduce((u, q) => u + rp(q), 0) / g_.length, vS = g_.reduce((u, q) => u + (q.s - mS) ** 2, 0), cv = g_.reduce((u, q) => u + (q.s - mS) * (rp(q) - mP), 0), dp = vS > 0 ? cv / vS * ds : 0, rise = (P.gsl && P.gsl[S.hand] && P.gsl[S.hand][g_[0].s] !== undefined) ? P.gsl[S.hand][g_[0].s] : (P.gflat && P.gflat.includes(g_[0].s)) ? 0 : Math.max(-(P.gslope), Math.min(P.gslope, (P.gslopef || 0.85) * dp)), m = rise / ds, s0 = g_[0].s; if (typeof process !== 'undefined' && process.env.HN_DBGS) require('fs').appendFileSync('/tmp/sl.log', [P.hanon, S.hand, s0, g_.length, ds, dp.toFixed(2), rise.toFixed(2), P.gslope, P.gline].join(' ') + '\n');
              const req = q => up_ ? Math.max(rp(q) + SL_, 4 + sixteenth) : Math.min(rp(q) - SL_, 4 - sixteenth);
              const base = up_ ? Math.max(...g_.map(q => req(q) - m * (q.s - s0))) : Math.min(...g_.map(q => req(q) - m * (q.s - s0)));
              const base2_ = (!up_ && P.gfloor !== undefined && S.hand === 'rh') ? Math.max(base, Math.min(P.gfloor, Math.min(...g_.flatMap(q => q.pos)) - 2.5)) : base, MS_ = P.minstem !== undefined ? P.minstem : (parseInt(P.hanon) >= 48 ? 4.2 : 0), base2 = (up_ || !MS_) ? base2_ : Math.min(base2_, ...g_.map(q => Math.min(...q.pos) - MS_ - m * (q.s - s0))); const mp_ = new Map(g_.map(q => [q, base2 + m * (q.s - s0)])); for (const gg of bgs_) { gg._ys = mp_; if (gg._y === undefined) gg._y = f.grp._y; } } } }
        f.sy = f.grp._ys ? f.grp._ys.get(f) : f.grp._y; }
      else f.sy = f.up ? Math.max(Math.max(...f.pos) + 7, 4) : Math.min(Math.min(...f.pos) - 7, 4);
    }
    restsInBeams(S.bars);
    for (const bar of S.bars) for (const f of bar) { if (f.k === 'n' && f.sy !== undefined) { S.lo = Math.min(S.lo, f.sy - 1); S.hi = Math.max(S.hi, f.sy + 1); }
      if (f.k === 'n' && f.art && !f.cont) { const k = (f.art === 'a' ? 6.5 : 4.6) + (f.tie || f.tieIn ? 1.8 : 0); if (f.up === false) S.hi = Math.max(S.hi, Math.max(...f.pos) + k); else S.lo = Math.min(S.lo, Math.min(...f.pos) - k); } }
    // sitio para la digitación (antes de calcular la altura del sistema)
    const low2 = f => { let m = 99; if (S.hand !== 'lh' || !P.fglow2) return m; for (const S2 of staffs) if (S2.hand === 'lh2') for (const bar2 of S2.bars) for (const g of bar2) if (g.k === 'n' && g.s < f.s + f.d && g.s + g.d > f.s) m = Math.min(m, Math.min(...g.pos) - 7.2); return m; };   // Hanon 60: la digitación de la MI va por debajo de la 2.ª voz
    for (const bar of S.bars) for (const f of bar) {
      if (f.k !== 'n' || !f.fg) continue; const nd = String(f.fg).length;
      // Hanon (Schirmer): con las dos manos en el mismo pentagrama, la digitación por fuera (derecha arriba, izquierda abajo); con cada mano sola, junto a la cabeza de la nota
      let solo = P.xstaff && !P.fgout && !(S.shared && S.shared(f.s)); let top = P.xstaff ? (solo ? f.up === false : S.hand === 'rh') : S.hand === 'rh';
      let fo_ = ((P.fgs || {})[S.hand] || {})[Math.floor(f.s / n)]; if (fo_ && fo_.length > 1) fo_ = fo_[f.s % n]; if (fo_ === 't' || fo_ === 'b') { top = fo_ === 't'; solo = P.xstaff && top === (f.up === false); } else if (fo_ === 'n') { top = true; solo = true; }   // 'n': digitación pegada encima de la nota (Hanon 52: acordes de la MD escritos en fa con plica arriba)   // lado de la digitación por compás, como en Schirmer
      f.fgN = fo_ === 'n';
      f.fgTop = top;   // fgout (Hanon 32): derecha siempre arriba, izquierda siempre abajo
      if (solo) { f.fgExt = top ? Math.max(...f.pos) + 2.6 : Math.min(Math.min(...f.pos) - 2.6, low2(f)); const fz = o.big ? 1.35 : 1; if (top) S.hi = Math.max(S.hi, f.fgExt + nd * 2.9 * fz + 1); else S.lo = Math.min(S.lo, f.fgExt - nd * 2.9 * fz - 1); continue; }
      const sy = f.sy !== undefined ? f.sy : (top ? -99 : 99);
      const artK = f.art === 'a' ? 7.6 : f.art === 's' || f.art === 't' ? 4.2 : 5.9, multi = f.pos.length > 1;   // por fuera de articulaciones y ligaduras del mismo lado
      f.fgExt = top ? Math.max(Math.max(...f.pos) + 2.5, f.up ? sy + 2 : -99, 9.5, f.art && f.up === false ? Math.max(...f.pos) + artK : -99, f.tie && (multi || f.up === false) ? Math.max(...f.pos) + 4.4 : -99)
        : Math.min(Math.min(...f.pos) - 3.5, f.up === false ? sy - 2 : 99, -2.5, f.art && f.up !== false ? Math.min(...f.pos) - artK - 1 : 99, f.tie && (multi || f.up !== false) ? Math.min(...f.pos) - 5.2 : 99);
      const fz = o.big ? 1.35 : 1; if (top) S.hi = Math.max(S.hi, f.fgExt + nd * 2.9 * fz + 1); else S.lo = Math.min(S.lo, f.fgExt - nd * 2.9 * fz - 1);
    }
  }
  const ottTop = f => Math.max(Math.max(...f.pos) + 3, f.up && f.sy != null ? f.sy + 1 : -99, f.fg && f.fgTop ? f.fgExt + 1 + String(f.fg).length * 2.3 : -99);   // 8va de la derecha: por encima de notas, plicas y digitación
  for (const S of staffs) if (S.hand === 'rh') for (const bar of S.bars) for (const f of bar) if (f.k === 'n' && f.ott > 0) S.hi = Math.max(S.hi, ottTop(f) + 4);
  // dic 2026 (Hanon): compás de una mano repartido entre los dos pentagramas → una sola barra en medio, como en Schirmer
  const XG = [];
  if (P.xstaff) for (const h of ['rh', 'lh']) { const ss = staffs.filter(S => S.hand === h);
    for (let bi = b0; bi < b1; bi++) for (let gi = 0; gi < (P.beamn ? n / P.beamn : 1); gi++) { const fs = ss.flatMap(S => (S.bars[bi] || []).filter(f => f.k === 'n' && (!P.beamn || Math.floor((f.s % n) / P.beamn) === gi)).map(f => [S, f]));
      if (new Set(fs.map(z => z[0])).size < 2) continue; let stm = P.stems && P.stems[h] && P.stems[h][bi]; if (stm && stm.length > 1) stm = stm[gi * (P.beamn || n)]; const xg = {fs, h}; xg.top = stm ? stm === 'u' : h === 'rh'; xg.inv = xg.top !== (h === 'rh');
      if (typeof process !== 'undefined' && process.env.HN_DBGX) require('fs').appendFileSync('/tmp/xg.log', [P.hanon, bi, gi, h, xg.top, fs.filter(z => z[0].phys === 'T').length, fs.filter(z => z[0].phys === 'B').length, fs.map(z => z[1].pos[0]).join(',')].join(' ') + '\n'); for (const [S, f] of fs) { f.xg = xg; f.up = xg.top; } XG.push(xg);   // como en Schirmer: derecha con la barra por encima, izquierda por debajo
      const R_ = h === 'rh' ? staffs[0] : staffs[1], own = fs.filter(z => z[0].phys === (h === 'rh' ? 'T' : 'B')).flatMap(z => z[1].pos);
      if (own.length && !xg.inv) { if (h === 'rh') R_.hi = Math.max(R_.hi, Math.max(...own) + 8 + 6 * (P.padk || 1)); else R_.lo = Math.min(R_.lo, Math.min(...own) - 8 - 6 * (P.padk || 1)); } } }
  const xgL = xg => { if (xg.ln) return xg.ln;
    const pts = xg.fs.map(([S, f]) => [slotX[f.s], (xg.top ? Y(S, Math.max(...f.pos)) : Y(S, Math.min(...f.pos)))]).filter(z => z[0] != null);
    const sgn = xg.top ? 1 : -1, off = xg.inv ? sp * 1.7 : sp * 3.2; let m = 0;
    if (P.slope && pts.length > 2) { const mx = pts.reduce((a, z) => a + z[0], 0) / pts.length, my = pts.reduce((a, z) => a + z[1], 0) / pts.length;
      let sxy = 0, sxx = 0; for (const z of pts) { sxy += (z[0] - mx) * (z[1] - my); sxx += (z[0] - mx) ** 2; } m = sxx ? sxy / sxx : 0;
      const span = Math.max(...pts.map(z => z[0])) - Math.min(...pts.map(z => z[0])); m *= P.slope; const lim = sp * 4 / (span || 1); m = Math.max(-lim, Math.min(lim, m)); }
    const mx0 = pts.reduce((a, z) => a + z[0], 0) / (pts.length || 1);
    let c = sgn > 0 ? Math.max(...pts.map(z => z[1] - m * (z[0] - mx0))) : Math.min(...pts.map(z => z[1] - m * (z[0] - mx0)));
    let cc = c + sgn * off;
    if (P.xstaff && !P.noxpush) {   // la barra no pisa cabezas de otras notas: se aleja (Hanon, dic 2026)
      const xs_ = pts.map(z => z[0]), x0_ = Math.min(...xs_) - hw * 0.5, x1_ = Math.max(...xs_) + hw, mine = new Set(xg.fs.map(z => z[1]));
      const HD = []; for (const S of staffs) for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && !mine.has(f) && slotX[f.s] != null && slotX[f.s] >= x0_ && slotX[f.s] <= x1_) for (const p of f.pos) HD.push([slotX[f.s], Y(S, p)]);
      for (let it = 0; it < 3; it++) { let ch = false; for (const [hx, hy] of HD) { const by = cc + m * (hx - mx0);
          if (sgn > 0 && hy <= by + 0.7 * sp && hy >= by - 1.7 * sp) { cc = Math.max(cc, hy + 1.6 * sp - m * (hx - mx0)); ch = true; }
          else if (sgn < 0 && hy >= by - 0.7 * sp && hy <= by + 1.7 * sp) { cc = Math.min(cc, hy - 1.6 * sp - m * (hx - mx0)); ch = true; } } if (!ch) break; }
      cc = sgn > 0 ? Math.min(cc, c + sgn * off + 7 * sp) : Math.max(cc, c + sgn * off - 7 * sp); }
    xg.ln = {m, c: cc, mx0}; return xg.ln; };
  const xgYat = (xg, xs) => { const l = xgL(xg); return l.c + l.m * (xs - l.mx0); };
  const xgY = xg => { if (xg.y == null) { const ys = xg.fs.map(([S, f]) => xg.top ? Y(S, Math.max(...f.pos)) : Y(S, Math.min(...f.pos)));
      xg.y = xg.top ? Math.max(...ys) + sp * 3.2 : Math.min(...ys) - sp * 3.2; } return xg.y; };
  // espaciado horizontal: columnas comunes a los dos pentagramas y al cifrado
  { const N = nbs * n, Le = new Array(N).fill(0), Re = new Array(N).fill(0), occ = new Array(N).fill(false);
    for (const S of staffs) for (const bar of S.bars.slice(b0, b1)) for (const f of bar) { const e = figExt(f, sp, hw, n); if (!e) continue; const c = f.s - b0 * n;
      occ[c] = true; Le[c] = Math.max(Le[c], e[0]); Re[c] = Math.max(Re[c], e[1]); }
    const room = (bk, w) => { const c0 = (bk - b0) * n; if (bk <= b0 || bk >= b1) return; for (let c = c0 - 1; c >= 0; c--) if (occ[c]) { Re[c] += w; break; } };   // Hanon: sitio para la repetición y la doble barra
    for (const m of P.marks || []) if (m[3] === 'left' || m[3] === 'dynL') { const c = m[0] - b0 * n; if (c >= 0 && c < N) Le[c] += m[3] === 'dynL' ? sp * 3.4 : sp * 1.0 * m[2].length + sp * 0.5; }
    if (P.repend != null) room(P.repend, sp * 2.4); for (const k of P.repends || []) room(k, sp * 2.4); for (const k of P.dbl || []) room(k, sp * 0.9);
    if (P.fgleft) for (const S of staffs) for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.fg && f.ps.length > 1 && String(f.fg).length === f.ps.length) { const c = f.s - b0 * n; Le[c] = Math.max(Le[c], sp * 2.4 + ((f.accs || []).some(a_ => a_ !== null && a_ !== undefined) ? sp * 1.15 : 0)); }
    for (const hd of P.held || []) { const c = hd.b * n - b0 * n; if (c >= 0 && c < N) Le[c] += sp * 5.2; }   // Hanon 37: acorde mantenido sin tocar
    for (const k of P.finb || []) room(k, sp * 1.2);
    for (const cm of P.clefmarks || []) { const c = cm[0] - b0 * n; if (c > 0 && c < N) if (cm[3] === 'pre' && cm[0] % n === 0) room(cm[0] / n, sp * 3.0); else Le[c] = Math.max(Le[c], sp * (P.clefroom !== undefined ? P.clefroom : (P.hanon ? +((typeof process !== 'undefined' && process.env && process.env.HN_CLRM) || 3.4) : 0))); }   // sitio para la clave pequeña de cambio (clefroom, en espacios)
    for (const cm of P.clefmarks || []) if (cm[3] === 'pre' && cm[0] % n === 0 && cm[0] / n === b1) { for (let c = N - 1; c >= 0; c--) if (occ[c]) { Re[c] += sp * 3.0; break; } }   // clave pequeña al final del sistema (aviso de cambio en el siguiente)
    for (const [bk, kn] of Object.entries(P.keychg || {})) { const c0 = (+bk - b0) * n; if (+bk > b0 && +bk < b1) for (let c = c0; c < N; c++) if (occ[c]) { Le[c] += Math.abs(keyInfo(kn).fifths) * sp * 1.05 + sp * 1.0; break; } }   // sitio para la nueva armadura
    for (const k of (P.reps || []).concat(P.repe || [])) if (k === b1) { for (let c = N - 1; c >= 0; c--) if (occ[c]) { Re[c] += sp * 2.4; break; } }   // repe: solo :|| al final del sistema (Hanon 48)
    for (const k of P.reps || []) { room(k, sp * 2.4); const c0 = (k - b0) * n; if (k > b0 && k < b1) for (let c = c0; c < N; c++) if (occ[c]) { Le[c] += sp * 2.6; break; } }   // Hanon 32: :||: tras el compás 1
    const chs = P.hidech ? [] : X.cs.filter(c => inSys(Math.max(0, c.s))).map(c => [Math.max(0, c.s) - b0 * n, chordW(c.sym, o.big ? sp * 3.1 : sp * 2.3) - sp * 0.2]);
    const Sp = spaceCols({N, n, sp, U: usable, pad, barGap, L: Le, R: Re, occ, chords: chs, sq: (P.squeeze || []).map(s => s - b0 * n).concat((() => { if (!P.hanon || P.nosqlast || b1 !== nb) return []; const c0 = (nb - 1 - b0) * n; if (c0 < 0 || !occ[c0]) return []; for (let c = c0 + 1; c < N; c++) if (occ[c]) return []; return Array.from({length: n - 1}, (_, k) => c0 + 1 + k); })())});   // Hanon: el último compás (una redonda sola) se acorta y su sitio pasa a los compases anteriores (Álex, p.132)
    for (let i = 0; i < nb * n; i++) { const b = Math.floor(i / n) - b0; slotX.push(x + pad + (i - b0 * n) * slotw + b * barGap); }
    let xx = x + Sp.lead; for (let c = 0; c < N; c++) { slotX[b0 * n + c] = xx; xx += Sp.g[c] + ((c + 1) % n === 0 ? barGap : 0); }
    for (let b = b0 + 1; b < b1; b++) barX[b] = slotX[b * n] - Sp.Lbar((b - b0) * n); o._crowd = Sp.crowd; }
  // geometría vertical (y hacia arriba, origen abajo)
  const T = staffs[0], B = staffs[1];
  if (P.xstaff) for (const S of staffs.slice(2)) { const R = S.phys === 'T' ? T : B; R.lo = Math.min(R.lo, S.lo); R.hi = Math.max(R.hi, S.hi); }
  const LBL = P.lbl || null, chordH = (P.hidech ? sp * 1.2 : sp * (o.big ? 4.2 : 3.2)) + (LBL && Object.keys(LBL).some(b => +b >= b0 && +b < b1) ? sp * 2.8 : 0);   // rótulos por compás (p. ej. «Harmonic minor»)
  const PADK = P.padk || 1, botPad = sp * 1.2 + PADK * Math.max(0, -B.lo) * sp / 2 + ((P.marks || []).some(m => inSys(m[0]) && m[1] === 'lh' && (!m[3] || m[3] === 'rbot')) ? sp * 2.6 : 0);
  const yB = botPad;                                                  // y de la línea inferior del pentagrama de fa
  const gap = P.xstaff ? sp * ((P.xgap || 8) + (P.gadd || 0)) : (Math.max(sp * 6.4, (Math.max(0, B.hi - 8) + Math.max(0, -T.lo)) * sp / 2 + sp * (X.dyn.marks.length ? 3.9 : 2.5) + sp * (P.dgap || 0)) + sp * ((P.gaddb ? (P.gaddb.includes(b0) ? P.gadd : 0) : P.gadd) || 0));   // con dinámicas: sitio para ellas entre los pentagramas
  const yT = yB + 8 * sp / 2 + gap;
  const MK = (P.marks || []).filter(m => inSys(m[0]));   // dic 2026 (Hanon): indicaciones de texto del original («ascending», «(1)»…): [semicorchea, mano, texto]
  const topM = m => !m[3] || m[3] === 'start' || m[3] === 'right' || m[3] === 'mm' || m[3] === 'startup' || m[3] === 'ovrhh'; const PARA = MK.find(m => m[3] === 'para'), paraL = PARA ? Math.ceil(PARA[2].length * sp * 1.6 * 0.47 / (W - sp * 6)) : 0;   // Hanon 50: párrafo explicativo sobre el sistema
  const mkT = (MK.some(m => m[1] === 'rh' && topM(m)) ? sp * 2.6 : 0) + paraL * sp * 2.0;
  const topPad = (mkT ? 1 : PADK) * Math.max(0, T.hi - 8) * sp / 2 + chordH + mkT;
  const H = yT + 4 * sp + topPad;
  T.y0 = yT; B.y0 = yB;
  if (P.xstaff) for (const S of staffs.slice(2)) S.y0 = S.phys === 'T' ? yT : yB;
  const Y = (S, pos) => S.y0 + pos * sp / 2;
  // pentagramas, llave, barras
  for (const S of staffs) for (let p = 0; p <= 8; p += 2) L(x0, Y(S, p), W, Y(S, p), 0.55);
  L(x0, Y(B, 0), x0, Y(T, 8), 1.0);
  items.push(['brace', x0 - sp * 0.35, Y(B, 0), Y(T, 8) - Y(B, 0)]);
  if (T.clef === 'bass' || (P.clefT0 || {})[b0] === 'bass') G(xClef, Y(T, 6), 0xE062); else G(xClef, Y(T, 2), 0xE050); if ((P.clefB0 || {})[b0] === 'treble') G(xClef, Y(B, 2), 0xE050); else G(xClef, Y(B, 6), 0xE062);
  const kpos = ks > 0 ? SHARPS : FLATS;
  for (const S of staffs) for (let i = 0; i < Math.abs(ks); i++) G(xKey + i * sp * 1.05, Y(S, kpos[i] - (((S.phys === 'B' && (P.clefB0 || {})[b0] === 'treble') ? 'treble' : (S.phys === 'T' && (P.clefT0 || {})[b0] === 'bass') ? 'bass' : S.clef) === 'bass' ? 2 : 0)), ks > 0 ? 0xE262 : 0xE260);
  const digits = (v, xx, y) => { const t = String(v); const w = sp * 1.9; t.split('').forEach((d, i) => G(xx + (t.length > 1 ? 0 : sp * 0.4) + i * w - (t.length > 1 ? 0 : sp * 0.4), y, 0xE080 + +d)); };
  if (showT) for (const S of (P.xstaff ? [T, B] : staffs)) { const xx = xTime + (two ? 0 : 0); if (P.ctime) G(xx, Y(S, 4), 0xE08A); else { digits(M.sig[0], xx, Y(S, 6)); digits(M.sig[1], xx + (two ? sp * 0.95 : 0), Y(S, 2)); } }   // Hanon: compasillo (C)
  // repetición inicial y final (sistema completo)
  const rep = (xx, start) => { const yb = Y(B, 0), yt = Y(T, 8);
    if (start) { L(xx, yb, xx, yt, 1.8); L(xx + sp * 0.55, yb, xx + sp * 0.55, yt, 0.6); for (const S of staffs) { DOT(xx + sp * 1.05, Y(S, 3), sp * 0.2); DOT(xx + sp * 1.05, Y(S, 5), sp * 0.2); } }
    else { L(xx - 0.9, yb, xx - 0.9, yt, 1.8); L(xx - sp * 0.65, yb, xx - sp * 0.65, yt, 0.6); for (const S of staffs) { DOT(xx - sp * 1.15, Y(S, 3), sp * 0.2); DOT(xx - sp * 1.15, Y(S, 5), sp * 0.2); } } };
  if (first && (!P.norep || P.repstart)) rep(xRep, true);   // repstart: ||: al empezar un tramo que continúa otro ejercicio (Hanon 54B, 59C…)
  if (!first && (P.reps || []).includes(b0)) rep(xRep, true);
  if (!last && ((P.reps || []).includes(b1) || (P.repe || []).includes(b1))) rep(W, false);
  if (last && (!P.norep || P.repfinal)) rep(W, false); else if (last) { if (P.xstaff) { L(W - sp * 0.7, Y(B, 0), W - sp * 0.7, Y(T, 8), 0.6); L(W - 0.9, Y(B, 0), W - 0.9, Y(T, 8), 1.8); } else for (const S of staffs) { L(W - sp * 0.7, Y(S, 0), W - sp * 0.7, Y(S, 8), 0.6); L(W - 0.9, Y(S, 0), W - 0.9, Y(S, 8), 1.8); } } else if (P.xstaff) L(W - 0.4, Y(B, 0), W - 0.4, Y(T, 8), 0.8); else for (const S of staffs) L(W - 0.4, Y(S, 0), W - 0.4, Y(S, 8), 0.8);
  const SS_ = P.xstaff ? [{y0: B.y0, x: 1}] : staffs;   // Hanon: barras de compás que atraviesan los dos pentagramas, como en Schirmer
  const bl_ = (x_, w_) => P.xstaff ? L(x_, Y(B, 0), x_, Y(T, 8), w_) : staffs.forEach(S => L(x_, Y(S, 0), x_, Y(S, 8), w_));
  for (const bx of Object.values(barX)) bl_(bx, 0.8);
  if (P.repend != null && barX[P.repend] != null) rep(barX[P.repend], false);
  for (const k of P.repends || []) if (barX[k] != null) rep(barX[k], false);
  for (const k of P.reps || []) if (barX[k] != null) { rep(barX[k], false); rep(barX[k] + sp * 0.35, true); }
  for (const k of P.finb || []) { const xk = barX[k] != null ? barX[k] : (k === b1 ? W : null); if (xk != null) { L(xk - sp * 0.7, Y(B, 0), xk - sp * 0.7, Y(T, 8), 0.6); L(xk - 0.9, Y(B, 0), xk - 0.9, Y(T, 8), 1.8); } }   // Hanon 38: doble barra final a mitad del ejercicio
  for (const k of P.dbl || []) { const xk = barX[k] != null ? barX[k] : (k === b1 ? W : null); if (xk != null) L(xk - sp * 0.45, Y(B, 0), xk - sp * 0.45, Y(T, 8), 0.8); }
  for (const [bk, kn] of Object.entries(P.keychg || {})) { const k = +bk; if (k <= b0 || k >= b1 || barX[k] == null) continue; const fq = keyInfo(kn).fifths, kp = fq > 0 ? SHARPS : FLATS;
    for (const S of staffs) { let cl = S.clef; if (S.phys === 'B' && (P.clefB0 || {})[b0] === 'treble') cl = 'treble'; if (S.phys === 'T' && (P.clefT0 || {})[b0] === 'bass') cl = 'bass';
      for (const cm of (P.clefmarks || []).filter(m => m[1] === S.phys && m[0] >= b0 * n && m[0] <= k * n).sort((u, v) => u[0] - v[0])) cl = cm[2];
      for (let i = 0; i < Math.abs(fq); i++) G(barX[k] + sp * 0.8 + i * sp * 1.05, Y(S, kp[i] - (cl === 'bass' ? 2 : 0)), fq > 0 ? 0xE262 : 0xE260); } }   // doble barra al dar la vuelta   // dic 2026 (Hanon): repetición antes del compás final
  // notas
  for (const S of staffs) {
    // gledger (Hanon, dic 2026): una línea por nota, algo más anchas que la cabeza y sin llegar a tocarse con las vecinas
    const ledgers = (xh, pos, w) => { const hn_ = P.hanon && !P.gledger, mg = P.hanon ? sp * (P.gledger ? (P.ledm || 0.24) : 0.1) : sp * 0.4, lw = P.gledger ? 0.8 : hn_ ? 0.95 : 0.6;
      for (let p = -2; p >= pos; p -= 2) L(xh - mg, Y(S, p), xh + w + mg, Y(S, p), lw);
      for (let p = 10; p <= pos; p += 2) L(xh - mg, Y(S, p), xh + w + mg, Y(S, p), lw); };
    for (const bar of S.bars.slice(b0, b1)) for (const f of bar) {
      const [kind, dots] = DURf(f.d);
      const bStart = Math.floor(f.s / n) * n;
      let xc = slotX[f.s];
      if (f.k === 'r') {
        if (f.d === n) { const bb = Math.floor(f.s / n), xa = barStart(bb), xb = barEnd(bb);
          G((xa + xb) / 2 - sp * 0.6, Y(S, 6), REST.w); continue; }
        let ry_ = f.ry || 0;
        if (P.xstaff && S.phys === 'T' && f.ry === undefined && kind !== 'w') { const ov_ = staffs.filter(S2 => S2 !== S && S2.phys === S.phys).flatMap(S2 => (S2.bars[Math.floor(f.s / n)] || []).filter(q => q.k === 'n' && q.s === f.s && q.pos).flatMap(q => q.pos));   // silencio de otra voz bajo la misma nota: baja de la cabeza grave, como en Schirmer
          if (ov_.length && 4 >= Math.min(...ov_) - 3.5 && 4 <= Math.max(...ov_) + 3.5) ry_ = Math.min(...ov_) - 4 - 4; }
        if (P.restup && S.phys === 'B' && f.ry === undefined && kind !== 'w') { const ov_ = staffs.filter(S2 => S2 !== S && S2.phys === S.phys).flatMap(S2 => (S2.bars[Math.floor(f.s / n)] || []).filter(q => q.k === 'n' && q.s === f.s && q.pos).flatMap(q => q.pos));   // Schirmer (ej. 58): el silencio de la MI va ENCIMA del acorde, no sobre las cabezas
          if (ov_.length && 4 >= Math.min(...ov_) - 3.5 && 4 <= Math.max(...ov_) + 3.5) ry_ = Math.max(...ov_) - 4 + 4 + (P.restup > 1 ? P.restup : 0); }
        G(xc, Y(S, (kind === 'w' ? 6 : 4) + ry_), REST[kind]);
        if (dots) DOT(xc + sp * 1.6, Y(S, 5 + ry_), sp * 0.2);
        continue;
      }
      const hwK = kind === 'w' ? sp * 1.69 : hw;
      // segundas: cabezas desplazadas
      const ord = f.pos.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
      const shift = new Array(f.pos.length).fill(0);
      if (f.up !== false) { let last = null; for (const [p, i] of ord) { if (last !== null && p - last[0] === 1 && !shift[last[1]]) shift[i] = 1; last = [p, i]; } }
      else { let last = null; for (const [p, i] of ord.slice().reverse()) { if (last !== null && last[0] - p === 1 && !shift[last[1]]) shift[i] = -1; last = [p, i]; } }
      const anyLeft = shift.some(v => v < 0);
      // alteraciones
      const accN = ord.filter(([p, i]) => f.accs[i] !== null).reverse(); const cols = [];
      for (const [p, i] of accN) { let c = cols.findIndex(last => last - p >= 6); if (c < 0) { cols.push(p); c = cols.length - 1; } else cols[c] = p;
        G(xc - sp * 1.15 * (c + 1) - (anyLeft ? hw : 0), Y(S, p), ACC[f.accs[i]], 4 * sp); }
      for (const [p, i] of ord) {
        const xh = xc + shift[i] * hwK;
        ledgers(xh, p, hwK);
        const hol_ = (P.hollow || {})[S.hand + ':' + f.s];   // Hanon 50: cabeza blanca (nota mantenida) dentro de un grupo de semicorcheas: 'lo' | 'hi' | 'both'
        const isHol = hol_ && (hol_ === 'both' || (hol_ === 'lo' && p === Math.min(...f.pos)) || (hol_ === 'hi' && p === Math.max(...f.pos)));
        G(xh, Y(S, p), isHol ? HEAD.h : HEAD[kind], P.hs ? 4 * sp * P.hs : undefined);
        if (dots && !(P.nodot || []).includes(f.s)) DOT(xc + hwK + sp * (shift.some(v => v > 0) ? 1.7 : 0.6), Y(S, p % 2 ? p : p + 1), sp * 0.2);
      }
      if (kind === 'w') f.sx = xc;
      if (kind !== 'w') {
        const sx = f.up ? xc + hw - 0.35 : xc + 0.35;
        const yEnd = f.xg ? xgYat(f.xg, slotX[f.s]) : Y(S, f.sy);
        const yStart = f.up ? Y(S, Math.min(...f.pos)) + sp * 0.15 : Y(S, Math.max(...f.pos)) - sp * 0.15;
        L(sx, yStart, sx, yEnd, 0.75);
        f.sx = sx;
        if (!f.grp && !f.xg && (kind === 'e' || kind === 's')) G(sx - 0.3, yEnd, kind === 'e' ? (f.up ? 0xE240 : 0xE241) : (f.up ? 0xE242 : 0xE243));
      }
      // digitación: números encima (mano derecha) o debajo (mano izquierda), apilados de agudo a grave
      const fgL_ = P.fgleft && f.fg && f.pos.length > 1 && String(f.fg).length === f.pos.length;   // Hanon 39: digitación de los acordes a la izquierda, junto a cada nota
      if (fgL_) { const ps_ = f.pos.slice().sort((a, b) => a - b), GP_ = 2.6; let q_ = ps_.slice();   // las cifras no se tocan entre sí (separación mínima) y se apartan de las alteraciones
        for (let it = 0; it < 4; it++) { for (let k = 1; k < q_.length; k++) if (q_[k] - q_[k - 1] < GP_) q_[k] = q_[k - 1] + GP_; const sh_ = (ps_.reduce((a, b) => a + b, 0) - q_.reduce((a, b) => a + b, 0)) / q_.length; q_ = q_.map(v => v + sh_); }
        const accx_ = (f.accs || []).some(a => a !== null && a !== undefined) ? sp * 1.15 : 0;
        String(f.fg).split('').forEach((d, k) => items.push(['t', xc - sp * 1.25 - accx_, Y(S, q_[k]) - sp * 0.55, d, sp * 1.5, 1])); }
      else if (f.fg) {      // '135' = de grave a agudo: arriba se apila con el agudo encima; abajo, con el agudo junto al pentagrama
        const top = f.fgTop != null ? f.fgTop : S.hand === 'rh', ds = String(f.fg).split('');
        const order = top ? ds : ds.slice().reverse();
        const fz = o.big ? 1.35 : 1; if (f.xg && !f.xg.inv && !f.fgN && !(P.fgs && f.fgTop != null && f.fgTop !== (f.xg.h === 'rh'))) { const t2 = f.xg.h === 'rh'; order.forEach((d, k) => items.push(['t', xc + hw * 0.5, xgYat(f.xg, slotX[f.s]) + (t2 ? sp * 1.3 + k * sp * 1.45 * fz : -sp * 2.2 - k * sp * 1.45 * fz), d, sp * 1.55 * fz, 1])); } else order.forEach((d, k) => items.push(['t', xc + hw * 0.5 + sp * (((P.fgdx || {})[S.hand] || {})[f.s] || 0), Y(S, f.fgExt) + (top ? 1 : -1) * k * sp * 1.45 * fz - (top ? 0 : sp * 0.9 * fz), d, sp * 1.55 * fz, 1]));
      }
      // articulaciones (por fuera, al lado contrario de la plica)
      if (f.art) {
        const fix0 = !!(P.artstem && S.hand === 'rh' && f.s % n === 0 && f.sy === 17), out_ = P.artstem ? (S.hand === 'lh' ? -1 : 1) : (f.up === false ? 1 : -1), pe = (P.artstem && S.hand === 'rh' && f.s % n === 0 && f.sy === 17) ? 8 : (P.artstem && f.sy !== undefined) ? f.sy : (P.artstem && f.grp && f.grp._y !== undefined) ? f.grp._y : (out_ > 0 ? Math.max(...f.pos) : Math.min(...f.pos));
        let ya = Y(fix0 ? T : S, pe) + out_ * sp * (P.artstem ? (P.artstem === true ? 2.6 : P.artstem) + ((P.artstemhi || []).includes(Math.floor(f.s / n)) ? (P.artstemhiv !== undefined ? P.artstemhiv : 2.4) : 0) : 1.3); if (!P.artstem && out_ > 0 && pe < 8 && pe % 2 === 0) ya = Y(S, pe) + sp * 1.4;
        if (f.tie || f.tieIn) ya += out_ * sp * 0.9;                     // la ligadura sale por el mismo lado: la articulación va por fuera
        const xa = xc + hw * 0.5;
        if (f.art === 'a') { DOT(xa, ya, sp * 0.22); ya += out_ > 0 ? sp * 0.45 : -sp * 0.85; }      // picado junto a la cabeza, acento por fuera
        if ('>a'.includes(f.art)) { const yy = ya + (out_ < 0 ? -sp * 0.6 : 0); (P._acc = P._acc || []);
          if (!P._acc.some(q => Math.abs(q[0] - xa) < sp * 0.4 && Math.abs(q[1] - yy) < sp * 1.8 && q[2] === S.sys)) { P._acc.push([xa, yy, S.sys]); G(xa - sp * 0.68, yy, 0xE4A0, sp * 4); } }      // acento duplicado entre las dos manos (nota cruzada): se dibuja una sola vez
        if (f.art === 's') DOT(xa, ya, sp * 0.22);
        if (f.art === 't') L(xa - sp * 0.55, ya, xa + sp * 0.55, ya, 0.9);
        if (f.art === '^') G(xa - sp * 0.6, ya, out_ > 0 ? 0xE4AC : 0xE4AD, sp * 4);
      }
      if (f.gr && f.gr.length) {
        const gs = sp * 2.7, gx = xc - sp * 1.9 - (f.accs.some(a => a !== null) ? sp * 1.2 : 0);
        for (const g of f.gr) { const gp = posOf(g, S.clef); ledgers(gx, gp, hw * 0.7);
          G(gx, Y(S, gp), 0xE0A4, gs); const ga = g.a !== (keyAcc[g.l] || 0) ? g.a : null; if (ga !== null) G(gx - sp * 0.95, Y(S, gp), ACC[ga], sp * 2.9);
          const sx2 = gx + hw * 0.66; L(sx2, Y(S, gp) + sp * 0.1, sx2, Y(S, gp) + sp * 2.6, 0.55);
          G(sx2 - 0.2, Y(S, gp) + sp * 2.6, 0xE240, gs); L(sx2 - sp * 0.55, Y(S, gp) + sp * 1.2, sx2 + sp * 0.75, Y(S, gp) + sp * 2.3, 0.55); }
      }
      if (f.tieIn) ord.forEach(([p, i], k) => { const below = ord.length === 1 ? f.up !== false : k < ord.length / 2;
        const yy = Y(S, p) + (below ? -sp * 0.75 : sp * 0.75); items.push(['c', xc - sp * 2.6, yy, xc + hw * 0.3, yy, (below ? -1 : 1) * sp * 0.55, sp * 0.2]); });
      // ligaduras de prolongación: de cabeza a cabeza, curva por fuera del acorde
      if (f.tie) {
        const nx = inSys(f.s + f.d) ? slotX[f.s + f.d] : W + sp * 0.4;
        ord.forEach(([p, i], k) => {
          const below = ord.length === 1 ? f.up !== false : k < ord.length / 2;
          const yy = Y(S, p) + (below ? -sp * 0.75 : sp * 0.75);
          const flg = !f.grp && (kind === 'e' || kind === 's');
          const xa = !below && f.up && kind !== 'w' ? xc + hw + (flg ? sp * 1.1 : sp * 0.25) : below && f.up === false && flg ? xc + sp * 1.6 : xc + hwK * 0.62, xb = nx + hw * 0.38;   // por encima con plica arriba: tras la plica (y el corchete)
          items.push(['c', xa, yy, xb, yy, (below ? -1 : 1) * Math.min(sp * 0.9, sp * 0.35 + (xb - xa) * 0.06), sp * 0.2]);
        });
      }
    }
    // barras de corchea/semicorchea
    for (const bar of S.bars.slice(b0, b1)) {
      const seen = new Set();
      for (const f of bar) {
        if (!f.grp || seen.has(f.grp) || f.xg) continue; seen.add(f.grp);
        const g = f.grp, up = g[0].up, th = sp * 0.5, dir = up ? -1 : 1, yb0 = Y(S, g[0].sy);
        const xs = g.map(q => q.sx), slp = g.length > 1 && xs[xs.length - 1] > xs[0] ? (Y(S, g[g.length - 1].sy) - yb0) / (xs[xs.length - 1] - xs[0]) : 0;
        const beam = (xa, xb, lvl) => { const o_ = dir * lvl * sp * 0.75, ya = yb0 + slp * (xa - xs[0]) + o_, yb = yb0 + slp * (xb - xs[0]) + o_; PO([[xa, ya], [xb, yb], [xb, yb + (up ? -th : th)], [xa, ya + (up ? -th : th)]]); };
        beam(xs[0] - 0.375, xs[xs.length - 1] + 0.375, 0);
        g.forEach((q, i) => {
          if (!SXf(q.d)) return;
          const nxt = g[i + 1], prv = g[i - 1];
          if (nxt && SXf(nxt.d) && nxt.s === q.s + q.d && !(P.xstaff && Math.floor(q.s / M.beat) !== Math.floor(nxt.s / M.beat)) && !(P.brk16 && q.d === 2 && nxt.d === 2 && Math.floor(q.s / P.brk16) !== Math.floor(nxt.s / P.brk16))) beam(q.sx - 0.375, nxt.sx + 0.375, 1);   // brk16 (Hanon 60): la 2.ª barra de las semicorcheas se parte de 2 en 2, como Schirmer
          else if (!(prv && SXf(prv.d) && prv.s + prv.d === q.s)) { const Lh = sp * 1.1; if (prv) beam(q.sx - Lh, q.sx + 0.375, 1); else beam(q.sx - 0.375, q.sx + Lh, 1); }
        });
        g.forEach((q, i) => {
          if (!TXf(q.d)) return;
          const nxt = g[i + 1], prv = g[i - 1];
          if (nxt && TXf(nxt.d) && nxt.s === q.s + q.d) beam(q.sx - 0.375, nxt.sx + 0.375, 2);
          else if (!(prv && TXf(prv.d) && prv.s + prv.d === q.s)) { const Lh = sp * 1.1; if (prv) beam(q.sx - Lh, q.sx + 0.375, 2); else beam(q.sx - 0.375, q.sx + Lh, 2); }
        });
      }
    }
  }
  for (const xg of XG) { const xs = xg.fs.map(z => z[1].sx).filter(v => v != null); if (!xs.length) continue;
    const yb = xgY(xg), th = sp * 0.5, xa = Math.min(...xs) - 0.375, xb = Math.max(...xs) + 0.375;
    const dxs = xg.top ? hw - 0.35 : 0.35, yy_ = (x, k) => xgYat(xg, x - dxs) + (xg.top ? -1 : 1) * k * sp * 0.75;
    const bx_ = (x1, x2, k) => { const a = yy_(x1, k), b = yy_(x2, k); PO([[x1, a - th / 2], [x2, b - th / 2], [x2, b + th / 2], [x1, a + th / 2]]); };
    bx_(xa, xb, 0); const fz_ = xg.fs.map(z => z[1]).filter(f => f.sx != null).sort((a, b) => a.s - b.s);
    for (const half of [...new Set(fz_.map(f => Math.floor((f.s % n) / M.beat)))]) { const hs = fz_.filter(f => Math.floor((f.s % n) / M.beat) === half); if (hs.length > 1) bx_(hs[0].sx - 0.375, hs[hs.length - 1].sx + 0.375, 1); } }
  const noteAt = (s0, h) => { for (const S of staffs) if (S.hand === h) for (const bar of S.bars) for (const f of bar) if (f.k === 'n' && f.s === s0) return [S, f]; return null; };
  const yTop = Y(T, Math.max(10, T.hi)) + sp * 0.6;
  const mk0_ = items.length;
  for (const [ms, mh, mt, mode] of MK) { const xm = slotX[ms] - sp * 0.6, na = noteAt(ms, mh);
    if (mode === 'left' && na) items.push(['ti', slotX[ms] - sp * 1.0 * mt.length - sp * 0.4, Y(na[0], na[1].pos[0]) - sp * 0.7, mt, sp * 2.0]);
    else if (mode === 'dynL' && na) { let xx = slotX[ms] - sp * 3.3; const yy = Y(na[0], na[1].pos[0]) - sp * 0.4; for (const ch of mt) { G(xx, yy, {p: 0xE520, m: 0xE521, f: 0xE522}[ch], sp * 3.6); xx += sp * (ch === 'm' ? 1.75 : 1.2); } }
    else if (mode === 'dynU' && na) { let xx = slotX[ms] - sp * 3.0; const yy = Y(na[0], 0) + sp * 3.3; for (const ch of mt) { G(xx, yy, {p: 0xE520, m: 0xE521, f: 0xE522}[ch], sp * 3.6); xx += sp * (ch === 'm' ? 1.75 : 1.2); } }   // dic 2026 (Hanon 1): «mf» en el hueco entre pentagramas, a la izquierda del dedo 1
    else if (mode === 'under2' && na) items.push(['ti', slotX[ms] - sp * 8.8, Y(na[0], 8) - sp * 7.0, mt, sp * 1.8, 'rot']);   // «ascending» en diagonal bajo el pentagrama de fa, sin pisar notas
    else if (mode === 'under' && na) { const ps_ = noteAt(ms + 1, mh) ? [na, noteAt(ms + 1, mh), noteAt(ms + 2, mh)].filter(Boolean).map(z => Y(z[0], Math.min(...z[1].pos))) : [Y(na[0], na[1].pos[0])]; items.push(['ti', slotX[ms] - sp * 0.3, Y(na[0], na[1].pos[0]) - sp * 1.45, mt, sp * 1.8, 'rot']); }   // en diagonal bajo las notas, como en Schirmer
    else if (mode === 'over' && na) items.push(['tc', slotX[ms] + sp * 0.6, Y(na[0], Math.max(...na[1].pos)) + sp * (na[1].fg ? 4.6 : 2.6) + (na[1].up ? sp * 3.5 : 0), mt, sp * 1.8]);
    else if (mode === 'start') items.push(['ti', x0 + sp * 3.2, yTop, mt, sp * 1.8, 'r']);
    else if (mode === 'mid') items.push(['ti', slotX[ms] - mt.length * sp * 0.42, Y(T, 0) - sp * 1.9, mt, sp * 1.7, 'r']);   // Hanon 35: texto entre los pentagramas
    else if (mode === 'box') { const ls = mt.split('\n'), w_ = Math.max(...ls.map(z => z.length)) * sp * 0.8 + sp * 1.2; const xc = slotX[ms]; items.push(['r', xc - w_ / 2, Y(T, 0.5), w_, Y(T, 7.5) - Y(T, 0.5)]); ls.forEach((z, i) => items.push(['ti', xc - z.length * sp * 0.4, Y(T, 4.6 - i * 3.4), z, sp * 1.6, 'r'])); }   // Hanon 32: «Repeat this measure 4 times.» dentro del pentagrama
    else if (mode === 'ovrx') items.push(['ti', slotX[ms] - sp * 0.3, Y(T, 14.2), mt, sp * 1.8]);   // como 'ovr' pero por encima de la digitación (Hanon 42/43: «4 times.»)
    else if (mode === 'repx') items.push(['ti', x0 + sp * 3.2, Y(T, 10.4), mt, sp * 1.7, 'r']);   // Hanon 42/43: «Repeat this measure 4 times.» pegado al compás
    else if (mode === 'mmx') items.push(['mm', x0 + sp * 3.2, Y(T, 15.2), mt, sp * 1.8]);   // Hanon 42/43: M.M. justo encima
    else if (mode === 'ovr') items.push(['ti', slotX[ms] - sp * (0.4 + mt.length * 0.55), Y(T, 10.4), mt, sp * 1.8]);   // texto justo encima del pentagrama de arriba (Hanon 58: «ten.», «simile.»)
    else if (mode === 'ovrh') items.push(['ti', slotX[ms] - sp * 0.3, Y(T, 19), mt, sp * 1.8]);   // más arriba, sobre las plicas altas (Hanon 59 «simile»)
    else if (mode === 'fgr') { const xs_ = slotX[ms], S_ = mh === 'rh' ? T : B, yc_ = (Y(S_, 0) + Y(S_, 8)) / 2, dg_ = items.filter(q => q[0] === 't' && /^\d$/.test(String(q[3])) && Math.abs(q[1] - xs_) < sp * 1.3);   // simile a la derecha de la última cifra del grupo (Hanon 45, 48, 59): misma altura que la pila de dedos
      if (dg_.length) { const dm_ = Math.min(...dg_.map(q => Math.abs(q[2] - yc_))), cl_ = dg_.filter(q => Math.abs(Math.abs(q[2] - yc_) - dm_) < sp * 1.2), xr_ = Math.max(...dg_.map(q => q[1])), yy_ = cl_.reduce((a, q) => a + q[2], 0) / cl_.length; items.push(['ti', xr_ + sp * (P.fgrdx || 1.4), yy_ + sp * (P.fgrdy || 0), mt, sp * 1.7]); } }
    else if (mode === 'fgl') { const xs_ = slotX[ms], cd_ = items.filter(q => q[0] === 't' && /^\d$/.test(String(q[3])) && Math.abs(q[1] - xs_) < sp * 5); if (cd_.length) { const q = cd_.reduce((a, b) => b[2] > a[2] ? b : a); items.push(['t', q[1] - sp * 2.6, q[2], mt, q[4], q[5]]); } }   // rev1 (Hanon 56): «(1)» pegado a la izquierda del «4», a su altura, como Schirmer
    else if (mode === 'ovrhh') items.push(['ti', slotX[ms] - sp * 0.3, Y(T, 23.5), mt, sp * 1.8]);   // Hanon 56: «(1)» por encima del «4»
    else if (mode === 'ovrz') items.push(['ti', slotX[ms] - sp * 0.3, Y(T, P.ovrz || 6.2), mt, sp * 1.5]);   // Hanon 46: «(1)» sobre la digitación, dentro del pentagrama de arriba
    else if (mode === 'ovl2') items.push(['ti', slotX[ms] - sp * 0.3, Y(B, 16.6), mt, sp * 1.8]);   // simile sobre la digitación de la izquierda (Hanon 44)
    else if (mode === 'ovl3') items.push(['ti', slotX[ms] - sp * 0.3, Y(B, 12.6), mt, sp * 1.8]);   // Hanon 54B: «another fingering.» un poco más alto, sin rozar el bemol
    else if (mode === 'ovl') items.push(['ti', slotX[ms] - sp * 0.3, Y(B, 10.4), mt, sp * 1.8]);   // ... y encima del de abajo
    else if (mode === 'mm') items.push(['mm', x0 + sp * 3.2, (P.hanon && !P.mmhigh) ? Y(T, P.mmy || 11.4) : yTop, mt, sp * 1.8]);   // Hanon: M.M. pegado encima del pentagrama, como Schirmer
    else if (mode === 'midlo2') items.push(['ti', slotX[ms] - mt.length * sp * 0.42, Y(T, 0) - sp * 6.6, mt, sp * 1.7]);   // rev1 (Hanon 59): «Repeat this measure 4 times.» bajo la digitación de la derecha
    else if (mode === 'midlo') items.push(['ti', slotX[ms] - mt.length * sp * 0.42, Y(T, 0) - sp * 4.3, mt, sp * 1.7]);   // Hanon 48: «simile» de la mano izquierda entre los pentagramas, bajo las notas de la derecha
    else if (mode === 'midlo2') items.push(['ti', slotX[ms] - mt.length * sp * 0.42, Y(T, 0) - sp * 6.3, mt, sp * 1.7]);
    else if (mode === 'para') { const fsP = sp * 1.6, words = mt.split(' '), lines = []; let cur = '';
      for (const w_ of words) { if ((cur + ' ' + w_).length * fsP * 0.47 > W - sp * 6 && cur) { lines.push(cur); cur = w_; } else cur = cur ? cur + ' ' + w_ : w_; } lines.push(cur);
      items.push(['tp', x0 + sp * 3.2, yTop + sp * 2.4, lines.join('\n'), fsP, sp * 2.0]); }
    else if (mode === 'mmlo') items.push(['mm', x0 + sp * 3.2, yTop - sp * 2.4, mt, sp * 1.7]);   // Hanon 41: M.M. debajo del nombre de la tonalidad
    else if (mode === 'startlo3') items.push(['ti', x0 + sp * 3.2, yTop - sp * 5.2, mt, sp * 1.7, 'r']);
    else if (mode === 'startup') items.push(['ti', x0 + sp * 3.2, yTop + sp * 2.4, mt, sp * 1.7, 'r']);   // Hanon 48: texto sobre el sistema, por encima de la digitación
    else if (mode === 'startlo') items.push(['ti', x0 + sp * 3.2, yTop - sp * 2.3, mt, sp * 1.7, 'r']);
    else if (mode === 'midkey') items.push(['ti', slotX[ms] - sp * 1.2, yTop - sp * 2.3, mt, sp * 1.7, 'r']);   // Hanon 57: 2.ª tonalidad del sistema, a mitad del sistema
    else if (mode === 'mmhi') items.push(['mm', x0 + sp * 21, yTop, mt, sp * 1.7]);   // Hanon 39: M.M. encima del nombre de la tonalidad
    else if (mode === 'right') items.push(['tR', W - sp * 0.2, yTop, mt, sp * 1.9]);
    else if (mode === 'lbot') items.push(['ti', slotX[ms] - sp * 0.3, Y(B, Math.min(-2, B.lo)) - sp * 1.9, mt, sp * 1.8]);   // Hanon 55: «ben marcato» bajo el pentagrama de la izquierda, bajo la digitación
    else if (mode === 'rbot') items.push(['tR', W - sp * 0.2, Y(B, Math.min(-2, B.lo)) - sp * 1.6, mt, sp * 1.9]);
    else if (mode === 'down') items.push(['ti', xm, yTop - sp * 0.3, mt, sp * 1.8, 'rotd']);
    else if (mh === 'rh') items.push(['ti', xm, yTop, mt, sp * 2.0]); else items.push(['ti', xm, Y(B, Math.min(-2, B.lo)) - sp * 1.6, mt, sp * 2.0]); }
  if (P.hanon && !P.noresolve) {      // marcas de texto (M.M., legato, simile, 4 times…) nunca pisadas por la digitación: se suben hasta quedar libres
    const bb_ = it => { const sz = it[4], w = (it[0] === 'mm' ? it[3].length * sz * 0.5 + sz * 1.6 : it[3].length * sz * 0.5), x0_ = it[5] === 'r' || it[0] === 'mm' || it[0] === 'ti' ? it[1] : it[1] - w / 2; return [x0_, it[2] - sz * 0.25, x0_ + w, it[2] + sz * 0.85]; };
    const dg_ = items.slice(0, mk0_).filter(q => q[0] === 't' && q[3] && /^[0-9TB]{1,3}$/.test(String(q[3]))).map(q => { const w = String(q[3]).length * q[4] * 0.62; return [q[1] - w / 2, q[2] - q[4] * 0.1, q[1] + w / 2, q[2] + q[4] * 0.85]; });
    items.slice(0, mk0_).forEach(q => { if (q[0] === 'g' && q[4] >= sp * 3 && q[4] <= sp * 4.6 && q[3] >= 0xE0A0 && q[3] <= 0xE0A5) dg_.push([q[1], q[2] - sp * 0.6, q[1] + sp * 1.3, q[2] + sp * 0.6]);
      else if (q[0] === 'l' && Math.abs(q[1] - q[3]) < 0.3 && Math.abs(q[2] - q[4]) > sp * 1.2) dg_.push([q[1] - (q[5] || 1) / 2, Math.min(q[2], q[4]), q[1] + (q[5] || 1) / 2, Math.max(q[2], q[4]) + sp * 0.5]); });
    const hit_ = (A, B_) => A[0] < B_[2] && B_[0] < A[2] && A[1] < B_[3] && B_[1] < A[3];
    const txt_ = items.filter(q => ['mm', 'ti', 'tc'].includes(q[0]) && typeof q[3] === 'string' && q[3].length > 1);
    for (let i = mk0_; i < items.length; i++) { const it = items[i]; if (!['mm', 'ti', 'tc'].includes(it[0]) || typeof it[3] !== 'string' || it[5] === 'rotd' || it[2] < Y(T, 8)) continue;
      for (let k = 0; k < 12; k++) { const A = bb_(it); if (!dg_.some(B_ => hit_(A, B_)) && !(it[0] === 'mm' && txt_.some(q => q !== it && hit_([A[0], A[1], A[2], A[3] + it[4] * 1.1], bb_(q))))) break; it[2] += sp * 0.5; } }
  }
  for (const hd of P.held || []) { if (!inSys(hd.b * n)) continue; const S = staffs.find(z => z.hand === hd.h && z.bars[hd.b] && z.bars[hd.b].some(f => f.k === 'n')) || staffs.find(z => z.hand === hd.h); if (!S) continue;
    const f0 = (S.bars[hd.b] || []).find(f => f.k === 'n' && f.sx != null); if (!f0) continue; const xh = f0.sx - sp * 3.0;
    const ps = hd.ps.map(t => posOf({l: t[0], o: +t.slice(1)}, S.clef)).sort((a, b) => b - a);
    for (const p of ps) { G(xh, Y(S, p), 0xE0A2, 4 * sp); for (let q = 10; q <= p; q += 2) L(xh - sp * 0.5, Y(S, q), xh + sp * 2.1, Y(S, q), 0.6); for (let q = -2; q >= p; q -= 2) L(xh - sp * 0.5, Y(S, q), xh + sp * 2.1, Y(S, q), 0.6); }
    String(hd.fg || '').split('').forEach((d, k) => items.push(['t', xh - sp * 1.0, Y(S, ps[k]) - sp * 0.55, d, sp * 1.45, 1]));
    if (hd.mark) items.push(['t', xh + sp * 0.8, Y(S, Math.max(ps[0] + 2.5, 9)), hd.mark, sp * 1.7, 1]); }
  for (const tl of P.ties || []) {   // Hanon 60: ligadura de unión de la última fusa a la negra/blanca {h, s0, s1, sel:'min'|'max', below}
    let f0 = null, f1 = null, S0 = null, S1 = null;
    for (const S of staffs) if (S.hand === tl.h) for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.sx != null) { if (f.s === tl.s0) { f0 = f; S0 = S; } if (f.s === tl.s1) { f1 = f; S1 = S; } }
    if (!f0 || !f1) continue;
    const pk = (f) => tl.sel === 'max' ? Math.max(...f.pos) : Math.min(...f.pos);
    const y = Y(S0, pk(f0)) + (tl.below ? -sp * 0.7 : sp * 0.7), xa = f0.sx + hw * 0.35, xb = f1.sx - hw * 0.35;
    items.push(['c', xa, y, xb, y, (tl.below ? -1 : 1) * sp * 0.85, sp * 0.18]);
  }
  for (const fm of P.ferm || []) {   // calderón sobre (o bajo) un acorde {h, s, below}
    for (const S of staffs) if (S.hand === fm.h) for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.s === fm.s && f.sx != null) {
      const yy = fm.below ? Math.min(Y(S, Math.min(...f.pos)), Y(S, f.sy)) - sp * 1.6 : Math.max(Y(S, Math.max(...f.pos)), Y(S, f.sy)) + sp * 0.9; G(f.sx + (f.up ? -hw * 0.5 : hw * 0.5) - sp * 0.9, yy, fm.below ? 0xE4C1 : 0xE4C0, sp * 3.4); }
  }
  for (const sl of P.slurs || []) {   // Hanon 54, apéndice: ligadura de expresión [{h:'rh'|'lh', s0, s1, below:true|false}] de la 1.ª a la última nota del tramo
    const fs = []; for (const S of staffs) if (S.hand === sl.h) for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.s >= sl.s0 && f.s <= sl.s1 && f.sx != null) fs.push([S, f]);
    if (typeof process !== 'undefined' && process.env.HN_DBGL && P.hanon == 45) require('fs').appendFileSync('/tmp/sl2.log', [sl.h, sl.s0, sl.s1, b0, b1, fs.length].join(' ') + '\n');
    if (fs.length < 2) continue; fs.sort((u, v) => u[1].s - v[1].s); const [S0, f0] = fs[0], [S1, f1] = fs[fs.length - 1];
    const ext = sl.below ? Math.min(...fs.map(([S, f]) => Y(S, Math.min(...f.pos, sl.stem && f.sy !== undefined ? f.sy : 99)))) : Math.max(...fs.map(([S, f]) => Y(S, Math.max(...f.pos, sl.stem && f.sy !== undefined ? f.sy : -99))));
    const yy = ext + (sl.below ? -1 : 1) * sp * ((sl.stem ? 0.35 : 1.6) + (sl.dy || 0)), xa = f0.sx + hw * 0.5, xb = f1.sx + hw * 0.5;
    items.push(['c', xa, yy, xb, yy, (sl.below ? -1 : 1) * sp * (sl.stem ? 0.55 : 1.0), sp * 0.2]);
  }
  for (const cm of P.clefmarks || []) {   // dic 2026 (Hanon 49): clave pequeña de cambio a mitad de compás: [s, 'T'|'B' (pentagrama físico), 'treble'|'bass']
    let sxx = null; for (const S of staffs) for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.s === cm[0] && f.sx != null && sxx == null) sxx = f.sx;
    if (sxx == null && cm[3] === 'pre' && cm[0] % n === 0 && cm[0] / n === b1) { const SPe = staffs.find(S => S.phys === cm[1]); if (SPe) { const xe = slotX[b1 * n - 1] + sp * 2.6, sz = (P.clefsz || (P.hanon ? +((typeof process !== 'undefined' && process.env && process.env.HN_CLSZ) || 2.6) : 2.5)) * sp; if (cm[2] === 'treble') G(xe, Y(SPe, 2), 0xE050, sz); else G(xe, Y(SPe, 6), 0xE062, sz); } continue; }
    const SP = staffs.find(S => S.phys === cm[1]); if (sxx == null || !SP) continue;
    const xcm = (cm[3] === 'pre' && cm[0] % n === 0) ? (barX[cm[0] / n] != null ? barX[cm[0] / n] : sxx - sp * 5) - sp * (P.prex !== undefined ? P.prex : 2.9) : (P.hanon && cm[0] % n === 0 && !P.nocmfix) ? sxx - sp * 3.4 : slotX[cm[0]] != null && slotX[cm[0] - 1] != null ? (slotX[cm[0]] + slotX[cm[0] - 1]) / 2 - sp * (P.clefsz || (P.hanon ? +((typeof process !== 'undefined' && process.env && process.env.HN_CLSZ) || 2.6) : 2.5)) * 0.36 + (cm[0] % n === 0 ? 0 : sp * (P.clefdx !== undefined ? P.clefdx : (P.hanon ? 0.5 : 0))) : sxx - sp * 3.3;
    if (cm[2] === 'treble') G(xcm, Y(SP, 2), 0xE050, (P.clefsz || (P.hanon ? +((typeof process !== 'undefined' && process.env && process.env.HN_CLSZ) || 2.6) : 2.5)) * sp); else G(xcm, Y(SP, 6), 0xE062, (P.clefsz || (P.hanon ? +((typeof process !== 'undefined' && process.env && process.env.HN_CLSZ) || 2.6) : 2.5)) * sp);
  }
  for (const fp of P.fermata || []) {   // calderón (Hanon 44): arco sobre la nota más alta del acorde y arco invertido bajo la más baja, en la mano izquierda
    const SF = staffs.find(S => S.phys === 'B'); if (!SF) continue; const ps = [], xs = [];
    for (const S of staffs) if (S.phys === 'B') for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.s === fp && f.sx != null) { for (const q of f.pos) ps.push(q); xs.push(f.sx); }
    if (!ps.length) continue; const xf = xs[0] - sp * 0.05;
    G(xf, Y(SF, Math.max(...ps) + 3.2), 0xE4C0, sp * 3.0); G(xf, Y(SF, Math.min(...ps) - 8.2), 0xE4C1, sp * 3.0);
  }
  for (const o of P.ott || []) { if (/2$/.test(o.h)) continue; const fs = []; for (const S of staffs) if (S.hand === o.h || S.hand === o.h + '2') for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.ott && f.s >= o.s0 && f.s < o.s1 && f.sx != null) fs.push([S, f]);
    if (!fs.length) continue; fs.sort((a, b) => a[1].s - b[1].s);
    const dash = (xa, ya, xb, yb) => { const Ld = Math.hypot(xb - xa, yb - ya), k = Math.max(1, Math.round(Ld / (sp * 0.9))); for (let i = 0; i < k; i++) { const t0 = i / k, t1 = (i + 0.45) / k; L(xa + (xb - xa) * t0, ya + (yb - ya) * t0, xa + (xb - xa) * t1, ya + (yb - ya) * t1, 0.55); } };
    if (o.dir === 'down') { const yl = Math.min(...fs.map(([S, f]) => Y(S, Math.min(...f.pos) - (o.dy || 3.5)))); const xa = fs[0][1].sx - sp * 0.9 - (o.dxl || 0) * sp, xb = Math.max(...fs.map(z => z[1].sx)) + sp * 0.8 + (o.dxr || 0) * sp; G(xa, yl + sp * 0.4, 0xE510, sp * 3.4); if (o.lbl) { items.push(['ti', xa + sp * 1.9, yl + sp * 0.15, 'va bassa', sp * 1.5]); if (xb > xa + sp * 8.6) { dash(xa + sp * 7.6, yl, xb, yl); L(xb, yl, xb, yl + sp * 1.2, 0.55); } } else { dash(xa + sp * 2.3, yl, xb, yl); L(xb, yl, xb, yl + sp * 1.2, 0.55); } }
    else if (o.h === 'rh') { const yl = Math.max(...fs.map(([S, f]) => Y(S, ottTop(f) + (o.up || 0)))) + sp * 0.9;
      const xa = fs[0][1].sx - sp * 0.9, xb = Math.max(...fs.map(z => z[1].sx)) + sp * (o.hk != null ? o.hk : 0.8) + (o.dxr || 0) * sp; G(xa + (o.dx || 0) * sp, yl - sp * 0.7, 0xE510, sp * 3.4); dash(xa + sp * 2.3, yl, xb, yl); L(xb, yl, xb, yl - sp * 1.2, 0.55); }
    else { if (!o.sep && (P.ott || []).some(q => q.h === 'rh' && q.s0 <= o.s0 && q.s1 >= o.s1)) continue;   // misma 8va que la derecha: un solo signo, como en Schirmer
      const yH = Math.max(...fs.map(([S, f]) => Y(S, Math.max(...f.pos)))) + sp * 1.5; const xa = fs[0][1].sx - sp * 0.9; G(xa, yH - sp * 0.4, 0xE510, sp * 3.4);
      const xb = Math.max(...fs.map(z => z[1].sx)) + sp * 0.8; dash(xa + sp * 2.3, yH, xb, yH); L(xb, yH, xb, yH - sp * 1.0, 0.55); } }
  for (const o of P.lm || []) {   // dic 2026 (Hanon 39): 8va bassa de la izquierda bajo la voz inferior, sin pisar notas: [s0, s1]
    const fs = []; for (const S of staffs) if (S.hand === 'lh') for (const bar of S.bars.slice(b0, b1)) for (const f of bar) if (f.k === 'n' && f.s >= o[0] && f.s < o[1] && f.sx != null) fs.push([S, f]);
    if (!fs.length) continue; fs.sort((a, b) => a[1].s - b[1].s);
    const yl = Math.min(...fs.map(([S, f]) => Y(S, Math.min(...f.pos)))) - sp * (o[2] != null ? o[2] : 7.0), xa = fs[0][1].sx - sp * 2.6, xb = Math.max(...fs.map(z => z[1].sx)) + sp * 0.8;
    G(xa, yl + sp * 0.5, 0xE510, sp * 3.0); for (let i = 0, k = Math.max(1, Math.round((xb - xa - sp * 2.3) / (sp * 0.9))); i < k; i++) { const t0 = i / k, t1 = (i + 0.45) / k, x0_ = xa + sp * 2.3, w_ = xb - x0_; L(x0_ + w_ * t0, yl, x0_ + w_ * t1, yl, 0.55); } L(xb, yl, xb, yl + sp * 1.0, 0.55); }
  // cifrado
  const yC = Y(T, Math.max(10, T.hi + 1)) + sp * 0.9;
  if (!P.hidech) for (const c of X.cs) if (inSys(Math.max(0, c.s))) items.push(['ch', slotX[Math.max(0, c.s)] - sp * 0.2, yC, c.sym].concat(o.big ? [sp * 3.1] : []));
  if (LBL) for (const [bk, txt] of Object.entries(LBL)) { const bb = +bk; if (bb < b0 || bb >= b1) continue; items.push(['t', slotX[bb * n + Math.floor(n / 2)], yC + sp * (o.big ? 3.3 : 2.6), txt, sp * (o.big ? 2.0 : 1.7), 0]); }
  // dinámicas: entre los dos pentagramas
  const yD0 = Math.max(Y(B, Math.max(B.hi, 8)) + sp * 0.9, Math.min(Y(T, Math.min(T.lo, 0)) - sp * 2.0, (Y(T, Math.min(T.lo, 0) - 2.5) + Y(B, Math.max(B.hi, 8))) / 2 - sp * 0.7));  const yD = P.xstaff ? (Y(T, 0) + Y(B, 8)) / 2 + sp * 1.0 : yD0, DG = {p: 0xE520, m: 0xE521, f: 0xE522};
  X.dyn.marks.forEach((mk, i) => {
    const nxH = X.dyn.marks.slice(i + 1).find(q => q.s > mk.s);
    const hairOn = (mk.m === '<' || mk.m === '>') && mk.s < b0 * n && (!nxH || nxH.s > b0 * n);   // regulador que viene del sistema anterior
    if (!inSys(mk.s) && !hairOn) return; const xd = hairOn ? slotX[b0 * n] - pad : slotX[mk.s];
    if (DYNV[mk.m]) { let xx = xd - sp * 0.3; for (const ch of mk.m) { G(xx, yD, DG[ch], sp * 3.6); xx += sp * (ch === 'm' ? 1.75 : 1.2); } }
    else if (mk.m === 'e') { /* fin de regulador */ }
    else if (mk.m !== '<' && mk.m !== '>') { items.push(['ti', xd, yD - sp * (P.txtlow || 0), mk.m.replace(/_/g, ' '), sp * 1.8]);
      if ((P.dashdyn || []).includes(mk.s) && /^(cresc|dim)\./.test(mk.m)) { const nx = X.dyn.marks.slice(i + 1).find(q => q.s > mk.s); const xe = nx && inSys(nx.s) ? slotX[nx.s] - sp * 1.5 : W - endw - sp * 0.5;   // Hanon 60: «cresc. - - -» con guiones hasta la siguiente indicación
        for (let xg = xd + mk.m.length * sp * 0.85 + sp * 1.2; xg < xe; xg += sp * 3.2) L(xg, yD + sp * 0.5, xg + sp * 0.9, yD + sp * 0.5, 0.7); } }
    else { const nx = X.dyn.marks.slice(i + 1).find(q => q.s > mk.s); const xe = nx && inSys(nx.s) ? slotX[nx.s] - sp * 1.2 : W - endw; const h = sp * 0.6, ym = yD + sp * 0.55;
      if (mk.m === '<') { L(xd, ym, xe, ym + h, 0.6); L(xd, ym, xe, ym - h, 0.6); } else { L(xd, ym + h, xe, ym, 0.6); L(xd, ym - h, xe, ym, 0.6); } }
  });
  return {items, W, H, slotX, sp, notes: X.hands, cs: X.cs, nb, n, M, key: X.key, bars: [b0, b1], barX, x0};
}

// reparto equilibrado: nunca un compás suelto en la última línea (4 → 2+2, 5 → 3+2, 7 → 4+3)
const lineSizes = (nb, per) => { if (per >= nb) return [nb]; let L = Math.ceil(nb / per);
  const mk = L => { const b = Math.floor(nb / L), e = nb % L; return Array.from({length: L}, (_, i) => b + (i < e ? 1 : 0)); };
  let sz = mk(L); if (per > 1 && L > 1 && sz.includes(1)) sz = mk(L - 1); return sz; };
const lineBars = (nb, per) => { let b = 0; return lineSizes(nb, per).map(k => [b, b += k]); };
// varios sistemas: nb compases repartidos en líneas de 'per' compases
function systems(P, o) {
  o = o || {}; const X = expand(P, {tr: o.tr || 0}), nb = X.nb, n = X.n;
  let per = o.forcePer || P.per || o.per;
  if (P.lines && !o.forcePer) { const out = []; let b0_ = 0; for (const k of P.lines) { out.push(layout(P, Object.assign({}, o, {bars: [b0_, b0_ + k]}))); b0_ += k; } return out; }
  if (!per) { if (nb <= 2) per = nb; else { const dens = Math.max(...['rh', 'lh'].map(h => (X.hands[h] || []).length)) / nb; per = n <= 16 ? (dens <= 5 ? 4 : 2) : (dens <= 8 ? 3 : 2); } }
  const run = pr => { const out = [], cr = []; for (const bb of lineBars(nb, pr)) { const oo = Object.assign({}, o, {bars: bb}); out.push(layout(P, oo)); cr.push(oo._crowd || 0); } return [out, cr]; };
  let [out, cr] = run(per);
  if (o.forcePer && per > 1 && Math.max(...cr) > 1.25) out = run(1)[0];     // móvil: un compás muy denso no cabe en media línea → un compás por línea
  return out;
}

// ================= GUITARRA: voicings, digitación y pentagrama en clave de sol (octava escrita) + TAB de 6 cuerdas
const GSTR = [40, 45, 50, 55, 59, 64];             // E2 A2 D3 G3 B3 E4
const GSHAPE = {C: 'chord', B: 'barre', P: 'power', Q: 'power3', T: 'top3', M: 'mid3', S: 'shell', N: 'funk', K: 'drop2', O: 'oct'};
const X = null;
const GOPEN = {'A7b9': [X, 0, 2, 3, 2, 3], 'E7b9': [0, 2, 0, 1, 0, 1], 'C': [X, 3, 2, 0, 1, 0], 'A': [X, 0, 2, 2, 2, 0], 'G': [3, 2, 0, 0, 0, 3], 'E': [0, 2, 2, 1, 0, 0], 'D': [X, X, 0, 2, 3, 2],
  'Am': [X, 0, 2, 2, 1, 0], 'Em': [0, 2, 2, 0, 0, 0], 'Dm': [X, X, 0, 2, 3, 1], 'C7': [X, 3, 2, 3, 1, 0], 'A7': [X, 0, 2, 0, 2, 0], 'G7': [3, 2, 0, 0, 0, 1],
  'E7': [0, 2, 0, 1, 0, 0], 'D7': [X, X, 0, 2, 1, 2], 'B7': [X, 2, 1, 2, 0, 2], 'Am7': [X, 0, 2, 0, 1, 0], 'Em7': [0, 2, 0, 0, 0, 0], 'Dm7': [X, X, 0, 2, 1, 1],
  'Cmaj7': [X, 3, 2, 0, 0, 0], 'Emaj7': [0, 2, 1, 1, 0, 0], 'Fmaj7': [X, X, 3, 2, 1, 0], 'Amaj7': [X, 0, 2, 1, 2, 0], 'Dmaj7': [X, X, 0, 2, 2, 2], 'Gmaj7': [3, 2, 0, 0, 0, 2],
  'Asus2': [X, 0, 2, 2, 0, 0], 'Asus4': [X, 0, 2, 2, 3, 0], 'Dsus2': [X, X, 0, 2, 3, 0], 'Dsus4': [X, X, 0, 2, 3, 3], 'Esus4': [0, 2, 2, 2, 0, 0],
  'Cadd9': [X, 3, 2, 0, 3, 0], 'E9': [0, 2, 0, 1, 0, 2], 'A9': [X, 0, 2, 4, 2, 3], 'G/B': [X, 2, 0, 0, 0, 3], 'C/G': [3, 3, 2, 0, 1, 0], 'D/F#': [2, X, 0, 2, 3, 2],
  'C/E': [0, 3, 2, 0, 1, 0], 'C6': [X, 3, 2, 2, 1, 0], 'G6': [3, 2, 0, 0, 0, 0], 'D6': [X, X, 0, 2, 0, 2], 'A6': [X, 0, 2, 2, 2, 2], 'E6': [0, 2, 2, 1, 2, 0], 'C/B': [X, 2, 2, 0, 1, 0], 'G/F#': [2, X, 0, 0, 0, 3], 'F/C': [X, 3, 3, 2, 1, 1], 'D/A': [X, 0, 0, 2, 3, 2], 'G/D': [X, X, 0, 0, 0, 3], 'A/E': [0, 0, 2, 2, 2, 0], 'Em/D': [X, X, 0, 0, 0, 0], 'Am/E': [0, 0, 2, 2, 1, 0], 'Dm/A': [X, 0, 0, 2, 3, 1], 'Am/G': [3, 0, 2, 2, 1, 0], 'F': [1, 3, 3, 2, 1, 1], 'Bm': [X, 2, 4, 4, 3, 2], 'B': [X, 2, 4, 4, 4, 2], 'F#m': [2, 4, 4, 2, 2, 2]};
const GBARRE = {   // forma de Mi (raíz en 6.ª) y de La (raíz en 5.ª), relativas al traste de la raíz
  E: {'': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, X, 1, 1, 0, X], sus4: [0, 2, 2, 2, 0, 0],
      '13': [0, X, 0, 1, 2, X], '7b9': [0, X, 0, 1, 0, 1], m7b5: [0, X, 0, 0, -1, X], dim7: [0, X, -1, 0, -1, X], '6': [0, X, -1, 1, 0, X], m6: [0, X, -1, 0, 0, X], '5': [0, 2, 2, X, X, X]},
  A: {'': [X, 0, 2, 2, 2, 0], m: [X, 0, 2, 2, 1, 0], '7': [X, 0, 2, 0, 2, 0], m7: [X, 0, 2, 0, 1, 0], maj7: [X, 0, 2, 1, 2, 0], sus4: [X, 0, 2, 2, 3, 0],
      sus2: [X, 0, 2, 2, 0, 0], '9': [X, 0, -1, 0, 0, 0], m9: [X, 0, -2, 0, 0, X], '7#9': [X, 0, -1, 0, 1, X], '7b9': [X, 0, -1, 0, -1, X], m7b5: [X, 0, 1, 0, 1, X], dim7: [X, 0, 1, -1, 1, X],
      '6': [X, 0, 2, 2, 2, 2], m6: [X, 0, 2, -1, 1, X], dim: [X, 0, 1, 2, 1, X], add9: [X, 0, 2, 4, 2, 0], maj9: [X, 0, -1, 1, 0, X], '13': [X, 0, X, 0, 2, 2], '5': [X, 0, 2, 2, X, X]}};
function gQual(ch) {          // calidad normalizada para buscar formas
  const q = ch.q;
  if (/^5$/.test(q)) return '5';
  if (/m7b5|ø/.test(q)) return 'm7b5'; if (/dim7|°7/.test(q)) return 'dim7'; if (/^(dim|°|o)$/.test(q)) return 'dim';
  if (/7#9/.test(q)) return '7#9'; if (/7b9/.test(q)) return '7b9'; if (/maj9/.test(q)) return 'maj9'; if (/maj/.test(q)) return 'maj7';
  if (/^m9/.test(q)) return 'm9'; if (/^m6/.test(q)) return 'm6'; if (/^m/.test(q)) return /7|11/.test(q) ? 'm7' : 'm';
  if (/13/.test(q)) return '13'; if (/9/.test(q) && !/add/.test(q)) return '9'; if (/add9|add2/.test(q)) return 'add9';
  if (/7sus|sus4/.test(q)) return 'sus4'; if (/sus2/.test(q)) return 'sus2'; if (/6/.test(q)) return '6'; if (/7/.test(q)) return '7';
  return '';
}
function gName(ch) { return nameOf(ch.root) + ({'': '', m: 'm', '7': '7', m7: 'm7', maj7: 'maj7', sus2: 'sus2', sus4: 'sus4', add9: 'add9', '9': '9'}[gQual(ch)] ?? '#') + (ch.bass ? '/' + nameOf(ch.bass) : ''); }
// ortografía de una nota del acorde según su intervalo
function gSpell(ch, m) {
  const r = ch.root, rpc = mod(pcL(r.l) + r.a, 12), iv = mod(m - rpc, 12);
  for (const d of [1, 3, 5, 7, 9, 11, 13, 6]) { const v = ch.iv[d]; if (v && mod(v[1], 12) === iv) return spell(LET[mod(LET.indexOf(r.l) + v[0], 7)], m, d === 9 && iv === 3); }
  if (ch.bass && mod(pcL(ch.bass.l) + ch.bass.a, 12) === mod(m, 12)) return spell(ch.bass.l, m);
  const st = {0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 5, 9: 5, 10: 6, 11: 6}[iv];
  return spell(LET[mod(LET.indexOf(r.l) + st, 7)], m);
}
const frToPs = (ch, fr) => fr.map((f, s) => f === null ? null : {s, f, p: gSpell(ch, GSTR[s] + f)}).filter(Boolean);
function gBrute(ch, strings, tones, rootLow, prev, lv, P, orders) {   // orders: órdenes de voces permitidos (índices de tones, de grave a agudo)     // voicings pequeños: tonos obligatorios en un juego de cuerdas, palmo ≤ 4 trastes
  const rpc = mod(pcL(ch.root.l) + ch.root.a, 12);
  const pcs = tones.map(t => { const [, se] = degree(t, ch); return mod(rpc + se, 12); });
  const opts = strings.map(s => { const o = []; for (let f = 0; f <= 15; f++) if (pcs.includes(mod(GSTR[s] + f, 12))) o.push(f); return o; });
  let best = null, bs = 1e9; const hasPos = P && P.pos != null && P.pos >= 0, pAvg = hasPos ? P.pos + 1.5 : prev ? prev.avg : (lv >= 2 ? 5 : 2);
  const rec = (i, acc) => {
    if (i === strings.length) {
      const fr = acc.filter(f => f > 0); if (fr.length && Math.max(...fr) - Math.min(...fr) > 3) return;
      const got = new Set(acc.map((f, k) => mod(GSTR[strings[k]] + f, 12))); if (!pcs.every(p => got.has(p))) return;
      if (rootLow && mod(GSTR[strings[0]] + acc[0], 12) !== rpc) return;
      if (orders) { const ix = acc.map((f, k) => pcs.indexOf(mod(GSTR[strings[k]] + f, 12))); if (!orders.some(o => o.length === ix.length && o.every((v, k) => v === ix[k]))) return; }
      const avg = fr.length ? fr.reduce((a, b) => a + b) / fr.length : 0;
      const openFar = acc.some(f => f === 0) && fr.length && Math.max(...fr) > 4 ? 4 : 0;   // cuerdas al aire mezcladas con trastes altos: raro
      const sc = openFar + Math.abs(avg - pAvg) + (hasPos && prev ? Math.abs(avg - prev.avg) * 0.3 : 0) + Math.max(0, avg - 9) * 0.4 + avg * 0.04 + acc.filter(f => f === 0).length * (lv >= 2 ? 0.6 : -0.2);
      if (sc < bs) { bs = sc; best = acc.slice(); } return; }
    for (const f of opts[i]) { acc.push(f); rec(i + 1, acc); acc.pop(); } };
  rec(0, []);
  if (!best) return null;
  const fr = new Array(6).fill(null); strings.forEach((s, k) => fr[s] = best[k]); return fr;
}
function gVoicing(ch, kind, prev, lv, P) {
  const rpc = mod(pcL(ch.root.l) + ch.root.a, 12), q = gQual(ch), cands = [];
  const add = (fr, bonus) => { if (fr) cands.push({fr, bonus: bonus || 0}); };
  if (kind === 'chord' || kind === 'barre') {
    const nm = nameOf(ch.root) + (q === 'm' ? 'm' : q === '' ? '' : q) + (ch.bass ? '/' + nameOf(ch.bass) : '');
    if (kind === 'chord' && GOPEN[nm]) add(GOPEN[nm], lv <= 1 ? -6 : -1.5);
    if (kind === 'chord' && ch.bass && GOPEN[nameOf(ch.root) + (q === 'm' ? 'm' : q)]) add(GOPEN[nameOf(ch.root) + (q === 'm' ? 'm' : q)], lv <= 1 ? -2 : 0);
    for (const [sh, s0] of [['E', 0], ['A', 1]]) {
      const tab = GBARRE[sh][q] || (/^7[b#]9$/.test(q) ? null : GBARRE[sh][q.startsWith('m') ? 'm' : /7|9|13/.test(q) ? '7' : '']);
      if (!tab) continue;
      for (const base of [mod(rpc - mod(GSTR[s0], 12), 12), mod(rpc - mod(GSTR[s0], 12), 12) + 12]) {
        if (kind === 'barre' && base === 0) continue;   // cejilla de verdad: nunca la forma abierta
        const fr = tab.map(v => v === null ? null : base + v); if (fr.some(f => f !== null && (f < 0 || f > 17))) continue; add(fr, base > 10 ? 2 : 0); } }
  } else if (kind === 'power' || kind === 'power3') {
    for (const s0 of [0, 1, 2]) { const base = mod(rpc - mod(GSTR[s0], 12), 12); for (const b of [base, base + 12]) { if (b > 14) continue;
      const fr = new Array(6).fill(null); fr[s0] = b; fr[s0 + 1] = b + 2; if (kind === 'power3') fr[s0 + 2] = b + 2; add(fr, s0 * 0.8 + (b === 0 ? -0.5 : 0)); } }
  } else if (kind === 'oct') {
    for (const s0 of [0, 1, 2, 3]) { const base = mod(rpc - mod(GSTR[s0], 12), 12); for (const b of [base, base + 12]) { if (b > 14 || b < 1) continue;
      const fr = new Array(6).fill(null); fr[s0] = b; fr[s0 + 2] = b + 2 + (s0 >= 2 ? 1 : 0); add(fr, 0); } }
  } else {
    const third = ch.iv[3] ? '3' : '1';
    const spec = {top3: [[3, 4, 5], ['1', third, '5'], false], mid3: [[2, 3, 4], ['1', third, '5'], false], shell: [[0, 2, 3], ['1', third, '7'], true],
      funk: [[2, 3, 4], [third, '7', '9'], false], drop2: [[2, 3, 4, 5], ch.iv[7] ? ['1', third, '5', '7'] : ['1', third, '5'], false]}[kind];
    // funk: 3-7-9 de grave a agudo; drop 2: la segunda voz más aguda de la posición cerrada baja una octava (5-1-3-7, 7-3-5-1, 1-5-7-3, 3-7-1-5)
    const ords = kind === 'funk' ? [[0, 1, 2]] : kind === 'drop2' && spec[1].length === 4 ? [[2, 0, 1, 3], [3, 1, 2, 0], [0, 2, 3, 1], [1, 3, 0, 2]] : null;
    add(gBrute(ch, spec[0], spec[1], spec[2], prev, lv, P, ords) || (kind === 'funk' ? gBrute(ch, spec[0], spec[1], spec[2], prev, lv, P) : null));
    if (kind === 'shell') add(gBrute(ch, [1, 3, 4], spec[1], true, prev, lv, P));
    if (kind === 'drop2') add(gBrute(ch, [1, 2, 3, 4], spec[1], false, prev, lv, P, ords));
  }
  if (!cands.length) add(gBrute(ch, [3, 4, 5], ['1', ch.iv[3] ? '3' : '5', '5'], false, prev, lv, P) || [X, X, X, 0, 0, 0]);
  let best = null, bs = 1e9;
  for (const c of cands) { const fr = c.fr.filter(f => f !== null && f > 0); const avg = fr.length ? fr.reduce((a, b) => a + b) / fr.length : 0;
    const nn = c.fr.map((f, k) => f === null ? -1 : k).filter(k => k >= 0), hole = kind === 'chord' && nn.length ? c.fr.slice(nn[0], nn[nn.length - 1] + 1).filter(f => f === null).length * 3 : 0;   // rasgueo: sin cuerdas muertas en medio
    const sc = c.bonus + hole + (prev ? Math.abs(avg - prev.avg) * 0.6 : avg * 0.15) + (P && P.pos != null ? Math.abs(avg - P.pos) * 0.5 : Math.max(0, avg - 7) * 0.7);   // sin pos: no subir indefinidamente por el mástil
    if (sc < bs) { bs = sc; best = {fr: c.fr, avg}; } }
  const notes = frToPs(ch, best.fr).sort((a, b) => a.p.m - b.p.m);
  return {ps: notes.map(n => n.p), fr: notes.map(n => [n.s, n.f]), avg: best.avg};
}

// ================= BAJO: pentagrama en clave de fa (se escribe una octava por encima de lo que suena) + tablatura de 4 cuerdas
const BSTR = [28, 33, 38, 43];
// ================= UKELELE: afinación G-C-E-A reentrante (Sol 4, Do 4, Mi 4, La 4); cuerda 0 = Sol (la 4.ª, abajo en la TAB)
const UKSTR = [67, 60, 64, 69];
const UKPICK = {W: [0], X: [1], Y: [2], Z: [3], V: [0, 3]};
const UKOPEN = {C: [0, 0, 0, 3], Cm: [0, 3, 3, 3], C7: [0, 0, 0, 1], Cmaj7: [0, 0, 0, 2], Cm7: [3, 3, 3, 3], C6: [0, 0, 0, 0], Csus4: [0, 0, 1, 3], Csus2: [0, 2, 3, 3], Cadd9: [0, 2, 0, 3],
  D: [2, 2, 2, 0], Dm: [2, 2, 1, 0], D7: [2, 2, 2, 3], Dm7: [2, 2, 1, 3], Dmaj7: [2, 2, 2, 4], Dsus2: [2, 2, 0, 0], Dsus4: [0, 2, 3, 0], D6: [2, 2, 2, 2],
  E: [1, 4, 0, 2], Em: [0, 4, 3, 2], E7: [1, 2, 0, 2], Em7: [0, 2, 0, 2], Esus4: [4, 4, 5, 2],
  F: [2, 0, 1, 0], Fm: [1, 0, 1, 3], F7: [2, 3, 1, 3], Fmaj7: [2, 4, 1, 3], F6: [2, 2, 1, 3],
  G: [0, 2, 3, 2], Gm: [0, 2, 3, 1], G7: [0, 2, 1, 2], Gmaj7: [0, 2, 2, 2], Gm7: [0, 2, 1, 1], Gsus4: [0, 2, 3, 3], Gsus2: [0, 2, 3, 0], G6: [0, 2, 0, 2],
  A: [2, 1, 0, 0], Am: [2, 0, 0, 0], A7: [0, 1, 0, 0], Am7: [0, 0, 0, 0], Amaj7: [1, 1, 0, 0], Asus4: [2, 2, 0, 0], Asus2: [2, 4, 5, 2], A6: [2, 4, 2, 4], Am6: [2, 4, 2, 3],
  Bb: [3, 2, 1, 1], Bbm: [3, 1, 1, 1], Bb7: [1, 2, 1, 1], Bbmaj7: [3, 2, 1, 0], Bbm7: [1, 1, 1, 1],
  B: [4, 3, 2, 2], Bm: [4, 2, 2, 2], B7: [2, 3, 2, 2], Bm7: [2, 2, 2, 2], Bm7b5: [2, 2, 1, 2], Bdim7: [1, 2, 1, 2],
  Eb: [0, 3, 3, 1], Ebmaj7: [3, 3, 3, 5], 'F#m': [2, 1, 2, 0], 'C#m': [1, 1, 0, 4], Gdim7: [0, 1, 0, 1], 'C#dim7': [0, 1, 0, 1], Edim7: [0, 1, 0, 1]};
const UKQ = {'': ['1', '3', '5'], m: ['1', 'b3', '5'], '7': ['1', '3', 'b7'], m7: ['1', 'b3', 'b7'], maj7: ['1', '3', '7'], '6': ['1', '3', '6'], m6: ['1', 'b3', '6'],
  sus2: ['1', '2', '5'], sus4: ['1', '4', '5'], add9: ['1', '3', '9'], '9': ['3', 'b7', '9'], m9: ['b3', 'b7', '9'], maj9: ['3', '7', '9'], '13': ['3', 'b7', '13'],
  m7b5: ['1', 'b3', 'b5', 'b7'], dim7: ['1', 'b3', 'b5', '6'], dim: ['1', 'b3', 'b5'], aug: ['1', '3', '#5'], '7#9': ['3', 'b7', '#9'], '7b9': ['3', 'b7', 'b9'], '5': ['1', '5']};
function ukQual(ch) { const q = ch.q || ''; if (/^dim$|^°$|^o$/.test(q)) return 'dim'; if (/aug|\+$/.test(q)) return 'aug'; if (/^m6/.test(q)) return 'm6'; if (/^6/.test(q)) return '6';
  if (/^m9/.test(q)) return 'm9'; if (/^maj9/.test(q)) return 'maj9'; return gQual(ch); }
function ukVoicing(ch, kind, prev, lv, P) {        // rasgueo: las cuatro cuerdas; forma abierta habitual o forma móvil (palmo ≤ 3 trastes)
  const rpc = mod(pcL(ch.root.l) + ch.root.a, 12), q = ukQual(ch), cands = [];
  const nm = nameOf(ch.root) + q; const alias = {'Db': 'C#', 'C#': 'Db', 'Gb': 'F#', 'F#': 'Gb', 'G#': 'Ab', 'Ab': 'G#', 'D#': 'Eb', 'A#': 'Bb'};
  const op = UKOPEN[nm] || UKOPEN[(alias[nameOf(ch.root)] || '') + q];
  if (op) cands.push({fr: op, bonus: lv <= 1 ? -6 : -2});
  const need = (UKQ[q] || UKQ['']).map(t => { const [, se] = degree(t, ch); return mod(rpc + se, 12); });
  const allow = new Set(need.concat([rpc, mod(rpc + 7, 12)]));
  for (const v of Object.values(ch.iv || {})) if (v) allow.add(mod(rpc + v[1], 12));          // solo notas del acorde
  const fs = [...Array(13).keys()];
  for (const a of fs) for (const b of fs) for (const c of fs) for (const d of fs) { const fr = [a, b, c, d], pr = fr.filter(f => f > 0);
    if (pr.length && Math.max(...pr) - Math.min(...pr) > (lv >= 3 ? 4 : 3)) continue;
    if (pr.length && Math.min(...pr) > 9) continue;
    const pcs = fr.map((f, s) => mod(UKSTR[s] + f, 12)); if (!need.every(x => pcs.includes(x)) || !pcs.every(x => allow.has(x))) continue;
    if (fr.some(f => f === 0) && pr.length && Math.max(...pr) > 5) continue;
    cands.push({fr, bonus: 0}); }
  let best = null, bs = 1e9;
  for (const c of cands) { const pr = c.fr.filter(f => f > 0), avg = pr.length ? pr.reduce((x, y) => x + y) / pr.length : 0, span = pr.length ? Math.max(...pr) - Math.min(...pr) : 0;
    const dist = new Set(c.fr.map((f, s) => f > 0 ? f : null).filter(v => v !== null)).size;   // trastes distintos ≈ dedos
    const sc = c.bonus + (prev ? Math.abs(avg - prev.avg) * 0.6 : 0) + (P && P.pos != null && P.pos >= 0 ? Math.abs(avg - P.pos - 1) * 0.6 : avg * 0.4) + span * 0.5 + dist * 0.3 - c.fr.filter(f => f === 0).length * (lv >= 2 ? 0 : 0.4);
    if (sc < bs) { bs = sc; best = {fr: c.fr, avg}; } }
  const notes = best.fr.map((f, s) => ({s, f, p: gSpell(ch, UKSTR[s] + f)})).sort((x, y) => x.p.m - y.p.m);
  return {ps: notes.map(n => n.p), fr: notes.map(n => [n.s, n.f]), avg: best.avg};
}                    // E1 A1 D2 G2 (al aire)
// bajo de 5 y 6 cuerdas: la digitación nueva solo se usa si es más cómoda que la de 4 cuerdas; si no, la de 4 en las cuerdas E-A-D-G
function tabFrets(notes, pos, lv, STR) {
  if ((STR && STR !== BASSI.strings) || BASSI.strings === BSTR) return tabFrets1(notes, pos, lv, STR);   // la TAB de la partitura y el mástil usan la misma regla
  const S = BASSI.strings, off = S.indexOf(28), r5 = tabFrets1(notes, pos, lv, S);
  if ((notes || []).some(n => !n.fr && n.ps && n.ps.length && Math.min(...n.ps.map(q => q.m)) - BDS(n.art) < 28)) return r5;   // hay notas por debajo del E
  const r4 = tabFrets1(notes, pos, lv, BSTR), m4 = new Map();
  for (const [n, q] of r4) m4.set(n, q && [q[0] + off, q[1]].concat(q.length > 2 ? [q[2].map(e => [e[0] + off, e[1]])] : []));
  const span = r => { const fs = notes.map(n => r.get(n)).filter(q => q && q.length < 3 && q[1] > 0).map(q => q[1]); return fs.length ? Math.max(...fs) - Math.min(...fs) : 0; };
  const one5 = span(r5) <= 3, one4 = span(m4) <= 3;
  if (one5 !== one4) return one5 ? r5 : m4;            // la que cabe en una caja de 4 trastes gana siempre
  return fingScore(notes, r5) < fingScore(notes, m4) - 0.75 ? r5 : m4;
}
// lo cómoda que es una digitación (menos es mejor): distancia entre trastes, saltos, cambios de caja dentro de un acorde, la tónica fuera de su sitio
function fingScore(notes, r) {
  const fs = []; let pf = null, jumps = 0, moves = 0, viol = 0, box = null, lo = null, hi = null, mid = 0;
  for (const n of notes) { const q = r.get(n); if (!q) continue; const f = q[1]; if (!f) continue;
    fs.push(f); if (pf !== null) { const d = Math.abs(f - pf); moves += d; if (d > 4) jumps++; } pf = f;
    if (n.rt) box = n.rt === 'm' ? [f, f + 3] : [f - 1, f + 2]; else if (box && (f < box[0] || f > box[1])) viol++;
    if (lo === null || f < hi - 3 || f > lo + 3) { if (lo !== null && !n.cc) mid++; lo = f; hi = f; } else { lo = Math.min(lo, f); hi = Math.max(hi, f); } }
  return fs.length ? (Math.max(...fs) - Math.min(...fs)) + jumps * 2 + moves * 0.05 + Math.max(...fs) * 0.15 + viol + mid * 1.5 : 0;
}
// bajo: dos pasadas; en la segunda, cada nota repetida prefiere el sitio donde más veces se tocó en la primera (la misma nota, en el mismo sitio)
function tabFrets1(notes, pos, lv, STR) {
  STR = STR || BSTR; const BASSY = STR.includes(28) && STR.includes(43) && STR.every((v, i) => !i || v - STR[i - 1] === 5);
  if (!BASSY || (STR.length === 4 && (notes || []).some(n => n.keepf))) return tabFretsDP(notes, pos, lv, STR, null, false, true);   // 4 cuerdas: la digitación de siempre (la del consejo impreso)
  // 1) una línea que cabe en una caja de 4 trastes (la de su escala) se toca entera ahí, sin mover la mano
  const seq0 = notes.filter(n => !n.wrapIn && !n.fr);
  if ((lv || 1) >= 2 && seq0.length) { const r0 = tabFretsDP(notes, pos, lv, STR, null, true); const fs = seq0.map(n => r0.get(n)).filter(q => q && q.length < 3 && q[1] > 0).map(q => q[1]);
    if (!fs.length || Math.max(...fs) - Math.min(...fs) <= 3) return r0; }
  // 2) si no cabe: bloques de acorde (la tónica con el dedo 1 en menor y con el 2 en mayor) que se mueven con cada acorde
  const r1 = tabFretsDP(notes, pos, lv, STR, null);
  const cnt = new Map(); for (const [n, q] of r1) { if (!q || q.length > 2 || !q[1]) continue; const k = n.ps.map(p => p.m).join(','), w = q[0] + ':' + q[1];
    const c = cnt.get(k) || new Map(); c.set(w, (c.get(w) || 0) + 1); cnt.set(k, c); }
  const pref = new Map(); for (const [k, c] of cnt) if (c.size > 1) pref.set(k, [...c.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  if (!pref.size) return r1;
  const r2 = tabFretsDP(notes, pos, lv, STR, pref);
  return fingScore(notes.filter(n => !n.wrapIn && !n.fr), r2) <= fingScore(notes.filter(n => !n.wrapIn && !n.fr), r1) + 0.5 ? r2 : r1;
}
function tabFretsDP(notes, pos, lv, STR, PREF, ONEBOX, LEGACY) {
  STR = STR || BSTR;
  const BASSY = STR.includes(28) && STR.includes(43) && STR.every((v, i) => !i || v - STR[i - 1] === 5);   // bajo de 4, 5 o 6 cuerdas
  const NEWF = BASSY && !LEGACY;   // reglas nuevas de digitación (cajas, tónica, la misma nota en el mismo sitio)          // lv 1: prioriza cuerdas al aire; lv ≥ 2: posiciones cerradas en cajas de 4 trastes                    // digitación: posición cómoda y pocos saltos (programación dinámica)
  const seq = notes.filter(n => !n.wrapIn && !n.fr); const cost = [], cx = new Map();
  const cand0 = n => { const c = cand(n); if (!n.sn) return c; const st = (BASSY ? STR.indexOf(43) + 1 : STR.length) - n.sn, k = c.filter(q => q[0] === st); return k.length ? k : c; };   // cuerda fijada con str (si se puede)
  const cand = n => { const bd = BDS(n.art);                 // bend: se pisa un tono por debajo de la nota escrita
    const ms = n.ps.map(q => q.m - bd).sort((a, b) => a - b), m = ms[0], c = [];
    for (let s = 0; s < STR.length; s++) { const f = m - STR[s]; if (f < 0 || f > 19) continue;
      // dobles cuerdas (y notas múltiples): cada nota superior en una cuerda más aguda, dentro de un palmo de 4 trastes
      const ex = []; let ss = s, ok = true, xc = 0;     // xc: coste del palmo y de las sextas en cuerdas contiguas
      for (const mm of ms.slice(1)) { let got = null;
        for (let t = ss + 1; t < STR.length; t++) { const ff = mm - STR[t]; if (ff >= 0 && ff <= 19 && [f, ...ex.map(e => e[1])].every(g => !g || !ff || Math.abs(g - ff) <= 4)) {
          const iv = mod(mm - ms[ex.length], 12), d = Math.abs(ff - f) + (t - ss - 1) * 1.5 + ((iv === 8 || iv === 9) && t === ss + 1 ? 3 : 0);   /* sextas: saltando una cuerda */ if (!got || d < got[2]) got = [t, ff, d]; } }
        if (!got) { ok = false; break; } xc += got[2]; ex.push(got.slice(0, 2)); ss = got[0]; }
      if (ok) { c.push(ex.length ? [s, f, ex] : [s, f]); cx.set(c[c.length - 1], xc * 0.6); } }
    return c.length ? c : [[0, Math.max(0, m - STR[0])]]; };
  const C = seq.map(cand0); const box = (lv || 1) >= 2;
  // estado = (nota elegida, posición de la mano p: el índice en el traste p, el meñique en p+3). Cambiar de posición cuesta.
  const P0 = [...Array(17).keys()].map(i => i + 1);
  const fc = (s, f) => (box ? f * 0.03 : f * 0.09) + (f > 9 ? (f - 9) * (box ? 0.25 : 0.5) : 0) + (box && f === 0 ? 0.9 : 0)
    + (pos != null && f ? (Math.max(0, pos - 1 - f) + Math.max(0, f - pos - 3)) * 0.9 : 0)
    + (pos != null && !f && pos > 3 ? 3.2 : 0);   // posición: trastes pos-1 (estirando el índice) … pos+3; sin cuerdas al aire por encima del traste 3
  const fits = (f, p, ex) => (f === 0 || (f >= p && f <= p + 3)) && (!ex || ex.every(e => e[1] === 0 || (e[1] >= p - 1 && e[1] <= p + 4)));
  let prev = new Map();                               // clave 'k|p' → {c, bk}
  C.forEach((cs, i) => {
    const cur = new Map();
    cs.forEach(([s, f, ex], k) => P0.forEach(p => {
      if (!fits(f, p, ex)) return;
      const sa = seq[i].art, base = fc(s, f) + (cx.get(cs[k]) || 0) + (NEWF && box && !ONEBOX && seq[i].rt && f > 0 ? Math.abs(p - (seq[i].rt === 'm' ? f : f - 1)) * 1.5 : 0)   // tónica: menor, dedo 1; mayor, dedo 2
        + (PREF && f > 0 && PREF.has(seq[i].ps.map(q => q.m).join(',')) && PREF.get(seq[i].ps.map(q => q.m).join(',')) !== s + ':' + f ? 1.6 : 0) + (sa === 'P' && s < STR.length - 2 ? 3 : 0) + (sa === 'T' && s === STR.length - 1 ? 1.5 : 0);   // slap: pop en D/G, pulgar en E/A/D
      if (!i) { cur.set(k + '|' + p, {c: base + (f ? 0 : 0), bk: null}); return; }
      let best = 1e9, bk = null;
      for (const [key, v] of prev) { const [k0, p0] = key.split('|').map(Number); const [s0] = C[i - 1][k0];
        const f0 = C[i - 1][k0][1], m0 = seq[i - 1].ps[0].m - BDS(seq[i - 1].art), m1 = seq[i].ps[0].m - BDS(seq[i].art);   // bend: cuenta la nota pisada
        const crawl = s === s0 && f && f0 && Math.abs(f - f0) <= 2 && Math.abs(m1 - m0) <= 2;      // paso cromático por la misma cuerda: la mano se arrastra un traste
        const shift = p0 === p ? 0 : ((box ? 2.4 : 1.4) + Math.abs(p - p0) * 0.3) * (crawl ? 0.35 : 1) * (NEWF && box ? (ONEBOX ? 40 : seq[i].cc ? 1.2 : 3.5) : 1);   // bajo: la mano se queda en su caja y cambia de caja con el acorde
        const oct = BASSY && Math.abs(m1 - m0) === 12 && Math.abs(s - s0) === 2 && Math.abs(f - f0) === 2 ? -3 : 0;   // bajo: octava = dos cuerdas y dos trastes arriba
        const lig = seq[i].art && 'hp/'.includes(seq[i].art) && s !== s0 ? (NEWF ? 5000 : 40) : 0;   // ligados y slides: la misma cuerda (con las reglas nuevas, siempre)   // ligados y slides: la misma cuerda
        const same = m1 === m0 && s !== s0 ? 1.5 : 0;     // la misma nota repetida: la misma cuerda
        const c = v.c + shift + Math.abs(s - s0) * 0.12 + base + lig + oct + same; if (c < best) { best = c; bk = key; } }
      cur.set(k + '|' + p, {c: best, bk}); }));
    if (!cur.size) { const [s, f] = cs[0]; let best = 1e9, bk = null; for (const [key, v] of prev) if (v.c < best) { best = v.c; bk = key; }
      cur.set('0|' + Math.max(1, f || 1), {c: (i ? best : 0) + 5, bk}); }
    cost.push(cur); prev = cur; });
  const res = new Map(); if (!seq.length) return res;
  let key = [...prev.entries()].sort((x, y) => x[1].c - y[1].c)[0][0];
  for (let i = seq.length - 1; i >= 0; i--) { const k = +key.split('|')[0]; res.set(seq[i], C[i][k]); key = cost[i].get(key).bk; }
  // una nota que se repite poco después vuelve a la misma cuerda y traste, si queda a mano de las notas vecinas
  const sig = n => n.ps.map(q => q.m).join(',') + (BDS(n.art) ? n.art : ''), lig = n => n && n.art && 'hp/'.includes(n.art);   // una nota con bend no es la misma que la nota real
  for (let i = 1; i < seq.length; i++) for (let j = i - 1; j >= Math.max(0, i - (NEWF ? 64 : 6)); j--) { if (seq[i].sn) break; if (sig(seq[j]) !== sig(seq[i])) continue;   // una nota con cuerda fijada (str) no se mueve
    const a = res.get(seq[j]), b = res.get(seq[i]); if (!a || !b || a[0] === b[0] || lig(seq[i]) || lig(seq[i + 1])) break;
    const near = [seq[i - 1], seq[i + 1]].filter(Boolean).map(n => res.get(n)).every(r => !r || !r[1] || !a[1] || Math.abs(r[1] - a[1]) <= 4);
    if (near) res.set(seq[i], a); break; }
  // la continuación de una nota ligada desde el final del bucle usa la misma cuerda
  notes.filter(n => n.wrapIn).forEach(n => { const src = seq[seq.length - 1]; if (src) res.set(n, res.get(src)); });
  return res;
}
function layoutBass(P, o) { return layoutStr(P, o, P.inst === 'db' ? DBI : BASSI); }
// bajo de 5 cuerdas (B grave) o de 6 (B grave y C aguda): la TAB y la digitación usan esas cuerdas, y las notas por debajo del E ya no suben de octava
function setBassStrings(n) { BASSI.strings = n === 6 ? [23, 28, 33, 38, 43, 48] : n === 5 ? [23, 28, 33, 38, 43] : BSTR; BASSLOW = BASSI.strings[0]; return BASSI.strings; }
const BASSI = {hand: 'bs', strings: BSTR, clef: 'bass', name: 'bass'}, DBI = {hand: 'bs', strings: BSTR, clef: 'bass', name: 'db', staffOnly: true, nov: true}, GTRI = {hand: 'gt', strings: GSTR, clef: 'treble', name: 'gtr'};
const UKEI = {hand: 'gt', strings: UKSTR, clef: 'treble', name: 'uke', wr: 0};
const TPTI = {hand: 'tp', strings: [0], clef: 'treble', name: 'tpt', wr: 0, staffOnly: true};   // trompeta en Sib: se escribe en notas escritas; sin TAB, con pistones debajo
// pistones de la trompeta (nota escrita MIDI → pistones; '0' = al aire)
const VALVES = {54: '123', 55: '13', 56: '23', 57: '12', 58: '1', 59: '2', 60: '0', 61: '123', 62: '13', 63: '23', 64: '12', 65: '1', 66: '2', 67: '0', 68: '23', 69: '12', 70: '1', 71: '2', 72: '0', 73: '12', 74: '1', 75: '2', 76: '0', 77: '1', 78: '2', 79: '0', 80: '23', 81: '12', 82: '1', 83: '2', 84: '0', 85: '12', 86: '1', 87: '2', 88: '0'};          // el ukelele se escribe como suena
// tresillos (compás 4/4T): grupos de un pulso con corcheas o negras de tresillo → número 3 (6 si hay seisillos)
function tripGroups(bar, n) { const out = [];
  if (MIXM) {      // 4/4X: un pulso (12) es de tresillo si algo empieza fuera de la rejilla de semicorcheas o dura 2/4/8; negras de tresillo: medio compás
    const top_ = fs => { const ns = fs.filter(f => f.k === 'n' && f.pos); return Math.max(8, ns.length ? Math.max(...ns.map(f => (f.up !== false && f.sy != null && BMf(f.d)) ? f.sy : Math.max(...f.pos) + 1)) : 6); };
    const isT = f => (f.s % 12) % 3 !== 0 || f.d === 2 || f.d === 4 || f.d === 8;
    for (let h = 0; h < n / 24; h++) { const hs = bar.filter(f => (f.s % n) >= h * 24 && (f.s % n) < h * 24 + 24);
      if (hs.some(f => f.d === 8 && (f.s % 24 === 8 || f.s % 24 === 16 || (f.s % 12 === 0 && hs.some(g => g.d === 8 && g.s === f.s + 8)))) && hs.every(f => (f.s % 24) % 8 === 0 && f.d % 8 === 0)) { out.push({fs: hs, top: top_(hs), num: '3', br: 1}); continue; }
      for (let b = h * 2; b < h * 2 + 2; b++) { const fs = bar.filter(f => (f.s % n) >= b * 12 && (f.s % n) < b * 12 + 12);
        if (!fs.some(isT)) continue;
        out.push({fs, top: top_(fs), num: fs.every(f => f.d === 2) && fs.length === 6 ? '6' : fs.some(f => f.d === 2) && !fs.some(f => f.d === 4 || f.d === 8) ? '6' : '3'}); } }
    return out; }
  for (let b = 0; b < n / 6; b++) { const fs = bar.filter(f => (f.s % n) >= b * 6 && (f.s % n) < b * 6 + 6);
    if (!fs.some(f => f.d === 2 || f.d === 4 || f.d === 1)) continue;
    const ns = fs.filter(f => f.k === 'n' && f.pos); const top = ns.length ? Math.max(...ns.map(f => (f.up !== false && f.sy != null && f.d < 6) ? f.sy : Math.max(...f.pos) + 1)) : 6;
    out.push({fs, top: Math.max(top, 8), num: fs.some(f => f.d === 1) && !fs.some(f => f.d === 2 || f.d === 4) ? '6' : '3'}); }
  return out; }
function layoutStr(P, o, I) {
  if (P.mel && !P.tpt) P = melGrid(P);
  o = o || {}; const NS = I.strings.length;
  const X = expand(P, {tr: o.tr || 0});
  const {nb, n, M} = X, sp = o.sp || 5.4, W = o.W || 480, ki = keyInfo(X.key), ks = ki.fifths; TRIPM = !!M.trip || !!M.x; MIXM = !!M.x; FINEM = !!M.fine;
  const b0 = o.bars ? o.bars[0] : 0, b1 = o.bars ? o.bars[1] : nb, first = b0 === 0, last = b1 === nb, nbs = b1 - b0;
  const inSys = s => s >= b0 * n && s < b1 * n;
  const items = [], G = (x, y, cp, size) => items.push(['g', x, y, cp, size || 4 * sp]), L = (x1, y1, x2, y2, w) => items.push(['l', x1, y1, x2, y2, w]);
  const PO = pts => items.push(['p', pts]), DOT = (x, y, r) => items.push(['o', x, y, r]), TX = (x, y, t, size, bold) => items.push(['t', x, y, t, size, bold ? 1 : 0]);
  const hw = sp * 1.18;
  const RHY = !!(o.rhythm || o.rhythmOnly);   // ritmo sin alturas: una línea, cabezas en el centro (vistas TAB y mástil de la app)
  const WR = I.wr == null ? 12 : I.wr, notes = (X.hands[I.hand] || []).map(nt => Object.assign({}, nt, {ps: nt.ps.map(p => spell(p.l, p.m + WR)), snd: nt.ps}));   // guitarra y bajo: escrito una octava arriba; ukelele: como suena
  const frets = I.staffOnly ? new Map() : tabFrets(notes.map((nt, i) => Object.assign({}, nt, {ps: nt.snd, _i: i})), P.pos, P.lv, I.strings);
  const fretOf = new Map(); [...frets.entries()].forEach(([k, v]) => fretOf.set(k._i, v));
  // eje horizontal
  const x0 = sp * 0.4; let x = x0 + sp * 4.2; const xClef = x0 + sp * 0.9;
  const xKey = x; x += Math.abs(ks) * sp * 1.05 + (ks ? sp * 0.8 : 0);
  const two = M.sig[0] > 9, xTime = x + sp * 0.2; if (first) x += sp * (two ? 4.0 : 3.0);
  const xRep = x; if (first) x += sp * 1.6; else x += sp * 0.4;
  const endw = sp * 1.6, barGap = sp * 1.5, pad = sp * 1.9;
  const SEG = (P.seg || []).filter(b => b > b0 && b < b1), segW = P.nanny ? sp * 7.6 : sp * 3.2;      // varios ejercicios en una línea: :||: entre ellos
  const usable = W - x - endw - pad - (nbs - 1) * barGap - sp * 0.8 - SEG.length * segW, slotw = usable / (nbs * n);
  const slotX = [], barX = {};
  const barStart = b => b === b0 ? slotX[b0 * n] - pad * 0.8 : barX[b], barEnd = b => b + 1 < b1 ? barX[b + 1] : W - endw;
  // figuras
  const keyAcc = {}; (ks > 0 ? ORD_S.slice(0, ks) : ORD_F.slice(0, -ks)).split('').forEach(l => keyAcc[l] = ks > 0 ? 1 : -1);
  const notesI = notes.map((nt, i) => Object.assign(nt, {_i: i}));
  const bars = figures(notesI, nb, n, M);
  // figures pierde la referencia a la nota original: la recuperamos por la altura y el inicio
  const srcAt = new Map(); notesI.forEach(nt => { for (let i = nt.s; i < nt.s + nt.d + (nt.wrap || 0); i++) srcAt.set(i % (nb * n), nt); });
  let lo = 0, hi = 8;
  const fgLv = q => Math.max(Math.max(...q.pos) + 2, q.up && q.sy != null ? q.sy + 1.5 : 0, 9.5,       // altura de la digitación: por encima de plicas, articulaciones y ligaduras
    q.art && '>sat^'.includes(q.art) && q.up === false ? Math.max(...q.pos) + (q.art === 'a' ? 7.6 : q.art === 's' || q.art === 't' ? 4.2 : 5.9) : 0,
    (q.tie || q.tieIn) && q.up === false ? Math.max(...q.pos) + 4.4 : 0);
  _BFS = {}; if (P.imp) notesI.forEach(nt => (nt.ps || []).forEach(q => { if (q && q.a) _BFS[mod(q.m, 12)] = q.a; }));
  let _low = 0, _rai = 0; if (P.imp) notesI.forEach(nt => (nt.ps || []).forEach(q => { if (!q) return; const d = (q.a || 0) - (keyAcc[q.l] || 0); if (d < 0) _low++; else if (d > 0) _rai++; }));   // alteraciones respecto a la armadura
  for (const bar of bars) { const state = {};
    for (const f of bar) { if (f.k !== 'n') continue;
      _BFF = !!P.imp && (/^(F|Bb|Eb|Ab|Db|Gb|Dm|Gm|Cm|Fm|Bbm|Ebm)$/.test(P.key || '') || (_low > 0 && _rai === 0));
      if (BSTY(P, o) !== 'grace' && P.inst === 'fs' && BDS(f.art) > 0 && !f._bt) { f._bt = f.ps; f.ps = f.ps.map((p, i) => (f.art === 'O' || f.art === 'o') && i > 0 ? p : bendFrom(p, BDS(f.art))); }   // nota pisada en el pentagrama
      f.pos = f.ps.map(p => posOf(p, I.clef)); f.src = srcAt.get(f.s);
      f.accs = f.ps.map(p => { const k = p.l + p.o; const cur = k in state ? state[k] : (keyAcc[p.l] || 0); if (!f.cont && f.art !== 'x') state[k] = p.a; return (f.cont || (cur === p.a && !(P.cacc && (P.cacc.includes(f.s) || P.cacc.includes(f.s + ':' + p.l))))) ? null : p.a; });   // 22/11/2026 (auditoría): ni las notas fantasma ni las ligadas desde el compás anterior cambian las alteraciones del compás
      if (RHY) { f.pos = [4]; f.accs = [null]; }
      lo = Math.min(lo, Math.min(...f.pos) - 1); hi = Math.max(hi, Math.max(...f.pos) + 1); } }
  for (const bar of bars) { let grp = [], beat = -1;
    const flush = () => { if (grp.length) { const all = grp.flatMap(f => f.pos); const up = (Math.max(...all) - 4) <= (4 - Math.min(...all)); grp.forEach(f => { f.up = up; f.grp = grp.length > 1 ? grp : null; }); } grp = []; };
    for (const f of bar) { const b = BIX(M, f.s % n), bm = f.k === 'n' && BMf(f.d);
      if (f.k === 'r' && BMf(f.d) && b === beat) continue;
      if (!bm || b !== beat) flush(); if (bm) { grp.push(f); beat = b; } else { beat = -1; if (f.k === 'n') { grp.push(f); flush(); } } }
    flush();
    for (const f of bar) { if (f.k !== 'n' || DURf(f.d)[0] === 'w') continue;
      if (f.grp) { if (f.grp._y === undefined) { const all = f.grp.flatMap(g => g.pos); const sx = f.grp.some(g => H16f(g.d));
          f.grp._y = f.up ? Math.max(Math.max(...all) + 7, 4 + (sx ? 1 : 0)) : Math.min(Math.min(...all) - 7, 4 - (sx ? 1 : 0)); } f.sy = f.grp._y; }
      else f.sy = f.up ? Math.max(Math.max(...f.pos) + 7, 4) : Math.min(Math.min(...f.pos) - 7, 4);
      lo = Math.min(lo, f.sy - 1); hi = Math.max(hi, f.sy + 1); }
    restsInBeams([bar]); for (const f of bar) if (f.k === 'n' && f.sy !== undefined) { lo = Math.min(lo, f.sy - 1); hi = Math.max(hi, f.sy + 1); }
    if (TRIPM) for (const g of tripGroups(bar, n)) hi = Math.max(hi, g.top + 4.2);
    for (const f of bar) if (f.k === 'n' && f.fg) hi = Math.max(hi, fgLv(f) + 4 + (bar.some(q => 'DUm'.includes(q.art || '#')) ? 4 : 0));
    if (P.bow) for (const f of bar) if (f.k === 'n' && P.bow[f.s]) hi = Math.max(hi, f.fg ? fgLv(f) + 7.5 : 12.5);   // 02/12/2026: el signo de arco va encima de la digitación, sin solaparse
    if (P.plb) for (const f of bar) if (f.k === 'n' && f.fg && bar.some(q => P.plb[q.s] && q.fg)) hi = Math.max(hi, fgLv(f) + 8.5);   // contrabajo: posición (½, I, II…) encima de la digitación
    for (const f of bar) if (f.k === 'n' && f.art === 'v' && P.inst === 'fs') hi = Math.max(hi, Math.max(...f.pos) + 4.5, f.up && f.sy != null ? f.sy + 2.5 : 0, f.fg ? fgLv(f) + 7.5 : 0);
    for (const f of bar) if (f.k === 'n' && f.art && '>sat^'.includes(f.art)) { const k = (f.art === 'a' ? 6.6 : 5) + (f.tie || f.tieIn ? 1.8 : 0); if (f.up === false || (I.staffOnly && f.art === '^')) hi = Math.max(hi, Math.max(...f.pos) + k); else lo = Math.min(lo, Math.min(...f.pos) - k); } }
  // espaciado horizontal: pentagrama, TAB y cifrado comparten columnas
  { const N = nbs * n, Le = new Array(N).fill(0), Re = new Array(N).fill(0), occ = new Array(N).fill(false);
    const tz = sp * (NS > 4 ? 1.3 : 1.45) * (o.big ? 1.45 : 1) * (o.big ? 1.05 : 0.95);
    for (const bar of bars.slice(b0, b1)) for (const f of bar) { const c = f.s - b0 * n, ghost = f.art === 'x';
      const e = figExt(ghost ? Object.assign({}, f, {accs: f.accs.map(() => null)}) : f, sp, hw, n); if (!e) continue; occ[c] = true;
      let [l, r] = e;
      if (f.k === 'n' && !f.cont) { const src = f.src, fr = src && (src.fr ? null : fretOf.get(src._i));
        const nums = src && src.fr ? src.fr.map(q => q[1]) : fr ? [fr[1], ...(fr[2] || []).map(q => q[1])] : [];
        const tw = Math.max(0, ...nums.map(v => String(ghost ? 'x' : v).length)) * 0.62 * tz * +(o.tabk || P.tabk || 1) + tz * 0.45;   // 22/11/2026 (auditoría): el ancho real de los números de la TAB (más grandes en impro)
        if (nums.length) { l = Math.max(l, tw / 2 - hw / 2); r = Math.max(r, hw / 2 + tw / 2); }
        if (f.fg) { const fw = 0.6 * sp * 1.55 * String(f.fg).length; l = Math.max(l, fw / 2 - hw / 2); r = Math.max(r, hw / 2 + fw / 2); }
        if (I.staffOnly && P.vlv !== 0 && !I.nov && f.ps && f.ps.length) { const v = (P.vfx && P.vfx[f.s + b0 * 0]) || VALVES[f.ps[0].m]; if (v) { const ch = v === '0' ? 1 : 2 * v.length - 1, vs = tz * (v.length > 2 ? 0.8 : 0.9), vw = ch * 0.56 * vs + sp * 0.7;
          l = Math.max(l, vw / 2 - hw / 2); r = Math.max(r, hw / 2 + vw / 2); } }
        if (BDS(f.art) && P.inst === 'fs' && GRB(f.art) && BSTY(P, o) === 'paren') r = Math.max(r, hw / 2 + tz * 2.6 + sp * 2.6);
        else if (BDS(f.art) && P.inst === 'fs' && GRB(f.art) && BSTY(P, o) === 'arrow') r = Math.max(r, hw / 2 + tz * (f.art === 'Y' || f.art === 'W' ? 4.2 : f.art === 'G' ? 3.6 : 2.6));
        else if (BDS(f.art) && P.inst === 'fs' && GRB(f.art)) { l = Math.max(l, hw / 2 + sp * 2.7 + (f.accs.some(a => a !== null) ? sp * 1.2 : 0) + sp * 1.0); if (f.art === 'Y') r = Math.max(r, hw / 2 + tz * 4.2); }
        else if (f.art === 'c' && P.inst === 'fs') r = Math.max(r, hw / 2 + tz * 2.2);   /* 23/11/2026: curl de ¼ */
        else if (BDS(f.art)) r = Math.max(r, hw / 2 + tz * (f.art === 'Y' || f.art === 'Z' || f.art === 'W' ? 4.2 : f.art === 'G' ? 3.6 : 2.6));
        if (f.art && 'QRwF'.includes(f.art)) r = Math.max(r, hw / 2 + tz * (f.art === 'Q' ? 2.4 : 3.2));
        if (f.art === 'H') { l = Math.max(l, tw / 2 - hw / 2 + tz * 0.62); r = Math.max(r, hw / 2 + tw / 2 + tz * 0.62); }
        if ((f.art === '/' && src && src.fr) || f.art === 'L') l = Math.max(l, tw / 2 - hw / 2 + tz * 1.4); }
      Le[c] = Math.max(Le[c], l); Re[c] = Math.max(Re[c], r); }
    const chs = X.cs.filter(c => inSys(Math.max(0, c.s))).map(c => [Math.max(0, c.s) - b0 * n, chordW(c.sym, o.big ? sp * 3.4 : sp * 2.3) - sp * 0.2]);
    const Sp = spaceCols({N, n, sp, U: usable, pad, barGap, L: Le, R: Re, occ, chords: chs, alpha: (o.tabk || P.tabk || (typeof BOOK_KIND !== 'undefined' && BOOK_KIND === 'improv')) ? 0.5 : 1});
    for (let i = 0; i < nb * n; i++) { const b = Math.floor(i / n) - b0; slotX.push(x + pad + (i - b0 * n) * slotw + b * barGap); }
    let xx = x + Sp.lead; for (let c = 0; c < N; c++) { slotX[b0 * n + c] = xx; xx += Sp.g[c] + ((c + 1) % n === 0 ? barGap : 0); }
    for (let b = b0 + 1; b < b1; b++) barX[b] = slotX[b * n] - Sp.Lbar((b - b0) * n); o._crowd = Sp.crowd;
    for (const sb of SEG) { for (let i = sb * n; i < b1 * n; i++) slotX[i] += segW; for (let b = sb + 1; b < b1; b++) barX[b] += segW; barX[sb] += segW / 2; } }
  // vertical: TAB abajo, pentagrama arriba, cifrado encima
  const TK = +(o.tabk || P.tabk || 1);   // tamaño de los números de la TAB (1 = normal; libro de improvisación: más grande, para leer mejor)
  const BIG = !!o.big, tsp = sp * (NS > 4 ? 1.3 : 1.45) * (BIG ? 1.45 : 1), tabH = (NS - 1) * tsp, yTab = sp * 1.6 + (P.slap ? sp * 2.4 : 0) + (bars.slice(b0, b1).some(bar => bar.some(f => f.art && 'QRwF'.includes(f.art))) ? sp * 1.9 : bars.slice(b0, b1).some(bar => bar.some(f => f.art && 'HAIN'.includes(f.art))) ? sp * 0.9 : 0);
  const hasDyn = I.staffOnly ? X.dyn.marks.some((mk, i) => { if (inSys(mk.s)) return true; if (mk.m !== '<' && mk.m !== '>' || mk.s >= b0 * n) return false; const nx = X.dyn.marks.slice(i + 1).find(q => q.s > mk.s); return !nx || nx.s > b0 * n; }) : X.dyn.marks.length > 0;
  const VS = tsp * 0.9, VOFF = sp * 0.9 + VS * 0.74, loE = Math.min(lo, -1);   // trompeta: pistones justo bajo la nota más grave; dinámicas debajo de los pistones
  const yS = (I.staffOnly && P.vlv !== 0) ? sp * 1.2 + (hasDyn ? sp * 3.0 : 0) + (I.nov ? sp * 0.6 : VOFF) - loE * sp / 2
    : yTab + tabH + Math.max(sp * (I.staffOnly ? 4.2 : P.imp ? (bars.slice(b0, b1).some(bar => bar.some(f => f.art && 'bqvhp/GJNOoKc'.includes(f.art))) ? 4.3 : 3.3) : 5.5), Math.max(0, -lo) * sp / 2 + sp * (I.staffOnly ? 1.6 : 2.2),
        P.imp && !I.staffOnly && bars.slice(b0, b1).some(bar => bar.some(f => BDS(f.art))) ? Math.max(0, -Math.min(lo, ...bars.slice(b0, b1).flat().filter(f => f.k === 'n' && f.up === false && f.sy != null).map(f => f.sy))) * sp / 2 + sp * 3.3 : 0) + (hasDyn && P.imp && !I.staffOnly ? sp * 2.2 : 0);   /* solo improvisación (los otros libros publicados no cambian) · 22/11/2026: «full» no choca con las barras de las plicas hacia abajo · 23/11/2026: el comentario se tragaba el sitio de las dinámicas */
  const LBL = P.lbl || null, hasLbl = !!LBL && Object.keys(LBL).some(b => +b >= b0 && +b < b1);      // rótulos por compás, encima del cifrado
  const H = yS + 4 * sp + Math.max(0, hi - 8) * sp / 2 + sp * (BIG ? 4.6 : 3.4) + (hasLbl ? sp * 2.8 : 0) + (bars.some(bar => bar.some(f => 'DUm'.includes(f.art || '#'))) ? sp * 2 : 0);
  const Y = pos => yS + pos * sp / 2, TY = s => yTab + s * tsp;          // s: 0=E (abajo) … 3=G (arriba)
  for (let p = 0; p <= 8; p += 2) if (!RHY || p === 4) L(x0, Y(p), W, Y(p), RHY ? 0.8 : 0.55);
  const SO = !!I.staffOnly, VLV = SO && P.vlv !== 0 && !I.nov;
  if (!SO) for (let s = 0; s < NS; s++) L(x0, TY(s), W, TY(s), 0.5);
  const SA = RHY ? 2 : 0, SB = RHY ? 6 : 8;
  L(x0, Y(SA), x0, Y(SB), 0.9); if (!SO) L(x0, TY(0), x0, TY(NS - 1), 0.9);
  if (RHY) {} else if (I.clef === 'bass') G(xClef, Y(6), 0xE062); else { G(xClef, Y(2), I.wr === 0 ? 0xE050 : 0xE052); }   // ukelele: clave de sol sin 8
  if (!SO) ['T', 'A', 'B'].forEach((c, i) => TX(xClef + sp * 1.0, yTab + tabH / 2 + (1 - i) * tsp * 1.15 - tsp * 0.35, c, tsp * ((TK > 1 || (typeof BOOK_KIND !== 'undefined' && BOOK_KIND === 'improv')) ? 1.12 : 0.95), 1));   // 22/11/2026 P5
  const kpos = ks > 0 ? SHARPS : FLATS;
  if (!RHY) for (let i = 0; i < Math.abs(ks); i++) G(xKey + i * sp * 1.05, Y(kpos[i] - (I.clef === 'bass' ? 2 : 0)), ks > 0 ? 0xE262 : 0xE260);
  const digits = (v, xx, y) => { const t = String(v); t.split('').forEach((d, i) => G(xx + i * sp * 1.9, y, 0xE080 + +d)); };
  if (P.nanny && M.sig[0] === 4 && M.sig[1] === 4) G(xTime, Y(4), 0xE08A); else if (first) { digits(M.sig[0], xTime, Y(6)); digits(M.sig[1], xTime + (two ? sp * 0.95 : 0), Y(2)); }
  const rep = (xx, start, ya, yb, dots) => { if (start) { L(xx, ya, xx, yb, 1.8); L(xx + sp * 0.55, ya, xx + sp * 0.55, yb, 0.6); dots.forEach(y => DOT(xx + sp * 1.05, y, sp * 0.2)); }
    else { L(xx - 0.9, ya, xx - 0.9, yb, 1.8); L(xx - sp * 0.65, ya, xx - sp * 0.65, yb, 0.6); dots.forEach(y => DOT(xx - sp * 1.15, y, sp * 0.2)); } };
  const dS = [Y(3), Y(5)], dT = [yTab + tabH / 2 - tsp * 0.5, yTab + tabH / 2 + tsp * 0.5];
  if (first && !P.nanny) { rep(xRep, true, Y(SA), Y(SB), dS); if (!SO) rep(xRep, true, TY(0), TY(NS - 1), dT); }
  if (last && P.nanny && P.plainEnd) { L(W - 0.4, Y(SA), W - 0.4, Y(SB), 0.8); }
  else if (last && P.nanny && !P.repLast) { L(W - sp * 0.65, Y(SA), W - sp * 0.65, Y(SB), 0.6); L(W - 0.9, Y(SA), W - 0.9, Y(SB), 1.8); }
  else if (last) { rep(W, false, Y(SA), Y(SB), dS); if (!SO) rep(W, false, TY(0), TY(NS - 1), dT); } else { L(W - 0.4, Y(SA), W - 0.4, Y(SB), 0.8); if (!SO) L(W - 0.4, TY(0), W - 0.4, TY(NS - 1), 0.8); }
  for (const [bk, bx] of Object.entries(barX)) {
    if (P.nanny && SEG.includes(+bk)) {      // Nanny: doble barra fina, y la clave y el C del ejercicio siguiente
      L(bx - sp * 3.0, Y(SA), bx - sp * 3.0, Y(SB), 0.6); L(bx - sp * 2.5, Y(SA), bx - sp * 2.5, Y(SB), 0.6);
      G(bx - sp * 1.9, Y(6), 0xE062); G(bx + sp * 1.7, Y(4), 0xE08A); continue; }
    if (P.nanny && (P.repEnd || []).includes(+bk)) { L(bx - sp * 0.8, Y(SA), bx - sp * 0.8, Y(SB), 0.6); L(bx - 0.9, Y(SA), bx - 0.9, Y(SB), 1.8); [Y(3), Y(5)].forEach(y => DOT(bx - sp * 1.5, y, sp * 0.2)); if ((P.repBeg || []).includes(+bk)) { L(bx + sp * 0.35, Y(SA), bx + sp * 0.35, Y(SB), 0.6); [Y(3), Y(5)].forEach(y => DOT(bx + sp * 0.95, y, sp * 0.2)); } continue; }
    if (P.nanny && (P.repBeg || []).includes(+bk)) { L(bx - 0.9, Y(SA), bx - 0.9, Y(SB), 1.8); L(bx + sp * 0.2, Y(SA), bx + sp * 0.2, Y(SB), 0.6); [Y(3), Y(5)].forEach(y => DOT(bx + sp * 0.8, y, sp * 0.2)); continue; }
    if (SEG.includes(+bk)) { [[Y(SA), Y(SB), dS], [TY(0), TY(NS - 1), dT]].forEach(([ya, yb, dd]) => {
      L(bx - sp * 0.55, ya, bx - sp * 0.55, yb, 0.6); L(bx, ya, bx, yb, 1.8); L(bx + sp * 0.55, ya, bx + sp * 0.55, yb, 0.6);
      dd.forEach(y => { DOT(bx - sp * 1.05, y, sp * 0.2); DOT(bx + sp * 1.05, y, sp * 0.2); }); }); continue; }
    L(bx, Y(SA), bx, Y(SB), 0.8); if (!SO) L(bx, TY(0), bx, TY(NS - 1), 0.8); }
  const ledgers = (xh, pos, w) => { for (let p = -2; p >= pos; p -= 2) L(xh - sp * 0.4, Y(p), xh + w + sp * 0.4, Y(p), 0.6); for (let p = 10; p <= pos; p += 2) L(xh - sp * 0.4, Y(p), xh + w + sp * 0.4, Y(p), 0.6); };
  let PSTF = null; let prevTab = null, pmRun = null; const pmRuns = []; const fgH = {};
  for (const bar of bars.slice(b0, b1)) for (const f of bar) {
    const [kind, dots] = DURf(f.d); const xc = slotX[f.s];
    if (f.k === 'r') { PSTF = null; prevTab = null; if (f.d === n) { const bb = Math.floor(f.s / n); G((barStart(bb) + barEnd(bb)) / 2 - sp * 0.6, Y(6), REST.w); continue; }
      G(xc, Y((kind === 'w' ? 6 : 4) + (f.ry || 0)), REST[kind]); if (dots) DOT(xc + sp * 1.6, Y(5 + (f.ry || 0)), sp * 0.2); continue; }
    const hwK = kind === 'w' ? sp * 1.69 : hw, ghost = f.art === 'x';
    { const ord = f.pos.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]); const shift = new Array(f.pos.length).fill(0);
      if (f.up !== false) { let last = null; for (const [p, i] of ord) { if (last && (p - last[0] === 1 || p === last[0]) && !shift[last[1]]) shift[i] = 1; last = [p, i]; } }
      else { let last = null; for (const [p, i] of ord.slice().reverse()) { if (last && (last[0] - p === 1 || p === last[0]) && !shift[last[1]]) shift[i] = -1; last = [p, i]; } }
      const accN = ord.filter(([p, i]) => f.accs[i] !== null).reverse(); const cols = [];
      if (!ghost) for (const [p, i] of accN) { let c = cols.findIndex(lst => lst - p >= 6); if (c < 0) { cols.push(p); c = cols.length - 1; } else cols[c] = p;
        G(xc - sp * 1.15 * (c + 1) - (shift.some(v => v < 0) ? hw : 0), Y(p), ACC[f.accs[i]]); }
      for (const [p, i] of ord) { const xh = xc + shift[i] * hwK; ledgers(xh, p, hwK); if (HRM(f.art || f.oart) && !ghost) G(xh + (kind !== 'w' && f.up ? sp * 0.2 : 0), Y(p), kind === 'w' ? 0xE0D8 : kind === 'h' ? 0xE0D9 : 0xE0DB); else G(xh, Y(p), ghost ? 0xE0A9 : HEAD[kind]);
        if (dots) DOT(xc + hwK + sp * (shift.some(v => v > 0) ? 1.7 : 0.6), Y(p % 2 ? p : p + 1), sp * 0.2); }
 }
    if (kind !== 'w') { const sx = f.up ? xc + hw - 0.35 : xc + 0.35, yEnd = Y(f.sy), yStart = f.up ? Y(Math.min(...f.pos)) + sp * 0.15 : Y(Math.max(...f.pos)) - sp * 0.15;
      L(sx, yStart, sx, yEnd, 0.75); f.sx = sx;
      if (!f.grp && (kind === 'e' || kind === 's')) G(sx - 0.3, yEnd, kind === 'e' ? (f.up ? 0xE240 : 0xE241) : (f.up ? 0xE242 : 0xE243)); }
    if (f.fg) { const bi = SEG.length ? -1 : Math.floor(f.s / n); if (fgH[bi] === undefined) { const fs = (bi < 0 ? bars.slice(b0, b1).flat() : bars[bi]).filter(q => q.k === 'n' && q.fg);   // varios ejercicios: digitación a una sola altura
        fgH[bi] = Math.max(...fs.map(fgLv)) + (fs.some(q => q.accs.some(a => a !== null)) ? 1 : 0); }
      const BARM = {A: '1', B: '2', C: '4', Z: '0'}, isBar = BARM[f.fg] !== undefined;
      items.push(['t', xc + hw * 0.5, Y(fgH[bi]), isBar ? BARM[f.fg] : (P.inst === 'db' && String(f.fg) === '5' ? 'T' : String(f.fg)), sp * 1.55, 1]);
      if (isBar) L(xc + hw * 0.5 - sp * 0.45, Y(fgH[bi]) + sp * 1.5, xc + hw * 0.5 + sp * 0.45, Y(fgH[bi]) + sp * 1.5, 0.7);
      if (P.plb && P.plb[f.s] && !f.cont) items.push(['t', xc + hw * 0.5, Y(fgH[bi]) + sp * 2.5, String(P.plb[f.s]), sp * 1.45, 0]); }
    if (P.etc && P.etc[f.s] && !f.cont) items.push(['t', xc, Y(10.8) + sp * 1.2, P.etc[f.s], sp * 1.45, 0]);   // Nanny: «etc…» donde deja de escribir los signos
    if (P.bow && P.bow[f.s] && !f.cont) G(xc + hw * 0.5 - sp * 0.7, Y(f.fg && fgH[SEG.length ? -1 : Math.floor(f.s / n)] !== undefined ? fgH[SEG.length ? -1 : Math.floor(f.s / n)] + 3.6 : 10.8), P.bow[f.s] === 'D' ? 0xE610 : 0xE612, sp * 3.2);   // Nanny: signos de arco (⊓ abajo, V arriba) sobre la nota
    // articulaciones
    if (f.art && !f.cont) { const out_ = (f.up === false || (I.staffOnly && f.art === '^')) ? 1 : -1, pe = out_ > 0 ? Math.max(...f.pos) : Math.min(...f.pos); let ya = Y(pe) + out_ * sp * (f.tie || f.tieIn ? 2.2 : 1.3); const xa = xc + hw * 0.5;
      if (f.art === 'a') { DOT(xa, ya, sp * 0.22); ya += out_ > 0 ? sp * 0.45 : -sp * 0.85; }
      if ('>a'.includes(f.art)) G(xa - sp * 0.68, ya + (out_ < 0 ? -sp * 0.6 : 0), 0xE4A0, sp * 4);
      if (f.art === 's') DOT(xa, ya, sp * 0.22);
      if (f.art === 't') L(xa - sp * 0.55, ya, xa + sp * 0.55, ya, 0.9);
      if (f.art === '^') G(xa - sp * 0.6, ya, out_ > 0 ? 0xE4AC : 0xE4AD, sp * 4); }
    // técnicas de guitarra en el pentagrama (libro de improvisación): bend, slide, ligados H/P y vibrato
    if (P.inst === 'fs' && f.art && !f.cont && !SO) { const pT = Math.max(...f.pos), pB = Math.min(...f.pos);
      if (GRB(f.art) && BSTY(P, o) === 'grace') for (const pS of (f.art === 'K' ? [pT, pB] : f.art === 'O' || f.art === 'o' ? [pB] : [pT])) {   // nota de adorno (la nota pisada), con barra, ligada a la nota de llegada
        const ip = f.pos.indexOf(pS), pt = f.ps[ip]; if (!pt) continue; const q = bendFrom(pt, f.art === 'O' || f.art === 'o' ? BDS(f.art) : BDS(f.art)), gp = posOf(q, I.clef);
        const gs = sp * 2.7, gx = xc - sp * 2.4 - (f.accs.some(a => a !== null) ? sp * 1.2 : 0); ledgers(gx, gp, hw * 0.7);
        G(gx, Y(gp), 0xE0A4, gs); const ga = q.a !== (keyAcc[q.l] || 0) ? q.a : null; if (ga !== null) G(gx - sp * 0.95, Y(gp), ACC[ga], sp * 2.9);
        const sx2 = gx + hw * 0.66; L(sx2, Y(gp) + sp * 0.1, sx2, Y(gp) + sp * 2.6, 0.55);
        G(sx2 - 0.2, Y(gp) + sp * 2.6, 0xE240, gs); L(sx2 - sp * 0.55, Y(gp) + sp * 1.2, sx2 + sp * 0.75, Y(gp) + sp * 2.3, 0.55);
        const yy = Math.min(Y(gp), Y(pS)) - sp * 0.7; items.push(['c', gx + hw * 0.35, yy, xc + hw * 0.3, yy, -sp * 0.5, sp * 0.18]);
        if (f.art === 'W') { let xx = xc - sp * 0.1; const yv = Y(Math.max(pS, 8)) + sp * 1.6; for (let k = 0; k < 3; k++) { L(xx, yv, xx + sp * 0.35, yv + sp * 0.35, 0.8); L(xx + sp * 0.35, yv + sp * 0.35, xx + sp * 0.7, yv, 0.8); xx += sp * 0.7; } } }
      for (const pS of (f.art === 'K' ? [pT, pB] : f.art === 'O' || f.art === 'o' ? [pB] : [pT])) if (BDS(f.art) && (f.art === 'Y' || f.art === 'Z' || BSTY(P, o) !== 'grace')) { const x0 = xc + hw + sp * 0.35, y0 = Y(pS) + sp * 0.2, x1 = x0 + sp * 1.25, y1 = Y(pS + 3.2); let px = x0, py = y0;
        if (f.art === 'Z') { L(x0, y0, x0, y1, 0.65); PO([[x0 - sp * 0.3, y1 - sp * 0.5], [x0 + sp * 0.3, y1 - sp * 0.5], [x0, y1 + sp * 0.05]]); px = x0; py = y1;
          for (let k = 1; k <= 6; k++) { const u = k / 6, nx = x0 + (x1 - x0) * Math.sin(u * Math.PI / 2), ny = y1 + (y0 - y1) * (1 - Math.cos(u * Math.PI / 2)); L(px, py, nx, ny, 0.65); px = nx; py = ny; }
          PO([[x1 - sp * 0.3, y0 + sp * 0.5], [x1 + sp * 0.3, y0 + sp * 0.5], [x1, y0 - sp * 0.05]]); }
        else { for (let k = 1; k <= 6; k++) { const u = k / 6, nx = x0 + (x1 - x0) * Math.sin(u * Math.PI / 2), ny = y0 + (y1 - y0) * (1 - Math.cos(u * Math.PI / 2)); L(px, py, nx, ny, 0.65); px = nx; py = ny; }
          PO([[x1 - sp * 0.3, y1 - sp * 0.5], [x1 + sp * 0.3, y1 - sp * 0.5], [x1, y1 + sp * 0.05]]);
          if (BSTY(P, o) === 'paren' && f._bt) { const ip = f.pos.indexOf(pS), tq = f._bt[ip] || f._bt[0], tp = posOf(tq, I.clef), xh = x1 + sp * 1.25, gs = sp * 2.7;   // la nota de llegada, pequeña y entre paréntesis
            ledgers(xh, tp, hw * 0.7); G(xh, Y(tp), 0xE0A4, gs); const ta = tq.a !== (keyAcc[tq.l] || 0) ? tq.a : null; if (ta !== null) G(xh - sp * 0.9, Y(tp), ACC[ta], sp * 2.6);
            G(xh - sp * (ta !== null ? 1.6 : 0.75), Y(tp), 0xE0F5, gs); G(xh + hw * 0.72 + sp * 0.1, Y(tp), 0xE0F6, gs); }
          if (f.art === 'Y') { const x2 = x1 + sp * 1.25; px = x1; py = y1; for (let k = 1; k <= 6; k++) { const u = k / 6, nx = x1 + (x2 - x1) * (1 - Math.cos(u * Math.PI / 2)), ny = y1 + (y0 - y1) * Math.sin(u * Math.PI / 2); L(px, py, nx, ny, 0.65); px = nx; py = ny; }
            PO([[x2 - sp * 0.3, y0 + sp * 0.5], [x2 + sp * 0.3, y0 + sp * 0.5], [x2, y0 - sp * 0.05]]); }
          if (f.art === 'W') { let xx = x1 + sp * 0.4; for (let k = 0; k < 3; k++) { L(xx, y1, xx + sp * 0.35, y1 + sp * 0.35, 0.8); L(xx + sp * 0.35, y1 + sp * 0.35, xx + sp * 0.7, y1, 0.8); xx += sp * 0.7; } } } }
      if (f.art === 'L') { const ac = f.accs.some(a => a !== null) ? sp * 1.25 : 0; L(xc - sp * 1.9 - ac, Y(pB) - sp * 1.0, xc - sp * 0.35 - ac, Y(pB) - sp * 0.15, 0.75); }   // slide desde abajo
      if (PSTF && 'hp/'.includes(f.art)) { const xa = PSTF.x, xb = xc;
        if (f.art === '/') { const ac = f.accs.some(a => a !== null) ? sp * 1.25 : 0; L(xa + PSTF.hw + sp * 0.35, Y(PSTF.p) + (pB > PSTF.p ? sp * 0.15 : -sp * 0.15), xb - sp * 0.35 - ac, Y(pB) + (pB > PSTF.p ? -sp * 0.15 : sp * 0.15), 0.75);
          if (PSTF.n > 1 && f.pos.length > 1) L(xa + PSTF.hw + sp * 0.35, Y(PSTF.pt) + (pT > PSTF.pt ? sp * 0.15 : -sp * 0.15), xb - sp * 0.35 - ac, Y(pT) + (pT > PSTF.pt ? -sp * 0.15 : sp * 0.15), 0.75); }   // 22/11/2026: octavas y dobles cuerdas: una línea por voz
        else { const below = f.up !== false, yy = below ? Y(Math.min(pB, PSTF.p)) - sp * 0.85 : Y(Math.max(pT, PSTF.p)) + sp * 0.85;
          items.push(['c', xa + PSTF.hw * 0.55, yy, xb + hw * 0.45, yy, (below ? -1 : 1) * Math.min(sp * 0.9, sp * 0.35 + (xb - xa) * 0.06), sp * 0.18]); } }
      if (f.art === 'v') { const bi_ = SEG.length ? -1 : Math.floor(f.s / n), yv = Y(Math.max(pT + 3.5, f.up && f.sy != null ? f.sy + 1.5 : 0, 9.5, f.fg && fgH[bi_] !== undefined ? fgH[bi_] + 3.4 : 0)); let xx = xc - sp * 0.1;
        for (let k = 0; k < 5; k++) { L(xx, yv, xx + sp * 0.35, yv + sp * 0.35, 0.8); L(xx + sp * 0.35, yv + sp * 0.35, xx + sp * 0.7, yv, 0.8); xx += sp * 0.7; } } }
    if (!f.cont) PSTF = {x: xc, p: f.pos[0], pt: f.pos[f.pos.length - 1], n: f.pos.length, hw};
    if (VLV && !f.cont && f.ps.length) { const v = (P.vfx && P.vfx[f.s]) || VALVES[f.ps[0].m]; if (v) { const t = v === '0' ? '0' : v.split('').join('·'); TX(xc + hw / 2, Y(loE) - VOFF, t, tsp * (v.length > 2 ? 0.8 : 0.9), 1); } }   // trompeta: pistones bajo la nota
    // tablatura
    const src = f.src; const one = src && src.fr && src.fr.length === 1;      // nota suelta con traste fijado (ukelele): se dibuja como nota, con ligados y slides
    const fr = src && (one ? src.fr[0] : src.fr ? null : fretOf.get(src._i));
    const tabMk = (st, w) => { const ty = TY(st);
        if (BDS(f.art)) { const x0b = xc + hw / 2 + w / 2 + tsp * 0.05, yTop = TY(NS - 1) + tsp * 1.15, x1b = x0b + tsp * 0.95, lbs = tsp * 0.68 * (TK > 1 ? 1 + (TK - 1) * 1.6 : 1); let px = x0b, py = ty;   // bend: curva que sube por encima de la TAB, punta de flecha y full / 1/2
          const up = (xa, xb) => { px = xa; py = ty; for (let k = 1; k <= 8; k++) { const u = k / 8, nx = xa + (xb - xa) * Math.sin(u * Math.PI / 2), ny = ty + (yTop - ty) * (1 - Math.cos(u * Math.PI / 2)); L(px, py, nx, ny, 0.7); px = nx; py = ny; }
            PO([[xb - tsp * 0.22, yTop - tsp * 0.38], [xb + tsp * 0.22, yTop - tsp * 0.38], [xb, yTop + tsp * 0.02]]); };
          const dn = (xa, xb) => { px = xa; py = yTop; for (let k = 1; k <= 8; k++) { const u = k / 8, nx = xa + (xb - xa) * (1 - Math.cos(u * Math.PI / 2)), ny = yTop + (ty - tsp * 0.55 - yTop) * Math.sin(u * Math.PI / 2); L(px, py, nx, ny, 0.7); px = nx; py = ny; }
            PO([[xb - tsp * 0.22, ty - tsp * 0.55 + tsp * 0.38], [xb + tsp * 0.22, ty - tsp * 0.55 + tsp * 0.38], [xb, ty - tsp * 0.55 - tsp * 0.02]]); };
          if (f.art === 'Z') { const xz = x0b + tsp * 0.15; L(xz, ty - tsp * 0.45, xz, yTop, 0.7); PO([[xz - tsp * 0.22, yTop - tsp * 0.38], [xz + tsp * 0.22, yTop - tsp * 0.38], [xz, yTop + tsp * 0.02]]);
            dn(xz, xz + tsp * 0.95); TX(xz, yTop + tsp * 0.25, 'full', lbs, 1); }
          else { up(x0b, x1b); TX(x1b, yTop + tsp * 0.25, 'qNoK'.includes(f.art) ? '1/2' : f.art === 'G' ? '1½' : f.art === 'J' ? '2' : 'full', lbs, 1);
            if (f.art === 'Y') dn(x1b, x1b + tsp * 0.95);
            if (f.art === 'W') { let xx = x1b + tsp * 0.35; for (let k = 0; k < 4; k++) { L(xx, yTop, xx + tsp * 0.3, yTop + tsp * 0.22, 0.7); L(xx + tsp * 0.3, yTop + tsp * 0.22, xx + tsp * 0.6, yTop, 0.7); xx += tsp * 0.6; } } } }
        if (f.art === 'c') { const x0c = xc + hw / 2 + w / 2 + tsp * 0.05, yTc = TY(NS - 1) + tsp * 1.15, x1c = x0c + tsp * 0.8, lbc = tsp * 0.68 * (TK > 1 ? 1 + (TK - 1) * 1.6 : 1); let px = x0c, py = ty;   /* 23/11/2026: curl de ¼ (cuarto de tono): curva corta y «¼», como en los libros de blues */
          for (let k = 1; k <= 8; k++) { const u = k / 8, nx = x0c + (x1c - x0c) * Math.sin(u * Math.PI / 2), ny = ty + (yTc - ty) * (1 - Math.cos(u * Math.PI / 2)); L(px, py, nx, ny, 0.7); px = nx; py = ny; }
          PO([[x1c - tsp * 0.2, yTc - tsp * 0.34], [x1c + tsp * 0.2, yTc - tsp * 0.34], [x1c, yTc + tsp * 0.02]]); TX(x1c, yTc + tsp * 0.25, '\u00bc', lbc * 1.15, 1); }
        if (f.art && 'HAIN'.includes(f.art)) TX(xc + hw / 2, yTab - tsp * 1.3, {H: 'N.H.', A: 'A.H.', I: 'P.H.', N: 'B.N.'}[f.art], tsp * 0.72 * (TK > 1 ? 1.3 : 1), 1);   // armónicos y bend tras la cejuela: rótulo bajo la TAB
        if (f.art && 'QRwF'.includes(f.art)) { const yb = yTab - tsp * 0.95, xa = xc + hw / 2 + w / 2 + tsp * 0.1, lb = tsp * 0.74 * (TK > 1 ? 1.45 : 1);   /* 22/11/2026: rótulos de palanca más grandes en el libro de improvisación */   // palanca y volume swell: debajo de la TAB (el rótulo, más abajo)
          if (f.art === 'Q') { L(xa, yb + tsp * 0.5, xa + tsp * 0.55, yb - tsp * 0.1, 0.7); L(xa + tsp * 0.55, yb - tsp * 0.1, xa + tsp * 1.1, yb + tsp * 0.5, 0.7); TX(xa + tsp * 0.55, yb - tsp * 1.15, 'w/bar -1', lb, 0); }
          if (f.art === 'R') { L(xa, yb + tsp * 0.5, xa + tsp * 2.2, yb - tsp * 0.25, 0.7); TX(xa + tsp * 1.1, yb - tsp * 1.15, 'dive w/bar', lb, 0); }
          if (f.art === 'w') { let xx = xa; for (let k = 0; k < 6; k++) { L(xx, yb, xx + tsp * 0.25, yb + tsp * (k % 2 ? -0.22 : 0.22), 0.7); L(xx + tsp * 0.25, yb + tsp * (k % 2 ? -0.22 : 0.22), xx + tsp * 0.5, yb, 0.7); xx += tsp * 0.5; } TX(xa + tsp * 1.5, yb - tsp * 1.15, 'w/bar', lb, 0); }
          if (f.art === 'F') { L(xa, yb, xa + tsp * 2.0, yb + tsp * 0.32, 0.7); L(xa, yb, xa + tsp * 2.0, yb - tsp * 0.32, 0.7); TX(xa + tsp * 1.0, yb - tsp * 1.15, 'vol. swell', lb, 0); } }
    };
    if (src && src.fr && !one && !f.cont) {          // acorde de guitarra: un número por cuerda
      for (const [st, fn] of src.fr) { const t = ghost ? 'x' : f.art === 'H' ? '<' + fn + '>' : String(fn), w = (t.length * 0.62 + 0.3) * tsp * TK, ty = TY(st);
        items.push(['r', xc + hw / 2 - w / 2, ty - tsp * 0.5, w, tsp]); TX(xc + hw / 2, ty - tsp * (BIG ? 0.38 : 0.34) * TK, t, tsp * (BIG ? 1.05 : P.imp ? 0.95 : 0.9) * TK, 1);
        if (f.art === '/' || f.art === 'L') L(xc + hw / 2 - w / 2 - tsp * 1.3, ty - tsp * 0.3, xc + hw / 2 - w / 2 - 1, ty + tsp * 0.05, 0.7); }   // slide de acorde
      if (f.art) { const q0 = (f.art === 'O' || f.art === 'o') ? src.fr[0] : src.fr.reduce((a, b) => b[0] > a[0] ? b : a), wd = q => ((f.art === 'H' ? String(q[1]).length + 2 : String(q[1]).length) * 0.62 + 0.3) * tsp * TK;   // nov 2026: bends y marcas también en double stops
        for (const q of (f.art === 'K' ? src.fr : [q0])) tabMk(q[0], wd(q));   // K: flecha en cada cuerda
        if (prevTab && 'hp'.includes(f.art)) {   // ligado de double stop: arco en cada cuerda cuya nota cambia, H o P una vez
          const pv = prevTab.chord || [{st: prevTab.st, fn: prevTab.fn}]; let topSt = -1;
          for (const [st, fn] of src.fr) { const q = pv.find(c => c.st === st); if (!q || q.fn === fn) continue; const yt = TY(st) + tsp * 0.6, xa = prevTab.x + tsp * 0.35, xb = xc + hw / 2 - tsp * 0.35;
            items.push(['c', xa, yt, xb, yt, tsp * 0.5, sp * 0.18]); topSt = Math.max(topSt, st); }
          if (topSt >= 0) TX((prevTab.x + xc + hw / 2) / 2, TY(topSt) + tsp * 1.35, f.art === 'h' ? 'H' : 'P', tsp * ((TK > 1 || (typeof BOOK_KIND !== 'undefined' && BOOK_KIND === 'improv')) ? 0.87 : 0.7), 1); }
        if (f.art === 'T') TX(xc + hw / 2, yTab - tsp * 1.3, 'T', tsp * 0.85, 1);
        if (f.art === 'v') { const yv = TY(NS - 1) + tsp * 1.1; let xx = xc + hw / 2 - tsp * 0.4;
          for (let k = 0; k < 6; k++) { L(xx, yv, xx + tsp * 0.3, yv + (k % 2 ? -tsp * 0.22 : tsp * 0.22), 0.7); L(xx + tsp * 0.3, yv + (k % 2 ? -tsp * 0.22 : tsp * 0.22), xx + tsp * 0.6, yv, 0.7); xx += tsp * 0.6; } } }
      prevTab = {chord: src.fr.map(([st, fn]) => ({st, fn})), x: xc + hw / 2, w: tsp * 0.92, top: Math.max(...src.fr.map(q => q[0]))};   // un ligado puede salir de una nota del acorde (pinza)
    }
    const fgB = (() => { const bi = Math.floor(f.s / n), fs = bars[bi].filter(q => q.k === 'n' && q.fg); if (!fs.length) return null;
      return Math.max(...fs.map(fgLv)) + (fs.some(q => q.accs.some(a => a !== null)) ? 1 : 0); })();
    const yStr = Y(Math.max(10, Math.max(...f.pos) + 3, (f.up && f.sy != null ? f.sy + 2 : 0), fgB != null ? fgB + 3.6 : 0));   // la púa va por encima de la digitación
    if (f.art === 'D' || f.art === 'U') G(xc + hw * 0.5 - sp * 0.7, yStr, f.art === 'D' ? 0xE610 : 0xE612, sp * 3.2);
    if (src && src.pf && !f.cont) items.push(['t', xc + hw * 0.5, yTab + tabH + tsp * 0.75, src.pf, tsp * 1.0, 0]);   // p i m a entre la TAB y el pentagrama
    if (f.art === 'm' && !f.cont) {                       // P.M. con línea de extensión mientras siga el apagado
      if (pmRun && pmRun.open) pmRun.x1 = xc + hw; else { pmRun = {x0: xc, x1: xc + hw, y: yStr, open: true}; pmRuns.push(pmRun); } pmRun.y = Math.max(pmRun.y, yStr); }
    else if (!f.cont && pmRun && pmRun.open) { if (f.art === 'x' || (!P.imp && !f.art)) pmRun.x1 = xc + hw; else pmRun.open = false; }   // sin marca: sigue apagado (improvisación, nov 2026: solo las notas marcadas y las muertas, como suena en la app)
    if (fr && !f.cont) { const [st, fn] = fr, t = ghost ? 'x' : f.art === 'H' ? '<' + fn + '>' : String(fn), w = (t.length * 0.62 + 0.3) * tsp * TK, ty = TY(st);
      items.push(['r', xc + hw / 2 - w / 2, ty - tsp * 0.5, w, tsp]); TX(xc + hw / 2, ty - tsp * (BIG ? 0.38 : 0.34) * TK, t, tsp * (BIG ? 1.05 : 0.95) * TK, 1);
      if (f.art === 'L') L(xc + hw / 2 - w / 2 - tsp * 1.3, ty - tsp * 0.3, xc + hw / 2 - w / 2 - 1, ty + tsp * 0.05, 0.7);   // slide desde abajo (sin nota de salida)
      for (const [s2, f2] of (fr[2] || [])) { const t2 = ghost ? 'x' : f.art === 'H' ? '<' + f2 + '>' : String(f2), w2 = (t2.length * 0.62 + 0.3) * tsp * TK, ty2 = TY(s2);
        items.push(['r', xc + hw / 2 - w2 / 2, ty2 - tsp * 0.5, w2, tsp]); TX(xc + hw / 2, ty2 - tsp * (BIG ? 0.38 : 0.34) * TK, t2, tsp * (BIG ? 1.05 : 0.95) * TK, 1); }
      tabMk(st, w);
      // técnica: hammer, pull, slide (arco o raya desde la nota anterior), slap/pop (letra bajo la TAB)
      if (prevTab && prevTab.chord) { const q = prevTab.chord.find(c => c.st === st); prevTab = q ? Object.assign({}, prevTab, q, {chord: null}) : null; }
      if (prevTab && f.art && 'hp/'.includes(f.art) && prevTab.st === st) {
        if (f.art === '/') { const dy = fn > prevTab.fn ? 1 : -1; L(prevTab.x + tsp * 0.7, ty - dy * tsp * 0.25, xc + hw / 2 - w / 2 - 1, ty + dy * tsp * 0.25, 0.7); }
        else { const yt = TY(Math.max(st, prevTab.top, ...(fr[2] || []).map(e => e[0]))) + tsp * 0.6, xa = prevTab.x + prevTab.w / 2 - tsp * 0.15, xb = xc + hw / 2 - w / 2 + tsp * 0.15;   // arco por encima de la nota más aguda (dobles cuerdas)
          items.push(['c', Math.min(xa, (prevTab.x + xc + hw / 2) / 2 - tsp * 0.3), yt, Math.max(xb, (prevTab.x + xc + hw / 2) / 2 + tsp * 0.3), yt, tsp * 0.5, sp * 0.18]); TX((prevTab.x + xc + hw / 2) / 2, yt + tsp * 0.75, f.art === 'h' ? 'H' : 'P', tsp * ((TK > 1 || (typeof BOOK_KIND !== 'undefined' && BOOK_KIND === 'improv')) ? 0.87 : 0.7), 1); } }
      if (f.art === 'T' || f.art === 'P') TX(xc + hw / 2, yTab - tsp * 1.3, f.art, tsp * ((TK > 1 || (typeof BOOK_KIND !== 'undefined' && BOOK_KIND === 'improv')) ? 1.0 : 0.85), 1);
      if (f.art === 'v') { const yv = TY(NS - 1) + tsp * 1.1; let xx = xc + hw / 2 - tsp * 0.4;             // vibrato: línea ondulada sobre la TAB
        for (let k = 0; k < 6; k++) { L(xx, yv + (k % 2 ? tsp * 0.25 : -tsp * 0.25) * 0, xx + tsp * 0.3, yv + (k % 2 ? -tsp * 0.22 : tsp * 0.22), 0.7); L(xx + tsp * 0.3, yv + (k % 2 ? -tsp * 0.22 : tsp * 0.22), xx + tsp * 0.6, yv, 0.7); xx += tsp * 0.6; } }
      prevTab = {st, fn, x: xc + hw / 2, w, top: Math.max(st, ...(fr[2] || []).map(e => e[0]))}; }
    else if (!f.cont && !(src && src.fr && src.fr.length > 1)) prevTab = null;
    if (f.tie) { const nx = inSys(f.s + f.d) ? slotX[f.s + f.d] : W + sp * 0.4, below = f.up !== false;
      const flg = !f.grp && (kind === 'e' || kind === 's');
      f.pos.forEach(p => items.push(['c', !below && f.up && kind !== 'w' ? xc + hw + (flg ? sp * 1.1 : sp * 0.25) : below && f.up === false && flg ? xc + sp * 1.6 : xc + hwK * 0.62, Y(p) + (below ? -sp * 0.75 : sp * 0.75), nx + hw * 0.38, Y(p) + (below ? -sp * 0.75 : sp * 0.75), (below ? -1 : 1) * Math.min(sp * 0.9, sp * 0.35 + (nx - xc) * 0.06), sp * 0.2])); }
    if (f.tieIn) f.pos.forEach(p => { const below = f.up !== false; items.push(['c', xc - sp * 2.6, Y(p) + (below ? -sp * 0.75 : sp * 0.75), xc + hw * 0.3, Y(p) + (below ? -sp * 0.75 : sp * 0.75), (below ? -1 : 1) * sp * 0.55, sp * 0.2]); });
  }
  for (const bar of bars.slice(b0, b1)) { const seen = new Set();
    for (const f of bar) { if (!f.grp || seen.has(f.grp)) continue; seen.add(f.grp);
      const g = f.grp, up = g[0].up, th = sp * 0.5, dir = up ? -1 : 1, yb0 = Y(g[0].sy);
      const beam = (xa, xb, lvl) => { const yb = yb0 + dir * lvl * sp * 0.75, y2 = yb + (up ? -th : th); PO([[xa, yb], [xb, yb], [xb, y2], [xa, y2]]); };
      const xs = g.map(q => q.sx); beam(xs[0] - 0.375, xs[xs.length - 1] + 0.375, 0);
      g.forEach((q, i) => { if (!SXf(q.d)) return; const nxt = g[i + 1], prv = g[i - 1];
        if (nxt && SXf(nxt.d) && nxt.s === q.s + q.d) beam(q.sx - 0.375, nxt.sx + 0.375, 1); else if (!(prv && SXf(prv.d) && prv.s + prv.d === q.s)) { const Lh = sp * 1.1; if (prv) beam(q.sx - Lh, q.sx + 0.375, 1); else beam(q.sx - 0.375, q.sx + Lh, 1); } }); } }
  if (TRIPM) for (const bar of bars.slice(b0, b1)) for (const g of tripGroups(bar, n)) {
    const xa = slotX[g.fs[0].s], xb = slotX[g.fs[g.fs.length - 1].s] + hw, xm = (xa + xb) / 2, yt = Y(g.top + 2.4);
    TX(xm, yt, g.num, sp * 1.45, 1);
    if (o.tabk || P.tabk || (typeof BOOK_KIND !== 'undefined' && BOOK_KIND === 'improv') || g.br || (!MIXM && g.fs.some(f => f.d === 4)) || !g.fs.every(f => f.k === 'n' && f.grp && f.grp === g.fs[0].grp)) { const yy = yt + sp * 0.45;   // corchete si no hay una sola barra (libro de improvisación, 22/11/2026: siempre, también en tresillos y seisillos con barra)
      L(xa - sp * 0.2, yy - sp * 0.6, xa - sp * 0.2, yy, 0.6); L(xa - sp * 0.2, yy, xm - sp * 0.9, yy, 0.6); L(xm + sp * 0.9, yy, xb + sp * 0.2, yy, 0.6); L(xb + sp * 0.2, yy, xb + sp * 0.2, yy - sp * 0.6, 0.6); } }
  for (const [s0, s1] of (P.slur || [])) {          // ligaduras de expresión (trompeta): de la cabeza de la 1.ª nota a la de la última
    if (s1 < b0 * n || s0 >= b1 * n) continue;
    const fa = bars.flat().find(f => f.k === 'n' && f.s === s0), fb = bars.flat().find(f => f.k === 'n' && f.s === s1);
    const inA = s0 >= b0 * n, inB = s1 < b1 * n;          // trompeta: siempre por encima (debajo van los pistones)
    const top = f => !f ? 8 : (f.up !== false && f.sy != null && DURf(f.d) && DURf(f.d)[0] !== 'w') ? f.sy + 1.2 : Math.max(...f.pos) + 2.2;
    const xa = inA ? slotX[s0] + hw * 0.5 : x0 + sp * 6, xb = inB ? slotX[s1] + hw * 0.5 : W - sp * 0.6;
    const sg = 1, ya = Y(inA ? top(fa) : top(fb)), yb = Y(inB ? top(fb) : top(fa));
    let ext = 0; for (const f of bars.flat()) if (f.k === 'n' && f.s > s0 && f.s < s1 && f.pos) ext = Math.max(ext, Y(top(f)) + sp * 0.4 - (ya + yb) / 2);
    items.push(['c', xa, ya, xb, yb, sg * Math.max(sp * 0.9, ext + sp * 0.4), sp * 0.2]); }
  const hasStrum = bars.some(bar => bar.some(f => 'DUm'.includes(f.art || '#')));
  const yC = Y(Math.max(10, hi + 1) + (hasStrum ? 4 : 0)) + sp * 0.9;
  for (const c of X.cs) if (!P.noch && inSys(Math.max(0, c.s))) items.push(['ch', slotX[Math.max(0, c.s)] - sp * 0.2, yC, c.sym].concat(BIG ? [sp * 3.4] : []));
  if (hasLbl) for (const [bk, txt] of Object.entries(LBL)) { const bb = +bk; if (bb < b0 || bb >= b1) continue; TX(slotX[bb * n + Math.floor(n / 2)], yC + sp * (BIG ? 3.6 : 2.6), txt, sp * (BIG ? 2.0 : 1.7), 0); }
  pmRuns.forEach(r => { TX(r.x0 + hw * 0.5, r.y, 'P.M.', sp * 1.35, 1); const xs = r.x0 + hw * 0.5 + sp * 2.4;
    for (let xx = xs; xx < r.x1 - sp * 0.4; xx += sp * 1.2) L(xx, r.y + sp * 0.45, Math.min(xx + sp * 0.6, r.x1), r.y + sp * 0.45, 0.6);
    if (r.x1 - xs > sp * 1.5) L(r.x1, r.y + sp * 0.45, r.x1, r.y + sp * 0.05, 0.6); });
  const yD = (I.staffOnly && P.vlv !== 0) ? Y(loE) - VOFF - sp * 2.6 : Y(Math.min(-4, lo)) - sp * 2.0, DG = {p: 0xE520, m: 0xE521, f: 0xE522};
  X.dyn.marks.forEach((mk, i) => {
    const nxH = X.dyn.marks.slice(i + 1).find(q => q.s > mk.s);
    const hairOn = (mk.m === '<' || mk.m === '>') && mk.s < b0 * n && (!nxH || nxH.s > b0 * n);
    if (!inSys(mk.s) && !hairOn) return; const xd = hairOn ? slotX[b0 * n] - pad : slotX[mk.s];
    if (DYNV[mk.m]) { let xx = xd - sp * 0.3; for (const ch of mk.m) { G(xx, yD, DG[ch], sp * 3.6); xx += sp * (ch === 'm' ? 1.75 : 1.2); } }
    else if (mk.m === '<' || mk.m === '>') { const xe = nxH && inSys(nxH.s) ? slotX[nxH.s] - sp * 1.2 : W - endw; const h = sp * 0.6, ym = yD + sp * 0.55;
      if (mk.m === '<') { L(xd, ym, xe, ym + h, 0.6); L(xd, ym, xe, ym - h, 0.6); } else { L(xd, ym + h, xe, ym, 0.6); L(xd, ym - h, xe, ym, 0.6); } } });
  if (o.rhythmOnly) {
    const cutT = yTab + tabH + tsp * 0.6, yOf = it => it[0] === 'l' ? Math.min(it[2], it[4]) : it[0] === 'p' ? Math.min(...it[1].map(q => q[1])) : it[0] === 'c' ? Math.min(it[2], it[4]) : it[2];
    const sh = Y(1) - sp * 1.2 - 0, keep = [];
    for (const it of items) { if (yOf(it) <= cutT && it[0] !== 'ch') continue; const q = it.slice();
      if (q[0] === 'l') { q[2] -= sh; q[4] -= sh; } else if (q[0] === 'p') q[1] = q[1].map(([x, y]) => [x, y - sh]); else if (q[0] === 'c') { q[2] -= sh; q[4] -= sh; } else q[2] -= sh; keep.push(q); }
    return {items: keep, W, H: H - sh, slotX, sp, cs: X.cs, nb, n, M, key: X.key, bars: [b0, b1], frets: notes.map((nt, i) => fretOf.get(i))};
  }
  if (o.tabOnly) {        // solo tablatura (app): se quita el pentagrama; el cifrado, el rasgueo y el P.M. bajan sobre la TAB
    const cut = yTab + tabH + sp * 1.2, yOf = it => it[0] === 'l' ? Math.min(it[2], it[4]) : it[0] === 'p' ? Math.min(...it[1].map(q => q[1])) : it[0] === 'c' ? Math.min(it[2], it[4]) : it[2];
    const yStrum = cut + sp * 1.4, pmY = new Set(items.filter(it => it[0] === 't' && it[3] === 'P.M.').map(it => it[2]));
    const strumH = items.some(it => (it[0] === 'g' && (it[3] === 0xE610 || it[3] === 0xE612)) || pmY.size) ? sp * 3.4 : 0, yCh = cut + strumH + sp * (BIG ? 1.6 : 1.2);
    const keep = [];
    for (const it of items) {
      if (it[0] === 'ch') { keep.push(['ch', it[1], yCh].concat(it.slice(3))); continue; }
      if (it[0] === 'g' && (it[3] === 0xE610 || it[3] === 0xE612)) { keep.push(['g', it[1], yStrum, it[3], it[4]]); continue; }
      if (it[0] === 't' && it[3] === 'P.M.') { keep.push(['t', it[1], yStrum + sp * 0.3, it[3], it[4], it[5]]); continue; }
      if (it[0] === 'l' && it[2] === it[4] && [...pmY].some(y => Math.abs(it[2] - (y + sp * 0.45)) < 0.01)) { keep.push(['l', it[1], yStrum + sp * 0.75, it[3], yStrum + sp * 0.75, it[5]]); continue; }
      if (it[0] === 'l' && [...pmY].some(y => Math.abs(Math.max(it[2], it[4]) - (y + sp * 0.45)) < 0.01)) { keep.push(['l', it[1], yStrum + sp * 0.75, it[3], yStrum + sp * 0.35, it[5]]); continue; }
      if (yOf(it) <= cut) keep.push(it); }
    return {items: keep, W, H: yCh + sp * (BIG ? 3.6 : 3), slotX, sp, cs: X.cs, nb, n, M, key: X.key, bars: [b0, b1], frets: notes.map((nt, i) => fretOf.get(i))};
  }
  // diagramas de acorde debajo de la TAB (libro de guitarra): uno por cada acorde nuevo de la línea
  let dh = 0;
  const voic = [];                                   // acordes de la línea (para los diagramas al pie de página)
  if (P.diag === 2 && I.hand === 'gt' && !RHY) { let last = null;
    for (const nt of notes) { const vf = nt.vfr || nt.fr; if (nt.s < b0 * n || nt.s >= b1 * n || !vf || vf.length < (NS > 4 ? 3 : 4)) continue;
      const sig = vf.map(q => q.join(':')).join(','); if (sig === last) continue; last = sig;
      const cs = X.cs.filter(c => c.s <= nt.s).pop();
      if (cs && nt.ps && nt.ps.length) { try {          // nov 2026: un acorde de paso (p. ej. Bb9 antes de A9) no lleva el nombre del acorde del compás
        const C = parseChord(cs.sym), LP = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11}, r = LP[C.root.l] + C.root.a;
        const okp = new Set(Object.values(C.iv).map(v => ((r + v[1]) % 12 + 12) % 12));
        if (!nt.ps.every(q => okp.has(((q.m % 12) + 12) % 12))) continue; } catch (e) {} }
      voic.push({sym: cs ? cs.sym : '', fr: vf}); } }
  else if (P.diag && I.hand === 'gt' && !RHY) {
    const ds = sp * 1.1, fg = sp * 1.3, NF = 4, dw = (NS - 1) * ds, top = -sp * 2.6;      // top: primera línea (cejuela) del diagrama
    let last = null, px = -1e9, any = false;
    for (const nt of notes) { if (nt.s < b0 * n || nt.s >= b1 * n || !nt.fr || nt.fr.length < 3) continue;
      const sig = nt.fr.map(q => q.join(':')).join(','); if (sig === last) continue; last = sig; any = true;
      const fs = nt.fr.map(q => q[1]).filter(f => f > 0), hi = Math.max(0, ...fs), lo = fs.length ? Math.min(...fs) : 1;
      const base = hi <= NF ? 1 : lo;                                                // traste de arriba del diagrama
      let x0 = Math.max(slotX[nt.s] + hw / 2 - dw / 2, px + dw + sp * 2.2); x0 = Math.min(x0, W - dw - sp * 0.6); px = x0;
      const cs = X.cs.filter(c => c.s <= nt.s).pop();
      if (cs) items.push(['chs', x0 + dw / 2, top + sp * 1.55, cs.sym, sp * 1.5]);
      for (let k = 0; k < NS; k++) L(x0 + k * ds, top, x0 + k * ds, top - NF * fg, 0.45);
      for (let f = 0; f <= NF; f++) L(x0, top - f * fg, x0 + dw, top - f * fg, f === 0 && base === 1 ? 1.6 : 0.45);
      if (base > 1) TX(x0 - sp * 1.2, top - fg * 0.85, String(base), sp * 1.15, 0);
      const on = new Map(nt.fr.map(q => [q[0], q[1]]));
      const bar = fs.length >= (NS > 4 ? 4 : 3) && nt.fr.filter(q => q[1] === lo).length >= 2 && lo > 0 && [...on.keys()].every(k => on.get(k) >= lo) ? lo : 0;   // cejilla
      if (bar) { const ks = nt.fr.filter(q => q[1] === lo).map(q => q[0]); const a = Math.min(...ks), b = Math.max(...ks);
        const y = top - (lo - base + 0.5) * fg; L(x0 + a * ds, y, x0 + b * ds, y, ds * 0.75); }
      for (let k = 0; k < NS; k++) { const x = x0 + k * ds;
        if (!on.has(k)) { TX(x, top + sp * 0.25, 'x', sp * 1.0, 0); continue; }
        const f = on.get(k); if (f === 0) { items.push(['oc', x, top + sp * 0.65, ds * 0.3]); continue; }
        if (f !== bar) DOT(x, top - (f - base + 0.5) * fg, ds * 0.36); } }
    if (any) dh = sp * 2.9 + NF * fg + sp * 0.6;
  }
  return {items, W, H, slotX, sp, cs: X.cs, nb, n, M, key: X.key, bars: [b0, b1], frets: notes.map((nt, i) => fretOf.get(i)), segX: SEG.map(b => barX[b]), dh, voic};
}
function layoutGtr(P, o) { return layoutStr(P, o, P.inst === 'uke' ? UKEI : GTRI); }
function layoutTpt(P, o) { return layoutStr(P, o, TPTI); }
function systemsTpt(P, o) {
  o = o || {}; const X = expand(P, {tr: o.tr || 0}), nb = X.nb, n = X.n;
  let per = o.per || P.per; if (!per) { const dens = (X.hands.tp || []).length / nb; per = nb <= 2 ? nb : (n <= 16 ? (dens <= 6 ? 4 : dens <= 10 ? 3 : 2) : (dens <= 8 ? 3 : 2)); }
  const out = []; for (const bb of lineBars(nb, per)) out.push(layoutTpt(P, Object.assign({}, o, {bars: bb})));
  return out;
}
function systemsGtr(P, o) {
  o = o || {}; const X = expand(P, {tr: o.tr || 0}), nb = X.nb, n = X.n;
  let per = o.per || P.per; if (!per) { const dens = (X.hands.gt || []).length / nb; per = nb <= 2 ? nb : (n <= 16 ? (dens <= 6 ? 4 : 2) : (dens <= 8 ? 3 : 2)); }
  const out = []; for (const bb of lineBars(nb, per)) out.push(layoutGtr(P, Object.assign({}, o, {bars: bb})));
  return out;
}
function systemsBass(P, o) {
  o = o || {}; const X = expand(P, {tr: o.tr || 0}), nb = X.nb, n = X.n;
  let per = o.per || P.per; if (!per) { const dens = (X.hands.bs || []).length / nb; per = nb <= 2 ? nb : (n <= 16 ? (dens <= 6 ? 4 : 2) : (dens <= 8 ? 3 : 2)); }
  const out = []; for (const bb of lineBars(nb, per)) out.push(layoutBass(P, Object.assign({}, o, {bars: bb})));
  return out;
}

// ---------------- SVG (app)
function toSVG(Lr, o) {
  o = o || {}; const ink = o.ink || 'currentColor', H = Lr.H, YY = v => (H - v).toFixed(1), f = v => v.toFixed(1), sp = Lr.sp;
  const out = [];
  for (const it of Lr.items) {
    const t = it[0];
    if (t === 'g') out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" font-family="PGBrv" font-size="${f(it[4])}" fill="${ink}">${String.fromCodePoint(it[3])}</text>`);
    else if (t === 'l') out.push(`<line x1="${f(it[1])}" y1="${YY(it[2])}" x2="${f(it[3])}" y2="${YY(it[4])}" stroke="${ink}" stroke-width="${it[5]}"/>`);
    else if (t === 'p') out.push(`<polygon points="${it[1].map(([x, y]) => f(x) + ',' + YY(y)).join(' ')}" fill="${ink}"/>`);
    else if (t === 'o') out.push(`<circle cx="${f(it[1])}" cy="${YY(it[2])}" r="${it[3].toFixed(2)}" fill="${ink}"/>`);
    else if (t === 'c') { const [, xa, ya, xb, yb, dy, th] = it; const Lc = xb - xa, sg = dy > 0 ? 1 : -1;
      out.push(`<path d="M${f(xa)} ${YY(ya)} C${f(xa + Lc * .25)} ${YY(ya + dy * 1.33)} ${f(xb - Lc * .25)} ${YY(yb + dy * 1.33)} ${f(xb)} ${YY(yb)} C${f(xb - Lc * .25)} ${YY(yb + dy * 1.33 - sg * th)} ${f(xa + Lc * .25)} ${YY(ya + dy * 1.33 - sg * th)} ${f(xa)} ${YY(ya)}Z" fill="${ink}"/>`); }
    else if (t === 'brace') { const [, x, y, h] = it; const k = h / (4 * sp);
      out.push(`<text transform="translate(${f(x - 0.277 * sp * k - 2)},${YY(y)}) scale(${k.toFixed(3)})" font-family="PGBrv" font-size="${f(4 * sp)}" fill="${ink}"></text>`); }
    else if (t === 't') out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" text-anchor="middle" font-family="var(--body),sans-serif" font-weight="${it[5] ? 700 : 400}" font-size="${f(it[4])}" fill="${ink}">${it[3]}</text>`);
    else if (t === 'ti' || t === 'tc' || t === 'tR' || t === 'tp' || t === 'mm') {     // textos del original (M.M., simile, «(1)»…): en la app igual que en el libro
      const esc = z => String(z).replace(/&/g, '&amp;').replace(/</g, '&lt;'), SER = `font-family="Georgia,'Times New Roman',serif"`;
      if (t === 'ti') { const rot = it[5] === 'rot' ? ` transform="rotate(-12 ${f(it[1])} ${YY(it[2])})"` : it[5] === 'rotd' ? ` transform="rotate(12 ${f(it[1])} ${YY(it[2])})"` : '';
        out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" ${SER} font-style="${it[5] === 'r' ? 'normal' : 'italic'}" font-size="${f(it[4])}" fill="${ink}"${rot}>${esc(it[3])}</text>`); }
      else if (t === 'tc') out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" text-anchor="middle" font-family="var(--body),sans-serif" font-weight="700" font-size="${f(it[4])}" fill="${ink}">${esc(it[3])}</text>`);
      else if (t === 'tR') out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" text-anchor="end" ${SER} font-size="${f(it[4])}" fill="${ink}">${esc(it[3])}</text>`);
      else if (t === 'tp') { const ls = String(it[3]).split('\n'); ls.forEach((l, i) => out.push(`<text x="${f(it[1])}" y="${YY(it[2] + (ls.length - 1 - i) * it[5])}" ${SER} font-size="${f(it[4])}" fill="${ink}">${esc(l)}</text>`)); }
      else { const half = it[3].includes('§'), q = it[3].includes('Q') || half;
        if (!q) out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" ${SER} font-size="${f(it[4])}" fill="${ink}">${esc(it[3])}</text>`);
        else { const [pre, post] = it[3].split(half ? '§' : 'Q');
          out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" ${SER} font-size="${f(it[4])}" fill="${ink}" xml:space="preserve">${esc(pre)}<tspan font-family="PGBrv" font-size="${f(it[4] * 1.6)}" dy="${f(-it[4] * 0.08)}">${String.fromCodePoint(half ? 0xE1D3 : 0xE1D5)}</tspan><tspan dy="${f(it[4] * 0.08)}" dx="${f(it[4] * 0.2)}">${esc(post)}</tspan></text>`); } } }
    else if (t === 'r') out.push(`<rect x="${f(it[1])}" y="${YY(it[2] + it[4])}" width="${f(it[3])}" height="${f(it[4])}" fill="#fff"/>`);
    else if (t === 'ch') out.push(`<text x="${f(it[1])}" y="${YY(it[2])}" font-family="var(--body),sans-serif" font-weight="700" font-size="${f(it[4] || sp * 2.3)}" fill="${ink}">${chordHTML(it[3])}</text>`);
  }
  return out.join('');
}
function chordHTML(s) { return s.replace(/(^[A-G])b/, '$1♭').replace(/(^[A-G])#/, '$1♯').replace(/\/([A-G])b/, '/$1♭').replace(/\/([A-G])#/, '/$1♯'); }

const API = {setBassStrings, expand, layout, systems, melGrid, layoutTpt, systemsTpt, VALVES, layoutBass, systemsBass, layoutGtr, systemsGtr, tabFrets, GSTR, UKSTR, gVoicing, ukVoicing, METERS, toSVG, transposeChords, transposeKey, keyInfo, parseChord, midiOf, figures, chordHTML, PREF};
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PIANO = API;
})(this);
