// Rehearsal Grooves — app de banda. Cada código del libro abre un groove (cifrado con la clave que lleva el código).
// Usa PIANO (pianoeng.js), NOTE (drumnote.js), INSTS (insts*.js, extra.js), ASSETS (drums.js, extra.js), GROOVES (grooves.js), jsQR.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const PARTS = [['gt', 'Guitar'], ['kb', 'Keys'], ['bs', 'Bass'], ['dr', 'Drums']];
const LVN = {1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Challenge'};
const ST = (k, d) => { try { const v = localStorage.getItem('bg-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const SV = (k, v) => { try { localStorage.setItem('bg-' + k, JSON.stringify(v)); } catch (e) {} };
let G = null, ME = ST('me', null), LOCK = ST('lock', false), mute = {gt: false, kb: false, bs: false, dr: false}, TEMPO = 100, COUNTIN = ST('countin', true), METRO = ST('metro', false);
let LIB = ST('lib', {});        // n → {k, t, style, lv, fav, ts}

const ub64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function decrypt(n, k) {
  const blob = GROOVES[n]; if (!blob) throw new Error('unknown');
  const raw = ub64(blob), key = await crypto.subtle.importKey('raw', ub64(k), 'AES-GCM', false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: raw.slice(0, 12)}, key, raw.slice(12));
  return JSON.parse(new TextDecoder().decode(pt));
}
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2400); }
// código: «https://dibidup.com/band/#12.clave» o «12.clave»
const INSTN = Object.fromEntries(PARTS);
function parseMe(s) { const m = /#me=(gt|kb|bs|dr)\b/.exec(String(s || '')); return m ? m[1] : null; }
function setMe(k, lock) { ME = k; LOCK = lock; SV('me', ME); SV('lock', LOCK); const d = $('pick'); if (d) d.hidden = true; }
function picker(then) {
  const d = $('pick'); d.hidden = false;
  d.querySelectorAll('button[data-i]').forEach(b => b.onclick = () => { setMe(b.dataset.i, true); d.hidden = true; then && then(); });
}
function parseCode(s) { s = String(s || '').trim(); const i = s.indexOf('#'); if (i >= 0) s = s.slice(i + 1); const m = /^(\d{1,3})\.([A-Za-z0-9_-]{16,})$/.exec(s); return m ? [m[1], m[2]] : null; }
async function openCode(n, k, quiet) {
  try { const g = await decrypt(n, k); const o = LIB[n] || {}; LIB[n] = {k, t: g.t, style: g.style, lv: g.lv, fav: !!o.fav, ts: Date.now()}; SV('lib', LIB); show(g); }
  catch (e) { if (!quiet) toast('This code is not from the book.'); home(); }
}

// ---------------- pantallas
function stars(lv) { return '★'.repeat(lv) + '<span class="off">' + '★'.repeat(4 - lv) + '</span>'; }
const REV = typeof REVIEW !== 'undefined';   // copia de revisión para el autor: toda la biblioteca, sin escanear
let META = null;
async function reviewList() {
  if (!META) { META = []; for (const n of Object.keys(REVIEW).sort((a, b) => a - b)) { try { const g = await decrypt(n, REVIEW[n]); META.push({n, t: g.t, style: g.style, lv: g.lv, nb: g.ch.split('|').length}); } catch (e) {} } }
  const sty = [...new Set(META.map(m => m.style))].sort(), f = ST('rf', {s: '', l: 0});
  const rows = META.filter(m => (!f.s || m.style === f.s) && (!f.l || m.lv === f.l));
  $('main').innerHTML = `<section class="hero"><h1>All grooves</h1><p>Review copy: every groove of the book, without scanning. ${META.length} grooves.</p>
    ${ME ? `<p class="you">Your instrument: <b>${INSTN[ME]}</b> <button id="chg" class="link">Change</button></p>` : ''}
    <div class="flt"><select id="fs"><option value="">All styles</option>${sty.map(x => `<option ${x === f.s ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <select id="fl"><option value="0">All levels</option>${[1, 2, 3, 4].map(l => `<option value="${l}" ${l === f.l ? 'selected' : ''}>${'★'.repeat(l)}</option>`).join('')}</select></div></section>
    <ul class="lib">${rows.map(m => `<li><button data-n="${m.n}"><b>${m.n}</b><span class="nm">${esc(m.t)}</span><span class="mt">${esc(m.style)} · ${m.nb} bars · <span class="st">${stars(m.lv)}</span></span>${LIB[m.n] && LIB[m.n].fav ? '<span class="fv">♥</span>' : ''}</button></li>`).join('')}</ul>`;
  $('fs').onchange = e => { f.s = e.target.value; SV('rf', f); reviewList(); }; $('fl').onchange = e => { f.l = +e.target.value; SV('rf', f); reviewList(); };
  if ($('chg')) $('chg').onclick = () => picker(reviewList);
  document.querySelectorAll('.lib button').forEach(b => b.onclick = () => openCode(b.dataset.n, REVIEW[b.dataset.n]));
}
function home() {
  if (REV) { stop(); G = null; return reviewList(); }
  stop(); G = null; history.replaceState(null, '', location.pathname);
  const items = Object.entries(LIB).sort((a, b) => b[1].ts - a[1].ts);
  const favs = items.filter(([, o]) => o.fav), row = ([n, o]) => `<li><button data-n="${n}"><b>${n}</b><span class="nm">${esc(o.t)}</span><span class="mt">${esc(o.style)} · <span class="st">${stars(o.lv)}</span></span>${o.fav ? '<span class="fv">♥</span>' : ''}</button></li>`;
  $('main').innerHTML = `<section class="hero"><h1>Rehearsal Grooves</h1><p>Every groove in the book has its own code. Each player scans the same code, picks an instrument and reads their own part. The app plays whoever is missing.</p>
    ${ME ? `<p class="you">Your instrument: <b>${INSTN[ME]}</b> <button id="chg" class="link">Change</button></p>` : ''}
    <button id="scan2" class="big">Scan a code</button></section>
    ${favs.length ? `<h2>Favorites</h2><ul class="lib">${favs.map(row).join('')}</ul>` : ''}
    ${items.length ? `<h2>Recently opened</h2><ul class="lib">${items.slice(0, 30).map(row).join('')}</ul>` : '<p class="hint">Grooves you open will be listed here, and you can mark your favorites with the heart.</p>'}`;
  $('scan2').onclick = scan; if ($('chg')) $('chg').onclick = () => picker(home);
  document.querySelectorAll('.lib button').forEach(b => b.onclick = () => { const n = b.dataset.n; openCode(n, LIB[n].k); });
}
function show(g) {
  if (!ME) return picker(() => show(g));
  stop(); G = g; TEMPO = g.bpm; for (const [k] of PARTS) mute[k] = k === ME;
  if (!REV) history.replaceState(null, '', '#' + g.n + '.' + LIB[g.n].k);
  const o = LIB[g.n];
  $('main').innerHTML = `<section class="gh"><div class="num">${g.n}</div><div class="ti"><h1>${esc(g.t)}</h1>
      <p>${esc(g.style)} · <span class="st">${stars(g.lv)}</span> ${LVN[g.lv]}${g.swing ? ' · Swing ' + (g.swing === 8 ? '8ths' : '16ths') : ''}</p></div>
      <button id="fav" class="fav" aria-pressed="${!!o.fav}" aria-label="Favorite">♥</button></section>
    ${REV ? `<div class="nav"><button id="prev" ${g.n <= 1 ? 'disabled' : ''}>‹ ${g.n - 1}</button><button id="all">All grooves</button><button id="next" ${!REVIEW[g.n + 1] ? 'disabled' : ''}>${g.n + 1} ›</button></div>` : ''}
    ${LOCK && !REV ? `<p class="you">Your part: <b>${INSTN[ME]}</b> <button id="chg" class="link">Change</button></p>` : `<div class="parts" role="tablist">${PARTS.map(([k, l]) => `<button role="tab" data-p="${k}" aria-selected="${k === ME}">${l}</button>`).join('')}</div>`}
    <p class="tip">${esc(g.tip)}</p>
    <div id="score" class="score"></div>
    <section class="player">
      <div class="mix">${PARTS.map(([k, l]) => `<button data-m="${k}" aria-pressed="${!mute[k]}"><span class="dot"></span>${l}</button>`).join('')}</div>
      <div class="ctl"><button id="play" class="play" aria-label="Play"><svg viewBox="0 0 24 24" width="30" height="30"><path id="picon" d="M7 5v14l12-7z" fill="currentColor"/></svg></button>
        <label class="tempo"><span id="tv">${TEMPO} bpm</span><input id="tempo" type="range" min="${Math.round(g.bpm * 0.5)}" max="${Math.round(g.bpm * 1.25)}" value="${TEMPO}"></label></div>
      <div class="opts"><label><input type="checkbox" id="countin" ${COUNTIN ? 'checked' : ''}> Count-in</label><label><input type="checkbox" id="metro" ${METRO ? 'checked' : ''}> Click</label><span class="key">Key of ${esc(g.key.replace('b', '♭').replace('#', '♯'))}</span></div>
    </section>`;
  document.querySelectorAll('.parts button').forEach(b => b.onclick = () => { ME = b.dataset.p; SV('me', ME); for (const [k] of PARTS) mute[k] = k === ME; syncUI(); drawScore(); });
  document.querySelectorAll('.mix button').forEach(b => b.onclick = () => { const k = b.dataset.m; mute[k] = !mute[k]; syncUI(); });
  if ($('chg')) $('chg').onclick = () => picker(() => show(g));
  if (REV) { $('prev').onclick = () => openCode(g.n - 1, REVIEW[g.n - 1]); $('next').onclick = () => openCode(g.n + 1, REVIEW[g.n + 1]); $('all').onclick = home; }
  $('fav').onclick = () => { LIB[g.n].fav = !LIB[g.n].fav; SV('lib', LIB); $('fav').setAttribute('aria-pressed', LIB[g.n].fav); toast(LIB[g.n].fav ? 'Added to favorites' : 'Removed from favorites'); };
  $('play').onclick = () => playing ? stop() : play();
  $('tempo').oninput = e => { TEMPO = +e.target.value; $('tv').textContent = TEMPO + ' bpm'; };
  $('countin').onchange = e => { COUNTIN = e.target.checked; SV('countin', COUNTIN); };
  $('metro').onchange = e => { METRO = e.target.checked; SV('metro', METRO); };
  syncUI(); drawScore(); window.scrollTo(0, 0);
}
function syncUI() {
  document.querySelectorAll('.parts button').forEach(b => b.setAttribute('aria-selected', b.dataset.p === ME));
  document.querySelectorAll('.mix button').forEach(b => { b.setAttribute('aria-pressed', !mute[b.dataset.m]); b.classList.toggle('me', b.dataset.m === ME); });
}

// ---------------- partitura de la parte elegida
let SYS = [], SW = 0;
function pat(k) { const P = Object.assign({}, G[k]); return P; }
function drawScore() {
  const box = $('score'); if (!box || !G) return;
  const wide = innerWidth >= 760, nb = G.ch.split('|').length, per = wide ? Math.min(4, nb) : Math.min(2, nb);
  SW = wide ? 700 : 380;
  if (ME === 'dr') return drawDrums(box, per);
  const P = pat(ME); P.per = per;
  SYS = (ME === 'bs' ? PIANO.systemsBass : ME === 'gt' ? PIANO.systemsGtr : PIANO.systems)(P, Object.assign({W: SW, sp: wide ? 5.4 : 5.2, tr: 0, per, forcePer: per}, ME !== 'bs' ? {big: true} : {}));
  let y = 0, h = '';
  SYS.forEach((L, k) => { h += `<g transform="translate(0 ${y.toFixed(1)})">${PIANO.toSVG(L)}<rect id="ph${k}" x="0" y="2" width="6" height="${(L.H - 4).toFixed(1)}" rx="3" class="ph" visibility="hidden"/></g>`; L.y = y; y += L.H + 6; });
  box.innerHTML = `<svg viewBox="-4 0 ${SW + 8} ${Math.max(1, y - 6).toFixed(1)}" width="100%" role="img" aria-label="Score">${h}</svg>`;
}
function drawDrums(box, per) {
  const D = G.dr, M = G.meter === '12/8' ? 24 : 16, nb = G.ch.split('|').length, sp = 5.4;
  const bars = []; for (let b = 0; b < nb; b++) { const r = {}; for (const k in D) { let v = D[k].slice(b * M, (b + 1) * M); if (M === 24) v = v.split('').filter((c, i) => i % 2 === 0).join(''); r[k] = v; } bars.push(r); }
  SYS = []; let y = 0, h = ''; const meter = M === 24 ? '12/8' : '4/4';
  for (let b0 = 0, k = 0; b0 < nb; b0 += per, k++) {
    let x = 0, row = '', H = 0; const slotX = {};
    for (let b = b0; b < Math.min(nb, b0 + per); b++) {
      const first = b === b0, w = (SW - 40) / per + (first ? 40 : 0);
      const r = NOTE.staff(bars[b], {W: w, sp, meter, first: b === 0, cont: !first, start: b === 0, end: b === nb - 1 ? 'repeat' : 'single'});
      row += `<g transform="translate(${x.toFixed(1)} 0)">${r.svg}</g>`; H = Math.max(H, r.H);
      const n = M === 24 ? 12 : 16; r.slotX.forEach((sx, i) => slotX[b * M + (M === 24 ? i * 2 : i)] = x + sx); x += w;
    }
    h += `<g transform="translate(0 ${y.toFixed(1)})">${row}<rect id="ph${k}" x="0" y="2" width="6" height="${(H - 4).toFixed(1)}" rx="3" class="ph" visibility="hidden"/></g>`;
    SYS.push({bars: [b0, Math.min(nb, b0 + per)], y, H, dslot: slotX}); y += H + 8;
  }
  box.innerHTML = `<svg viewBox="-4 0 ${SW + 8} ${Math.max(1, y - 8).toFixed(1)}" width="100%" role="img" aria-label="Drum part">${h}</svg>`;
}

// ---------------- audio (mismo motor de sonido que los Groove Players)
let ctx = null, master = null, REVIN = null, bufs = {}, INST = {}, loaded = false, playing = false, timer = null, nextT = 0, cin = 0, POS = 0, visQ = [], openHat = null, WL = null;
const live = [], byKey = new Map(), rr = {};
function b64buf(b) { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
function onset(buf) { const x = buf.getChannelData(0); for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.02) return Math.max(0, i / buf.sampleRate - 0.002); return 0; }
async function initAudio() {
  if (ctx) return; try { ctx = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'playback'}); } catch (e) { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.2; comp.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = 0.42; master.connect(comp);
  const conv = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 0.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4); }
  conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.12; conv.connect(wet).connect(master); REVIN = ctx.createGain(); REVIN.connect(conv);
  toast('Loading sounds…');
  const jobs = Object.entries(ASSETS.snd).map(([k, v]) => ctx.decodeAudioData(b64buf(v)).then(b => bufs[k] = {b, o: onset(b)}));
  for (const [name, v] of Object.entries(INSTS)) for (const [m, b64] of Object.entries(v.pts)) jobs.push(ctx.decodeAudioData(b64buf(b64)).then(b => { (INST[name] = INST[name] || {})[m] = {b, o: onset(b)}; }));
  await Promise.all(jobs); loaded = true; $('toast').hidden = true;
}
const NV = {hh: 3, ride: 2, kick: 2, snare: 2, ghost: 2};
const GN = {hh: 3.4, hhA: 2.2, hho: 3.0, hhp: 2.4, ride: 3.6, crash: .85, snare: .8, snareA: .8, ghost: 1.0, xstick: 1.6, kick: .6, sticks: 1.2, tom1: 1.4, tom2: 1.4, ftom: 1.5};
function hit(name, t, gain) {
  let key = name; if (NV[name]) { rr[name] = ((rr[name] || 0) + 1) % NV[name]; key = name + '_' + rr[name]; } else if (!name.startsWith('click')) key = name + '_0';
  const B = bufs[key]; if (!B) return null; const s = ctx.createBufferSource(); s.buffer = B.b; const g = ctx.createGain(); g.gain.value = gain;
  s.connect(g).connect(master); s.start(t, B.o); return {s, g};
}
const play1 = (n, t, v = 1) => hit(n, t, 1.2 * (GN[n] || 1) * v);
function strike(k, c, t) {
  if (k === 'hh') { if (openHat && openHat.t < t) { openHat.g.gain.setTargetAtTime(0, t, 0.012); openHat = null; } if (c === 'x') play1('hh', t, .8); else if (c === 'X') play1('hhA', t); else { const r = play1('hho', t, c === 'O' ? 1.2 : 1); if (r) openHat = {...r, t}; } }
  else if (k === 'hf') { if (openHat && openHat.t < t) { openHat.g.gain.setTargetAtTime(0, t, 0.012); openHat = null; } play1('hhp', t); }
  else if (k === 'rd') play1('ride', t, c === 'b' ? 1.3 : 1); else if (k === 'cr') play1('crash', t);
  else if (k === 'bd') play1('kick', t);
  else if (k === 't1') play1('tom1', t, c === 'A' ? 1.2 : 1); else if (k === 't2') play1('tom2', t, c === 'A' ? 1.2 : 1); else if (k === 'ft') play1('ftom', t, c === 'A' ? 1.2 : 1);
  else if (k === 'sn') { if (c === 'c') play1('xstick', t, .9); else if (c === 'g') play1('ghost', t); else play1(c === 'A' ? 'snareA' : 'snare', t, .9); }
}
function note(inst, m, t, dur, lv, from) {
  const P = INST[inst]; if (!P) return; let best = null; for (const k of Object.keys(P)) if (best === null || Math.abs(+k - m) < Math.abs(best - m)) best = +k;
  const B = P[best], src = ctx.createBufferSource(); src.buffer = B.b; src.playbackRate.value = Math.pow(2, (m - best) / 12);
  if (from != null) { src.playbackRate.setValueAtTime(Math.pow(2, (from - best) / 12), t); src.playbackRate.linearRampToValueAtTime(Math.pow(2, (m - best) / 12), t + 0.08); }
  const g = ctx.createGain(); src.connect(g); g.connect(master); if (!inst.startsWith('bass')) g.connect(REVIN);
  const rel = inst.startsWith('bass') ? .04 : .09, end = t + dur;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + 0.004); g.gain.setValueAtTime(lv, end); g.gain.setTargetAtTime(0, end, rel); src.start(t, B.o); src.stop(end + rel * 6);
  const key = inst + m, prev = byKey.get(key);
  if (prev && prev.end > t) { prev.g.gain.cancelScheduledValues(t); prev.g.gain.setTargetAtTime(0, t, 0.015); try { prev.src.stop(t + 0.12); } catch (e) {} }
  const v = {src, g, end: end + rel * 6}; byKey.set(key, v); live.push(v);
  while (live.length && live[0].end < t) live.shift();
  if (live.length > 48) { const o = live.shift(); o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.02); try { o.src.stop(t + 0.15); } catch (e) {} }
}
let X = null;   // partes expandidas
function prep() {
  X = {gt: PIANO.expand(G.gt), kb: PIANO.expand(G.kb), bs: PIANO.expand(G.bs)};
  X.M = X.gt.M; X.n = X.gt.n; X.nb = X.gt.nb;
  let pm = false; for (const nt of X.gt.hands.gt || []) { if (nt.art === 'm') pm = true; else if (nt.art) pm = false; nt.pm = pm; }   // P.M. sigue hasta la siguiente nota con otra marca
}
const accOf = a => (a === '>' || a === 'a' || a === '^') ? 1.3 : 1;
function schedule() {
  const M = X.M, bn = X.n, total = bn * X.nb, s = 60 / TEMPO / M.beat;
  while (nextT < ctx.currentTime + 0.2) {
    if (cin > 0) { play1('sticks', nextT, cin === bn / M.beat ? 1 : .8); cin--; nextT += M.beat * s; continue; }
    const i = POS, sw = M.beat === 4 ? (G.swing || 0) : 0, t = nextT + (sw === 8 ? [0, .333, .667, .333][i % 4] : sw === 16 ? (i % 2 ? .333 : 0) : 0) * s;
    if (!mute.gt) for (const nt of X.gt.hands.gt || []) if (nt.s === i) {
      const tone = 'g' + (G.tone || 'clean'); let dur = (nt.d + (nt.wrap || 0)) * s * (nt.d <= 2 ? 0.85 : 0.97);
      if (nt.art === 's' || nt.art === 'a') dur = Math.min(dur, s * 1.2);
      const ghost = nt.art === 'x', palm = nt.art === 'm' || nt.pm, lv = .5 / Math.sqrt(Math.max(1, nt.ps.length) * 0.6) * (nt.v / 0.85) * accOf(nt.art) * (ghost ? .5 : 1) * 0.9;
      const order = nt.ps.map((p, k) => k); if (nt.art === 'U') order.reverse();
      const gap = nt.ps.length > 1 ? (nt.art === 'D' || nt.art === 'U' ? .011 : .006) : 0;
      order.forEach((k, j) => { const m = nt.ps[k].m, tt = t + j * gap;
        if (ghost) note('gmute', m, tt, .05, lv * 1.2); else note(palm ? 'gmute' : (INST[tone] ? tone : 'gclean'), m, tt, palm ? Math.min(dur, .16) : dur, lv, nt.art === 'b' ? m - 2 : null); });
    }
    if (!mute.kb) for (const hand of ['rh', 'lh']) for (const nt of X.kb.hands[hand] || []) if (nt.s === i) {
      let dur = (nt.d + (nt.wrap || 0)) * s * (nt.d <= 2 ? 0.85 : 0.97); if (nt.art === 's' || nt.art === 'a') dur = Math.min(dur, s * 1.2);
      const inst = INST[G.snd] ? G.snd : 'piano', k = inst === 'organ' ? 0.55 : inst === 'clav' ? 0.8 : 1;
      const lv = (hand === 'rh' ? .38 : .45) / Math.sqrt(nt.ps.length) * 1.35 * (nt.v / 0.85) * accOf(nt.art) * k;
      for (const p of nt.ps) note(inst, p.m, t, dur, lv);
    }
    if (!mute.bs) { const lst = X.bs.hands.bs || []; for (const nt of lst) if (nt.s === i) {
      let dur = (nt.d + (nt.wrap || 0)) * s * (nt.d <= 2 ? 0.85 : 0.97); if (nt.art === 's' || nt.art === 'a') dur = Math.min(dur, s * 1.2);
      const ghost = nt.art === 'x', bl = .7 * (nt.v / 0.85) * accOf(nt.art) * (ghost ? .45 : (nt.art === 'h' || nt.art === 'p') ? .75 : 1);
      const prev = nt.art === '/' ? lst[lst.indexOf(nt) - 1] : null;
      for (const p of nt.ps) note('bassf', p.m, t, ghost ? Math.min(dur, .06) : dur, bl, prev ? prev.ps[0].m : null); } }
    if (!mute.dr) for (const k of ['hf', 'hh', 'rd', 'cr', 't1', 't2', 'ft', 'sn', 'bd']) { const r = G.dr[k]; if (!r) continue; const c = r[i % r.length]; if (c && c !== '.') strike(k, c, t); }
    if (METRO && i % M.beat === 0) hit(i % bn === 0 ? 'click' : 'click2', t, i % bn === 0 ? .4 : .28);
    visQ.push([t, i]); nextT += s; POS = (POS + 1) % total;
  }
}
const outLat = () => { try { return Math.min(0.35, (ctx.outputLatency || 0) + (ctx.baseLatency || 0)); } catch (e) { return 0; } };
function draw() {
  if (!playing) return; const now = ctx.currentTime - outLat() + 0.012;
  let last = null; while (visQ.length && visQ[0][0] <= now) last = visQ.shift();
  if (last) { const i = last[1], bar = Math.floor(i / X.n);
    SYS.forEach((L, k) => { const r = $('ph' + k); if (!r) return; const on = bar >= L.bars[0] && bar < L.bars[1]; r.setAttribute('visibility', on ? 'visible' : 'hidden');
      if (on) { const x = L.dslot ? L.dslot[i] : L.slotX ? L.slotX[i] : null; if (x != null) r.setAttribute('x', (x - 3).toFixed(1)); } }); }
  requestAnimationFrame(draw);
}
async function play() {
  if (!G) return; await initAudio(); if (ctx.state === 'suspended') await ctx.resume(); if (!loaded) return;
  prep(); playing = true; visQ = []; POS = 0; cin = COUNTIN ? X.n / X.M.beat : 0; nextT = ctx.currentTime + 0.08; timer = setInterval(schedule, 25); schedule();
  $('picon').setAttribute('d', 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z'); $('play').setAttribute('aria-label', 'Stop'); requestAnimationFrame(draw);
  try { if ('wakeLock' in navigator && !WL) { WL = await navigator.wakeLock.request('screen'); WL.addEventListener('release', () => WL = null); } } catch (e) {}
}
function stop() {
  if (!playing) return; playing = false; clearInterval(timer);
  for (const v of live) { try { v.g.gain.cancelScheduledValues(ctx.currentTime); v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); v.src.stop(ctx.currentTime + 0.1); } catch (e) {} } live.length = 0;
  if ($('picon')) { $('picon').setAttribute('d', 'M7 5v14l12-7z'); $('play').setAttribute('aria-label', 'Play'); }
  document.querySelectorAll('.ph').forEach(r => r.setAttribute('visibility', 'hidden'));
  if (WL) { WL.release(); WL = null; }
}

// ---------------- escáner (cámara + jsQR)
let SCAN = null;
async function scan() {
  stop(); const dlg = $('scanner'); dlg.hidden = false; const v = $('cam'), cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently: true});
  try { SCAN = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}, audio: false}); }
  catch (e) { dlg.hidden = true; toast('Camera not available. Open the code with your phone camera instead.'); return; }
  v.srcObject = SCAN; await v.play();
  const tick = () => { if (!SCAN) return;
    if (v.readyState >= 2) { const w = 480, h = Math.round(v.videoHeight / v.videoWidth * w) || 360; cv.width = w; cv.height = h; cx.drawImage(v, 0, 0, w, h);
      const r = jsQR(cx.getImageData(0, 0, w, h).data, w, h, {inversionAttempts: 'dontInvert'}); const me = r && parseMe(r.data); if (me) { closeScan(); meCode(me); return; } const c = r && parseCode(r.data);
      if (c) { closeScan(); openCode(c[0], c[1]); return; } }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
function closeScan() { if (SCAN) SCAN.getTracks().forEach(t => t.stop()); SCAN = null; $('scanner').hidden = true; }

// ---------------- inicio
$('home').onclick = home; $('scan').onclick = scan; $('scanx').onclick = closeScan;
addEventListener('resize', () => { if (G && !playing) drawScore(); });
function meCode(k) { setMe(k, true); history.replaceState(null, '', location.pathname); toast('You are the ' + {gt: 'guitarist', kb: 'keyboard player', bs: 'bass player', dr: 'drummer'}[k] + '. Now scan any groove.'); if (G) show(G); else home(); }
addEventListener('hashchange', () => { const me = parseMe(location.hash); if (me) return meCode(me); const c = parseCode(location.hash); if (c && (!G || String(G.n) !== c[0])) openCode(c[0], c[1]); });
if (REV) { if (!ME) setMe('gt', false); else LOCK = false; home(); }
else { const me = parseMe(location.hash), c = parseCode(location.hash); if (me) meCode(me); else if (c) openCode(c[0], c[1]); else home(); }
if (!REV && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
