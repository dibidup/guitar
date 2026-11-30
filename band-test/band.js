// Rehearsal Grooves — app de banda. Cada código del libro abre un groove (cifrado con la clave que lleva el código).
// Usa PIANO (pianoeng.js), NOTE (drumnote.js), INSTS (insts*.js, extra.js), ASSETS (drums.js, extra.js), GROOVES (grooves.js), jsQR.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const PARTS = [['gt', 'Guitar'], ['kb', 'Keys'], ['bs', 'Bass'], ['dr', 'Drums']];
const LVN = {1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Challenge'};
const PFX = typeof REVIEW !== 'undefined' ? 'bandrev-' : 'band-';
const ST = (k, d) => { try { const v = localStorage.getItem(PFX + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const SV = (k, v) => { try { localStorage.setItem(PFX + k, JSON.stringify(v)); } catch (e) {} };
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
  const d = $('pick'); d.hidden = false; const cx = $('pickx'); if (cx) { cx.hidden = !ME; cx.onclick = () => d.hidden = true; } d.onclick = e => { if (e.target === d && ME) d.hidden = true; };
  d.querySelectorAll('button[data-i]').forEach(b => b.onclick = () => { setMe(b.dataset.i, true); d.hidden = true; then && then(); });
}
function parseCode(s) { s = String(s || '').trim(); const i = s.indexOf('#'); if (i >= 0) s = s.slice(i + 1); const m = /^(\d{1,3})\.([A-Za-z0-9_-]{16,})$/.exec(s); return m ? [m[1], m[2]] : null; }
async function openCode(n, k, quiet) {
  try { const g = await decrypt(n, k); const o = LIB[n] || {}; LIB[n] = {k, t: g.t, style: g.style, lv: g.lv, fav: !!o.fav, ts: Date.now()}; SV('lib', LIB); show(g); }
  catch (e) { if (!quiet) toast('This code is not from the book.'); home(); }
}

// ---------------- pantallas
function stars(lv) { return '<span class="st">' + '★'.repeat(lv) + '<span class="off">' + '★'.repeat(4 - lv) + '</span></span>'; }
const REV = typeof REVIEW !== 'undefined';   // copia de revisión para el autor: toda la biblioteca, sin escanear
let META = null, REVLIST = null;
const SCANICO = '<svg viewBox="0 0 24 24"><path d="M4 4h5v2H6v3H4V4zm11 0h5v5h-2V6h-3V4zM4 15h2v3h3v2H4v-5zm14 3v-3h2v5h-5v-2h3zM8 8h3v3H8V8zm5 0h3v3h-3V8zm-5 5h3v3H8v-3zm5 0h3v3h-3v-3z"/></svg>';
const row = (n, o, nb) => `<button class="pat grow" data-n="${n}"><span><span class="n">${n}</span> ${esc(o.t)}${o.fav ? ' <span class="fv">♥</span>' : ''}</span><small>${esc(o.style)}${nb ? ' · ' + nb + ' bars' : ''} · ${stars(o.lv)}</small></button>`;
const youLine = () => ME ? `<div class="you">Your instrument: <b>${INSTN[ME]}</b><button id="chg" class="ghostb">Change</button></div>` : '';
async function reviewList() {
  if (!META) { META = []; for (const n of Object.keys(REVIEW).sort((a, b) => a - b)) { try { const g = await decrypt(n, REVIEW[n]); META.push({n, t: g.t, style: g.style, lv: g.lv, nb: g.ch.split('|').length}); } catch (e) {} } }
  const sty = [...new Set(META.map(m => m.style))].sort(), f = ST('rf', {s: '', l: 0});
  const rows = META.filter(m => (!f.s || m.style === f.s) && (!f.l || m.lv === f.l)); REVLIST = rows.map(m => +m.n);
  $('view').innerHTML = `<h2>All grooves</h2><p class="muted">Review copy: every groove of the book, without scanning (${META.length}).</p>${youLine()}
    <div class="flt"><select id="fs"><option value="">All styles</option>${sty.map(x => `<option ${x === f.s ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <select id="fl"><option value="0">All levels</option>${[1, 2, 3, 4].map(l => `<option value="${l}" ${l === f.l ? 'selected' : ''}>${'★'.repeat(l)}</option>`).join('')}</select></div>
    <div class="list">${rows.map(m => row(m.n, Object.assign({}, m, {fav: LIB[m.n] && LIB[m.n].fav}), m.nb)).join('')}</div>`;
  $('fs').onchange = e => { f.s = e.target.value; SV('rf', f); reviewList(); }; $('fl').onchange = e => { f.l = +e.target.value; SV('rf', f); reviewList(); };
  if ($('chg')) $('chg').onclick = () => picker(reviewList);
  document.querySelectorAll('.list .pat').forEach(b => b.onclick = () => openCode(b.dataset.n, REVIEW[b.dataset.n]));
}
function home() { dropRail(); if (document.body.classList.contains('focus')) setFocus(false);
  if (REV) { stop(); G = null; return reviewList(); }
  stop(); G = null; history.replaceState(null, '', location.pathname);
  const items = Object.entries(LIB).sort((a, b) => b[1].ts - a[1].ts), favs = items.filter(([, o]) => o.fav);
  $('view').innerHTML = `<h2>Your grooves</h2>${youLine()}
    ${items.length ? '' : `<div class="empty">${SCANICO}<p>Every groove in the book has its own code. Each player scans the same code and the app opens <b>their own part</b>; it plays whoever is missing.<br>Tap <b>Scan a code</b> to start.</p></div>`}
    ${favs.length ? `<h3>Favorites</h3><div class="list">${favs.map(([n, o]) => row(n, o)).join('')}</div>` : ''}
    ${items.length ? `<h3>Recently opened</h3><div class="list">${items.slice(0, 30).map(([n, o]) => row(n, o)).join('')}</div>` : ''}`;
  if ($('chg')) $('chg').onclick = () => picker(home);
  document.querySelectorAll('.list .pat').forEach(b => b.onclick = () => { const n = b.dataset.n; openCode(n, LIB[n].k); });
}
const PLAYI = 'M7 4.5v15l13-7.5z', PAUSEI = 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z';
function show(g) {
  if (!ME) return picker(() => show(g));
  stop(); G = g; TEMPO = g.bpm; for (const [k] of PARTS) mute[k] = k === ME;
  if (!REV) history.replaceState(null, '', '#' + g.n + '.' + LIB[g.n].k);
  const o = LIB[g.n], nb = g.ch.split('|').length;
  $('view').innerHTML = `<button class="btn ghost back" id="back">‹ ${REV ? 'All grooves' : 'Your grooves'}</button>
    <div class="chtitle"><small>Groove ${g.n} · ${esc(g.style)} · ${nb} bar${nb > 1 ? 's' : ''} · Key of <span style="text-transform:none">${esc(g.key.replace(/^([A-G])b/, '$1♭').replace(/^([A-G])#/, '$1♯'))}</span></small><h2>${esc(g.t)}</h2></div>
    <div class="lvline">${stars(g.lv)} <span>${LVN[g.lv]}</span><button id="fav" class="fav" aria-pressed="${!!o.fav}" aria-label="Favorite">♥</button></div>
    ${LOCK && !REV ? `<div class="you">Your part: <b>${INSTN[ME]}</b><button id="chg" class="ghostb">Change</button></div>` : `<div class="views" role="group" aria-label="Part">${PARTS.map(([k, l]) => `<button data-p="${k}" aria-pressed="${k === ME}">${l}</button>`).join('')}</div>`}
    <div id="player"><div class="scorewrap"><div class="score" id="score"></div></div>
    <div class="seekrow"><div class="qbtns"><button id="qmet" aria-pressed="${METRO}" title="Metronome" aria-label="Metronome"><svg viewBox="0 0 24 24"><path d="M9.2 2h5.6l4.6 18.5c.2.8-.4 1.5-1.2 1.5H5.8c-.8 0-1.4-.7-1.2-1.5zM10.6 4l-3.3 14h9.4l-1.2-5-3.6 3.3-1.1-1.1 4.2-3.9L13.4 4z"/></svg></button><button id="qcin" aria-pressed="${COUNTIN}" title="Count-in" aria-label="Count-in"><b>1234</b></button><button id="qfull" title="Full screen" aria-label="Full screen"><svg viewBox="0 0 24 24"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg></button></div></div>
    <div class="transport"><div class="pbtns"><button id="play" aria-label="Play"><svg viewBox="0 0 24 24"><path id="picon" d="${PLAYI}"/></svg></button><button id="prst" class="prst" aria-label="Back to start"><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM19 5v14L9 12z"/></svg></button></div>
      <div style="display:grid;gap:4px;min-width:0">${REV ? `<div class="gnav"><button id="prev" ${g.n <= 1 ? 'disabled' : ''}>‹ Previous</button><button id="next" ${!REVIEW[g.n + 1] ? 'disabled' : ''}>Next ›</button></div>` : ''}
        <div><span class="bpm"><span id="bpm">${TEMPO}</span> <small>bpm${g.meter === '12/8' ? ' ♩. · 12/8' : g.meter !== '4/4' ? ' · ' + g.meter : ''}${g.swing ? ' · swing ' + g.swing + 'ths' : ''}</small></span></div>
        <input type="range" id="tempo" min="30" max="240" value="${TEMPO}" aria-label="Tempo">
        <div class="steps"><button data-f=".5">50%</button><button data-f=".75">75%</button><button data-f=".9">90%</button><button data-f="1">100%</button><button data-d="-4">−4</button><button data-d="4">+4</button></div></div></div>
    <div class="mix chs">${PARTS.map(([k, l]) => `<button data-m="${k}" aria-pressed="${!mute[k]}">${l}</button>`).join('')}</div>
    <div class="opts"><label><input type="checkbox" id="metro" ${METRO ? 'checked' : ''}><span>Metronome</span></label><label><input type="checkbox" id="countin" ${COUNTIN ? 'checked' : ''}><span>Count-in</span></label></div>
    <div class="syncrow"><span>Sync</span><button id="sydn" aria-label="Show the score earlier">−</button><b id="syval">${SYNC > 0 ? '+' : ''}${SYNC} ms</b><button id="syup" aria-label="Show the score later">+</button><small>If the moving bar runs ahead of the sound, press +; if it lags behind, press −.</small></div>
    <p class="tip">${esc(g.tip)}</p></div>`;
  $('back').onclick = home;
  document.querySelectorAll('.views button').forEach(b => b.onclick = () => { ME = b.dataset.p; SV('me', ME); for (const [k] of PARTS) mute[k] = k === ME; syncUI(); drawScore(); });
  document.querySelectorAll('.mix button').forEach(b => b.onclick = () => { const k = b.dataset.m; mute[k] = !mute[k]; syncUI(); });
  if ($('chg')) $('chg').onclick = () => picker(() => show(g));
  if (REV) { const L = REVLIST && REVLIST.length ? REVLIST : Object.keys(REVIEW).map(Number).sort((a, b) => a - b), i = L.indexOf(+g.n);
    $('prev').disabled = i <= 0; $('next').disabled = i < 0 || i >= L.length - 1;
    $('prev').onclick = () => openCode(L[i - 1], REVIEW[L[i - 1]]); $('next').onclick = () => openCode(L[i + 1], REVIEW[L[i + 1]]); }
  $('fav').onclick = () => { LIB[g.n].fav = !LIB[g.n].fav; SV('lib', LIB); $('fav').setAttribute('aria-pressed', LIB[g.n].fav); toast(LIB[g.n].fav ? 'Added to favorites' : 'Removed from favorites'); };
  $('play').onclick = () => playing ? stop() : play();
  $('prst').onclick = () => { const was = playing; stop(); if (was) play(); };
  const setT = t => { TEMPO = Math.max(30, Math.min(240, Math.round(t))); $('tempo').value = TEMPO; $('bpm').textContent = TEMPO; syncRail(); };
  $('tempo').oninput = e => setT(+e.target.value);
  document.querySelectorAll('.steps button').forEach(b => b.onclick = () => setT(b.dataset.f ? g.bpm * +b.dataset.f : TEMPO + +b.dataset.d));
  const setCin = v => { COUNTIN = v; SV('countin', v); $('countin').checked = v; $('qcin').setAttribute('aria-pressed', v); };
  const setMet = v => { METRO = v; SV('metro', v); $('metro').checked = v; $('qmet').setAttribute('aria-pressed', v); };
  $('countin').onchange = e => setCin(e.target.checked); $('metro').onchange = e => setMet(e.target.checked);
  $('qcin').onclick = () => setCin(!COUNTIN); $('qmet').onclick = () => setMet(!METRO);
  $('qfull').onclick = () => setFocus(true);
  const sy = d => { SYNC = Math.max(-300, Math.min(300, SYNC + d)); try { localStorage.setItem('pg-sync', SYNC); } catch (e) {} $('syval').textContent = (SYNC > 0 ? '+' : '') + SYNC + ' ms'; };
  $('sydn').onclick = () => sy(-20); $('syup').onclick = () => sy(20);
  syncUI(); drawScore(); initRail(); window.scrollTo(0, 0);
}
function syncUI() { syncRail();
  document.querySelectorAll('.views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === ME));
  document.querySelectorAll('.mix button').forEach(b => { b.setAttribute('aria-pressed', !mute[b.dataset.m]); b.classList.toggle('me', b.dataset.m === ME); });
}
let SYS = [], SW = 0;
function pat(k) { const P = Object.assign({}, G[k]); return P; }
function drawScore() {
  const box = $('score'); if (!box || !G) return;
  const wide = innerWidth >= 760, nb = G.ch.split('|').length, per = wide ? Math.min(4, nb) : Math.min(2, nb);
  SW = wide ? 700 : document.body.classList.contains('focus') && innerWidth < innerHeight ? 320 : 380;   // pantalla completa en vertical: más grande
  if (ME === 'dr') buildDrums(wide ? per : 1);
  else {
    const P = pat(ME); P.per = per;
    SYS = (ME === 'bs' ? PIANO.systemsBass : ME === 'gt' ? PIANO.systemsGtr : PIANO.systems)(P, Object.assign({W: SW, sp: wide ? 5.4 : 5.2, tr: 0, per, forcePer: per}, ME !== 'bs' ? {big: true} : {}));
    SYS.forEach(L => L.svg = PIANO.toSVG(L));
  }
  const keep = playing ? CURSYS : -1; PAGE = null; PAGEH = 0; box.style.height = ''; CURSYS = keep; showSystems(0, SYS.length);
  // si no cabe todo, se pasa a páginas: solo las líneas que caben enteras, empezando por la que suena (como en los Groove Players)
  requestAnimationFrame(() => { if (box.scrollHeight > box.clientHeight + 4 || (landscape() && box.scrollHeight > innerHeight - 16)) pageFrom(playing && CURSYS >= 0 ? CURSYS : 0); });
}
function buildDrums(per) {
  const D = G.dr, M = {'12/8': 24, '3/4': 12, '6/8': 12}[G.meter] || 16, nb = G.ch.split('|').length, sp = 5.4;
  const bars = []; for (let b = 0; b < nb; b++) { const r = {}; for (const k in D) { let v = D[k].slice(b * M, (b + 1) * M); if (M === 24) v = v.split('').filter((c, i) => i % 2 === 0).join(''); r[k] = v; } bars.push(r); }
  SYS = []; const meter = G.meter === '12/8' ? '12/8' : (G.meter || '4/4');
  for (let b0 = 0; b0 < nb; b0 += per) {
    let x = 0, row = '', H = 0; const slotX = {};
    for (let b = b0; b < Math.min(nb, b0 + per); b++) {
      const first = b === b0, w = (SW - 40) / per + (first ? 40 : 0);
      const r = NOTE.staff(bars[b], {W: w, sp, meter, first: b === 0, cont: !first, start: b === 0, end: b === nb - 1 ? 'repeat' : 'single'});
      row += `<g transform="translate(${x.toFixed(1)} 0)">${r.svg}</g>`; H = Math.max(H, r.H);
      r.slotX.forEach((sx, i) => slotX[b * M + (M === 24 ? i * 2 : i)] = x + sx); x += w;
    }
    SYS.push({bars: [b0, Math.min(nb, b0 + per)], H, dslot: slotX, svg: row});
  }
}
let PAGE = null, PAGEH = 0, CURSYS = -1;   // [primera, última+1] líneas visibles cuando la partitura va por páginas
function showSystems(a, z) {
  let y = 0, g = '';
  SYS.forEach((L, k) => { if (k < a || k >= z) return; L.y = y; g += `<g transform="translate(0 ${y.toFixed(1)})">${L.svg}<rect id="ph${k}" x="0" y="2" width="6" height="${(L.H - 4).toFixed(1)}" rx="3" class="ph" visibility="hidden"/></g>`; y += L.H + 6; });
  const box = $('score'); box.innerHTML = `<svg viewBox="-4 0 ${SW + 8} ${Math.max(1, y - 6).toFixed(1)}" width="100%" role="img" aria-label="Score">${g}</svg>`;
  box.style.alignContent = ''; box.scrollTop = 0;
}
function pageFrom(k) {
  const box = $('score'); if (!box) return; const svg0 = box.querySelector('svg'); box.style.alignContent = 'start';
  if (!PAGEH) { PAGEH = landscape() || document.body.classList.contains('focus') ? Math.min(box.clientHeight, innerHeight - 16) : box.clientHeight; box.style.height = PAGEH + 'px'; }   // el recuadro no cambia de alto al pasar de página; en horizontal, nunca más alto que la pantalla
  const room = PAGEH - 8, wpx = (svg0 ? svg0.parentElement.clientWidth : box.clientWidth) - 16, sc = wpx / (SW + 8);
  let z = k, h = 0; while (z < SYS.length && (z === k || h + (SYS[z].H + 6) * sc <= room / 0.85)) { h += (SYS[z].H + 6) * sc; z++; }
  PAGE = [k, z]; showSystems(k, z);
  const svg = box.querySelector('svg'), hh = h - 6 * sc;
  if (svg && hh > room) { svg.style.width = Math.max(50, room / hh * 100).toFixed(1) + '%'; svg.style.margin = '0 auto'; }
}
// pasa de página sola: cuando suena una línea que no se ve, enseña esa y las siguientes que quepan
function follow(k) { if (k === CURSYS) return; CURSYS = k; if (PAGE && (k < PAGE[0] || k >= PAGE[1])) pageFrom(k); }

// barra lateral (móvil en horizontal): play, tempo y mezclador sin bajar la página
function initRail() {
  document.querySelectorAll('body > .rail').forEach(r => r.remove());
  const r = document.createElement('div'); r.className = 'rail'; r.id = 'rail'; r.setAttribute('aria-label', 'Quick controls');
  r.innerHTML = `<button id="rplay" class="rbig" aria-label="Play"><svg viewBox="0 0 24 24"><path d="${PLAYI}"/></svg></button>
    ${REV ? '<div class="rrow"><button id="rprev" aria-label="Previous groove">‹</button><button id="rnext" aria-label="Next groove">›</button></div>' : ''}
    <div class="rlab">Tempo</div><div class="rrow"><button id="rtdn" aria-label="Slower">−</button><button id="rtup" aria-label="Faster">+</button></div><div class="rval" id="rbpm"></div>
    <div class="rmix">${PARTS.map(([k, l]) => `<button data-rm="${k}" aria-pressed="${!mute[k]}">${l}</button>`).join('')}</div>`;
  document.body.appendChild(r); document.body.classList.add('hasrail');
  const go = sel => { const el = document.querySelector(sel); if (el && !el.disabled) el.click(); syncRail(); };
  $('rplay').onclick = () => go('#play'); $('rtdn').onclick = () => go('.steps [data-d="-4"]'); $('rtup').onclick = () => go('.steps [data-d="4"]');
  if (REV) { $('rprev').onclick = () => go('#prev'); $('rnext').onclick = () => go('#next'); }
  r.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => go(`.mix button[data-m="${b.dataset.rm}"]`));
  syncRail();
}
function syncRail() { syncFbar(); const r = $('rail'); if (!r) return;
  $('rbpm').textContent = TEMPO + ' bpm';
  $('rplay').innerHTML = `<svg viewBox="0 0 24 24"><path d="${playing ? PAUSEI : PLAYI}"/></svg>`;
  r.querySelectorAll('[data-rm]').forEach(b => b.setAttribute('aria-pressed', !mute[b.dataset.rm])); }
function dropRail() { document.querySelectorAll('body > .rail').forEach(r => r.remove()); document.body.classList.remove('hasrail'); }
// pantalla completa: solo la partitura; botones de play, inicio y «volver» flotando
function setFocus(on) {
  document.body.classList.toggle('focus', on);
  try { if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) {}
  document.querySelectorAll('body > .fbar').forEach(x => x.remove()); if (on) buildFbar();
  setTimeout(() => { if ($('score')) drawScore(); if ($('player')) $('player').scrollIntoView({block: 'start'}); }, 120);
}
function buildFbar() {
  const fb = document.createElement('div'); fb.className = 'fbar';
  fb.innerHTML = '<button class="fprst" aria-label="Back to start"><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM19 5v14L9 12z"/></svg></button><button class="fplay" aria-label="Play"></button><button class="fexit" aria-label="Exit full screen"><svg viewBox="0 0 24 24"><path d="M10 4v6H4V8h4V4zm4 0h2v4h4v2h-6zM4 14h6v6H8v-4H4zm10 0h6v2h-4v4h-2z"/></svg>Back</button>';
  document.body.appendChild(fb);
  fb.querySelector('.fplay').onclick = () => { $('play') && $('play').click(); syncFbar(); };
  fb.querySelector('.fprst').onclick = () => { $('prst') && $('prst').click(); syncFbar(); };
  fb.querySelector('.fexit').onclick = () => setFocus(false);
  syncFbar();
}
function syncFbar() { const b = document.querySelector('body > .fbar .fplay'); if (b) b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${playing ? PAUSEI : PLAYI}"/></svg>`; }
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('focus')) setFocus(false); });
const landscape = () => matchMedia('(orientation:landscape) and (max-height:560px)').matches;

// ---------------- audio (mismo motor de sonido que los Groove Players)
let ctx = null, master = null, REVIN = null, bufs = {}, INST = {}, loaded = false, playing = false, timer = null, nextT = 0, cin = 0, POS = 0, visQ = [], openHat = null, WL = null;
const live = [], byKey = new Map(), rr = {}, dlive = [];
function b64buf(b) { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
function onset(buf) { const x = buf.getChannelData(0); for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.02) return Math.max(0, i / buf.sampleRate - 0.002); return 0; }
async function initAudio() {
  if (ctx) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  try { ctx = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'playback'}); } catch (e) { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  try { ctx.resume(); } catch (e) {}   // iOS: dentro del toque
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
  s.connect(g).connect(master); s.start(t, B.o); const v = {s, g}; dlive.push(v); if (dlive.length > 64) dlive.shift(); return v;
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
  if (live.length > 96) { const o = live.shift(); o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.02); try { o.src.stop(t + 0.15); } catch (e) {} }
}
let X = null;   // partes expandidas
const GTV = 1.9;   // volumen de la guitarra en la mezcla de banda
const TONEV = {clean: 1.3, drive: 2.0, dist: 1.1, steel: 1, nylon: 1.7, jazz: 2.4};   // medido por la revisión (RMS por parte)
function prep() {
  X = {gt: PIANO.expand(G.gt), kb: PIANO.expand(G.kb), bs: PIANO.expand(G.bs)};
  X.M = X.gt.M; X.n = X.gt.n; X.nb = X.gt.nb;
  let pm = false; for (const nt of X.gt.hands.gt || []) { if (nt.art === 'm') pm = true; else if (nt.art) pm = false; nt.pm = pm; }   // P.M. sigue hasta la siguiente nota con otra marca
}
const accOf = a => (a === '>' || a === 'a' || a === '^') ? 1.3 : 1;
function schedule() {
  const M = X.M, bn = X.n, total = bn * X.nb, s = 60 / TEMPO / M.beat;
  if (cin <= 0 && nextT < ctx.currentTime - .05) { const k = Math.ceil((ctx.currentTime - nextT) / s); POS = (POS + k) % total; nextT += k * s; visQ = []; }   // tras un parón (pantalla, pestaña) no se amontonan las notas
  while (nextT < ctx.currentTime + 0.2) {
    if (cin > 0) { play1('sticks', nextT, cin === bn / M.beat ? 1 : .8); cin--; nextT += M.beat * s; continue; }
    const i = POS, sw = M.beat === 4 ? (G.swing || 0) : 0, t = nextT + (sw === 8 ? [0, .333, .667, .333][i % 4] : sw === 16 ? (i % 2 ? .333 : 0) : 0) * s;
    if (!mute.gt) for (const nt of X.gt.hands.gt || []) if (nt.s === i) {
      const tone = 'g' + (G.tone || 'clean'); let dur = (nt.d + (nt.wrap || 0)) * s * (nt.d <= 2 ? 0.85 : 0.97);
      if (nt.art === 's' || nt.art === 'a') dur = Math.min(dur, s * 1.2);
      const ghost = nt.art === 'x', palm = nt.art === 'm' || nt.pm, PMD = tone !== 'gclean' && !!INST[tone], lv = .5 / Math.sqrt(Math.max(1, nt.ps.length) * 0.6) * (nt.v / 0.85) * accOf(nt.art) * (ghost ? .5 : 1) * GTV * (TONEV[G.tone] || 1);   // 30/11: guitarra más alta (en banda se perdía)
      const order = nt.ps.map((p, k) => k); if (nt.art === 'U') order.reverse();
      const gap = nt.ps.length > 1 ? (nt.art === 'D' || nt.art === 'U' ? .011 : .006) : 0;
      order.forEach((k, j) => { const m = nt.ps[k].m, tt = t + j * gap;
        if (ghost) note('gmute', m, tt, .05, lv * 1.2); else note(palm ? (PMD ? tone : 'gmute') : (INST[tone] ? tone : 'gclean'), m, tt, palm ? Math.min(dur, PMD ? .2 : .16) : dur, palm && PMD ? lv * 1.15 : lv, nt.art === 'b' ? m - 2 : null); });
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
let SYNC = 0; try { SYNC = +(localStorage.getItem('pg-sync') || 0) || 0; } catch (e) {}   // ajuste fino, en ms (+ = la imagen más tarde), el mismo que en los Groove Players
const outLat = () => { try { return Math.min(0.35, (ctx.outputLatency || 0) + (ctx.baseLatency || 0)); } catch (e) { return 0; } };
function draw() {
  if (!playing) return; const now = ctx.currentTime - outLat() + 0.012 - SYNC / 1000;
  let last = null; while (visQ.length && visQ[0][0] <= now) last = visQ.shift();
  if (last) { const i = last[1], bar = Math.floor(i / X.n);
    const ks = SYS.findIndex(L => bar >= L.bars[0] && bar < L.bars[1]); if (ks >= 0) follow(ks);
    SYS.forEach((L, k) => { const r = $('ph' + k); if (!r) return; const on = k === ks; r.setAttribute('visibility', on ? 'visible' : 'hidden');
      if (on) { const sl = L.dslot || L.slotX, x = sl ? sl[i] : null; if (x != null) { const nx = sl[i + 1], w = nx != null && nx > x ? Math.min(nx - x, 26) : 8; r.setAttribute('x', (x - 2).toFixed(1)); r.setAttribute('width', w.toFixed(1)); } } }); }
  requestAnimationFrame(draw);
}
async function play() {
  if (!G || playing) return; const want = G; if ($('play')) $('play').classList.add('busy'); await initAudio(); if (ctx.state === 'suspended') await ctx.resume(); if ($('play')) $('play').classList.remove('busy'); if (!loaded || G !== want || playing) return;
  prep(); playing = true; visQ = []; POS = 0; cin = COUNTIN ? X.n / X.M.beat : 0; nextT = ctx.currentTime + 0.08; timer = setInterval(schedule, 25); schedule();
  if (landscape() && $('score')) $('score').scrollIntoView({behavior: 'smooth', block: 'start'}); syncRail();
  $('picon').setAttribute('d', PAUSEI); $('play').setAttribute('aria-label', 'Stop'); requestAnimationFrame(draw);
  try { if ('wakeLock' in navigator && !WL) { WL = await navigator.wakeLock.request('screen'); WL.addEventListener('release', () => WL = null); } } catch (e) {}
}
function stop() {
  if (!playing) return; playing = false; clearInterval(timer);
  for (const v of live) { try { v.g.gain.cancelScheduledValues(ctx.currentTime); v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); v.src.stop(ctx.currentTime + 0.1); } catch (e) {} } live.length = 0;
  for (const v of dlive) { try { v.g.gain.cancelScheduledValues(ctx.currentTime); v.g.gain.setTargetAtTime(0, ctx.currentTime, .015); v.s.stop(ctx.currentTime + .08); } catch (e) {} } dlive.length = 0; openHat = null;
  if ($('picon')) { $('picon').setAttribute('d', PLAYI); $('play').setAttribute('aria-label', 'Play'); }
  document.querySelectorAll('.ph').forEach(r => r.setAttribute('visibility', 'hidden')); CURSYS = -1; if (PAGE) pageFrom(0);
  syncRail(); if (WL) { WL.release(); WL = null; }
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
$('scan').onclick = scan; $('scanx').onclick = closeScan;
// al girar el móvil (también sonando) se rehace la partitura para la pantalla nueva y, en horizontal, se coloca arriba
let RSZ = null; addEventListener('resize', () => { clearTimeout(RSZ); RSZ = setTimeout(() => { if (!G) return; drawScore(); if (landscape()) requestAnimationFrame(() => requestAnimationFrame(() => { const b = $('score'); if (b) b.scrollIntoView({block: 'start'}); })); }, 250); });
function meCode(k) { setMe(k, true); history.replaceState(null, '', location.pathname); toast('You are the ' + {gt: 'guitarist', kb: 'keyboard player', bs: 'bass player', dr: 'drummer'}[k] + '. Now scan any groove.'); if (G) show(G); else home(); }
addEventListener('hashchange', () => { const me = parseMe(location.hash); if (me) return meCode(me); const c = parseCode(location.hash); if (c && (!G || String(G.n) !== c[0])) openCode(c[0], c[1]); });
if (REV) { document.body.classList.add('rev'); if (!ME) setMe('gt', false); else LOCK = false; home(); }
else { const me = parseMe(location.hash), c = parseCode(location.hash); if (me) meCode(me); else if (c) openCode(c[0], c[1]); else home(); }
if (!REV && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

document.addEventListener('visibilitychange', async () => { try { if (document.visibilityState === 'visible' && playing && !WL && 'wakeLock' in navigator) { WL = await navigator.wakeLock.request('screen'); WL.addEventListener('release', () => WL = null); } } catch (e) {} });
