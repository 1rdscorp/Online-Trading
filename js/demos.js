/* Interactive lesson widgets: indicator charts with sliders, pattern charts,
   calculators and option payoff diagrams. Demos.render(id, caption) → element */
(function (G) {
  'use strict';
  const { h, fmt, store } = G.U;
  const S = G.Synth;
  const live = new Set(); // charts to destroy on navigation

  /* id → { scenario, studies:[{id,p}], sliders:[{study, k, label}], type, note } */
  const IND = {
    'candles': { scenario: 'uptrend', studies: [], note: 'Green candles closed above their open, red ones below. Hover any candle to read its open, high, low and close.' },
    'line-vs-candle': { scenario: 'uptrend', studies: [], types: true, note: 'Switch between line, bar (OHLC) and candlestick views of the same prices.' },
    'trendline': { scenario: 'uptrend', studies: [{ id: 'zigzag', p: { pct: 6 } }], tool: 'trend', note: 'Pick the Trend line tool and click two rising lows to draw a support trendline.' },
    'support-resistance': { scenario: 'range', studies: [{ id: 'sr', p: { pct: 4 } }], sliders: [{ s: 0, k: 'pct', label: 'Swing size %', min: 2, max: 12, step: 1 }], note: 'Levels where several swing highs or lows cluster. Broken resistance often becomes support (role reversal).' },
    'channels': { scenario: 'uptrend', studies: [{ id: 'linreg', p: { n: 80, k: 2 } }], sliders: [{ s: 0, k: 'n', label: 'Bars fitted', min: 20, max: 80 }, { s: 0, k: 'k', label: 'Width, std devs', min: 1, max: 3, step: 0.1 }], tool: 'trend', note: 'Price swinging between parallel boundaries. The dashed parallels sit the same distance either side of a line fitted to the closes. Draw your own trendline through two lows and compare.' },
    'dow-trend': { scenario: 'uptrend', studies: [{ id: 'zigzag', p: { pct: 5, close: 1 } }], sliders: [{ s: 0, k: 'pct', label: 'Swing size %', min: 2, max: 15, step: 0.5 }], note: 'Each swing high above the last and each swing low above the last: Dow\'s definition of an uptrend. The line joins closing prices, as Dow Theory requires.' },
    'volume': { scenario: 'breakout', studies: [{ id: 'obv' }], note: 'Volume bars sit at the bottom of the price pane. Notice volume expanding on the breakout.' },
    'sma': { scenario: 'uptrend', studies: [{ id: 'sma', p: { n: 20 } }, { id: 'sma', p: { n: 50 } }], sliders: [{ s: 0, k: 'n', label: 'Fast SMA', min: 2, max: 100 }, { s: 1, k: 'n', label: 'Slow SMA', min: 5, max: 200 }], note: 'Longer averages are smoother but lag price more.' },
    'ema': { scenario: 'uptrend', studies: [{ id: 'sma', p: { n: 30 } }, { id: 'ema', p: { n: 30 } }], sliders: [{ s: 0, k: 'n', label: 'SMA period', min: 2, max: 100 }, { s: 1, k: 'n', label: 'EMA period', min: 2, max: 100 }], note: 'With the same period, the EMA (blue) turns sooner than the SMA (yellow) because recent prices get more weight.' },
    'ma-crossover': { scenario: 'golden-cross', studies: [{ id: 'cross', p: { f: 20, s: 50 } }], sliders: [{ s: 0, k: 'f', label: 'Fast', min: 5, max: 100 }, { s: 0, k: 's', label: 'Slow', min: 10, max: 100 }], note: 'Arrows mark golden crosses (fast above slow) and death crosses (fast below slow).' },
    'ma-ribbon': { scenario: 'uptrend', studies: [{ id: 'ribbon', p: { a: 5, step: 8 } }], sliders: [{ s: 0, k: 'step', label: 'Spacing', min: 2, max: 25 }], note: 'A fanned-out, orderly ribbon shows a strong trend; a twisted ribbon shows a range.' },
    'bollinger': { scenario: 'uptrend', studies: [{ id: 'bb', p: { n: 20, k: 2 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 5, max: 60 }, { s: 0, k: 'k', label: 'Std devs', min: 1, max: 3, step: 0.1 }], note: 'Middle band = 20-period SMA; upper and lower = ±2 standard deviations. Bollinger suggests 10 periods with 1.9σ and 50 periods with 2.1σ.' },
    'bollinger-squeeze': { scenario: 'bollinger-squeeze', studies: [{ id: 'bb', p: { n: 20, k: 2 } }, { id: 'bw', p: { n: 20, k: 2 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 10, max: 40 }], note: 'BandWidth falls to its lowest level, then price breaks out. Watch for a head-fake first.' },
    'percent-b': { scenario: 'range', studies: [{ id: 'bb', p: { n: 20, k: 2 } }, { id: 'pctb', p: { n: 20, k: 2 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 10, max: 40 }], note: '%b = 1 at the upper band, 0 at the lower band, above 1 or below 0 when price closes outside.' },
    'bandwidth': { scenario: 'bollinger-squeeze', studies: [{ id: 'bb', p: { n: 20, k: 2 } }, { id: 'bw', p: { n: 20, k: 2 } }], note: 'BandWidth = (upper − lower) ÷ middle. Its lows mark the Squeeze.' },
    'keltner': { scenario: 'bollinger-squeeze', studies: [{ id: 'bb', p: { n: 20, k: 2 } }, { id: 'keltner', p: { n: 20, m: 1.5 } }], sliders: [{ s: 1, k: 'm', label: 'Keltner ATR mult', min: 0.5, max: 3, step: 0.1 }], note: 'The modern Keltner Channel: a 20-bar EMA ± a multiple of the 10-bar ATR. When the Bollinger Bands slip inside it, volatility is unusually low.' },
    'atr': { scenario: 'bollinger-squeeze', studies: [{ id: 'atr', p: { n: 14 } }], sliders: [{ s: 0, k: 'n', label: 'ATR period', min: 2, max: 40 }], note: 'Average True Range measures how much price typically moves per bar, gaps included. It is used to size stops.' },
    'rsi': { scenario: 'rsi-divergence', studies: [{ id: 'rsi', p: { n: 14 } }], sliders: [{ s: 0, k: 'n', label: 'RSI period', min: 2, max: 30 }], note: 'Wilder\'s RSI with 70/30 lines. Shorter periods swing more and reach the extremes more often.' },
    'macd': { scenario: 'golden-cross', studies: [{ id: 'macd', p: { f: 12, s: 26, g: 9 } }], sliders: [{ s: 0, k: 'f', label: 'Fast EMA', min: 3, max: 30 }, { s: 0, k: 's', label: 'Slow EMA', min: 10, max: 60 }, { s: 0, k: 'g', label: 'Signal', min: 3, max: 20 }], note: 'MACD line = EMA12 − EMA26; signal = EMA9 of MACD; histogram = MACD − signal.' },
    'stochastic': { scenario: 'range', studies: [{ id: 'stoch', p: { n: 14, k: 3, d: 3 } }], sliders: [{ s: 0, k: 'n', label: '%K period', min: 5, max: 30 }, { s: 0, k: 'k', label: '%K smoothing (1 = fast)', min: 1, max: 5 }], note: '%K shows where the close sits within the recent high–low range; %D is its moving average.' },
    'roc': { scenario: 'rsi-divergence', studies: [{ id: 'roc', p: { n: 12 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 2, max: 40 }], note: 'Rate of change = percentage change over n bars.' },
    'cci': { scenario: 'range', studies: [{ id: 'cci', p: { n: 20 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 5, max: 50 }], note: 'CCI compares the typical price with its average in units of mean deviation; ±100 are the usual thresholds.' },
    'williams-r': { scenario: 'range', studies: [{ id: 'willr', p: { n: 14 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 5, max: 40 }], note: 'Williams %R runs from 0 (close at the high) to −100 (close at the low).' },
    'divergence': { scenario: 'rsi-divergence', studies: [{ id: 'rsi', p: { n: 14 } }, { id: 'macd' }], note: 'Price makes a higher high while RSI and MACD make lower highs: bearish divergence, a sign that momentum is fading.' },
    'obv': { scenario: 'breakout', studies: [{ id: 'obv' }], note: 'OBV adds volume on up days and subtracts it on down days. A rising OBV during a flat range hints at accumulation.' },
    'vwap': { scenario: 'uptrend', studies: [{ id: 'vwap' }], note: 'Volume-weighted average price. On daily bars it accumulates from the first bar shown.' },
    'midas': { scenario: 'elliott', studies: [{ id: 'midas', p: { look: 140 } }], sliders: [{ s: 0, k: 'look', label: 'Look-back for launch points', min: 20, max: 140 }], note: 'MIDAS curves are VWAPs launched from a major low (support) and a major high (resistance).' },
    'mfi': { scenario: 'rsi-divergence', studies: [{ id: 'mfi', p: { n: 14 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 5, max: 30 }], note: 'Money Flow Index is a volume-weighted RSI; 80/20 are its usual extremes.' },
    'ichimoku': { scenario: 'golden-cross', studies: [{ id: 'ichimoku' }], note: 'Tenkan (blue), Kijun (orange), cloud (Senkou A/B) and Chikou (dotted, plotted 26 bars back).' },
    'parabolic-sar': { scenario: 'uptrend', studies: [{ id: 'psar', p: { st: 0.02, mx: 0.2 } }], sliders: [{ s: 0, k: 'st', label: 'Acceleration step', min: 0.01, max: 0.1, step: 0.005 }], note: 'Dots trail price and flip sides when the trend reverses.' },
    'adx': { scenario: 'golden-cross', studies: [{ id: 'adx', p: { n: 14 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 5, max: 30 }], note: 'ADX above about 25 indicates a trend; +DI above −DI says it is up.' },
    'pivot-points': { scenario: 'range', studies: [{ id: 'pivots' }], note: 'Floor pivots from the prior bar: P = (H + L + C) ÷ 3, then R1/S1 and R2/S2.' },
    'fibonacci': { scenario: 'pullback-ma', studies: [{ id: 'fib', p: { pct: 8 } }], tool: 'fib', note: 'Automatic retracement of the last swing. Use the Fib tool to draw your own from a low to a high.' },
    'elliott': { scenario: 'elliott', studies: [{ id: 'elliott' }], tool: 'elliott', note: 'An automatic count of a five-wave impulse and the A-B-C correction. The rules panel checks the three hard Elliott rules.' },
    'ad-line': { scenario: 'breakout', studies: [{ id: 'ad' }], note: 'Each bar adds volume × ((close − low) − (high − close)) ÷ (high − low). Closes near the high add most of the day\'s volume; closes near the low subtract it. This is Marc Chaikin\'s version, the running total of Intraday Intensity.' },
    'cmf': { scenario: 'breakout', studies: [{ id: 'cmf', p: { n: 20 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 5, max: 60 }], note: 'Money-flow volume summed over n bars ÷ volume summed over n bars. Above zero, closes have mostly been in the upper half of the range.' },
    'intraday-intensity': { scenario: 'range', studies: [{ id: 'bb', p: { n: 20, k: 2 } }, { id: 'ii', p: { n: 21 } }], sliders: [{ s: 1, k: 'n', label: 'Period', min: 5, max: 60 }], note: 'Intraday Intensity % compares closes with the day\'s range, weighted by volume. Compare its sign with a touch of a band.' },
    'donchian': { scenario: 'breakout', studies: [{ id: 'donchian', p: { n: 20, prior: 1 } }], sliders: [{ s: 0, k: 'n', label: 'Channel length', min: 5, max: 60 }], note: 'The highest high and lowest low of the previous n bars. The current bar is left out, so a breakout shows as price poking through the line.' },
    'trix': { scenario: 'golden-cross', studies: [{ id: 'trix', p: { n: 15, g: 9 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 3, max: 30 }], note: 'One-bar percentage change of a triple-smoothed EMA. The triple smoothing removes most short-term noise.' },
    'linreg': { scenario: 'uptrend', studies: [{ id: 'linreg', p: { n: 80, k: 2 } }], sliders: [{ s: 0, k: 'n', label: 'Bars', min: 15, max: 140 }, { s: 0, k: 'k', label: 'Std devs', min: 1, max: 3, step: 0.1 }], note: 'The best-fitting straight line through the closes, with parallels a set number of standard deviations away.' },
    'dpo': { scenario: 'range', studies: [{ id: 'dpo', p: { n: 20 } }], sliders: [{ s: 0, k: 'n', label: 'Period', min: 6, max: 60, step: 2 }], note: 'Price minus a moving average centred on the same bar. It removes the trend, so cycles of about n bars or shorter stand out. The newest n/2 + 1 bars are blank because the centred average is not known yet.' },
    'heikin-ashi': { scenario: 'uptrend', studies: [], heikin: true, title: 'Heikin-Ashi', note: 'Heikin-Ashi close = (O + H + L + C) ÷ 4; open = midpoint of the previous Heikin-Ashi body. Trends turn into runs of one colour, but the prices shown are averages, not prices you can trade at.' },
    'midas-bands': { scenario: 'uptrend', studies: [{ id: 'midasb', p: { look: 100, k: 2 } }], sliders: [{ s: 0, k: 'k', label: 'Std devs', min: 0.5, max: 3, step: 0.1 }, { s: 0, k: 'look', label: 'Look-back for launch', min: 20, max: 140 }], note: 'Standard-deviation bands around a MIDAS curve, measured from the launch bar. They usually fan out as the trend ages.' },
    'value-chart': { scenario: 'range', studies: [{ id: 'value', p: { n: 5 } }], sliders: [{ s: 0, k: 'n', label: 'Length', min: 3, max: 30 }], note: 'Value Chart bars above +8 are significantly overbought, below −8 significantly oversold.' }
  };
  const PATTERN_DEMOS = Object.assign(Object.fromEntries(S.patternIds.map(k => ['pattern-' + k, k])), Object.fromEntries(Object.keys(S.GAPS).map(k => [k, k])), { 'pattern-double-top': 'double-top', 'pattern-double-bottom': 'double-bottom', 'pattern-head-shoulders': 'head-shoulders', 'pattern-inverse-head-shoulders': 'inverse-head-shoulders', 'pattern-triangle': 'triangle', 'pattern-flag': 'flag', 'pattern-wedge': 'wedge', 'pattern-rectangle': 'rectangle', 'pattern-cup-handle': 'cup-handle', 'gaps': 'gaps' });
  const CANDLE_DEMOS = Object.fromEntries(Object.keys(S.CANDLE_NAMES).map(k => ['candle-' + k, k]));
  const GAP_NAMES = { gaps: 'Breakaway gap', 'gap-common': 'Common (area) gap', 'gap-breakaway': 'Breakaway gap', 'gap-runaway': 'Runaway (measuring) gap', 'gap-exhaustion': 'Exhaustion gap', 'gap-island': 'Island reversal', 'gap-down-reversal': 'Down gap that reverses' };

  function cleanup() { live.forEach(c => c.destroy()); live.clear(); }
  function mkChart(box, opts) { const c = new G.PriceChart(box, opts); live.add(c); return c; }

  function legendFor(el, chart, info) {
    const draw = hv => {
      const i = hv ? hv.i : chart.bars.length - 1, b = chart.bars[i]; if (!b) return;
      el.replaceChildren(h('span', null, 'O ', h('b', null, fmt.price(b.o)), ' H ', h('b', null, fmt.price(b.h)), ' L ', h('b', null, fmt.price(b.l)), ' C ', h('b', { class: b.c >= b.o ? 'up' : 'down' }, fmt.price(b.c))),
        ...info.map(x => { const v = x.at(i); return h('span', null, h('i', { style: { background: x.color } }), x.label, v == null ? null : [' ', h('b', null, typeof v === 'number' ? fmt.price(v) : v)]); }));
    };
    if (chart._legend) chart.off('crosshair', chart._legend); // one legend per chart, however often it is rebuilt
    chart._legend = draw; chart.on('crosshair', draw); draw(null);
    return draw;
  }

  /* ---------- indicator / pattern chart demo ---------- */
  function chartDemo(id, caption) {
    const pat = PATTERN_DEMOS[id], cdl = CANDLE_DEMOS[id];
    const cfg = IND[id] || (pat ? { scenario: pat, studies: GAP_NAMES[pat] ? [] : [{ id: 'sma', p: { n: 20 } }], pattern: pat } : cdl ? { scenario: cdl, studies: [], candle: cdl } : { scenario: 'uptrend', studies: [] });
    const studies = cfg.studies.map(s => ({ id: s.id, p: Object.assign(G.Studies.defaults(s.id), s.p || {}) }));
    let seed = 3, real = null, bars = S.scenario(cfg.scenario, seed);
    const box = h('div', { class: 'demo-chart' + (studies.some(s => G.Studies.byId[s.id].kind === 'pane') ? ' tall' : '') });
    const legend = h('div', { class: 'legend' });
    const out = h('div', { class: 'demo-out' });
    const title = pat ? (S.PATTERN_NAMES[pat] || GAP_NAMES[pat] || 'Gaps') : cdl ? S.CANDLE_NAMES[cdl] : (cfg.title || studies.map(s => G.Studies.byId[s.id].name).join(' + ') || 'Price chart');
    const srcLbl = h('span', { class: 'tag demo' }, 'Simulated');
    const head = h('div', { class: 'demo-head' }, h('b', null, title), srcLbl, h('span', { class: 'sp' }));
    const wrap = h('div', { class: 'demo' }, head, h('div', { style: { padding: '6px 10px 0' } }, legend), box);
    const chart = mkChart(box, { volume: true, fitBars: cdl ? 40 : 200, rightPad: 3, elliottLen: 9 });
    let showOutline = false, ha = !!cfg.heikin;
    const view = () => ha ? G.TA.heikinAshi(real || bars) : (real || bars);
    const refresh = () => {
      const b = view(), r = G.Studies.build(b, studies);
      const ov = r.overlays.slice();
      if (cfg.pattern && showOutline && !real) ov.push(outline(cfg.pattern, b));
      if (cfg.candle && !real) { const i = b.length - Math.ceil(S.CANDLES[cfg.candle].b.length / 2), below = !S.CANDLES[cfg.candle].down, last = b.slice(-S.CANDLES[cfg.candle].b.length); ov.push({ type: 'markers', items: [{ i, price: below ? Math.min(...last.map(x => x.l)) * 0.997 : Math.max(...last.map(x => x.h)) * 1.003, shape: below ? 'up' : 'down', color: '#f2c14e', text: S.CANDLE_NAMES[cfg.candle] }] }); }
      if (GAP_NAMES[cfg.pattern] && !real) { const g = S.GAPS[cfg.pattern === 'gaps' ? 'gap-breakaway' : cfg.pattern]; ov.push({ type: 'markers', items: g.gaps.map(([i, d]) => ({ i, price: d > 0 ? b[i].l : b[i].h, shape: d > 0 ? 'up' : 'down', color: '#f2c14e', text: 'Gap' })) }); }
      chart.setOverlays(ov); chart.setPanes(r.panes); legendFor(legend, chart, r.info);
      out.replaceChildren(...r.notes.map(n => h('span', null, n)));
      out.hidden = !r.notes.length;
      if (id === 'elliott') out.append(rulesList());
    };
    const rulesList = () => { const e = G.lastElliott; if (!e) return h('span'); return h('ul', { class: 'rules', style: { margin: '4px 0 0', paddingLeft: '18px', width: '100%' } }, e.rules.map(r => h('li', { class: r.ok ? 'ok' : 'bad' }, (r.ok ? '✓ ' : '✗ ') + r.rule + (r.soft ? ' (guideline)' : '')))); };
    chart.setData(view()); refresh();
    // controls
    const ctrls = h('div', { class: 'demo-ctrl' });
    (cfg.sliders || []).forEach(sl => {
      const st = studies[sl.s], val = h('b', null, st.p[sl.k]);
      const inp = h('input', { type: 'range', min: sl.min, max: sl.max, step: sl.step || 1, value: st.p[sl.k], 'aria-label': sl.label, oninput: e => { st.p[sl.k] = +e.target.value; val.textContent = e.target.value; refresh(); } });
      ctrls.append(h('label', null, h('span', null, sl.label + ' ', val), inp));
    });
    const tools = h('div', { class: 'seg' });
    if (cfg.types) ['candle', 'ohlc', 'line'].forEach(t => tools.append(h('button', { 'aria-pressed': String(t === 'candle'), onclick: e => { chart.setType(t); [...tools.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, { candle: 'Candles', ohlc: 'Bars', line: 'Line' }[t])));
    if (cfg.heikin) [['Heikin-Ashi', true], ['Normal candles', false]].forEach(([l, on]) => tools.append(h('button', { 'aria-pressed': String(on), onclick: e => { ha = on; chart.setData(view(), { keepView: true }); refresh(); [...tools.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, l)));
    if (cfg.tool) {
      const tb = h('button', { 'aria-pressed': 'false', onclick: () => { const on = chart.tool !== cfg.tool; chart.setTool(on ? cfg.tool : null); tb.setAttribute('aria-pressed', String(on)); } }, { trend: 'Draw trend line', fib: 'Draw Fibonacci', elliott: 'Label waves 1-5, A-B-C' }[cfg.tool]);
      chart.on('tool', t => tb.setAttribute('aria-pressed', String(t === cfg.tool)));
      tools.append(tb, h('button', { onclick: () => chart.clearDrawings() }, 'Clear'));
    }
    if (tools.children.length) head.append(tools);
    if (cfg.pattern && !GAP_NAMES[cfg.pattern]) head.append(h('button', { class: 'btn small', onclick: e => { showOutline = !showOutline; e.currentTarget.textContent = showOutline ? 'Hide outline' : 'Show outline'; refresh(); } }, 'Show outline'));
    head.append(h('button', { class: 'btn small ghost', title: 'Generate another example', onclick: () => { real = null; srcLbl.textContent = 'Simulated'; srcLbl.className = 'tag demo'; seed++; bars = S.scenario(cfg.scenario, seed); chart.setData(view()); refresh(); } }, 'New example'));
    if (!cfg.candle && !cfg.pattern) head.append(h('button', { class: 'btn small ghost', title: 'Load real Bitcoin daily prices', onclick: async e => {
      const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Loading…';
      try { const d = await G.Data.candles({ type: 'crypto', symbol: 'BTC', name: 'Bitcoin' }, '1d'); if (d.demo) throw new Error('offline'); real = d.bars.slice(-400); chart.setData(view()); srcLbl.textContent = 'Real BTC/USD daily'; srcLbl.className = 'tag crypto'; refresh(); }
      catch (err) { G.U.toast('Real prices are not reachable from here, so the example stays simulated.', 'warn'); }
      btn.disabled = false; btn.textContent = 'Real BTC data';
    } }, 'Real BTC data'));
    if (ctrls.children.length) wrap.append(ctrls);
    wrap.append(out);
    const note = [caption, cfg.note].filter(Boolean);
    if (note.length) wrap.append(h('div', { class: 'demo-cap', html: note.map(G.U.md).join('<br>') }));
    return wrap;
  }
  /* Dashed outline through the key turning points of a generated pattern */
  function outline(pat, bars) {
    const shapes = { 'double-top': [[0, 70], [30, 100], [42, 88], [55, 99.5], [70, 82]], 'double-bottom': [[0, 130], [30, 100], [42, 113], [55, 100.5], [70, 118]], 'head-shoulders': [[20, 92], [30, 84], [45, 104], [58, 85], [70, 93], [82, 83]], 'inverse-head-shoulders': [[20, 108], [30, 116], [45, 96], [58, 115], [70, 107], [82, 117]], 'triangle': [[15, 100], [27, 82], [39, 97], [50, 86], [59, 94], [66, 89], [72, 91]], 'flag': [[12, 72], [24, 98], [30, 94], [33, 97], [38, 92], [41, 95], [46, 90]], 'wedge': [[14, 92], [22, 88], [34, 98], [41, 95], [50, 102], [55, 100.5], [60, 104]], 'rectangle': [[20, 100], [30, 90], [40, 100], [50, 90.5], [60, 99.5]], 'cup-handle': [[10, 100], [22, 84], [34, 80], [46, 85], [58, 99], [64, 93], [70, 97]] };
    const pts = shapes[pat] || S.points(pat) || [], off = 60, items = [];
    // anchor each key point to the actual bar extreme near it
    const real = pts.map(([x]) => { const i = x + off; let best = i; const b = bars, isHigh = k => { const p = pts.findIndex(q => q[0] + off === k); return p > 0 ? pts[p][1] > pts[p - 1][1] : pts[0][1] > pts[1][1]; }; const hi = isHigh(i); for (let j = Math.max(0, i - 2); j <= Math.min(b.length - 1, i + 2); j++) { if (hi ? b[j].h > b[best].h : b[j].l < b[best].l) best = j; } return { i: best, p: hi ? b[best].h : b[best].l }; });
    for (let k = 1; k < real.length; k++) items.push({ i1: real[k - 1].i, p1: real[k - 1].p, i2: real[k].i, p2: real[k].p, color: '#f2c14e', dash: [5, 4], width: 1.8 });
    const labels = [];
    if (pat === 'head-shoulders' || pat === 'inverse-head-shoulders') { items.push({ i1: real[1].i, p1: real[1].p, i2: real[5].i, p2: real[3].p + (real[3].p - real[1].p) * ((real[5].i - real[1].i) / (real[3].i - real[1].i)), color: '#c58cff', width: 1.6 }); labels.push({ i: real[0].i, price: real[0].p, text: 'LS', pos: pat === 'head-shoulders' ? 'above' : 'below', color: '#f2c14e' }, { i: real[2].i, price: real[2].p, text: 'Head', pos: pat === 'head-shoulders' ? 'above' : 'below', color: '#f2c14e' }, { i: real[4].i, price: real[4].p, text: 'RS', pos: pat === 'head-shoulders' ? 'above' : 'below', color: '#f2c14e' }); }
    if (pat === 'double-top' || pat === 'double-bottom') items.push({ i1: real[2].i - 10, p1: real[2].p, i2: real[4].i, p2: real[2].p, color: '#c58cff', width: 1.4, dash: [2, 3] });
    return { type: 'segments', items, labels };
  }

  /* ---------- calculators ---------- */
  function num(id, label, v, step, extra) { const inp = h('input', Object.assign({ type: 'number', id, value: v, step: step || 'any', inputmode: 'decimal' }, extra || {})); return { el: h('label', null, h('span', null, label), inp), inp }; }
  function calcDemo(title, fields, compute, caption) {
    const out = h('div', { class: 'demo-out' }), vis = h('div', { style: { padding: '0 14px 12px' } });
    const ctl = h('div', { class: 'demo-ctrl' }), map = {};
    fields.forEach(f => { const n = num('d-' + Math.random().toString(36).slice(2, 8), f[1], f[2], f[3]); map[f[0]] = n.inp; n.inp.addEventListener('input', run); ctl.append(n.el); });
    function run() { const v = {}; for (const k in map) v[k] = parseFloat(map[k].value) || 0; const r = compute(v); out.replaceChildren(...r.out); vis.replaceChildren(r.vis || ''); }
    const wrap = h('div', { class: 'demo' }, h('div', { class: 'demo-head' }, h('b', null, title), h('span', { class: 'tag' }, 'Calculator')), ctl, out, vis);
    if (caption) wrap.append(h('div', { class: 'demo-cap', html: G.U.md(caption) }));
    setTimeout(run); return wrap;
  }
  const kv = (k, v, cls) => h('span', null, k + ' ', h('b', { class: cls || '' }, v));
  function barsVis(rows) { // rows: [{label, value, color}]
    const max = Math.max(...rows.map(r => Math.abs(r.value)), 1);
    return h('div', { style: { display: 'grid', gap: '6px' } }, rows.map(r => h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0,9em) minmax(0,1fr) auto', gap: '8px', alignItems: 'center', fontSize: '14px' } }, h('span', { class: 'muted' }, r.label), h('div', { class: 'bar', style: { height: '12px' } }, h('i', { style: { width: (Math.abs(r.value) / max * 100) + '%', background: r.color || 'var(--accent)' } })), h('b', { class: 'num' }, fmt.money(r.value)))));
  }
  function lineVis(series, labels) { // series: [{data:[...], color, name}]
    const W = 640, H = 200, n = series[0].data.length, all = series.flatMap(s => s.data), mx = Math.max(...all), mn = Math.min(0, ...all);
    const x = i => 40 + i / (n - 1 || 1) * (W - 50), y = v => 10 + (1 - (v - mn) / (mx - mn || 1)) * (H - 30);
    const svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block"><line x1="40" x2="${W - 10}" y1="${y(mn)}" y2="${y(mn)}" stroke="rgba(255,255,255,.15)"/>${series.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="2.2" points="${s.data.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/>`).join('')}<text x="4" y="${y(mx) + 4}" fill="#8592a4" font-size="12">${G.U.esc(fmt.big(mx))}</text><text x="40" y="${H - 4}" fill="#8592a4" font-size="12">${G.U.esc(labels[0])}</text><text x="${W - 10}" y="${H - 4}" fill="#8592a4" font-size="12" text-anchor="end">${G.U.esc(labels[1])}</text></svg>`;
    return h('div', null, h('div', { html: svg }), h('div', { class: 'legend' }, series.map(s => h('span', null, h('i', { style: { background: s.color } }), s.name))));
  }
  const CALCS = {
    compounding: c => calcDemo('Compounding', [['p', 'Starting amount $', 10000], ['m', 'Added each month $', 300], ['r', 'Annual return %', 7, 0.1], ['y', 'Years', 30, 1], ['i', 'Inflation %', 2.5, 0.1]], v => {
      let bal = v.p, contrib = v.p; const data = [bal], dc = [contrib];
      for (let k = 1; k <= v.y * 12; k++) { bal = bal * Math.pow(1 + v.r / 100, 1 / 12) + v.m; contrib += v.m; if (k % 12 === 0) { data.push(bal); dc.push(contrib); } }
      const real = bal / Math.pow(1 + v.i / 100, v.y);
      return { out: [kv('Final value', fmt.money(bal)), kv('You put in', fmt.money(contrib)), kv('Growth', fmt.money(bal - contrib), 'up'), kv("In today's dollars", fmt.money(real)), kv('Rule of 72: doubles every', (72 / (v.r || 1)).toFixed(1) + ' yrs')], vis: lineVis([{ data, color: '#2fbf88', name: 'Portfolio value' }, { data: dc, color: '#5aa9ff', name: 'Money contributed' }], ['Year 0', 'Year ' + v.y]) };
    }, c),
    dca: c => calcDemo('Dollar-cost averaging', [['a', 'Invest each period $', 500], ['p1', 'Price period 1', 50], ['p2', 'Price period 2', 40], ['p3', 'Price period 3', 25], ['p4', 'Price period 4', 40], ['p5', 'Price period 5', 50]], v => {
      const ps = [v.p1, v.p2, v.p3, v.p4, v.p5].filter(x => x > 0), sh = ps.map(p => v.a / p), tot = sh.reduce((a, b) => a + b, 0), inv = v.a * ps.length, avgCost = inv / tot, avgPrice = ps.reduce((a, b) => a + b, 0) / ps.length;
      return { out: [kv('Shares bought', tot.toFixed(2)), kv('Average cost', fmt.money(avgCost), 'up'), kv('Average price', fmt.money(avgPrice)), kv('Value at last price', fmt.money(tot * ps[ps.length - 1]))], vis: barsVis(ps.map((p, k) => ({ label: `Period ${k + 1} @ $${p}`, value: sh[k] * p, color: p <= avgCost ? '#2fbf88' : '#5aa9ff' }))) };
    }, c || 'A fixed dollar amount buys more shares when prices are low, so the average cost per share ends up below the average price.'),
    'expense-drag': c => calcDemo('Fee drag', [['p', 'Investment $', 100000], ['r', 'Gross return %', 7, 0.1], ['f1', 'Low-cost fund fee %', 0.05, 0.01], ['f2', 'Active fund fee %', 1.0, 0.01], ['y', 'Years', 30, 1]], v => {
      const a = [], b = []; for (let k = 0; k <= v.y; k++) { a.push(v.p * Math.pow(1 + (v.r - v.f1) / 100, k)); b.push(v.p * Math.pow(1 + (v.r - v.f2) / 100, k)); }
      const A = a[a.length - 1], B = b[b.length - 1];
      return { out: [kv('Low-cost ends at', fmt.money(A), 'up'), kv('High-cost ends at', fmt.money(B)), kv('Lost to fees', fmt.money(A - B), 'down'), kv('Share of wealth lost', ((1 - B / A) * 100).toFixed(1) + '%', 'down')], vis: lineVis([{ data: a, color: '#2fbf88', name: `Fee ${v.f1}%` }, { data: b, color: '#f0625d', name: `Fee ${v.f2}%` }], ['Year 0', 'Year ' + v.y]) };
    }, c),
    diversification: c => calcDemo('Diversification', [['s', 'Volatility of one stock %', 35, 1], ['rho', 'Average correlation (0–1)', 0.3, 0.05], ['n', 'Number of stocks', 20, 1]], v => {
      const rows = [1, 2, 5, 10, 20, 50, 100, Math.max(1, v.n)].filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => a - b).map(n => ({ n, vol: v.s * Math.sqrt(1 / n + (1 - 1 / n) * v.rho) }));
      const pv = v.s * Math.sqrt(1 / Math.max(1, v.n) + (1 - 1 / Math.max(1, v.n)) * v.rho), floor = v.s * Math.sqrt(v.rho);
      return { out: [kv('Portfolio volatility', pv.toFixed(1) + '%', 'up'), kv('Floor (market risk)', floor.toFixed(1) + '%'), kv('Risk removed', ((1 - pv / v.s) * 100).toFixed(0) + '%')], vis: h('div', { style: { display: 'grid', gap: '6px' } }, rows.map(r => h('div', { style: { display: 'grid', gridTemplateColumns: '6em minmax(0,1fr) 4em', gap: '8px', alignItems: 'center', fontSize: '14px' } }, h('span', { class: 'muted' }, r.n + ' stock' + (r.n > 1 ? 's' : '')), h('div', { class: 'bar', style: { height: '12px' } }, h('i', { style: { width: (r.vol / v.s * 100) + '%', background: r.n === v.n ? '#f2c14e' : '#5aa9ff' } })), h('b', { class: 'num' }, r.vol.toFixed(1) + '%')))) };
    }, c || 'Adding stocks removes company-specific risk, but volatility never falls below the level set by how much the stocks move together.'),
    'margin-of-safety': c => calcDemo('Margin of safety & Graham number', [['eps', 'Earnings per share $', 4], ['bv', 'Book value per share $', 30], ['px', 'Market price $', 40], ['iv', 'Your intrinsic value estimate $', 60]], v => {
      const gn = Math.sqrt(22.5 * Math.max(0, v.eps) * Math.max(0, v.bv)), mos = (1 - v.px / v.iv) * 100, pe = v.px / v.eps, pb = v.px / v.bv;
      return { out: [kv('Graham number', fmt.money(gn)), kv('Margin of safety', mos.toFixed(1) + '%', mos >= 33 ? 'up' : mos < 0 ? 'down' : ''), kv('P/E', v.eps > 0 ? pe.toFixed(1) : 'none (loss)', v.eps > 0 && pe <= 15 ? 'up' : 'down'), kv('P/B', pb.toFixed(2), pb <= 1.5 ? 'up' : ''), kv('P/E × P/B', v.eps > 0 ? (pe * pb).toFixed(1) : '–', v.eps > 0 && pe * pb <= 22.5 ? 'up' : 'down')], vis: barsVis([{ label: 'Market price', value: v.px, color: '#5aa9ff' }, { label: 'Graham number', value: gn, color: '#f2c14e' }, { label: 'Intrinsic value', value: v.iv, color: '#2fbf88' }]) };
    }, c || 'Graham\'s defensive test: P/E no higher than 15, P/B no higher than 1.5, or their product no higher than 22.5. √(22.5 × EPS × BVPS) is the price where that product equals 22.5.'),
    'position-size': c => calcDemo('Position size from risk', [['acct', 'Account size $', 25000], ['risk', 'Risk per trade %', 1, 0.1], ['entry', 'Entry price $', 50, 0.01], ['stop', 'Stop price $', 47, 0.01], ['target', 'Target price $', 59, 0.01]], v => {
      const riskD = v.acct * v.risk / 100, per = Math.abs(v.entry - v.stop), dir = Math.sign(v.entry - v.stop), want = per ? Math.floor(riskD / per + 1e-9) : 0, cap = v.entry > 0 ? Math.floor(v.acct / v.entry + 1e-9) : 0, sh = Math.max(0, Math.min(want, cap)), gain = (v.target - v.entry) * dir, rr = per ? gain / per : 0;
      const note = !per ? 'Entry and stop are the same price, so there is no risk per share to size from.' : gain <= 0 ? 'The target is on the losing side of the entry. For a long trade it belongs above the entry, for a short trade below.' : want > cap ? `The risk rule allows ${want.toLocaleString()} shares, but the account can pay for only ${cap.toLocaleString()} without borrowing. A very tight stop can hide a very large position.` : null;
      return { out: [kv('Dollars you may risk', fmt.money(riskD)), kv('Risk per share', fmt.money(per)), kv('Shares', sh.toLocaleString() + (dir < 0 ? ' (short)' : ''), 'up'), kv('Position value', fmt.money(sh * v.entry)), kv('Loss if stopped', fmt.money(sh * per), 'down'), kv('Reward : risk', rr > 0 ? rr.toFixed(2) + ' : 1' : '–', rr >= 2 ? 'up' : 'down'), kv('Break-even win rate', rr > 0 ? (100 / (1 + rr)).toFixed(0) + '%' : '–'), note ? h('span', { class: 'muted' }, note) : null].filter(Boolean), vis: barsVis([{ label: 'Loss if stopped', value: -sh * per, color: '#f0625d' }, { label: 'Gain at target', value: Math.max(0, sh * gain), color: '#2fbf88' }]) };
    }, c || 'Shares = dollars you are willing to lose ÷ (entry − stop). The stop decides the size, not the other way round.')
  };

  /* ---------- option payoff diagrams ---------- */
  const PAYOFF = {
    'payoff-call': { title: 'Long call', fields: [['k', 'Strike', 100], ['prem', 'Premium paid', 4], ['s', 'Stock price now', 100]], legs: v => [{ t: 'c', k: v.k, q: 1, prem: v.prem }] },
    'payoff-put': { title: 'Long put', fields: [['k', 'Strike', 100], ['prem', 'Premium paid', 3.5], ['s', 'Stock price now', 100]], legs: v => [{ t: 'p', k: v.k, q: 1, prem: v.prem }] },
    'payoff-covered-call': { title: 'Covered call', fields: [['s0', 'Stock bought at', 100], ['k', 'Call strike sold', 105], ['prem', 'Premium received', 2.5], ['s', 'Stock price now', 100]], legs: v => [{ t: 's', q: 1, cost: v.s0 }, { t: 'c', k: v.k, q: -1, prem: v.prem }] },
    'payoff-spread': { title: 'Bull call spread', fields: [['k1', 'Buy call strike', 100], ['p1', 'Premium paid', 5], ['k2', 'Sell call strike', 110], ['p2', 'Premium received', 2], ['s', 'Stock price now', 102]], legs: v => [{ t: 'c', k: v.k1, q: 1, prem: v.p1 }, { t: 'c', k: v.k2, q: -1, prem: v.p2 }] },
    'payoff-short-put': { title: 'Short put (cash-secured)', fields: [['k', 'Strike', 95], ['prem', 'Premium received', 2.5], ['s', 'Stock price now', 100]], legs: v => [{ t: 'p', k: v.k, q: -1, prem: v.prem }] },
    'payoff-bear-put-spread': { title: 'Bear put spread', fields: [['k1', 'Buy put strike', 100], ['p1', 'Premium paid', 4.5], ['k2', 'Sell put strike', 90], ['p2', 'Premium received', 1.5], ['s', 'Stock price now', 99]], legs: v => [{ t: 'p', k: v.k1, q: 1, prem: v.p1 }, { t: 'p', k: v.k2, q: -1, prem: v.p2 }] },
    'payoff-bull-put-spread': { title: 'Bull put spread (credit)', fields: [['k1', 'Sell put strike', 95], ['p1', 'Premium received', 2.6], ['k2', 'Buy put strike', 90], ['p2', 'Premium paid', 1.1], ['s', 'Stock price now', 100]], legs: v => [{ t: 'p', k: v.k1, q: -1, prem: v.p1 }, { t: 'p', k: v.k2, q: 1, prem: v.p2 }] },
    'payoff-protective-put': { title: 'Protective put', fields: [['s0', 'Stock bought at', 100], ['k', 'Put strike bought', 95], ['prem', 'Premium paid', 2], ['s', 'Stock price now', 100]], legs: v => [{ t: 's', q: 1, cost: v.s0 }, { t: 'p', k: v.k, q: 1, prem: v.prem }] },
    'payoff-collar': { title: 'Collar', fields: [['s0', 'Stock bought at', 100], ['kp', 'Put strike bought', 95], ['pp', 'Put premium paid', 2], ['kc', 'Call strike sold', 107], ['pc', 'Call premium received', 1.8], ['s', 'Stock price now', 100]], legs: v => [{ t: 's', q: 1, cost: v.s0 }, { t: 'p', k: v.kp, q: 1, prem: v.pp }, { t: 'c', k: v.kc, q: -1, prem: v.pc }] },
    'payoff-strangle': { title: 'Long strangle', fields: [['kp', 'Put strike', 95], ['pp', 'Put premium', 1.9], ['kc', 'Call strike', 105], ['pc', 'Call premium', 2.1], ['s', 'Stock price now', 100]], legs: v => [{ t: 'p', k: v.kp, q: 1, prem: v.pp }, { t: 'c', k: v.kc, q: 1, prem: v.pc }] },
    'payoff-butterfly': { title: 'Long call butterfly', fields: [['k1', 'Buy 1 call', 95], ['p1', 'Premium paid', 7], ['k2', 'Sell 2 calls', 100], ['p2', 'Premium received (each)', 4], ['k3', 'Buy 1 call', 105], ['p3', 'Premium paid', 2.2], ['s', 'Stock price now', 100]], legs: v => [{ t: 'c', k: v.k1, q: 1, prem: v.p1 }, { t: 'c', k: v.k2, q: -2, prem: v.p2 }, { t: 'c', k: v.k3, q: 1, prem: v.p3 }] },
    'payoff-backspread': { title: 'Call ratio backspread (1 × 2)', fields: [['k1', 'Sell 1 call', 95], ['p1', 'Premium received', 7], ['k2', 'Buy 2 calls', 105], ['p2', 'Premium paid (each)', 2.5], ['s', 'Stock price now', 100]], legs: v => [{ t: 'c', k: v.k1, q: -1, prem: v.p1 }, { t: 'c', k: v.k2, q: 2, prem: v.p2 }] },
    'payoff-calendar': { title: 'Long call calendar spread', sub: 'P/L on the day the near option expires', valueNote: 'Per 1 calendar (100 shares), on the day the near option expires. The far option is valued with Black-Scholes at the volatility you enter, with no interest or dividends.', fields: [['k', 'Strike (both)', 100], ['p1', 'Near premium received', 2.3], ['p2', 'Far premium paid', 4], ['d', 'Days left on far option then', 60, 1], ['iv', 'Implied volatility %', 25, 1], ['s', 'Stock price now', 100]], legs: v => [{ t: 'c', k: v.k, q: -1, prem: v.p1 }, { t: 'bs', k: v.k, q: 1, prem: v.p2, T: v.d / 365, iv: v.iv / 100 }] },
    'payoff-straddle': { title: 'Long straddle', fields: [['k', 'Strike', 100], ['pc', 'Call premium', 4], ['pp', 'Put premium', 3.6], ['s', 'Stock price now', 100]], legs: v => [{ t: 'c', k: v.k, q: 1, prem: v.pc }, { t: 'p', k: v.k, q: 1, prem: v.pp }] },
    'payoff-iron-condor': { title: 'Iron condor (short)', fields: [['k1', 'Buy put', 85], ['k2', 'Sell put', 90], ['k3', 'Sell call', 110], ['k4', 'Buy call', 115], ['cr', 'Net credit', 1.8], ['s', 'Stock price now', 100]], legs: v => [{ t: 'p', k: v.k1, q: 1, prem: 0 }, { t: 'p', k: v.k2, q: -1, prem: 0 }, { t: 'c', k: v.k3, q: -1, prem: 0 }, { t: 'c', k: v.k4, q: 1, prem: 0 }, { t: 'cash', v: v.cr }] }
  };
  function legPL(l, S) { if (l.t === 'c') return l.q * (Math.max(0, S - l.k) - l.prem); if (l.t === 'p') return l.q * (Math.max(0, l.k - S) - l.prem); if (l.t === 's') return l.q * (S - l.cost); if (l.t === 'bs') return l.q * (G.TA.blackScholes(S, l.k, l.T, 0, l.iv, true).price - l.prem); if (l.t === 'cash') return l.v; return 0; }
  function payoffDemo(id, caption) {
    const cfg = PAYOFF[id], svgBox = h('div', { class: 'payoff' }), out = h('div', { class: 'demo-out' }), ctl = h('div', { class: 'demo-ctrl' }), map = {};
    cfg.fields.forEach(f => { const n = num('p-' + Math.random().toString(36).slice(2, 8), f[1], f[2], f[3] || 0.5); map[f[0]] = n.inp; n.inp.addEventListener('input', run); ctl.append(n.el); });
    function run() {
      const v = {}; for (const k in map) v[k] = parseFloat(map[k].value) || 0;
      const legs = cfg.legs(v), ks = legs.filter(l => l.k).map(l => l.k).concat(v.s0 ? [v.s0] : []), mid = ks.length ? ks.reduce((a, b) => a + b) / ks.length : v.s;
      const lo = Math.max(0, Math.min(mid * 0.6, v.s > 0 ? v.s * 0.9 : Infinity)), hi = Math.max(mid * 1.4, (v.s || 0) * 1.1), N = 200, pts = [];
      for (let k = 0; k <= N; k++) { const S = lo + (hi - lo) * k / N; pts.push([S, legs.reduce((a, l) => a + legPL(l, S), 0) * 100]); }
      const ys = pts.map(p => p[1]), mx = Math.max(...ys, 1), mn = Math.min(...ys, -1);
      // Exact figures over every possible price from zero up, not just the part drawn
      const pl = S => legs.reduce((a, l) => a + legPL(l, S), 0) * 100, curved = legs.some(l => l.t === 'bs'), top = Math.max(...ks, v.s, 1) * 4;
      const knots = [0].concat([...new Set(ks)].sort((a, b) => a - b), top), grid = curved ? Array.from({ length: 1601 }, (_, k) => top * k / 1600).concat(ks) : knots;
      if (curved) grid.sort((a, b) => a - b);
      const vals = grid.map(pl), slopeUp = legs.reduce((a, l) => a + (l.t === 'c' || l.t === 's' || l.t === 'bs' ? l.q : 0), 0);
      const maxP = slopeUp > 0 ? Infinity : Math.max(...vals), minP = slopeUp < 0 ? -Infinity : Math.min(...vals);
      const W = 640, H = 300, X = S => 50 + (S - lo) / (hi - lo) * (W - 70), Y = p => 14 + (1 - (p - mn) / (mx - mn)) * (H - 44);
      const be = []; for (let k = 1; k < grid.length; k++) { const a = grid[k - 1], b = grid[k], pa = vals[k - 1], pb = vals[k]; if ((pa < -1e-9 && pb > 1e-9) || (pa > 1e-9 && pb < -1e-9)) be.push(a + (b - a) * (-pa) / (pb - pa)); else if (Math.abs(pb) <= 1e-9 && k < grid.length - 1 && Math.abs(pa) > 1e-9) be.push(b); }
      const pos = pts.map(p => `${X(p[0]).toFixed(1)},${Y(Math.max(0, p[1])).toFixed(1)}`).join(' '), neg = pts.map(p => `${X(p[0]).toFixed(1)},${Y(Math.min(0, p[1])).toFixed(1)}`).join(' ');
      const now = legs.reduce((a, l) => a + legPL(l, v.s), 0) * 100;
      const tick = [0, 1, 2, 3, 4].map(k => lo + (hi - lo) * k / 4);
      svgBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Profit and loss at expiration">
        <polygon points="${X(lo)},${Y(0)} ${pos} ${X(hi)},${Y(0)}" fill="rgba(47,191,136,.18)"/>
        <polygon points="${X(lo)},${Y(0)} ${neg} ${X(hi)},${Y(0)}" fill="rgba(240,98,93,.18)"/>
        <line x1="50" x2="${W - 20}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(255,255,255,.3)"/>
        <polyline points="${pts.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="#5aa9ff" stroke-width="2.6"/>
        <line x1="${X(v.s)}" x2="${X(v.s)}" y1="10" y2="${H - 28}" stroke="#f2c14e" stroke-dasharray="4 4"/>
        <text x="${X(v.s) + 4}" y="22" fill="#f2c14e" font-size="12">now ${v.s}</text>
        ${be.filter(b => b >= lo && b <= hi).map((b, k) => `<circle cx="${X(b)}" cy="${Y(0)}" r="4" fill="#fff"/><text x="${X(b)}" y="${Y(0) + 18}" fill="#e8edf3" font-size="12" text-anchor="${be.length < 2 ? 'middle' : k ? 'start' : 'end'}">BE ${b.toFixed(2)}</text>`).join('')}
        ${tick.map(t => `<text x="${X(t)}" y="${H - 8}" fill="#8592a4" font-size="12" text-anchor="middle">${t.toFixed(0)}</text>`).join('')}
        <text x="6" y="${Y(mx) + 4}" fill="#8592a4" font-size="12">$${mx.toFixed(0)}</text><text x="6" y="${Y(mn) + 4}" fill="#8592a4" font-size="12">${mn < 0 ? '−$' : '$'}${Math.abs(mn).toFixed(0)}</text>
      </svg>`;
      const word = (x, inf) => isFinite(x) ? fmt.money(Math.abs(x) < 0.005 ? 0 : x) : inf;
      out.replaceChildren(kv('Max profit', word(maxP, 'Unlimited'), 'up'), kv('Max loss', word(minP, 'Unlimited'), 'down'), kv('Break-even', be.length ? be.map(b => b.toFixed(2)).join(' and ') : '–'), kv(curved ? 'P/L if the stock is at the current price' : 'P/L at current price', fmt.money(now), now >= 0 ? 'up' : 'down'), h('span', { class: 'muted' }, cfg.valueNote || 'Per 1 contract (100 shares), at expiration'));
    }
    const wrap = h('div', { class: 'demo' }, h('div', { class: 'demo-head' }, h('b', null, cfg.title + (cfg.sub ? ': ' + cfg.sub : ' payoff at expiration')), h('span', { class: 'tag' }, 'Options')), svgBox, ctl, out);
    if (caption) wrap.append(h('div', { class: 'demo-cap', html: G.U.md(caption) }));
    setTimeout(run); return wrap;
  }

  /* ---------- moving-average backtest ---------- */
  /* The signal is read at a close and filled at the next bar's open. cost = fraction paid on each switch. */
  function backtest(bars, f, s, cost = 0.001) {
    const c = G.TA.closes(bars), a = G.TA.sma(c, f), b = G.TA.sma(c, s); let pos = 0, want = 0, eq = 1, trades = 0, wins = 0, entry = 0; const curve = [], bh = [], rets = [], hold = [];
    for (let i = 0; i < c.length; i++) {
      const before = eq, o = bars[i].o;
      if (i > 0 && pos) eq *= o / c[i - 1];
      if (want !== pos) { eq *= 1 - cost; if (want) entry = eq / (1 - cost); else { trades++; if (eq > entry) wins++; } pos = want; }
      if (pos) eq *= c[i] / o;
      want = a[i] != null && b[i] != null && a[i] > b[i] ? 1 : 0;
      if (i > 0) { rets.push(eq / before - 1); hold.push(c[i] / c[i - 1] - 1); }
      curve.push(eq); bh.push(c[i] / c[0]);
    }
    const ddOf = x => { let peak = 0, dd = 0; x.forEach(v => { peak = Math.max(peak, v); dd = Math.max(dd, 1 - v / peak); }); return dd; };
    const sharpe = r => { const m = r.reduce((p, x) => p + x, 0) / r.length, sd = Math.sqrt(r.reduce((p, x) => p + (x - m) ** 2, 0) / (r.length - 1)); return sd ? m / sd : 0; };
    return { curve, bh, ret: eq - 1, bhRet: c[c.length - 1] / c[0] - 1, trades, wins, open: pos ? eq / entry - 1 : null, dd: ddOf(curve), bhDd: ddOf(bh), sharpe: sharpe(rets), bhSharpe: sharpe(hold) };
  }
  function backtestDemo(caption) {
    let seed = 7, fresh = () => S.walk(500, { seed, mu: 0, regimes: false }), bars = fresh(), f = 20, s = 50, real = false;
    const box = h('div', { class: 'demo-chart' }), out = h('div', { class: 'demo-out' }), eqBox = h('div', { style: { padding: '0 14px 10px' } });
    const chart = mkChart(box, { fitBars: 500, rightPad: 2 });
    const run = () => {
      const r = backtest(bars, f, s);
      chart.setData(bars); chart.setOverlays(G.Studies.build(bars, [{ id: 'cross', p: { f, s } }]).overlays);
      out.replaceChildren(...[kv('Strategy return', fmt.pct(r.ret * 100, 1), r.ret >= 0 ? 'up' : 'down'), kv('Buy & hold', fmt.pct(r.bhRet * 100, 1), r.bhRet >= 0 ? 'up' : 'down'), kv('Closed trades', r.trades), kv('Winners after costs', r.trades ? Math.round(r.wins / r.trades * 100) + '%' : '–'), r.open == null ? null : kv('Open trade', fmt.pct(r.open * 100, 1), r.open >= 0 ? 'up' : 'down'), kv('Max drawdown (strategy / hold)', (r.dd * 100).toFixed(1) + '% / ' + (r.bhDd * 100).toFixed(1) + '%', 'down'), kv('Sharpe ratio (strategy / hold)', (r.sharpe * Math.sqrt(real ? 365 : 252)).toFixed(2) + ' / ' + (r.bhSharpe * Math.sqrt(real ? 365 : 252)).toFixed(2)), h('span', { class: 'muted' }, 'Signal at the close, filled at the next open; 0.1% cost per switch; long or flat; Sharpe ignores interest')].filter(Boolean));
      eqBox.replaceChildren(lineVis([{ data: r.curve, color: '#f2c14e', name: `SMA ${f}/${s} crossover` }, { data: r.bh, color: '#5aa9ff', name: 'Buy and hold' }], ['Start', 'End']));
    };
    const ctl = h('div', { class: 'demo-ctrl' });
    [['Fast SMA', 'f', 2, 100], ['Slow SMA', 's', 5, 250]].forEach(([l, k, mn, mx]) => { const val = h('b', null, k === 'f' ? f : s); ctl.append(h('label', null, h('span', null, l + ' ', val), h('input', { type: 'range', min: mn, max: mx, value: k === 'f' ? f : s, oninput: e => { if (k === 'f') f = +e.target.value; else s = +e.target.value; val.textContent = e.target.value; run(); } }))); });
    const lbl = h('span', { class: 'tag demo' }, 'Simulated');
    const wrap = h('div', { class: 'demo' }, h('div', { class: 'demo-head' }, h('b', null, 'Moving-average crossover backtest'), lbl, h('span', { class: 'sp' }),
      h('button', { class: 'btn small ghost', onclick: () => { seed++; real = false; lbl.textContent = 'Simulated'; lbl.className = 'tag demo'; bars = fresh(); run(); } }, 'New random market'),
      h('button', { class: 'btn small ghost', onclick: async () => { try { const d = await G.Data.candles({ type: 'crypto', symbol: 'BTC' }, '1d'); if (d.demo) throw 0; bars = d.bars; real = true; lbl.textContent = 'Real BTC/USD daily'; lbl.className = 'tag crypto'; run(); } catch (e) { G.U.toast('Real prices are not reachable from here.', 'warn'); } } }, 'Real BTC data')),
      box, ctl, out, eqBox, h('div', { class: 'demo-cap', html: (caption ? G.U.md(caption) + '<br>' : '') + 'The simulated market is a pure random walk, so no setting has a real edge. Try many on one market and the best will look great. Then press <b>New random market</b>: that is data-mining bias in action.' }));
    setTimeout(run); return wrap;
  }

  const EXTRA = {}; // widgets added by labs.js
  const ids = () => Object.keys(IND).concat(Object.keys(PATTERN_DEMOS), Object.keys(CANDLE_DEMOS), Object.keys(CALCS), Object.keys(PAYOFF), 'backtest-ma', Object.keys(EXTRA));
  function render(id, caption) {
    try {
      if (CALCS[id]) return CALCS[id](caption);
      if (PAYOFF[id]) return payoffDemo(id, caption);
      if (id === 'backtest-ma') return backtestDemo(caption);
      if (EXTRA[id]) return EXTRA[id](caption);
      return chartDemo(id, caption);
    } catch (e) { console.error(e); return h('div', { class: 'callout warn' }, 'This interactive chart could not be drawn.'); }
  }
  G.Demos = { render, ids, EXTRA, calcDemo, kv, lineVis, barsVis, num, PAYOFF, legPL, cleanup, mkChart, legendFor, backtest, IND };
})(window);
