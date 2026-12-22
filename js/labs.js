/* Lesson widgets with their own maths or layout: point-and-figure, relative strength, MIDAS topfinder,
   pairs trading, option pricer, Kelly, equity-curve and data-mining simulators, rebalancing, bonds. */
(function (G) {
  'use strict';
  const { h, fmt } = G.U, D = G.Demos, S = G.Synth, T = G.TA, kv = D.kv;
  const col = { up: '#2fbf88', down: '#f0625d', gold: '#f2c14e', blue: '#5aa9ff', violet: '#c58cff', grey: '#8592a4' };
  const cap = (own, note) => { const t = [own, note].filter(Boolean); return t.length ? h('div', { class: 'demo-cap', html: t.map(G.U.md).join('<br>') }) : null; };
  /* Shell: title, tag, buttons, sliders, output row, body. sliders: [key, label, value, min, max, step] */
  function lab(title, tag, sliders, draw, { buttons = [], caption, note, body, first } = {}) {
    const v = {}, out = h('div', { class: 'demo-out' }), ctl = h('div', { class: 'demo-ctrl' }), host = body || h('div', { style: { padding: '6px 12px' } });
    sliders.forEach(([k, label, val, min, max, step]) => {
      v[k] = val; const b = h('b', null, val);
      ctl.append(h('label', null, h('span', null, label + ' ', b), h('input', { type: 'range', min, max, step: step || 1, value: val, 'aria-label': label, oninput: e => { v[k] = +e.target.value; b.textContent = e.target.value; run(); } })));
    });
    const run = () => { const r = draw(v, host); if (r) out.replaceChildren(...r); };
    const el = h('div', { class: 'demo' }, h('div', { class: 'demo-head' }, h('b', null, title), h('span', { class: 'tag' + (tag === 'Simulated' ? ' demo' : '') }, tag), h('span', { class: 'sp' }), buttons.map(([l, fn]) => h('button', { class: 'btn small ghost', onclick: () => { Promise.resolve(fn(v)).then(run); } }, l))), host, ctl, out, cap(caption, note));
    setTimeout(() => { first && first(); run(); });
    return el;
  }
  const svg = (W, H, inner, label) => h('div', { html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${G.U.esc(label)}" style="width:100%;height:auto;display:block">${inner}</svg>` });
  const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" fill="${o.c || col.grey}" font-size="${o.s || 12}" text-anchor="${o.a || 'start'}">${G.U.esc(s)}</text>`;
  /* Multi-line chart with a shared y axis; optional zero/guide lines */
  function lines(series, { H = 220, guides = [], fmtY = fmt.big, labels = ['Start', 'End'], min, max, label = 'Line chart' } = {}) {
    const W = 680, all = series.flatMap(s => s.data.filter(v => v != null && isFinite(v))).concat(guides.map(g => g.v)); let mx = max != null ? max : Math.max(...all), mn = min != null ? min : Math.min(...all); if (mx === mn) { mx += 1; mn -= 1; }
    const n = Math.max(...series.map(s => s.data.length)), x = i => 52 + i / (n - 1 || 1) * (W - 62), y = v => 12 + (1 - (v - mn) / (mx - mn)) * (H - 36);
    const inner = guides.map(g => `<line x1="52" x2="${W - 10}" y1="${y(g.v)}" y2="${y(g.v)}" stroke="${g.c || 'rgba(255,255,255,.22)'}" stroke-dasharray="4 4"/>` + (g.t ? txt(W - 12, y(g.v) - 4, g.t, { a: 'end', s: 11 }) : '')).join('')
      + series.map(s => { let d = '', pen = false; s.data.forEach((v, i) => { if (v == null || !isFinite(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(Math.max(mn, Math.min(mx, v))).toFixed(1); pen = true; }); return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ''} opacity="${s.o || 1}"/>`; }).join('')
      + txt(4, y(mx) + 6, fmtY(mx)) + txt(4, y(mn) + 2, fmtY(mn)) + txt(52, H - 6, labels[0]) + txt(W - 10, H - 6, labels[1], { a: 'end' });
    const named = series.filter(s => s.name);
    return h('div', null, svg(W, H, inner, label), named.length ? h('div', { class: 'legend' }, named.map(s => h('span', null, h('i', { style: { background: s.color } }), s.name))) : null);
  }

  /* ---------- point and figure ---------- */
  D.EXTRA['point-figure'] = caption => {
    let seed = 5, bars = null; const fresh = () => { bars = S.walk(260, { seed, start: 60, sigma: 0.016 }); }; fresh();
    return lab('Point-and-figure chart', 'Simulated', [['box', 'Box size $', 1, 0.5, 4, 0.5], ['rev', 'Reversal (boxes)', 3, 1, 5]], (v, host) => {
      const all = T.pointFigure(bars, v.box, v.rev), cols = all.slice(-46);
      if (!cols.length) { host.replaceChildren(h('p', { class: 'muted' }, 'No column yet: price has not moved one full box. Choose a smaller box.')); return [kv('Columns', 0)]; }
      const lo = Math.min(...cols.map(c => c.lo)) - 1, hi = Math.max(...cols.map(c => c.hi)) + 1, rows = hi - lo + 1, cell = Math.max(5, Math.min(16, 300 / rows)), W = 680, H = rows * cell + 10, cw = Math.min(cell * 1.15, (W - 60) / cols.length), y = b => 5 + (hi - b) * cell + cell / 2;
      let sig = null; cols.forEach((c, k) => { const p = cols[k - 2]; if (p && c.x && c.hi > p.hi) sig = ['Double-top buy signal', 'up', k]; else if (p && !c.x && c.lo < p.lo) sig = ['Double-bottom sell signal', 'down', k]; });
      const step = Math.max(1, Math.ceil(14 / cell)), g = []; for (let b = lo; b <= hi; b++) if ((b - lo) % step === 0) g.push(`<line x1="46" x2="${W}" y1="${y(b)}" y2="${y(b)}" stroke="rgba(255,255,255,.05)"/>` + txt(2, y(b) + 4, (b * v.box).toFixed(v.box % 1 ? 1 : 0), { s: 11 }));
      const r = Math.min(cell, cw) * 0.38, marks = cols.map((c, k) => { const x = 54 + k * cw + cw / 2; let s = ''; for (let b = c.lo; b <= c.hi; b++) s += c.x ? `<path d="M${x - r} ${y(b) - r}L${x + r} ${y(b) + r}M${x + r} ${y(b) - r}L${x - r} ${y(b) + r}" stroke="${col.up}" stroke-width="1.5"/>` : `<circle cx="${x}" cy="${y(b)}" r="${r}" fill="none" stroke="${col.down}" stroke-width="1.5"/>`; return s; }).join('');
      host.replaceChildren(svg(W, H, g.join('') + marks, 'Point-and-figure chart of X and O columns'));
      const last = cols[cols.length - 1];
      return [kv('Bars condensed', bars.length + ' days → ' + all.length + ' columns'), kv('Current column', last.x ? 'X (rising)' : 'O (falling)', last.x ? 'up' : 'down'), sig ? kv('Latest signal', sig[0], sig[1]) : kv('Latest signal', 'none'), kv('Reverses after', '$' + (v.box * v.rev).toFixed(2))];
    }, { caption, buttons: [['New example', () => { seed++; fresh(); }]], note: 'Time is ignored: a new X or O appears only when price moves a full box, and a new column only after a move of box × reversal the other way. Bigger boxes filter more noise.' });
  };

  /* ---------- relative strength ---------- */
  D.EXTRA['relative-strength'] = caption => {
    let seed = 4;
    return lab('Relative strength (ratio) line', 'Simulated', [['edge', 'Stock edge over the index, % a year', 15, -40, 40, 5], ['beta', 'Beta', 1, 0, 2, 0.1]], (v, host) => {
      const r = S.rng(seed * 97), n = 180, ix = [100], st = [100];
      for (let i = 1; i < n; i++) { const m = 0.0003 + S.gauss(r) * 0.009 + (i > 70 && i < 110 ? -0.004 : 0); ix.push(ix[i - 1] * Math.exp(m)); st.push(st[i - 1] * Math.exp(m * v.beta + v.edge / 100 / 252 + S.gauss(r) * 0.007)); }
      const ratio = st.map((s, i) => 100 * s / ix[i]), ma = T.sma(ratio, 30);
      host.replaceChildren(lines([{ data: st, color: col.gold, name: 'Stock' }, { data: ix, color: col.blue, name: 'Index' }], { H: 190, labels: ['Day 1', 'Day ' + n], fmtY: x => x.toFixed(0) }), lines([{ data: ratio, color: col.up, name: 'Ratio: stock ÷ index × 100' }, { data: ma, color: col.grey, name: '30-day average of the ratio', dash: 1 }], { H: 130, guides: [{ v: 100 }], labels: ['', ''], fmtY: x => x.toFixed(0) }));
      const out = ratio[n - 1] - 100;
      return [kv('Stock', fmt.pct(st[n - 1] - 100, 1)), kv('Index', fmt.pct(ix[n - 1] - 100, 1)), kv('Relative performance', fmt.pct(out, 1), out >= 0 ? 'up' : 'down')];
    }, { caption, buttons: [['New example', () => { seed++; }]], note: 'A rising ratio means the stock beats the index, even on days when both fall. This is comparative relative strength, not the RSI oscillator.' });
  };

  /* ---------- MIDAS topfinder ---------- */
  D.EXTRA['topfinder'] = caption => {
    const box = h('div', { class: 'demo-chart' }); let chart, seed = 2, bars, L, F, D0;
    const build = () => { // accelerating rise: first pullback well above the launch low, then steepening, then the break
      for (let k = 0; k < 40; k++, seed++) {
        const pts = [[0, 66], [18, 58], [20, 57], [34, 70], [42, 67.5], [56, 81], [62, 79.5], [74, 97], [80, 108], [92, 94], [104, 90]];
        bars = S.barsFromPath(S.shape(pts, { seed, noise: 0.0035 }), { seed, vol: 0.008 }); L = 20; for (let i = 14; i <= 24; i++) if (bars[i].l < bars[L].l) L = i;
        F = 42; for (let i = 37; i <= 47; i++) if (bars[i].l < bars[F].l) F = i;
        D0 = T.topfinderFit(bars, L, F); if (D0) return;
      }
    };
    return lab('MIDAS topfinder', 'Simulated', [['fit', 'Fuel volume D, % of the fitted value', 100, 50, 220, 5]], v => {
      if (!chart) chart = D.mkChart(box, { fitBars: 110, rightPad: 3 });
      if (chart.bars !== bars) chart.setData(bars);
      const vol = D0 * v.fit / 100, tf = T.topfinder(bars, L, vol), s1 = T.anchoredVwap(bars, L, 0, b => b.l).mid; let d = 0, end = null;
      for (let i = L; i < bars.length; i++) { d += bars[i].v; if (end == null && d >= vol) end = i; }
      const ov = [{ type: 'line', data: s1, color: col.up, width: 1.5, dash: [4, 3] }, { type: 'line', data: tf, color: col.gold, width: 2 }, { type: 'markers', items: [{ i: L, price: bars[L].l, shape: 'up', color: col.up, text: 'Launch' }, { i: F, price: bars[F].l, shape: 'up', color: col.gold, text: 'Fit here' }] }];
      if (end != null) ov.push({ type: 'zone', i1: end, i2: end, color: 'rgba(240,98,93,.35)', label: 'Fuel spent' });
      chart.setOverlays(ov);
      const gap = tf[F] == null ? null : (bars[F].l / tf[F] - 1) * 100;
      return [kv('Gap at the fit point', gap == null ? 'curve already ended' : fmt.pct(Math.abs(gap) < 0.005 ? 0 : gap, 2), gap != null && Math.abs(gap) < 0.15 ? 'up' : ''), kv('Projected end', end == null ? 'beyond this chart' : 'bar ' + (end - L) + ' after launch'), kv('Volume used by the last bar', Math.min(999, Math.round(d / vol * 100)) + '%'), h('span', { class: 'muted' }, 'Gold: topfinder. Green dashes: ordinary MIDAS curve from the same launch.')];
    }, { body: box, caption, first: build, buttons: [['New example', v => { seed++; build(); }]], note: 'The topfinder averages only the last e units of volume, with e = d × (1 − d ÷ D), where d is volume since the launch. You choose D so the curve touches the first pullback; the trend is expected to tire when d reaches D. It forecasts a volume, not a date or a price.' });
  };

  /* ---------- pairs trading ---------- */
  D.EXTRA['pairs-spread'] = caption => {
    let seed = 3;
    return lab('Pairs trade: spread z-score', 'Simulated', [['hl', 'Half-life of the spread, days', 10, 2, 60], ['look', 'Look-back for mean and σ', 20, 5, 100], ['en', 'Enter at ± z', 1.5, 0.5, 3, 0.1], ['ex', 'Exit at ± z', 0, 0, 1, 0.1]], (v, host) => {
      const r = S.rng(seed * 131), n = 260, x = [50], sp = [0], lam = Math.log(2) / v.hl;
      for (let i = 1; i < n; i++) { x.push(x[i - 1] * Math.exp(S.gauss(r) * 0.012)); sp.push(sp[i - 1] - lam * sp[i - 1] + S.gauss(r) * 0.35); }
      const y = x.map((p, i) => 10 + 1.2 * p + sp[i]), sd = T.stdev(sp, v.look), m = T.sma(sp, v.look), z = sp.map((s, i) => sd[i] ? (s - m[i]) / sd[i] : null);
      let pos = 0, held = 0, pnl = 0, trades = 0; const eq = [0]; // held lags pos by a day: a signal at one close is filled at the next
      for (let i = 1; i < n; i++) { pnl += held * (sp[i] - sp[i - 1]); held = pos; if (z[i] != null) { if (pos > 0 && z[i] >= -v.ex) { pos = 0; trades++; } else if (pos < 0 && z[i] <= v.ex) { pos = 0; trades++; } if (!pos && z[i] <= -v.en) pos = 1; else if (!pos && z[i] >= v.en) pos = -1; } eq.push(pnl); }
      host.replaceChildren(lines([{ data: y, color: col.gold, name: 'Stock Y' }, { data: x, color: col.blue, name: 'Stock X' }], { H: 150, fmtY: q => q.toFixed(0) }), lines([{ data: z, color: col.violet, name: 'z-score of the spread Y − 1.2X' }], { H: 160, guides: [{ v: v.en, c: col.down, t: 'short the spread' }, { v: -v.en, c: col.up, t: 'buy the spread' }, { v: 0 }], labels: ['', ''], fmtY: q => q.toFixed(1) }), lines([{ data: eq, color: col.up, name: 'Profit in dollars per unit of spread, before costs' }], { H: 110, guides: [{ v: 0 }], labels: ['', ''], fmtY: q => q.toFixed(1) }));
      return [kv('Closed trades', trades), kv('Profit per unit', pnl.toFixed(2), pnl >= 0 ? 'up' : 'down'), h('span', { class: 'muted' }, 'z = (spread − its average) ÷ its standard deviation; each signal is filled at the next close')];
    }, { caption, buttons: [['New example', () => { seed++; }]], note: 'Each stock wanders, but the combination Y − 1.2X keeps returning to its mean. Raise the half-life and the edge thins out: a slow spread ties up capital and gives few trades. Real pairs can stop being cointegrated altogether.' });
  };

  /* ---------- market breadth: 200 stocks, an index carried by the largest ten ---------- */
  D.EXTRA.breadth = caption => {
    let seed = 6; const N = 200, days = 320, warm = 70, turn = 210;
    return lab('Market breadth: index against its stocks', 'Simulated', [['nar', 'How narrow the last rally is, %', 80, 0, 100, 5], ['top', 'Weight of the ten largest stocks, %', 40, 10, 70, 5]], (v, host) => {
      const r = S.rng(seed * 53), px = Array.from({ length: N }, () => [100]), w = i => i < 10 ? v.top / 1000 : (1 - v.top / 100) / (N - 10), idx = [100], ad = [0], net = [];
      for (let t = 1; t < days; t++) {
        const late = t > turn && t < 290, end = t >= 290, mkt = S.gauss(r) * 0.006; let ch = 0, up = 0, dn = 0;
        for (let i = 0; i < N; i++) { const big = i < 10, mu = end ? -0.004 : late ? (big ? 0.0032 : 0.0014 - 0.0032 * v.nar / 100) : 0.0009, d = mu + mkt + S.gauss(r) * 0.014, p = px[i]; p.push(p[t - 1] * Math.exp(d)); ch += w(i) * (Math.exp(d) - 1); if (d > 0) up++; else dn++; }
        idx.push(idx[t - 1] * (1 + ch)); ad.push(ad[t - 1] + up - dn); net.push(up - dn);
      }
      const e19 = T.ema(net, 19), e39 = T.ema(net, 39), osc = net.map((_, i) => e19[i] != null && e39[i] != null ? e19[i] - e39[i] : null), ma = px.map(p => T.sma(p, 50)), above = idx.map((_, t) => ma[0][t] == null ? null : px.reduce((a, p, i) => a + (p[t] > ma[i][t] ? 1 : 0), 0) / N * 100), cut = a => a.slice(warm);
      const at = (a, f, t0, t1) => { let b = t0; for (let t = t0; t < t1; t++) if (f(a[t], a[b])) b = t; return b; }, hi = (x, y) => x > y, pi = at(idx, hi, 0, days), pa = at(ad, hi, 0, days);
      const lab2 = ['Day ' + warm, 'Day ' + days];
      host.replaceChildren(lines([{ data: cut(idx), color: col.gold, name: 'Weighted index' }], { H: 150, labels: lab2, fmtY: x => x.toFixed(0) }), lines([{ data: cut(ad), color: col.blue, name: 'Advance-decline line' }], { H: 130, labels: lab2, fmtY: x => x.toFixed(0) }), lines([{ data: cut(above), color: col.up, name: '% of stocks above their 50-day average' }], { H: 120, min: 0, max: 100, guides: [{ v: 50 }], labels: lab2, fmtY: x => x.toFixed(0) }), lines([{ data: [null].concat(osc).slice(warm), color: col.violet, name: 'McClellan oscillator (19-day − 39-day EMA)' }], { H: 120, guides: [{ v: 0 }], labels: lab2, fmtY: x => x.toFixed(0) }));
      return [kv('Index peak', 'day ' + (pi + 1)), kv('Advance-decline peak', 'day ' + (pa + 1), pa < pi - 10 ? 'down' : 'up'), kv('Above 50-day average at the index peak', above[pi].toFixed(0) + '%'), h('span', { class: 'muted' }, pa < pi - 10 ? `Breadth peaked ${pi - pa} days before the index: a negative divergence.` : 'Breadth and the index peaked close together: no divergence.')];
    }, { caption, buttons: [['New market', () => { seed++; }]], note: 'Two hundred stocks. After day 210 the ten largest keep rising; the first slider sets how far the other 190 lag. The index falls from day 290 in every example, so this shows what a divergence looks like, not how often one works.' });
  };

  /* ---------- Price Action Profile ---------- */
  D.EXTRA['price-action-profile'] = caption => {
    let seed = 2, bars = null, src = 'Simulated market'; const fresh = () => { bars = S.walk(1500, { seed, sigma: 0.014 }); src = 'Simulated market'; }; fresh();
    return lab('Price Action Profile', 'Simulated or real', [['n', 'Value Chart length', 5, 3, 30], ['k', 'Count within ±', 8, 1, 12]], (v, host) => {
      const vc = T.valueChart(bars, v.n), pr = T.priceActionProfile(vc), rows = pr.levels.slice().reverse(), W = 680, rh = 11, mx = Math.max(...rows.map(r => r.p), 0.001);
      const inner = rows.map((r, i) => { const y = 4 + i * rh, a = Math.abs(r.v), c = a > 8 ? (r.v > 0 ? col.down : col.up) : a > 4 ? col.gold : col.blue; return `<rect x="46" y="${y}" width="${(r.p / mx * (W - 120)).toFixed(1)}" height="${rh - 2}" fill="${c}" opacity="${a <= v.k ? 0.9 : 0.35}"/>` + (r.v % 2 === 0 ? txt(38, y + 9, (r.v > 0 ? '+' : r.v < 0 ? '−' : '') + a, { a: 'end', s: 11 }) : '') + (r.v % 4 === 0 ? txt(52 + r.p / mx * (W - 120), y + 9, (r.p * 100).toFixed(1) + '%', { s: 11 }) : ''); }).join('');
      host.replaceChildren(svg(W, rows.length * rh + 8, inner, 'Histogram of time spent at each Value Chart level'));
      const last = vc[vc.length - 1];
      return [kv('Within ±' + v.k, (pr.within(v.k) * 100).toFixed(1) + '%'), kv('Above +' + v.k, (pr.above(v.k) * 100).toFixed(1) + '%', 'down'), last ? kv('Latest close', last.c.toFixed(1)) : null, h('span', { class: 'muted' }, bars.length + ' daily bars · ' + src)].filter(Boolean);
    }, { caption, buttons: [['New example', () => { seed++; fresh(); }], ['Real BTC data', () => G.Data.candles({ type: 'crypto', symbol: 'BTC' }, '1d').then(d => { if (d.demo) throw 0; bars = d.bars; src = 'Real BTC/USD'; }).catch(() => G.U.toast('Real prices are not reachable from here.', 'warn'))]], note: 'Every bar adds one count to each level it covers. Blue is fair value (±4), gold is moderately overbought or oversold (4 to 8), and beyond ±8 is significant. Helweg and Stendahl measured 67% within ±4 and 95% within ±8 for daily soybeans.' });
  };

  /* ---------- option pricer ---------- */
  D.EXTRA['option-pricer'] = caption => D.calcDemo('Black-Scholes option pricer', [['s', 'Stock price', 100], ['k', 'Strike', 100], ['d', 'Days to expiration', 45, 1], ['iv', 'Volatility %', 25, 1], ['r', 'Interest rate %', 4, 0.25]], v => {
    const f = (S0, call, d = v.d, iv = v.iv) => T.blackScholes(S0, v.k, d / 365, v.r / 100, iv / 100, call), c = f(v.s, true), p = f(v.s, false), row = (n, a, b, dg = 3) => h('tr', null, h('td', null, n), h('td', { class: 'r num' }, a.toFixed(dg)), h('td', { class: 'r num' }, b.toFixed(dg)));
    const xs = Array.from({ length: 81 }, (_, i) => v.k * (0.7 + i * 0.0075));
    return {
      out: [kv('Call', fmt.money(c.price), 'up'), kv('Put', fmt.money(p.price), 'down'), kv('Intrinsic (call / put)', `${Math.max(0, v.s - v.k).toFixed(2)} / ${Math.max(0, v.k - v.s).toFixed(2)}`), kv('Parity check: C − P', (c.price - p.price).toFixed(2) + ' = S − K·e^(−rT)')],
      vis: h('div', null, h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Greek'), h('th', { class: 'r' }, 'Call'), h('th', { class: 'r' }, 'Put'))), h('tbody', null, row('Delta (per $1 in the stock)', c.delta, p.delta), row('Gamma (change in delta per $1)', c.gamma, p.gamma), row('Theta (per day)', c.theta, p.theta), row('Vega (per volatility point)', c.vega, p.vega), row('Rho (per 1% in rates)', c.rho, p.rho)))),
        lines([{ data: xs.map(x => f(x, true).price), color: col.blue, name: `Call value with ${v.d} days left` }, { data: xs.map(x => f(x, true, v.d / 3).price), color: col.violet, name: `Call value with ${Math.round(v.d / 3)} days left`, w: 1.4 }, { data: xs.map(x => Math.max(0, x - v.k)), color: col.grey, name: 'Value at expiration', dash: 1, w: 1.4 }], { H: 200, labels: ['Stock $' + xs[0].toFixed(0), '$' + xs[80].toFixed(0)], fmtY: q => q.toFixed(0) }))
    };
  }, (caption ? caption + ' ' : '') + 'The model assumes a European option, no dividends and constant volatility. Change one input at a time and watch which greek describes the move.');

  /* ---------- Kelly ---------- */
  D.EXTRA.kelly = caption => lab('Kelly fraction and growth', 'Calculator', [['w', 'Win rate %', 55, 5, 95], ['b', 'Average win ÷ average loss', 1.2, 0.2, 5, 0.1], ['f', 'You risk, % of the account', 5, 0, 100]], (v, host) => {
    const p = v.w / 100, k = p - (1 - p) / v.b, g = f => f >= 1 ? -Infinity : p * Math.log(1 + v.b * f) + (1 - p) * Math.log(1 - f), max = Math.min(0.99, Math.max(0.3, k * 2.4)), xs = Array.from({ length: 120 }, (_, i) => max * i / 119), ys = xs.map(x => g(x) * 100), pk = Math.max(...ys, 0.01);
    host.replaceChildren(lines([{ data: ys, color: col.up, name: 'Expected growth per trade (log %) at each risk fraction' }, { data: xs.map((x, i) => Math.abs(x - v.f / 100) <= max / 119 ? g(v.f / 100) * 100 : null), color: col.gold, w: 6, name: 'Your fraction' }], { H: 210, min: -pk * 1.6, max: pk * 1.15, guides: [{ v: 0 }], labels: ['Risk 0%', 'Risk ' + (max * 100).toFixed(0) + '%'], fmtY: q => q.toFixed(2) }));
    const gy = g(v.f / 100);
    return [kv('Kelly fraction', k > 0 ? (k * 100).toFixed(1) + '%' : '0% (no edge)', k > 0 ? 'up' : 'down'), kv('Half Kelly', (Math.max(0, k) * 50).toFixed(1) + '%'), kv('Edge per $1 risked', '$' + (p * v.b - (1 - p)).toFixed(3)), kv('Growth over 100 trades at your risk', isFinite(gy) ? fmt.pct((Math.exp(gy * 100) - 1) * 100, 0) : 'ruin', gy >= 0 ? 'up' : 'down')];
  }, { caption, note: 'Kelly = win rate − loss rate ÷ payoff ratio. Growth peaks at Kelly, falls back to zero near twice Kelly, and turns negative beyond it. Because the inputs are only estimates, most traders stay at half Kelly or far less.' });

  /* ---------- Monte Carlo equity curves ---------- */
  D.EXTRA['equity-sim'] = caption => {
    let seed = 11;
    return lab('Same edge, twenty futures', 'Simulated', [['w', 'Win rate %', 45, 20, 80], ['b', 'Average win ÷ average loss', 1.6, 0.5, 4, 0.1], ['f', 'Risk per trade %', 2, 0.5, 20, 0.5], ['n', 'Trades', 200, 50, 500, 50]], (v, host) => {
      const r = S.rng(seed * 7919), runs = [], N = 20; let dds = 0, halved = 0, worstRun = 0;
      for (let k = 0; k < N; k++) { let e = 1, pk = 1, dd = 0, ls = 0; const c = [1]; for (let i = 0; i < v.n; i++) { if (r() < v.w / 100) { e *= 1 + v.b * v.f / 100; ls = 0; } else { e *= 1 - v.f / 100; worstRun = Math.max(worstRun, ++ls); } pk = Math.max(pk, e); dd = Math.max(dd, 1 - e / pk); c.push(e); } runs.push(c); dds += dd; if (dd >= 0.5) halved++; }
      const ends = runs.map(c => c[c.length - 1]).sort((a, b) => a - b), med = (ends[9] + ends[10]) / 2, L = q => Math.log10(q);
      host.replaceChildren(lines(runs.map(c => ({ data: c.map(L), color: c[c.length - 1] >= 1 ? col.up : col.down, w: 1.1, o: 0.75 })), { H: 240, guides: [{ v: 0, t: 'starting account' }], labels: ['Trade 0', 'Trade ' + v.n], fmtY: q => Math.pow(10, q).toFixed(Math.pow(10, q) < 10 ? 2 : 0) + '×' }));
      const ex = v.w / 100 * v.b - (1 - v.w / 100);
      return [kv('Expectancy', (ex >= 0 ? '+' : '−') + Math.abs(ex).toFixed(2) + ' R per trade', ex >= 0 ? 'up' : 'down'), kv('Median result', med.toFixed(2) + '×', med >= 1 ? 'up' : 'down'), kv('Worst / best', ends[0].toFixed(2) + '× / ' + ends[N - 1].toFixed(2) + '×'), kv('Average max drawdown', (dds / N * 100).toFixed(0) + '%', 'down'), kv('Lost half at some point', halved + ' of ' + N), kv('Longest losing streak', worstRun)];
    }, { caption, buttons: [['Run again', () => { seed++; }]], note: 'Every line follows the same rules with the same odds; only the order of wins and losses differs. The scale is logarithmic. Raise the risk per trade and see how drawdowns grow much faster than results.' });
  };

  /* ---------- data mining ---------- */
  D.EXTRA['data-mining'] = caption => {
    let seed = 21;
    return lab('Best of N worthless rules', 'Simulated', [['n', 'Rules tested', 50, 1, 500], ['m', 'Months of test data', 24, 6, 120, 6]], (v, host) => {
      const r = S.rng(seed * 104729), res = [];
      for (let k = 0; k < v.n; k++) { let a = 0, b = 0; for (let i = 0; i < v.m; i++) { a += S.gauss(r) * 4; b += S.gauss(r) * 4; } res.push([a / v.m * 12, b / v.m * 12]); } // no rule has any edge; 4% monthly noise
      const best = res.reduce((x, y) => y[0] > x[0] ? y : x), W = 680, H = 230, lim = Math.max(20, ...res.flat().map(Math.abs)) * 1.08, X = q => 40 + (q + lim) / (2 * lim) * (W - 50), Y = q => 10 + (1 - (q + lim) / (2 * lim)) * (H - 34);
      host.replaceChildren(svg(W, H, `<line x1="${X(0)}" x2="${X(0)}" y1="10" y2="${H - 24}" stroke="rgba(255,255,255,.2)"/><line x1="40" x2="${W - 10}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(255,255,255,.2)"/>` + res.map(q => `<circle cx="${X(q[0]).toFixed(1)}" cy="${Y(q[1]).toFixed(1)}" r="3" fill="${col.blue}" opacity=".55"/>`).join('') + `<circle cx="${X(best[0])}" cy="${Y(best[1])}" r="7" fill="none" stroke="${col.gold}" stroke-width="2.5"/>` + txt(W - 10, H - 6, 'Return in the test, % a year →', { a: 'end' }) + txt(44, 20, '↑ Return on new data, % a year') + txt(Math.min(W - 110, X(best[0]) + 11), Y(best[1]) + 4, 'best rule', { c: col.gold }), 'Back-test return against later return for each rule'));
      return [kv('Best rule in the test', fmt.pct(best[0], 1) + ' a year', 'up'), kv('Same rule on new data', fmt.pct(best[1], 1) + ' a year', best[1] >= 0 ? '' : 'down'), kv('True edge of every rule', '0%'), h('span', { class: 'muted' }, 'Each dot is one random rule')];
    }, { caption, buttons: [['New rules', () => { seed++; }]], note: 'None of these rules has any skill. Test more of them, or use less data, and the winner looks better and better. That gap between the winner\'s test result and its true value of zero is data-mining bias.' });
  };

  /* ---------- rebalancing ---------- */
  D.EXTRA.rebalancing = caption => {
    let seed = 8;
    return lab('Rebalanced or left to drift', 'Simulated', [['w', 'Stocks at the start %', 60, 0, 100, 5], ['y', 'Years', 25, 5, 40], ['rs', 'Stock return % a year', 8, 0, 14, 0.5], ['rb', 'Bond return % a year', 4, 0, 10, 0.5]], (v, host) => {
      const r = S.rng(seed * 379), w = v.w / 100; let a = 1, s = w, b = 1 - w, pa = 1, pd = 1, da = 0, dd = 0; const A = [1], B = [1], W = [v.w];
      for (let i = 0; i < v.y; i++) { const x = Math.max(0.45, 1 + v.rs / 100 + S.gauss(r) * 0.17), y = Math.max(0.8, 1 + v.rb / 100 + S.gauss(r) * 0.055); a *= w * x + (1 - w) * y; s *= x; b *= y; const t = s + b; A.push(a); B.push(t); W.push(100 * s / t); pa = Math.max(pa, a); pd = Math.max(pd, t); da = Math.max(da, 1 - a / pa); dd = Math.max(dd, 1 - t / pd); }
      host.replaceChildren(lines([{ data: A, color: col.up, name: 'Rebalanced every year' }, { data: B, color: col.gold, name: 'Never rebalanced' }], { H: 200, min: 0, labels: ['Year 0', 'Year ' + v.y], fmtY: q => q.toFixed(1) + '×' }), lines([{ data: W, color: col.blue, name: 'Stock share of the drifting portfolio, %' }], { H: 110, min: 0, max: 100, guides: [{ v: v.w, t: 'target' }], labels: ['', ''], fmtY: q => q.toFixed(0) + '%' }));
      return [kv('Rebalanced', a.toFixed(2) + '×'), kv('Drifting', (s + b).toFixed(2) + '×'), kv('Stock share after drifting', W[W.length - 1].toFixed(0) + '%'), kv('Worst year-end drawdown', (da * 100).toFixed(0) + '% vs ' + (dd * 100).toFixed(0) + '%')];
    }, { caption, buttons: [['New market history', () => { seed++; }]], note: 'Rebalancing exists to keep risk where you set it. It sometimes adds return and sometimes costs some; press New market history a few times to see both.' });
  };

  /* ---------- bonds ---------- */
  D.EXTRA['bond-price'] = caption => D.calcDemo('Bond price and duration', [['f', 'Face value $', 1000], ['c', 'Coupon % a year', 5, 0.25], ['y', 'Market yield %', 5, 0.25], ['t', 'Years to maturity', 10, 1], ['d', 'Yield change, points', 1, 0.25]], v => {
    const n = Math.max(1, Math.round(v.t * 2)), price = y => { const i = y / 200; let p = 0; for (let k = 1; k <= n; k++) p += v.f * v.c / 200 / Math.pow(1 + i, k); return p + v.f / Math.pow(1 + i, n); };
    const P = price(v.y), P2 = price(v.y + v.d); let mac = 0; for (let k = 1; k <= n; k++) mac += (k / 2) * (v.f * v.c / 200 + (k === n ? v.f : 0)) / Math.pow(1 + v.y / 200, k); mac /= P; const mod = mac / (1 + v.y / 200), xs = Array.from({ length: 60 }, (_, i) => 0.25 + i * 0.2);
    return { out: [kv('Price now', fmt.money(P)), kv(`Price if yields move ${v.d >= 0 ? '+' : ''}${v.d}`, fmt.money(P2), P2 >= P ? 'up' : 'down'), kv('Change', fmt.pct((P2 / P - 1) * 100, 2), P2 >= P ? 'up' : 'down'), kv('Duration', mac.toFixed(2) + ' yrs (modified ' + mod.toFixed(2) + ')'), kv('Current yield', (v.f * v.c / P).toFixed(2) + '%')], vis: lines([{ data: xs.map(price), color: col.blue, name: 'Price at each market yield' }], { H: 190, guides: [{ v: v.f, t: 'face value' }], labels: ['Yield 0.25%', '12%'], fmtY: q => q.toFixed(0) }) };
  }, caption || 'Coupons are paid twice a year. Prices fall when yields rise, and long maturities fall most. Modified duration is the approximate percentage loss for a one-point rise in yield.');
})(window);
