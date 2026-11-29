// Partitura de batería en SVG (port del motor del libro). Coordenadas internas con origen abajo, como en el PDF.
const NOTE = (() => {
  const UP = ['cr', 'hh', 'rd', 't1', 't2', 'sn', 'ft'], DN = ['bd', 'hf'];
  const POS = {cr: 10, hh: 9, rd: 8, t1: 7, t2: 6, sn: 5, ft: 3, bd: 1, hf: -1};
  const XH = new Set(['cr', 'hh', 'rd', 'hf']);
  const ch = c => String.fromCharCode(c);
  const EG = {5: [3, 2], 6: [3, 3], 7: [2, 2, 3], 8: [3, 3, 2], 9: [3, 3, 3], 10: [3, 3, 2, 2], 11: [3, 3, 3, 2], 13: [3, 3, 3, 2, 2], 15: [3, 3, 3, 3, 3]};
  function meterInfo(meter) {
    if (meter === 'T4') return {n: 12, groups: [3, 3, 3, 3], grid: 8, trip: true, sig: '4/4'};
    if (!meter || meter === '4/4') return {n: 16, groups: [4, 4, 4, 4], grid: 16, trip: false, sig: '4/4'};
    if (meter === '12/8') return {n: 12, groups: [3, 3, 3, 3], grid: 8, trip: false, sig: '12/8'};
    const [sig, grp] = meter.split(':'); const [top, bot] = sig.split('/').map(Number);
    let g;
    if (bot === 4) g = Array(top).fill(4);
    else { const e = grp ? grp.split('+').map(Number) : (EG[top] || Array(top >> 1).fill(2).concat(top % 2 ? [1] : [])); g = e.map(v => 2*v); }
    return {n: g.reduce((a, b) => a + b, 0), groups: g, grid: 16, trip: false, sig};
  }
  const chunks = (d, legal) => { const o = []; while (d > 0) { const c = Math.max(...legal.filter(v => v <= d)); o.push(c); d -= c; } return o; };
  function events(slots, groups, legal0, six, allOn) {
    const beats = []; let b0 = 0;
    for (const gl of groups) {
      const on = []; for (let i = 0; i < gl; i++) if (slots[b0+i].length) on.push(i);
      const plain = six && on.every(i => i % 3 === 0), legal = six ? (plain ? [3, 6] : [1, 2, 3, 4]) : legal0;
      let ev = [];
      if (!on.length) { let p = 0; for (const c of (legal.includes(gl) ? [gl] : chunks(gl, legal))) { ev.push([b0+p, c, 'r']); p += c; } }
      else {
        let p = 0; for (const c of chunks(on[0], legal)) { ev.push([b0+p, c, 'r']); p += c; }
        on.forEach((i, k) => { const end = k+1 < on.length ? on[k+1] : gl, d = end - i, c0 = Math.max(...legal.filter(v => v <= d));
          ev.push([b0+i, c0, 'n']); let q = i + c0; for (const c of chunks(d - c0, legal)) { ev.push([b0+q, c, 'r']); q += c; } });
      }
      if (six) { ev = ev.map(([a, d, k]) => [a, plain ? d*2/3 : d, k]); ev.gl = plain ? 4 : 6; ev.tup = !plain; ev.t3 = !plain && (allOn ? [0,1,2,3,4,5].every(i => !allOn[b0+i] || i % 2 === 0) : on.every(i => i % 2 === 0)); }
      else ev.gl = gl;
      beats.push(ev); b0 += gl;
    }
    return beats;
  }
  // bar: dict de filas; opts: {W, sp, meter('4/4'|'12/8'|'T4'), first, start, end('repeat'|'single'|'final'), count, ink}
  function staff(bar, o) {
    const sp = o.sp || 6, W = o.W, six = String(bar.grid || '') === '6', MI = six ? {n: 24, groups: [6, 6, 6, 6], grid: 16, trip: false, sig: '4/4'} : meterInfo(o.meter), trip = MI.trip, g16 = MI.grid === 16, sub = g16 ? 4 : 3, n = MI.n, legal = g16 ? [1, 2, 3, 4, 6] : [1, 2, 3];
    const R = {}; for (const k of UP.concat(DN)) R[k] = (bar[k] || '').padEnd(n, '.').slice(0, n);
    const st = (bar.st || '').padEnd(n, '.').slice(0, n), hasSt = /[^.]/.test(st);
    const hasDn = DN.some(k => /[^.]/.test(R[k]));
    const extra = (o.count ? 1.6 : 0) + (hasSt ? 1.8 : 0) - ((!hasDn && (o.count || hasSt)) ? 2.6 : 0);
    const H = sp*(14.6 + extra + ((trip || six) ? 2.2 : 0)), base = sp*(4.6 + extra);
    const Y = p => H - (base + p*sp/2), YY = v => H - v;          // de coordenada "desde abajo" a SVG
    const out = []; const ink = o.ink || 'currentColor';
    const glyph = (x, yv, cp, size, mid) => out.push(`<text x="${x.toFixed(1)}" y="${YY(yv).toFixed(1)}" font-family="DGBrv" font-size="${(size || 4*sp).toFixed(1)}"${mid ? ' text-anchor="middle"' : ''} fill="${ink}">${typeof cp === 'string' ? cp : ch(cp)}</text>`);
    const line = (x1, y1, x2, y2, w) => out.push(`<line x1="${x1.toFixed(1)}" y1="${YY(y1).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${YY(y2).toFixed(1)}" stroke="${ink}" stroke-width="${w}"/>`);
    const dot = (x, yv, r) => out.push(`<circle cx="${x.toFixed(1)}" cy="${YY(yv).toFixed(1)}" r="${r.toFixed(2)}" fill="${ink}"/>`);
    const poly = (pts) => out.push(`<polygon points="${pts.map(([x, yv]) => x.toFixed(1) + ',' + YY(yv).toFixed(1)).join(' ')}" fill="${ink}"/>`);
    const y = p => base + p*sp/2;
    for (const p of [0, 2, 4, 6, 8]) line(0, y(p), W, y(p), 0.55);
    if (!o.cont) line(0, y(0), 0, y(8), 0.9);
    if (!o.cont) glyph(sp*0.9, y(4), 0xE069);
    let x;
    if (o.first) {
      const [top, bot] = MI.sig.split('/'); const two = Math.max(top.length, bot.length) > 1;
      const dg = (t, p) => glyph(sp*(two ? 5.0 : 4.3), y(p), [...t].map(d => ch(0xE080 + +d)).join(''), 4*sp, true);
      dg(top, 6); dg(bot, 2); x = sp*(two ? 7.4 : 6.2);
    } else x = o.cont ? sp*0.9 : sp*4.0;
    if (o.start) { line(x, y(0), x, y(8), 1.8); line(x+sp*0.55, y(0), x+sp*0.55, y(8), 0.6); dot(x+sp*1.05, y(3), sp*0.2); dot(x+sp*1.05, y(5), sp*0.2); x += sp*1.3; }
    const endw = (o.end === 'repeat' || o.end === 'final') ? sp*1.4 : sp*0.6;
    const pad = sp*1.6, barw = W - x - endw, bx = x + pad, slotw = (barw - 2*pad)/(n - 0.4);
    const slotX = []; for (let i = 0; i < n; i++) slotX.push(bx + i*slotw + sp*0.59);
    const up = [], dn = [];
    for (let i = 0; i < n; i++) { up.push(UP.filter(k => R[k][i] !== '.').map(k => [k, R[k][i]])); dn.push(DN.filter(k => R[k][i] !== '.').map(k => [k, R[k][i]])); }
    const hw = sp*1.18;
    function voice(slots, isUp) {
      const beamy = isUp ? y(9) + sp*3.0 : y(1) - sp*3.4;
      const allOn = up.map((u, i) => u.length > 0 || dn[i].length > 0);
      for (const ev of events(slots, MI.groups, legal, six, allOn)) {
        if (ev.tup && isUp) { const s0 = ev.filter(e => e[2] === 'n').map(e => e[0]);
          if (s0.length) { const acc = s0.some(q => slots[q].some(([, sy]) => 'AFDXO'.includes(sy)));
            glyph(bx + (s0[0] + s0[s0.length-1])/2*slotw + sp*0.59 + sp*0.55, y(9) + sp*3.9 + (acc ? sp*1.6 : 0), ev.t3 ? 0xE883 : 0xE886, 3.2*sp, true); } }
        const notes = ev.filter(e => e[2] === 'n'), xs = {};
        for (const [s, d, k] of ev) {
          const xc = bx + s*slotw;
          if (k === 'r') {
            if (!isUp && d === ev.gl) continue;
            let cp, dotted, big;
            if (g16) { cp = {1: 0xE4E7, 2: 0xE4E6, 3: 0xE4E6, 4: 0xE4E5, 6: 0xE4E5}[d]; dotted = d === 3 || d === 6; big = d >= 4; }
            else { cp = {1: 0xE4E6, 2: 0xE4E5, 3: 0xE4E5}[d]; dotted = d === 3 && !trip; big = d >= 2; }
            const ry = isUp ? (big ? y(4) : y(6)) : y(0);
            glyph(xc, ry, cp); if (dotted) dot(xc + sp*(big ? 1.4 : 1.6), ry + sp*0.5, sp*0.2);
            continue;
          }
          const items = slots[s]; let mark = false;
          for (const [inst, sym] of items) {
            const p = POS[inst], yy = y(p);
            const xo = (sym === 'p' && items.some(([k]) => k === 'hh')) ? -hw*1.15 : 0, xh = xc + xo;
            if (p >= 10) line(xh - sp*0.35, y(10), xc + hw + sp*0.35, y(10), 0.6);
            if (XH.has(inst)) {
              glyph(xh, yy, inst === 'rd' && sym === 'b' ? 0xE0DB : 0xE0A9);
              if ('oO'.includes(sym)) glyph(xc + hw*0.18, beamy + sp, 0xE5E7, 3.4*sp);
              if (sym === 'p') { glyph(xh - sp*0.62, yy, 0xE0F5, 3.4*sp); glyph(xh + hw + sp*0.02, yy, 0xE0F6, 3.4*sp); }
              if ('XO'.includes(sym)) mark = true;
            } else if (sym === 'c') glyph(xc, yy, 0xE0B3);
            else {
              glyph(xc, yy, 0xE0A4);
              if ('fF'.includes(sym)) glyph(xc - sp*1.4, yy, 0xE560, 2.4*sp);
              if ('dD'.includes(sym)) {
                const gs = 2.5*sp, hw2 = hw*0.62, gx1 = xc - sp*2.75, gx2 = xc - sp*1.65;
                for (const gx of [gx1, gx2]) { glyph(gx, yy, 0xE0A4, gs); line(gx + hw2 - 0.2, yy + sp*0.1, gx + hw2 - 0.2, yy + sp*2.4, 0.5); }
                for (const lv of [0, 1]) line(gx1 + hw2 - 0.2, yy + sp*2.4 - lv*sp*0.5, gx2 + hw2 - 0.2, yy + sp*2.4 - lv*sp*0.5, 1.2);
              }
              if ('FDA'.includes(sym)) mark = true;
              if (sym === 'g') { glyph(xc - sp*0.62, yy, 0xE0F5, 3.4*sp); glyph(xc + hw + sp*0.02, yy, 0xE0F6, 3.4*sp); }
            }
            if ((d === 3 && !trip) || (g16 && d === 6)) dot(xc + hw + sp*0.6, yy + (p % 2 ? 0 : sp*0.5), sp*0.2);
          }
          if (mark) {
            if (isUp) glyph(xc + hw*0.02, beamy + sp*(items.some(([, sy]) => 'oO'.includes(sy)) ? 2.1 : 1.0), 0xE4A0);
            else glyph(xc + hw*0.02, beamy - sp*1.6, 0xE4A1);
          }
          const ps = items.map(([i]) => POS[i]); let sx;
          if (isUp) {
            sx = xc + hw - 0.35; line(sx, y(Math.min(...ps)) + sp*0.15, sx, beamy, 0.7);
            if (items.some(([, sy]) => sy === 'z')) glyph(sx - sp*0.62, y(Math.max(...ps)) + sp*1.6, 0xE22A, 3.2*sp);
          } else { sx = xc + 0.35; line(sx, y(Math.max(...ps)) - sp*0.15, sx, beamy, 0.7); }
          xs[s] = sx;
        }
        const beamable = notes.filter(nn => g16 ? nn[1] < 4 : nn[1] === 1);
        const runs = []; let cur = [];
        for (const nn of notes) { if (beamable.includes(nn)) cur.push(nn); else { if (cur.length) runs.push(cur); cur = []; } }
        if (cur.length) runs.push(cur);
        for (const run of runs) if (run.length === 1) {
          const [s0, d0] = run[0];
          if (g16 && d0 >= 4) continue;
          const fl = g16 ? ({1: [0xE242, 0xE243], 2: [0xE240, 0xE241], 3: [0xE240, 0xE241]}[d0])[isUp ? 0 : 1] : [0xE240, 0xE241][isUp ? 0 : 1];
          glyph(xs[s0] - 0.3, beamy, fl);
        }
        for (const run of runs.filter(r => r.length >= 2)) {
          const t = sp*0.5, dirn = isUp ? -1 : 1;
          const bar_ = (x1, x2, lvl) => { const yb = beamy + dirn*lvl*sp*0.8, y2 = yb + (isUp ? -t : t); poly([[x1, yb], [x2, yb], [x2, y2], [x1, y2]]); };
          const xl = run.map(nn => xs[nn[0]]);
          bar_(xl[0] - 0.35, xl[xl.length-1] + 0.35, 0);
          run.forEach(([s, d], i) => {
            if (d !== 1 || !g16) return;
            if (i+1 < run.length && run[i+1][1] === 1) bar_(xs[s] - 0.35, xs[run[i+1][0]] + 0.35, 1);
            else if (!(i > 0 && run[i-1][1] === 1)) { const L = sp*1.1; if (i > 0) bar_(xs[s] - L, xs[s] + 0.35, 1); else bar_(xs[s] - 0.35, xs[s] + L, 1); }
          });
        }
      }
    }
    voice(up, true); voice(dn, false);
    if (trip) {
      const ytop = y(9) + sp*3.0 + sp*0.9;
      for (let b = 0; b < MI.groups.length; b++) if ([0, 1, 2].some(i => up[b*3+i].length)) {
        const acc = [0, 1, 2].some(i => up[b*3+i].some(([, sy]) => 'AFDXO'.includes(sy)));
        glyph(bx + (b*3+1)*slotw + sp*0.59 + sp*0.55, acc ? ytop + sp*1.6 : ytop, 0xE883, 3.2*sp, true);
      }
    }
    const txt = (xx, yv, s, size, wt) => out.push(`<text x="${xx.toFixed(1)}" y="${YY(yv).toFixed(1)}" font-family="var(--body), sans-serif" font-size="${size.toFixed(1)}" font-weight="${wt}" text-anchor="middle" fill="${ink}">${s}</text>`);
    if (o.count) {
      const busy = sub === 3 || [...Array(n >> 1)].some((_, j) => UP.concat(DN).some(k => R[k][2*j+1] !== '.')), e8 = g16 && MI.sig.endsWith('/8');
      const yy = base - sp*(hasDn ? 4.9 : 2.3);
      if (six) { for (let i = 0; i < 24; i += 3) txt(slotX[i], yy, i % 6 ? '&amp;' : String(i/6 + 1), sp*1.5, 500); }
      else for (let i = 0; i < n; i++) {
        if (!busy && i % 2) continue;
        let t;
        if (e8) t = i % 2 ? '&amp;' : String(i/2 + 1);
        else { t = (sub === 3 ? ['%', '&amp;', 'a'] : ['%', 'e', '&amp;', 'a'])[i % sub]; if (t === '%') t = String(Math.floor(i/sub) + 1); }
        txt(slotX[i], yy, t, sp*1.5, 500);
      }
    }
    if (hasSt) {
      const yy = base - sp*((hasDn ? 4.9 : 2.3) + (o.count ? 1.7 : 0));
      for (let i = 0; i < n; i++) if (st[i] !== '.') txt(slotX[i], yy, st[i], sp*1.55, 700);
    }
    const xe = W;
    if (o.end === 'repeat' || o.end === 'final') {
      line(xe - 0.9, y(0), xe - 0.9, y(8), 1.8); line(xe - sp*0.65, y(0), xe - sp*0.65, y(8), 0.6);
      if (o.end === 'repeat') { dot(xe - sp*1.15, y(3), sp*0.2); dot(xe - sp*1.15, y(5), sp*0.2); }
    } else line(xe, y(0), xe, y(8), 0.8);
    return {svg: out.join(''), H, slotX, top: Y(8.6), bottom: Y(-0.6)};
  }
  return {staff, meterInfo};
})();
