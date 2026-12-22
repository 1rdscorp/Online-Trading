/* Practice: chart-replay trading simulator, pattern & candle spotting,
   Elliott labelling, calculation drills and quiz review. */
(function (G) {
  'use strict';
  const { h, store, fmt, icon, toast, shuffle, md } = G.U;
  const S = G.Synth, T = G.TA;
  const best = (k, v) => { const b = store.get('best', {}); if (v != null && (b[k] == null || v > b[k])) { b[k] = v; store.set('best', b); } return b[k]; };

  const DRILLS = [
    ['replay', 'trend', 'Trade the chart', 'Replay real or simulated price history bar by bar. Go long or short, use your indicators, and see how you did against buy-and-hold.'],
    ['patterns', 'pattern', 'Spot the chart pattern', 'Twenty-six formations: head and shoulders, tops and bottoms, flags, wedges, triangles, diamonds, bounces and more.'],
    ['candles', 'candle', 'Spot the candlestick', 'Fifteen candle signals: doji, hammers, engulfing patterns, stars, harami, soldiers, crows and more.'],
    ['elliott', 'wave', 'Label the Elliott waves', 'Click the turning points 0-1-2-3-4-5 and the trainer checks your count against the three hard rules.'],
    ['calc', 'target', 'Number drills', 'Position size, Fibonacci levels, %b, VWAP, Sharpe and Kelly, option break-evens, put-call parity, Graham numbers: endless generated problems.'],
    ['review', 'brain', 'Quiz review', 'Mixed questions from every lesson, with priority on the ones you missed.']
  ];
  function view(el, sub) {
    const w = h('div', { class: 'wrap' }); el.append(w);
    if (!sub) {
      w.append(h('div', { class: 'prac-head' }, h('h1', null, 'Practice'), h('p', null, 'Turn what you read into skill. Every drill uses fresh charts, so you can repeat them as often as you like.')));
      const b = store.get('best', {});
      w.append(h('div', { class: 'cards3', style: { margin: '18px 0 40px' } }, DRILLS.map(([id, ic, t, d]) => h('a', { class: 'tile', href: '#practice-' + id }, h('h3', null, h('span', { class: 'ic' }, icon(ic, 22)), t), h('p', null, d), b[id] != null ? h('p', { class: 'muted', style: { fontSize: '13px' } }, 'Best: ' + (id === 'replay' ? fmt.pct(b[id], 1) : b[id] + ' in a row')) : null))));
      return;
    }
    const d = DRILLS.find(x => x[0] === sub);
    w.append(h('div', { class: 'crumb' }, h('a', { href: '#practice' }, 'Practice'), '›', h('span', null, d ? d[2] : '')));
    ({ replay, patterns: spot('patterns'), candles: spot('candles'), elliott, calc: calcDrill, review })[sub](w);
  }

  /* ---------- 1. Replay simulator ---------- */
  function replay(w) {
    const box = h('div', { class: 'chart-box' }), legend = h('div', { class: 'legend' });
    const side = h('div', { class: 'game-side' });
    w.append(h('div', { class: 'prac-head', style: { paddingTop: '6px' } }, h('h1', null, 'Trade the chart'), h('p', null, 'The right side of the chart is hidden. Step forward one bar at a time, open and close positions, and see the result at the end. Each trade uses your whole simulated $10,000 account.')),
      h('div', { class: 'game' }, h('div', null, legend, box), side));
    const chart = G.Demos.mkChart(box, { fitBars: 120, rightPad: 8 });
    let all = [], n = 0, pos = 0, entry = 0, cash = 10000, eq = 10000, trades = [], playing = null, src = 'sim', label = '', studies = [{ id: 'sma', p: { n: 20 } }, { id: 'sma', p: { n: 50 } }, { id: 'rsi' }];
    const kp = { eq: h('b'), pos: h('b'), pl: h('b'), bh: h('b') };
    const log = h('div', { class: 'trade-log' });
    const btn = { long: h('button', { class: 'btn good', onclick: () => act(1) }, 'Buy / long'), short: h('button', { class: 'btn bad', onclick: () => act(-1) }, 'Sell / short'), flat: h('button', { class: 'btn', onclick: () => act(0) }, 'Close position'), next: h('button', { class: 'btn primary', onclick: () => step(1) }, 'Next bar ›'), five: h('button', { class: 'btn', onclick: () => step(5) }, '+5'), play: h('button', { class: 'btn', onclick: () => togglePlay() }, icon('play', 16), 'Play') };
    const srcSel = h('select', { 'aria-label': 'Price history', onchange: () => start() }, [['sim', 'Simulated market (random)'], ['BTC', 'Real Bitcoin history'], ['ETH', 'Real Ethereum history'], ['SOL', 'Real Solana history']].map(([v, l]) => h('option', { value: v }, l)));
    const indSel = h('select', { 'aria-label': 'Indicators', onchange: e => { studies = { ma: [{ id: 'sma', p: { n: 20 } }, { id: 'sma', p: { n: 50 } }, { id: 'rsi' }], bb: [{ id: 'bb' }, { id: 'pctb' }], macd: [{ id: 'ema', p: { n: 21 } }, { id: 'macd' }], elliott: [{ id: 'zigzag', p: { pct: 6 } }, { id: 'rsi' }], none: [] }[e.target.value]; draw(); } }, [['ma', 'SMA 20/50 + RSI'], ['bb', 'Bollinger + %b'], ['macd', 'EMA 21 + MACD'], ['elliott', 'ZigZag swings + RSI'], ['none', 'Price only']].map(([v, l]) => h('option', { value: v }, l)));
    side.append(h('label', { class: 'field' }, 'Price history', srcSel), h('label', { class: 'field' }, 'Indicators', indSel),
      h('div', { class: 'kpis' }, h('div', { class: 'kpi' }, h('span', null, 'Account'), kp.eq), h('div', { class: 'kpi' }, h('span', null, 'Position'), kp.pos), h('div', { class: 'kpi' }, h('span', null, 'Open P/L'), kp.pl), h('div', { class: 'kpi' }, h('span', null, 'Buy & hold'), kp.bh)),
      h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' } }, btn.long, btn.short, btn.flat, btn.play, btn.next, btn.five),
      h('p', { class: 'muted', style: { fontSize: '13px', margin: 0 } }, 'Keys: B buy, S sell, C close, → next bar.'),
      h('div', { class: 'box' }, h('h4', null, 'Trades'), log), h('button', { class: 'btn ghost', onclick: () => start() }, 'New chart'));
    const key = e => { if (!document.body.contains(box)) { removeEventListener('keydown', key); return; } if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === 'b') act(1); else if (k === 's') act(-1); else if (k === 'c') act(0); else if (e.key === 'ArrowRight' && e.target.tagName !== 'CANVAS') step(1); else return; e.preventDefault(); };
    addEventListener('keydown', key);
    async function start() {
      togglePlay(false); pos = 0; cash = 10000; eq = 10000; trades = []; src = srcSel.value;
      if (src === 'sim') { all = S.walk(420, { seed: (Date.now() % 1e6) | 0 }); label = 'Simulated'; }
      else { try { const d = await G.Data.candles({ type: 'crypto', symbol: src }, '1d'); if (d.demo) throw 0; const b = d.bars; const len = Math.min(b.length, 420), off = Math.floor(Math.random() * Math.max(1, b.length - len)); all = b.slice(off, off + len); label = 'Real ' + src + ' (dates hidden until the end)'; } catch (e) { toast('Real prices are not reachable from here; using a simulated market.', 'warn'); all = S.walk(420, { seed: Date.now() % 1e6 | 0 }); label = 'Simulated'; } }
      n = 150; [...Object.values(btn)].forEach(b => b.disabled = false); draw(true);
    }
    function act(p) {
      if (n >= all.length) return; const c = all[n - 1].c;
      if (pos === p) return;
      if (pos) { const ret = pos * (c / entry - 1); cash = cash * (1 + ret); trades.push({ side: pos > 0 ? 'Long' : 'Short', entry, exit: c, ret, at: n - 1 }); }
      pos = p; entry = c; eq = cash; draw();
    }
    function step(k) { for (let j = 0; j < k && n < all.length; j++) n++; if (n >= all.length) finish(); draw(); }
    function togglePlay(force) { const on = force != null ? force : !playing; if (playing) { clearInterval(playing); playing = null; } if (on) playing = setInterval(() => { if (!document.body.contains(box)) { clearInterval(playing); return; } step(1); if (n >= all.length) togglePlay(false); }, 350); btn.play.lastChild.textContent = playing ? 'Pause' : 'Play'; }
    function value() { if (!pos) return cash; const c = all[n - 1].c; return cash * (1 + pos * (c / entry - 1)); }
    function finish() { togglePlay(false); if (pos) act(0); const ret = (cash / 10000 - 1) * 100, bh = (all[all.length - 1].c / all[149].c - 1) * 100; [btn.long, btn.short, btn.flat, btn.next, btn.five, btn.play].forEach(b => b.disabled = true); const prev = best('replay', null); best('replay', +ret.toFixed(2)); const wins = trades.filter(t => t.ret > 0).length;
      G.U.modal('Session result', h('div', null, h('div', { class: 'stats-row', style: { gridTemplateColumns: 'repeat(2,minmax(0,1fr))', margin: '0 0 12px' } }, h('div', { class: 'stat' }, h('b', { class: ret >= 0 ? 'up' : 'down' }, fmt.pct(ret, 1)), h('span', null, 'Your return')), h('div', { class: 'stat' }, h('b', { class: bh >= 0 ? 'up' : 'down' }, fmt.pct(bh, 1)), h('span', null, 'Buy and hold')), h('div', { class: 'stat' }, h('b', null, trades.length), h('span', null, 'Trades')), h('div', { class: 'stat' }, h('b', null, trades.length ? Math.round(wins / trades.length * 100) + '%' : '–'), h('span', null, 'Winners'))),
        h('p', { class: 'lead' }, ret > bh ? 'You beat buy-and-hold on this chart. Repeat it many times before trusting it: one run proves little.' : 'Buy-and-hold won this time. That is common: most active timing underperforms after costs, as the passive-investing module explains.'),
        src !== 'sim' && all[150] ? h('p', { class: 'muted' }, `The chart ran from ${fmt.day(all[150].t)} to ${fmt.day(all[all.length - 1].t)}.`) : null), close => [h('button', { class: 'btn primary', onclick: () => { close(); start(); } }, 'Play again')]); }
    function draw(fit) {
      const vis = all.slice(0, n), r = G.Studies.build(vis, studies);
      const ov = r.overlays.slice(); if (pos) ov.push({ type: 'hline', price: entry, color: pos > 0 ? '#2fbf88' : '#f0625d', label: (pos > 0 ? 'Long' : 'Short') + ' @ ' + fmt.price(entry), dash: [5, 3] });
      const marks = trades.filter(t => t.at < n).map(t => ({ i: t.at, price: t.exit, color: t.ret >= 0 ? '#2fbf88' : '#f0625d', text: fmt.pct(t.ret * 100, 1) }));
      ov.push({ type: 'markers', items: marks });
      chart.setData(vis, { keepView: !fit }); if (fit) chart.fit(120); chart.setOverlays(ov); chart.setPanes(r.panes);
      G.Demos.legendFor(legend, chart, r.info);
      const v = value(), c = vis[vis.length - 1].c;
      kp.eq.textContent = fmt.money(v); kp.eq.className = v >= 10000 ? 'up' : 'down';
      kp.pos.textContent = pos ? (pos > 0 ? 'Long' : 'Short') : 'Flat';
      const opl = pos ? pos * (c / entry - 1) * 100 : 0; kp.pl.textContent = pos ? fmt.pct(opl) : '–'; kp.pl.className = opl >= 0 ? 'up' : 'down';
      const bh = (c / all[149].c - 1) * 100; kp.bh.textContent = fmt.pct(bh, 1); kp.bh.className = bh >= 0 ? 'up' : 'down';
      log.replaceChildren(...(trades.length ? trades.slice().reverse().map(t => h('div', null, h('span', null, t.side + ' ' + fmt.price(t.entry) + ' → ' + fmt.price(t.exit)), h('b', { class: t.ret >= 0 ? 'up' : 'down' }, fmt.pct(t.ret * 100, 1)))) : [h('p', { class: 'muted', style: { margin: 0 } }, 'No trades yet. ' + label + '.')]));
    }
    start();
  }

  /* ---------- 2/3. Pattern & candle spotting ---------- */
  const LOOKALIKE = [['pipe-bottom', 'horn-bottom'], ['flag', 'high-tight-flag'], ['pennant', 'high-tight-flag'], ['flag', 'measured-move'], ['high-tight-flag', 'measured-move'], ['bump-and-run', 'broadening-top'], ['pennant', 'triangle'], ['rectangle', 'triple-top'], ['rectangle', 'triple-bottom'], ['hammer', 'hanging-man'], ['engulfing', 'tweezer-bottom'], ['harami', 'tweezer-bottom'], ['piercing', 'tweezer-bottom']];
  function spot(kind) {
    return w => {
      const ids = kind === 'patterns' ? S.patternIds : Object.keys(S.CANDLE_NAMES);
      const names = kind === 'patterns' ? S.PATTERN_NAMES : S.CANDLE_NAMES;
      let streak = 0, total = 0, right = 0;
      const box = h('div', { class: 'ex-chart' }), opts = h('div', { class: 'opts', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,200px),1fr))' } }), ex = h('div', { class: 'explain', hidden: true }), sc = h('div', { class: 'score' });
      const nextB = h('button', { class: 'btn primary', hidden: true, onclick: () => round() }, 'Next chart ›');
      w.append(h('div', { class: 'drill' }, h('div', { class: 'prac-head', style: { paddingTop: '6px' } }, h('h1', null, kind === 'patterns' ? 'Spot the chart pattern' : 'Spot the candlestick'), h('p', null, kind === 'patterns' ? 'Each chart contains one classic formation, drawn with fresh random noise every time.' : 'Look at the last candles on the right, after the trend.')), sc, h('div', { class: 'q' }, box, opts, ex, h('div', { style: { marginTop: '10px' } }, nextB))));
      const chart = G.Demos.mkChart(box, { fitBars: kind === 'patterns' ? 110 : 30, rightPad: 3 });
      const DESC = { 'double-top': 'Two peaks at about the same level, confirmed when price closes below the low between them.', 'double-bottom': 'Two lows at about the same level, confirmed by a close above the peak between them.', 'head-shoulders': 'A higher middle peak (head) between two lower peaks (shoulders); the break of the neckline completes it.', 'inverse-head-shoulders': 'The mirror image at a bottom: a lower middle trough between two higher ones.', 'triangle': 'Lower highs and higher lows converging toward an apex.', 'flag': 'A sharp pole followed by a short, gently sloping channel against the trend.', 'wedge': 'Both boundaries slope up and converge; rising wedges usually break down.', 'rectangle': 'Price bounces between flat support and resistance.', 'cup-handle': 'A rounded U-shaped base followed by a short, shallow pullback (the handle).', 'triple-top': 'Three peaks at about the same price.', 'triple-bottom': 'Three lows at about the same price, confirmed by a close above the highest peak between them.',
        'bump-and-run': 'A steady rise along a trendline, then a much steeper burst at least twice as far above the line, then a fall back through it.', 'high-tight-flag': 'A stock that nearly doubles in under two months, then pauses near its high before rising again.', 'measured-move': 'Two similar advances separated by a correction that gives back about half of the first.', 'horn-bottom': 'Two long downward spikes with one shorter bar between them. Confirmed by a close above the highest high.',
        'ascending-triangle': 'A flat top with rising lows. It usually breaks out upward.', 'descending-triangle': 'A flat bottom with falling highs. It usually breaks downward.', 'falling-wedge': 'Both boundaries slope down and converge; falling wedges usually break upward.', 'bear-flag': 'A steep drop (the pole), then a short channel drifting up against the trend.', 'pennant': 'A steep pole followed by a small, converging pause.', 'rounding-bottom': 'A long, gradual saucer with no sharp turning point.', 'broadening-top': 'Higher highs and lower lows: the swings widen like a megaphone.', 'diamond-top': 'Swings widen, then narrow, tracing a diamond at the top.', 'dead-cat-bounce': 'A collapse on bad news, a partial bounce, then a second decline to new lows.', 'pipe-bottom': 'Two neighbouring bars with long downward spikes that stand clear of the bars around them.',
        'hanging-man': 'The hammer shape, but after an advance: a warning that needs confirmation.', 'evening-star': 'A long up candle, a small body above it, then a down candle closing well into the first body.', 'dark-cloud': 'After an up candle, price opens above its high and closes below the middle of its body.', harami: 'A small body held inside the large body before it.', 'tweezer-bottom': 'Two candles with matching lows after a decline.', 'three-soldiers': 'Three rising up candles in a row, each opening inside the previous body and closing near its high.', 'three-crows': 'Three falling down candles in a row, each opening inside the previous body and closing near its low.', doji: 'Open and close are almost equal: indecision.', hammer: 'A small body at the top with a long lower shadow, after a decline.', engulfing: 'A large up candle whose body engulfs the prior down candle.', 'bearish-engulfing': 'A large down candle engulfing the prior up candle after a rise.', star: 'A long down candle, a small gapped-down "star", then a strong up candle.', 'shooting-star': 'A small body at the bottom with a long upper shadow, after a rise.', piercing: 'A down candle followed by an up candle that opens lower and closes above the midpoint of the first.', marubozu: 'A candle with no shadows: buyers in control from open to close.' };
      function round() {
        const ans = ids[Math.floor(Math.random() * ids.length)], bars = S.scenario(ans, (Math.random() * 1e6) | 0);
        chart.setData(bars); chart.fit(kind === 'patterns' ? 110 : 30); chart.setOverlays(kind === 'patterns' ? [] : [{ type: 'zone', i1: bars.length - 3, i2: bars.length - 1, color: 'rgba(242,193,78,.07)' }]);
        const clash = LOOKALIKE.filter(p => p.includes(ans)).flat(); // too close to tell apart fairly
        const choices = shuffle([ans].concat(shuffle(ids.filter(i => i !== ans && !clash.includes(i))).slice(0, 3)));
        ex.hidden = true; nextB.hidden = true;
        opts.replaceChildren(...choices.map((c, j) => h('button', { class: 'opt', onclick: e => {
          const ok = c === ans; total++; if (ok) { right++; streak++; best(kind, streak); } else streak = 0;
          [...opts.children].forEach((b, k) => { b.disabled = true; if (choices[k] === ans) b.classList.add('right'); else if (b === e.currentTarget) b.classList.add('wrong'); });
          ex.hidden = false; ex.innerHTML = `<b>${ok ? 'Correct' : 'It was a ' + G.U.esc(names[ans].toLowerCase())}.</b> ${G.U.esc(DESC[ans] || '')}`;
          if (kind === 'patterns') chart.setOverlays([{ type: 'zone', i1: 60, i2: bars.length - 8, color: 'rgba(242,193,78,.06)', label: names[ans] }]);
          nextB.hidden = false; nextB.focus(); upd();
        } }, h('span', { class: 'l' }, 'ABCD'[j]), h('span', null, names[c]))));
      }
      const upd = () => sc.replaceChildren(h('b', { class: 'num' }, `${right} / ${total}`), h('span', null, `Streak ${streak} · best ${store.get('best', {})[kind] || 0}`));
      upd(); round();
    };
  }

  /* ---------- 4. Elliott labelling ---------- */
  function elliott(w) {
    const box = h('div', { class: 'ex-chart', style: { height: '400px' } }), prog = h('div', { class: 'elliott-prog' }), res = h('div');
    w.append(h('div', { class: 'drill' }, h('div', { class: 'prac-head', style: { paddingTop: '6px' } }, h('h1', null, 'Label the Elliott waves'), h('p', null, 'Click six turning points in order: the start (0), then the ends of waves 1, 2, 3, 4 and 5. Clicks snap to the nearest high or low. The trainer checks the hard rules and compares your count with the automatic one.')),
      h('div', { class: 'q' }, box, prog, res, h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' } }, h('button', { class: 'btn', onclick: () => { chart.clearDrawings(); res.replaceChildren(); paint(0); } }, 'Clear my labels'), h('button', { class: 'btn ghost', onclick: () => showAuto() }, 'Show the automatic count'), h('button', { class: 'btn primary', onclick: () => newChart() }, 'New chart')))));
    const chart = G.Demos.mkChart(box, { fitBars: 150, rightPad: 4, elliottLen: 6, volume: false });
    let bars = [];
    const paint = k => prog.replaceChildren(...['0', '1', '2', '3', '4', '5'].map((l, j) => h('span', { class: j < k ? 'on' : '' }, l)));
    chart.on('toolprogress', k => paint(k));
    chart.on('drawings', d => { const e = d.find(x => x.kind === 'elliott'); if (!e) return; paint(6); grade(e.pts); chart.setTool(null); });
    function newChart() { bars = S.scenario(['elliott', 'elliott-down', 'elliott-ext5', 'elliott-deep2'][Math.floor(Math.random() * 4)], (Math.random() * 1e6) | 0); chart.setData(bars); chart.fit(150); chart.setOverlays([]); chart.clearDrawings(); chart.setTool('elliott'); res.replaceChildren(); paint(0); }
    function grade(pts) {
      const p = pts.map(q => ({ i: chart.idxOfT(q.t), price: q.p })), up = p[1].price > p[0].price;
      const rules = T.impulseRules(p, up), auto = T.elliottCount(bars);
      let match = 0; if (auto) auto.points.forEach((a, k) => { if (Math.abs(a.i - p[k].i) <= 3) match++; });
      const ok = rules.filter(r => !r.soft).every(r => r.ok);
      if (ok) best('elliott', (store.get('best', {}).elliott || 0) + 1);
      res.replaceChildren(h('div', { class: 'explain' }, h('b', null, ok ? 'Your count obeys the hard rules.' : 'Your count breaks at least one hard rule.'), h('ul', { class: 'rules' }, rules.map(r => h('li', { class: r.ok ? 'ok' : 'bad' }, (r.ok ? '✓ ' : '✗ ') + r.rule + (r.soft ? ' (guideline)' : '')))), auto ? h('p', { style: { margin: '6px 0 0' } }, `${match} of 6 points match the automatic count (within 3 bars).`) : null));
      chart.setTool('elliott');
    }
    function showAuto() { const r = G.Studies.build(bars, [{ id: 'elliott' }]); chart.setOverlays(r.overlays.filter(o => o.type === 'segments')); }
    newChart();
  }

  /* ---------- 5. Number drills ---------- */
  const R = (a, b, d = 0) => +(a + Math.random() * (b - a)).toFixed(d);
  const GEN = [
    () => { const acct = R(10, 100) * 1000, risk = [0.5, 1, 2][R(0, 2)], e = R(20, 200, 2), s = +(e * (1 - R(3, 10) / 100)).toFixed(2); const ans = Math.floor(acct * risk / 100 / (e - s)); return { q: `Account $${acct.toLocaleString()}, risking ${risk}% per trade. Entry $${e}, stop $${s}. How many shares (round down)?`, answer: ans, tolerance: 1, explain: `Risk $ = ${acct.toLocaleString()} × ${risk}% = $${(acct * risk / 100).toFixed(2)}. Risk per share = ${e} − ${s} = ${(e - s).toFixed(2)}. Shares = ${(acct * risk / 100).toFixed(2)} ÷ ${(e - s).toFixed(2)} = ${ans}.`, topic: 'Position sizing' }; },
    () => { const e = R(20, 150, 2), s = +(e - R(1, 8, 2)).toFixed(2), t = +(e + R(3, 25, 2)).toFixed(2); const ans = (t - e) / (e - s); return { q: `Long at $${e}, stop $${s}, target $${t}. What is the reward-to-risk ratio?`, answer: +ans.toFixed(2), tolerance: 0.05, explain: `(${t} − ${e}) ÷ (${e} − ${s}) = ${(t - e).toFixed(2)} ÷ ${(e - s).toFixed(2)} = ${ans.toFixed(2)}.`, topic: 'Risk management' }; },
    () => { const lo = R(40, 120, 2), hi = +(lo * (1 + R(15, 60) / 100)).toFixed(2), r = [0.382, 0.5, 0.618][R(0, 2)]; const ans = hi - (hi - lo) * r; return { q: `A rally ran from $${lo} to $${hi}. Where is the ${(r * 100).toFixed(1)}% Fibonacci retracement?`, answer: +ans.toFixed(2), tolerance: 0.05, unit: '$', explain: `${hi} − (${hi} − ${lo}) × ${r} = ${ans.toFixed(2)}.`, topic: 'Fibonacci' }; },
    () => { const m = R(50, 200, 2), sd = R(1, 6, 2), c = +(m + R(-2.5, 2.5, 2) * sd).toFixed(2); const up = m + 2 * sd, lo = m - 2 * sd, ans = (c - lo) / (up - lo); return { q: `20-day SMA = ${m}, 20-day standard deviation = ${sd}, close = ${c}. What is %b (2σ bands)?`, answer: +ans.toFixed(3), tolerance: 0.01, explain: `Upper = ${up.toFixed(2)}, lower = ${lo.toFixed(2)}. %b = (${c} − ${lo.toFixed(2)}) ÷ (${up.toFixed(2)} − ${lo.toFixed(2)}) = ${ans.toFixed(3)}.`, topic: 'Bollinger Bands' }; },
    () => { const xs = Array.from({ length: 5 }, () => R(20, 40, 1)); const ans = xs.reduce((a, b) => a + b) / 5; return { q: `Closes: ${xs.join(', ')}. What is the 5-period simple moving average?`, answer: +ans.toFixed(2), tolerance: 0.01, explain: `Sum ${xs.reduce((a, b) => a + b).toFixed(1)} ÷ 5 = ${ans.toFixed(2)}.`, topic: 'Moving averages' }; },
    () => { const n = [9, 10, 12, 20][R(0, 3)], prev = R(40, 60, 2), c = +(prev + R(-3, 3, 2)).toFixed(2); const k = 2 / (n + 1), ans = c * k + prev * (1 - k); return { q: `Yesterday's ${n}-period EMA was ${prev}. Today's close is ${c}. What is today's EMA?`, answer: +ans.toFixed(3), tolerance: 0.01, explain: `k = 2 ÷ (${n} + 1) = ${k.toFixed(4)}. EMA = ${c} × ${k.toFixed(4)} + ${prev} × ${(1 - k).toFixed(4)} = ${ans.toFixed(3)}.`, topic: 'Moving averages' }; },
    () => { const g = R(0.5, 2, 2), l = R(0.5, 2, 2); const ans = 100 - 100 / (1 + g / l); return { q: `Average gain = ${g}, average loss = ${l} over 14 periods. What is RSI?`, answer: +ans.toFixed(1), tolerance: 0.15, explain: `RS = ${g} ÷ ${l} = ${(g / l).toFixed(3)}. RSI = 100 − 100 ÷ (1 + ${(g / l).toFixed(3)}) = ${ans.toFixed(1)}.`, topic: 'RSI' }; },
    () => { const hi = R(50, 80, 2), lo = +(hi - R(5, 15, 2)).toFixed(2), c = +(lo + Math.random() * (hi - lo)).toFixed(2); const ans = (c - lo) / (hi - lo) * 100; return { q: `14-day high ${hi}, low ${lo}, close ${c}. What is fast stochastic %K?`, answer: +ans.toFixed(1), tolerance: 0.15, explain: `(${c} − ${lo}) ÷ (${hi} − ${lo}) × 100 = ${ans.toFixed(1)}.`, topic: 'Stochastics' }; },
    () => { const k = R(40, 200), p = R(1, 9, 2), t = R(0, 1); const ans = t ? k + p : k - p; return { q: `Long ${t ? 'call' : 'put'}, strike $${k}, premium $${p}. What is the break-even price at expiration?`, answer: +ans.toFixed(2), tolerance: 0.01, unit: '$', explain: t ? `Call break-even = strike + premium = ${k} + ${p} = ${ans.toFixed(2)}.` : `Put break-even = strike − premium = ${k} − ${p} = ${ans.toFixed(2)}.`, topic: 'Options' }; },
    () => { const k1 = R(40, 100), w = [5, 10][R(0, 1)], d = R(1, w - 1, 2); const ans = (w - d) * 100; return { q: `Bull call spread: buy the $${k1} call and sell the $${k1 + w} call for a net debit of $${d}. What is the maximum profit for one contract?`, answer: +ans.toFixed(0), tolerance: 1, unit: '$', explain: `(Width ${w} − debit ${d}) × 100 = $${ans.toFixed(0)}.`, topic: 'Options' }; },
    () => { const eps = R(1, 8, 2), bv = R(10, 60, 2); const ans = Math.sqrt(22.5 * eps * bv); return { q: `EPS $${eps}, book value per share $${bv}. What is the Graham number?`, answer: +ans.toFixed(2), tolerance: 0.1, unit: '$', explain: `√(22.5 × ${eps} × ${bv}) = ${ans.toFixed(2)}.`, topic: 'Value investing' }; },
    () => { const px = R(20, 200, 2), eps = R(1, 10, 2); const ans = px / eps; return { q: `Price $${px}, earnings per share $${eps}. What is the P/E ratio?`, answer: +ans.toFixed(2), tolerance: 0.05, explain: `${px} ÷ ${eps} = ${ans.toFixed(2)}.`, topic: 'Value investing' }; },
    () => { const dd = [20, 25, 33, 40, 50, 60][R(0, 5)]; const ans = (1 / (1 - dd / 100) - 1) * 100; return { q: `An account falls ${dd}%. What percentage gain is needed to get back to break-even?`, answer: +ans.toFixed(1), tolerance: 0.2, unit: '%', explain: `1 ÷ (1 − ${dd / 100}) − 1 = ${ans.toFixed(1)}%.`, topic: 'Risk management' }; },
    () => { const w = R(30, 65), aw = R(100, 400), al = R(80, 250); const ans = w / 100 * aw - (1 - w / 100) * al; return { q: `Win rate ${w}%, average win $${aw}, average loss $${al}. What is the expectancy per trade?`, answer: +ans.toFixed(2), tolerance: 0.5, unit: '$', explain: `${w / 100} × ${aw} − ${(1 - w / 100).toFixed(2)} × ${al} = ${ans.toFixed(2)}.`, topic: 'Risk management' }; },
    () => { const h0 = R(80, 120, 2), neck = +(h0 * (1 - R(6, 14) / 100)).toFixed(2); const ans = neck - (h0 - neck); return { q: `Head and shoulders top: head at $${h0}, neckline at $${neck}. What is the measured-move target?`, answer: +ans.toFixed(2), tolerance: 0.05, unit: '$', explain: `Height = ${h0} − ${neck} = ${(h0 - neck).toFixed(2)}. Target = ${neck} − ${(h0 - neck).toFixed(2)} = ${ans.toFixed(2)}.`, topic: 'Chart patterns' }; },
    () => { const m = R(50, 200, 2), sd = R(1, 6, 2); const ans = 4 * sd / m * 100; return { q: `20-day SMA = ${m}, standard deviation = ${sd}, bands at 2σ. What is BandWidth, in percent?`, answer: +ans.toFixed(2), tolerance: 0.05, unit: '%', explain: `(Upper − lower) ÷ middle = 4 × ${sd} ÷ ${m} = ${ans.toFixed(2)}%.`, topic: 'Bollinger Bands' }; },
    () => { const p = [R(20, 30, 1), R(20, 30, 1), R(20, 30, 1)], v = [R(1, 9), R(1, 9), R(1, 9)]; const pv = p.reduce((a, x, i) => a + x * v[i], 0), sv = v.reduce((a, b) => a + b), ans = pv / sv; return { q: `Three bars have average prices ${p.map(x => '$' + x).join(', ')} on volumes of ${v.map(x => x + '00').join(', ')} shares. What is the VWAP?`, answer: +ans.toFixed(2), tolerance: 0.02, unit: '$', explain: `(${p.map((x, i) => x + ' × ' + v[i]).join(' + ')}) ÷ ${sv} = ${ans.toFixed(2)}.`, topic: 'Volume' }; },
    () => { const e = R(30, 150, 2), a = R(0.5, 4, 2), k = [1.5, 2, 3][R(0, 2)]; const ans = e - k * a; return { q: `Long at $${e} with ATR(14) = ${a}. Where does a ${k} × ATR stop go?`, answer: +ans.toFixed(2), tolerance: 0.02, unit: '$', explain: `${e} − ${k} × ${a} = ${ans.toFixed(2)}.`, topic: 'Risk management' }; },
    () => { const h = R(50, 80, 2), l = +(h - R(1, 5, 2)).toFixed(2), c = +(l + Math.random() * (h - l)).toFixed(2), r = R(0, 1); const P = (h + l + c) / 3, ans = r ? 2 * P - l : 2 * P - h; return { q: `Yesterday: high ${h}, low ${l}, close ${c}. What is today's ${r ? 'first resistance (R1)' : 'first support (S1)'} pivot level?`, answer: +ans.toFixed(2), tolerance: 0.03, unit: '$', explain: `P = (${h} + ${l} + ${c}) ÷ 3 = ${P.toFixed(2)}. ${r ? `R1 = 2P − low` : `S1 = 2P − high`} = ${ans.toFixed(2)}.`, topic: 'Pivot points' }; },
    () => { const a = R(20, 60, 2), b = +(a * (1 + R(8, 25) / 100)).toFixed(2), c = +(b - (b - a) * [0.382, 0.5, 0.618][R(0, 2)]).toFixed(2); const ans = c + 1.618 * (b - a); return { q: `Wave 1 ran from $${a} to $${b} and wave 2 ended at $${c}. Where is wave 3 if it is 1.618 times wave 1?`, answer: +ans.toFixed(2), tolerance: 0.05, unit: '$', explain: `${c} + 1.618 × (${b} − ${a}) = ${ans.toFixed(2)}.`, topic: 'Elliott waves' }; },
    () => { const m = R(0.4, 2, 2), s = R(2, 6, 2); const ans = m / s * Math.sqrt(12); return { q: `A strategy averages ${m}% a month above the risk-free rate with a monthly standard deviation of ${s}%. What is its annualised Sharpe ratio?`, answer: +ans.toFixed(2), tolerance: 0.02, explain: `${m} ÷ ${s} × √12 = ${ans.toFixed(2)}.`, topic: 'Testing' }; },
    () => { const m = R(-2, 2, 2), sd = R(0.5, 2, 2), z0 = R(-2.5, 2.5, 1), x = +(m + z0 * sd).toFixed(2); const ans = (x - m) / sd; return { q: `A pair's spread has a mean of ${m} and a standard deviation of ${sd}. It is now ${x}. What is its z-score?`, answer: +ans.toFixed(2), tolerance: 0.02, explain: `(${x} − ${m}) ÷ ${sd} = ${ans.toFixed(2)}.`, topic: 'Mean reversion' }; },
    () => { const w = R(40, 65), b = [1, 1.5, 2, 2.5][R(0, 3)]; const ans = Math.max(0, (w / 100 - (1 - w / 100) / b) * 100); return { q: `Win rate ${w}%, average win ${b} × average loss. What percentage of the account does the Kelly formula risk per trade (0 if there is no edge)?`, answer: +ans.toFixed(1), tolerance: 0.2, unit: '%', explain: `${w / 100} − ${(1 - w / 100).toFixed(2)} ÷ ${b} = ${(w / 100 - (1 - w / 100) / b).toFixed(3)}${ans ? '' : ', which is not positive, so bet nothing'}. Most traders use half or less.`, topic: 'Risk management' }; },
    () => { const S0 = R(40, 120, 2), k = Math.round(S0 / 5) * 5, disc = R(0.1, 1, 2), p = +(Math.max(0, k - S0) + R(1, 5, 2)).toFixed(2); const ans = p + S0 - k + disc; return { q: `Stock $${S0}, strike $${k}, put price $${p}. Interest on the strike until expiration is worth $${disc}. By put-call parity (no dividends), what should the call cost?`, answer: +ans.toFixed(2), tolerance: 0.02, unit: '$', explain: `C = P + S − K + interest = ${p} + ${S0} − ${k} + ${disc} = ${ans.toFixed(2)}.`, topic: 'Options' }; },
    () => { const w = [5, 10][R(0, 1)], cr = R(0.8, w / 3, 2); const ans = (w - cr) * 100; return { q: `An iron condor has $${w}-wide wings and brings in a net credit of $${cr} per share. What is the most one contract can lose?`, answer: +ans.toFixed(0), tolerance: 1, unit: '$', explain: `Only one side can finish in the money: (${w} − ${cr}) × 100 = $${ans.toFixed(0)}.`, topic: 'Options' }; },
    () => { const iv = R(40, 120), px = +(iv * R(50, 95) / 100).toFixed(2); const ans = (1 - px / iv) * 100; return { q: `You estimate a stock is worth $${iv} and it trades at $${px}. What is the margin of safety, as a percentage of your estimate?`, answer: +ans.toFixed(1), tolerance: 0.2, unit: '%', explain: `1 − ${px} ÷ ${iv} = ${ans.toFixed(1)}%.`, topic: 'Value investing' }; },
    () => { const r = R(5, 9), f = [0.5, 1, 1.5, 2][R(0, 3)], y = [10, 20, 30][R(0, 2)]; const ans = (1 - Math.pow((1 + (r - f) / 100) / (1 + r / 100), y)) * 100; return { q: `A market earns ${r}% a year. After ${y} years, what share of the ending wealth is lost to a ${f}% annual fee (fee taken off the return)?`, answer: +ans.toFixed(1), tolerance: 0.3, unit: '%', explain: `1 − (${(1 + (r - f) / 100).toFixed(4)} ÷ ${(1 + r / 100).toFixed(2)})^${y} = ${ans.toFixed(1)}%.`, topic: 'Costs' }; }
  ];
  function calcDrill(w) {
    let streak = 0; const host = h('div'), sc = h('div', { class: 'score' });
    w.append(h('div', { class: 'drill' }, h('div', { class: 'prac-head', style: { paddingTop: '6px' } }, h('h1', null, 'Number drills'), h('p', null, 'Generated problems on the formulas from the course. Type your answer and press Enter.')), sc, host));
    const upd = () => sc.replaceChildren(h('b', null, 'Streak ' + streak), h('span', null, 'Best ' + (store.get('best', {}).calc || 0)));
    function next() {
      const x = GEN[Math.floor(Math.random() * GEN.length)](); x.type = 'calc';
      const card = G.Learn.calc(x, 'drill:' + Date.now(), { onDone: ok => { streak = ok ? streak + 1 : 0; if (ok) best('calc', streak); upd(); nb.hidden = false; nb.focus(); } });
      card.querySelector('.qt .tag').textContent = x.topic;
      const nb = h('button', { class: 'btn primary', hidden: true, style: { marginTop: '10px' }, onclick: next }, 'Next problem ›');
      card.append(nb); host.replaceChildren(card); const inp = card.querySelector('input'); if (inp) inp.focus();
    }
    upd(); next();
  }

  /* ---------- 6. Quiz review ---------- */
  function review(w) {
    const pool = []; const a = G.Learn.P.get().answers;
    G.COURSE.modules.forEach(m => m.lessons.forEach(l => (l.quiz || []).forEach((q, i) => pool.push({ m, l, q, key: `${l.id}:q${i}` }))));
    const modSel = h('select', { 'aria-label': 'Module', onchange: () => start() }, h('option', { value: '' }, 'All modules'), G.COURSE.modules.map(m => h('option', { value: m.id }, m.title)));
    const mode = h('select', { 'aria-label': 'Which questions', onchange: () => start() }, h('option', { value: 'missed' }, 'Missed and unseen first'), h('option', { value: 'all' }, 'Any question'));
    const host = h('div'), sc = h('div', { class: 'score' });
    w.append(h('div', { class: 'drill' }, h('div', { class: 'prac-head', style: { paddingTop: '6px' } }, h('h1', null, 'Quiz review'), h('p', null, 'Rounds of 10 mixed questions from the lessons.')), h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', margin: '10px 0' } }, modSel, mode), sc, host));
    let set = [], k = 0, right = 0;
    function start() {
      let p = pool.filter(x => !modSel.value || x.m.id === modSel.value);
      if (mode.value === 'missed') { const miss = shuffle(p.filter(x => a[x.key] === false)), un = shuffle(p.filter(x => !(x.key in a))), ok = shuffle(p.filter(x => a[x.key] === true)); p = miss.concat(un, ok); } else p = shuffle(p);
      set = p.slice(0, 10); k = 0; right = 0; show();
    }
    function show() {
      sc.replaceChildren(h('b', null, `${right} / ${k}`), h('span', null, `Question ${Math.min(k + 1, set.length)} of ${set.length}`));
      if (k >= set.length) { host.replaceChildren(h('div', { class: 'q' }, h('p', { class: 'qt' }, `Round complete: ${right} of ${set.length}.`), h('button', { class: 'btn primary', onclick: start }, 'Another round'))); return; }
      const it = set[k];
      const card = G.Learn.mcq(it.q, it.key, { shuffle: true, onDone: ok => { if (ok) right++; nb.hidden = false; nb.focus(); sc.firstChild.textContent = `${right} / ${k + 1}`; } });
      card.prepend(h('p', { class: 'muted', style: { margin: '0 0 6px', fontSize: '13px' } }, it.m.title + ' · ', h('a', { href: '#lesson-' + it.l.id }, it.l.title)));
      const nb = h('button', { class: 'btn primary', hidden: true, style: { marginTop: '10px' }, onclick: () => { k++; show(); } }, k + 1 < set.length ? 'Next question ›' : 'Finish');
      card.append(nb); host.replaceChildren(card);
    }
    start();
  }
  G.Practice = { view };
})(window);
