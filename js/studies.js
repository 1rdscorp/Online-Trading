/* Study catalog: turns a list of enabled indicators into chart overlays and panes. */
(function (G) {
  'use strict';
  const T = G.TA;
  const PAL = ['#f2c14e', '#5aa9ff', '#c58cff', '#ff8f5a', '#3fd0c9', '#ff6fa8', '#9ad04f', '#e0e0e0'];
  /* kind: overlay | pane. params: [{k, label, v, min, max, step}] */
  const CATALOG = [
    { id: 'sma', name: 'Simple moving average', short: 'SMA', group: 'Moving averages', kind: 'overlay', params: [{ k: 'n', label: 'Period', v: 50, min: 2, max: 400 }], lesson: 'moving-averages' },
    { id: 'ema', name: 'Exponential moving average', short: 'EMA', group: 'Moving averages', kind: 'overlay', params: [{ k: 'n', label: 'Period', v: 21, min: 2, max: 400 }], lesson: 'moving-averages' },
    { id: 'wma', name: 'Weighted moving average', short: 'WMA', group: 'Moving averages', kind: 'overlay', params: [{ k: 'n', label: 'Period', v: 20, min: 2, max: 400 }] },
    { id: 'vwma', name: 'Volume-weighted moving average', short: 'VWMA', group: 'Moving averages', kind: 'overlay', params: [{ k: 'n', label: 'Period', v: 20, min: 2, max: 400 }], lesson: 'moving-averages' },
    { id: 'kama', name: 'Kaufman adaptive average', short: 'KAMA', group: 'Moving averages', kind: 'overlay', params: [{ k: 'n', label: 'Efficiency period', v: 10, min: 2, max: 100 }], lesson: 'moving-averages' },
    { id: 'cross', name: 'Golden / death cross (50/200)', short: 'Cross', group: 'Moving averages', kind: 'overlay', params: [{ k: 'f', label: 'Fast', v: 50, min: 2, max: 200 }, { k: 's', label: 'Slow', v: 200, min: 5, max: 400 }], lesson: 'moving-averages' },
    { id: 'ribbon', name: 'Moving-average ribbon', short: 'Ribbon', group: 'Moving averages', kind: 'overlay', params: [{ k: 'a', label: 'First', v: 10, min: 2, max: 100 }, { k: 'step', label: 'Step', v: 10, min: 1, max: 50 }] },
    { id: 'bb', name: 'Bollinger Bands', short: 'BB', group: 'Bands & channels', kind: 'overlay', params: [{ k: 'n', label: 'Period', v: 20, min: 5, max: 100 }, { k: 'k', label: 'Std devs', v: 2, min: 0.5, max: 4, step: 0.1 }], lesson: 'bollinger' },
    { id: 'keltner', name: 'Keltner Channel', short: 'KC', group: 'Bands & channels', kind: 'overlay', params: [{ k: 'n', label: 'EMA', v: 20, min: 5, max: 100 }, { k: 'm', label: 'ATR mult', v: 1.5, min: 0.5, max: 4, step: 0.1 }] },
    { id: 'donchian', name: 'Donchian Channel', short: 'DC', group: 'Bands & channels', kind: 'overlay', params: [{ k: 'n', label: 'Period', v: 20, min: 5, max: 200 }], lesson: 'dow-trends' },
    { id: 'linreg', name: 'Linear regression channel', short: 'LinReg', group: 'Bands & channels', kind: 'overlay', params: [{ k: 'n', label: 'Bars', v: 100, min: 10, max: 400 }, { k: 'k', label: 'Std devs', v: 2, min: 0.5, max: 4, step: 0.1 }], lesson: 'dow-trends' },
    { id: 'vwap', name: 'VWAP', short: 'VWAP', group: 'Volume', kind: 'overlay', params: [], lesson: 'volume-midas' },
    { id: 'midas', name: 'MIDAS / anchored VWAP (from lowest low)', short: 'MIDAS', group: 'Volume', kind: 'overlay', params: [{ k: 'look', label: 'Look-back bars', v: 120, min: 10, max: 1000 }], lesson: 'volume-midas' },
    { id: 'midasb', name: 'MIDAS curve with deviation bands', short: 'MIDAS SD', group: 'Volume', kind: 'overlay', params: [{ k: 'look', label: 'Look-back bars', v: 120, min: 10, max: 1000 }, { k: 'k', label: 'Std devs', v: 2, min: 0.5, max: 4, step: 0.1 }], lesson: 'volume-midas' },
    { id: 'psar', name: 'Parabolic SAR', short: 'SAR', group: 'Trend', kind: 'overlay', params: [{ k: 'st', label: 'Step', v: 0.02, min: 0.005, max: 0.1, step: 0.005 }, { k: 'mx', label: 'Max', v: 0.2, min: 0.05, max: 0.5, step: 0.01 }] },
    { id: 'ichimoku', name: 'Ichimoku cloud', short: 'Ichimoku', group: 'Trend', kind: 'overlay', params: [{ k: 't', label: 'Tenkan', v: 9, min: 2, max: 60 }, { k: 'k', label: 'Kijun', v: 26, min: 5, max: 120 }, { k: 's', label: 'Senkou B', v: 52, min: 10, max: 240 }] },
    { id: 'elliott', name: 'Elliott wave count (auto)', short: 'Elliott', group: 'Structure', kind: 'overlay', params: [{ k: 'pct', label: 'Swing % (0 = auto)', v: 0, min: 0, max: 40 }], lesson: 'elliott-fibonacci' },
    { id: 'zigzag', name: 'ZigZag swings', short: 'ZigZag', group: 'Structure', kind: 'overlay', params: [{ k: 'pct', label: 'Reversal %', v: 5, min: 0.5, max: 40, step: 0.5 }] },
    { id: 'fib', name: 'Fibonacci retracement (last swing)', short: 'Fib', group: 'Structure', kind: 'overlay', params: [{ k: 'pct', label: 'Swing %', v: 8, min: 1, max: 40 }], lesson: 'elliott-fibonacci' },
    { id: 'sr', name: 'Support & resistance (auto)', short: 'S/R', group: 'Structure', kind: 'overlay', params: [{ k: 'pct', label: 'Swing %', v: 4, min: 1, max: 20 }], lesson: 'dow-trends' },
    { id: 'pivots', name: 'Pivot points (prior bar)', short: 'Pivots', group: 'Structure', kind: 'overlay', params: [] },
    { id: 'rsi', name: 'Relative Strength Index', short: 'RSI', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 14, min: 2, max: 50 }], lesson: 'oscillators' },
    { id: 'macd', name: 'MACD', short: 'MACD', group: 'Oscillators', kind: 'pane', params: [{ k: 'f', label: 'Fast', v: 12, min: 2, max: 50 }, { k: 's', label: 'Slow', v: 26, min: 5, max: 100 }, { k: 'g', label: 'Signal', v: 9, min: 2, max: 50 }], lesson: 'oscillators' },
    { id: 'stoch', name: 'Stochastic', short: 'Stoch', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: '%K period', v: 14, min: 3, max: 50 }, { k: 'k', label: '%K smooth', v: 3, min: 1, max: 10 }, { k: 'd', label: '%D', v: 3, min: 1, max: 10 }], lesson: 'oscillators' },
    { id: 'cci', name: 'Commodity Channel Index', short: 'CCI', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 20, min: 5, max: 100 }] },
    { id: 'willr', name: 'Williams %R', short: '%R', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 14, min: 3, max: 50 }] },
    { id: 'roc', name: 'Rate of change', short: 'ROC', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 12, min: 1, max: 100 }] },
    { id: 'trix', name: 'TRIX', short: 'TRIX', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 15, min: 2, max: 60 }, { k: 'g', label: 'Signal', v: 9, min: 2, max: 30 }], lesson: 'oscillators' },
    { id: 'dpo', name: 'Detrended price oscillator', short: 'DPO', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 20, min: 4, max: 120 }], lesson: 'intermarket-cycles' },
    { id: 'ult', name: 'Ultimate oscillator', short: 'UltOsc', group: 'Oscillators', kind: 'pane', params: [{ k: 'a', label: 'Short', v: 7, min: 2, max: 30 }, { k: 'b', label: 'Medium', v: 14, min: 3, max: 60 }, { k: 'c', label: 'Long', v: 28, min: 5, max: 120 }], lesson: 'oscillators' },
    { id: 'pctb', name: 'Bollinger %b', short: '%b', group: 'Bands & channels', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 20, min: 5, max: 100 }, { k: 'k', label: 'Std devs', v: 2, min: 0.5, max: 4, step: 0.1 }], lesson: 'bollinger' },
    { id: 'bw', name: 'Bollinger BandWidth', short: 'BW', group: 'Bands & channels', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 20, min: 5, max: 100 }, { k: 'k', label: 'Std devs', v: 2, min: 0.5, max: 4, step: 0.1 }], lesson: 'bollinger' },
    { id: 'atr', name: 'Average True Range', short: 'ATR', group: 'Volatility', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 14, min: 2, max: 50 }] },
    { id: 'adx', name: 'ADX / DMI', short: 'ADX', group: 'Trend', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 14, min: 5, max: 50 }] },
    { id: 'obv', name: 'On-balance volume', short: 'OBV', group: 'Volume', kind: 'pane', params: [] },
    { id: 'mfi', name: 'Money Flow Index', short: 'MFI', group: 'Volume', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 14, min: 3, max: 50 }], lesson: 'volume-midas' },
    { id: 'ad', name: 'Accumulation/distribution line', short: 'A/D', group: 'Volume', kind: 'pane', params: [], lesson: 'volume-midas' },
    { id: 'cmf', name: 'Chaikin money flow', short: 'CMF', group: 'Volume', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 20, min: 5, max: 100 }], lesson: 'volume-midas' },
    { id: 'ii', name: 'Intraday intensity %', short: 'II%', group: 'Volume', kind: 'pane', params: [{ k: 'n', label: 'Period', v: 21, min: 5, max: 100 }] },
    { id: 'value', name: 'Value Chart (Helweg)', short: 'Value', group: 'Oscillators', kind: 'pane', params: [{ k: 'n', label: 'Length', v: 5, min: 3, max: 50 }], lesson: 'oscillators' }
  ];
  const byId = Object.fromEntries(CATALOG.map(s => [s.id, s]));
  const last = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
  const f2 = v => v == null ? '–' : G.PriceChart.fmtP(v);

  function defaults(id) { const s = byId[id]; const p = {}; (s.params || []).forEach(q => p[q.k] = q.v); return p; }
  function label(st) { const s = byId[st.id], vals = (s.params || []).map(q => st.p[q.k]); return s.short + (vals.length ? ' ' + vals.join(',') : ''); }

  /* active: [{id, p, color}] → { overlays, panes, info:[{label,color,value(i)}], notes:[] } */
  function build(bars, active, opts = {}) {
    const overlays = [], panes = [], info = [], notes = [];
    if (!bars || !bars.length) return { overlays, panes, info, notes };
    active.forEach((st, k) => {
      const s = byId[st.id]; if (!s) return;
      const p = Object.assign(defaults(st.id), st.p || {}), col = st.color || PAL[k % PAL.length], name = label({ id: st.id, p });
      try {
        switch (st.id) {
          case 'sma': case 'ema': case 'wma': case 'vwma': case 'kama': { const d = T[st.id](/^(vwma|kama)$/.test(st.id) ? bars : T.closes(bars), p.n); overlays.push({ type: 'line', data: d, color: col, width: 1.6 }); info.push({ label: name, color: col, at: i => d[i] }); break; }
          case 'cross': {
            const a = T.sma(T.closes(bars), p.f), b = T.sma(T.closes(bars), p.s), items = [];
            for (let i = 1; i < bars.length; i++) if (a[i] != null && b[i] != null && a[i - 1] != null && b[i - 1] != null) {
              if (a[i - 1] <= b[i - 1] && a[i] > b[i]) items.push({ i, price: bars[i].l, shape: 'up', color: '#2fbf88', text: 'Golden' });
              if (a[i - 1] >= b[i - 1] && a[i] < b[i]) items.push({ i, price: bars[i].h, shape: 'down', color: '#f0625d', text: 'Death' });
            }
            overlays.push({ type: 'line', data: a, color: '#f2c14e', width: 1.6 }, { type: 'line', data: b, color: '#5aa9ff', width: 1.8 }, { type: 'markers', items });
            info.push({ label: 'SMA ' + p.f, color: '#f2c14e', at: i => a[i] }, { label: 'SMA ' + p.s, color: '#5aa9ff', at: i => b[i] });
            if (items.length) { const l = items[items.length - 1]; notes.push(`Last ${l.text.toLowerCase()} cross ${bars.length - 1 - l.i} bars ago.`); }
            break;
          }
          case 'ribbon': for (let j = 0; j < 6; j++) { const n = p.a + j * p.step, d = T.ema(T.closes(bars), n); overlays.push({ type: 'line', data: d, color: `hsl(${200 - j * 28} 80% 62%)`, width: 1 }); } info.push({ label: name, color: '#5aa9ff', at: () => null }); break;
          case 'bb': { const b = T.bollinger(bars, p.n, p.k); overlays.push({ type: 'band', upper: b.upper, lower: b.lower, mid: b.mid, color: col, fill: hexA(col, 0.07), dash: [4, 3] }); info.push({ label: name, color: col, at: i => b.upper[i] == null ? null : `${f2(b.upper[i])} / ${f2(b.mid[i])} / ${f2(b.lower[i])}` }); const bw = b.bw.filter(v => v != null); if (bw.length > 125) { const cur = last(b.bw), min = Math.min(...bw.slice(-125)); if (cur <= min * 1.05) notes.push('BandWidth is at its lowest in 125 bars (six months of daily bars): a Bollinger Squeeze is in place.'); } break; }
          case 'keltner': { const b = T.keltner(bars, p.n, p.m); overlays.push({ type: 'band', upper: b.upper, lower: b.lower, mid: b.mid, color: col, fill: hexA(col, 0.05) }); info.push({ label: name, color: col, at: i => b.upper[i] == null ? null : `${f2(b.upper[i])} / ${f2(b.lower[i])}` }); break; }
          case 'donchian': { const b = T.donchian(bars, p.n, p.prior ? 1 : 0); overlays.push({ type: 'band', upper: b.upper, lower: b.lower, mid: b.mid, color: col, fill: hexA(col, 0.04) }); info.push({ label: name, color: col, at: i => b.upper[i] == null ? null : `${f2(b.upper[i])} / ${f2(b.lower[i])}` }); break; }
          case 'vwap': { const intra = bars.length > 1 && bars[1].t - bars[0].t < 864e5 * 0.9; const d = T.vwap(bars, { daily: intra }); overlays.push({ type: 'line', data: d, color: col, width: 1.6 }); info.push({ label: intra ? 'VWAP (session)' : 'VWAP (cumulative)', color: col, at: i => d[i] }); break; }
          case 'midas': {
            const from = Math.max(0, bars.length - p.look); let lo = from; for (let i = from; i < bars.length; i++) if (bars[i].l < bars[lo].l) lo = i;
            let hi = from; for (let i = from; i < bars.length; i++) if (bars[i].h > bars[hi].h) hi = i;
            const s1 = T.anchoredVwap(bars, lo, 0, b => b.l), s2 = T.anchoredVwap(bars, hi, 0, b => b.h); // the MIDAS authors feed lows to support curves and highs to resistance curves
            overlays.push({ type: 'line', data: s1.mid, color: '#2fbf88', width: 1.8 }, { type: 'line', data: s2.mid, color: '#f0625d', width: 1.8 }, { type: 'markers', items: [{ i: lo, price: bars[lo].l, shape: 'up', color: '#2fbf88', text: 'Launch' }, { i: hi, price: bars[hi].h, shape: 'down', color: '#f0625d', text: 'Launch' }] });
            info.push({ label: 'MIDAS support', color: '#2fbf88', at: i => s1.mid[i] }, { label: 'MIDAS resistance', color: '#f0625d', at: i => s2.mid[i] }); break;
          }
          case 'linreg': {
            const r = T.linreg(bars, p.n, p.k), seg = (d, w, dash) => ({ i1: r.i1, p1: r.p1 + d, i2: r.i2, p2: r.p2 + d, color: col, width: w, dash });
            overlays.push({ type: 'segments', items: [seg(0, 1.8), seg(r.off, 1.2, [5, 3]), seg(-r.off, 1.2, [5, 3])] });
            info.push({ label: name, color: col, at: () => null }); notes.push(`Regression over ${r.i2 - r.i1 + 1} bars: slope ${r.slope >= 0 ? '+' : ''}${f2(r.slope)} per bar, R² ${r.r2.toFixed(2)} (${r.r2 > 0.6 ? 'a straight, orderly trend' : r.r2 > 0.25 ? 'a loose trend' : 'little trend'}).`); break;
          }
          case 'midasb': {
            const from = Math.max(0, bars.length - p.look); let lo = from, hi = from; for (let i = from; i < bars.length; i++) { if (bars[i].l < bars[lo].l) lo = i; if (bars[i].h > bars[hi].h) hi = i; }
            const up = bars.length - 1 - lo >= bars.length - 1 - hi, at = up ? lo : hi, m = T.anchoredVwap(bars, at, p.k, up ? b => b.l : b => b.h);
            overlays.push({ type: 'band', upper: m.upper, lower: m.lower, mid: m.mid, color: col, fill: hexA(col, 0.06) }, { type: 'markers', items: [{ i: at, price: up ? bars[at].l : bars[at].h, shape: up ? 'up' : 'down', color: col, text: 'Launch' }] });
            info.push({ label: name, color: col, at: i => m.mid[i] == null ? null : `${f2(m.upper[i])} / ${f2(m.mid[i])} / ${f2(m.lower[i])}` }); break;
          }
          case 'psar': { const d = T.psar(bars, p.st, p.mx); overlays.push({ type: 'dots', data: d }); info.push({ label: name, color: col, at: i => d[i] && d[i].v }); const l = last(d); if (l) notes.push(`Parabolic SAR is ${l.up ? 'below price (uptrend)' : 'above price (downtrend)'}.`); break; }
          case 'ichimoku': { const d = T.ichimoku(bars, p.t, p.k, p.s); overlays.push({ type: 'cloud', a: d.spanA, b: d.spanB }, { type: 'line', data: d.tenkan, color: '#5aa9ff', width: 1.2 }, { type: 'line', data: d.kijun, color: '#ff8f5a', width: 1.2 }, { type: 'line', data: d.chikou, color: '#c58cff', width: 1, dash: [2, 3], noScale: true }); info.push({ label: 'Tenkan', color: '#5aa9ff', at: i => d.tenkan[i] }, { label: 'Kijun', color: '#ff8f5a', at: i => d.kijun[i] }); break; }
          case 'zigzag': { const z = T.zigzag(p.close ? bars.map(b => ({ ...b, h: b.c, l: b.c })) : bars, p.pct), items = []; for (let j = 1; j < z.length; j++) items.push({ i1: z[j - 1].i, p1: z[j - 1].price, i2: z[j].i, p2: z[j].price, color: col, width: 1.4 }); overlays.push({ type: 'segments', items }); info.push({ label: name, color: col, at: () => null }); break; }
          case 'elliott': {
            const e = T.elliottCount(bars, p.pct || 0);
            if (!e) { notes.push('No valid 5-wave impulse found in the visible history (try a different swing %).'); break; }
            const pts = e.points, items = [], labels = [], up = e.up;
            for (let j = 1; j < pts.length; j++) items.push({ i1: pts[j - 1].i, p1: pts[j - 1].price, i2: pts[j].i, p2: pts[j].price, color: '#f2c14e', width: 2 });
            pts.forEach((q, j) => { if (j) labels.push({ i: q.i, price: q.price, text: String(j), pos: q.type === 'H' ? 'above' : 'below', color: '#f2c14e' }); });
            labels.push({ i: pts[0].i, price: pts[0].price, text: '0', pos: pts[0].type === 'H' ? 'above' : 'below', color: '#8a96a7' });
            const abc = e.abc || [];
            let prev = pts[5]; abc.forEach((q, j) => { items.push({ i1: prev.i, p1: prev.price, i2: q.i, p2: q.price, color: '#c58cff', width: 1.6, dash: [5, 3] }); labels.push({ i: q.i, price: q.price, text: 'ABC'[j], pos: q.type === 'H' ? 'above' : 'below', color: '#c58cff' }); prev = q; });
            overlays.push({ type: 'segments', items, labels });
            // invalidation: start of wave 1 (for wave-2 rule) / top of wave 1 for wave 4
            const s = up ? 1 : -1, w1 = Math.abs(pts[1].price - pts[0].price);
            if (!abc.length) { const fl = T.fibLevels(pts[0].price, pts[5].price); overlays.push({ type: 'hline', price: fl[2].price, color: '#c58cff88', label: '38.2% of 0→5', dash: [2, 4] }, { type: 'hline', price: fl[4].price, color: '#c58cff88', label: '61.8% of 0→5', dash: [2, 4] }); }
            info.push({ label: `Elliott (${e.pct}% swings)`, color: '#f2c14e', at: () => null });
            notes.push(`${up ? 'Up' : 'Down'}ward impulse: wave 2 retraced ${(e.r2 * 100).toFixed(0)}% of wave 1, wave 4 retraced ${(e.r4 * 100).toFixed(0)}% of wave 3, wave 3 = ${e.w3w1.toFixed(2)}× wave 1.` + (abc.length ? ` ${abc.length} corrective leg${abc.length > 1 ? 's' : ''} since wave 5.` : ' Wave 5 may still be in progress, or a correction is next.'));
            notes.push('Automatic counts are one valid interpretation, not the only one: check the alternates against the rules.');
            G.lastElliott = e; break;
          }
          case 'fib': { const z = T.zigzag(bars, p.pct); if (z.length < 2) break; const a = z[z.length - 2], b = z[z.length - 1]; T.fibLevels(a.price, b.price).slice(0, 7).forEach(l => overlays.push({ type: 'hline', price: l.price, color: l.r === 0.618 || l.r === 0.382 ? '#f2c14e' : '#8fb3d9', label: `${(l.r * 100).toFixed(1)}%  ${f2(l.price)}`, dash: [3, 4] })); overlays.push({ type: 'segments', items: [{ i1: a.i, p1: a.price, i2: b.i, p2: b.price, color: '#8fb3d9', dash: [3, 3], width: 1 }] }); info.push({ label: `Fib ${f2(a.price)} → ${f2(b.price)}`, color: '#f2c14e', at: () => null }); break; }
          case 'sr': { const lv = T.levels(bars, p.pct); lv.forEach(l => overlays.push({ type: 'hline', price: l.price, color: l.price > bars[bars.length - 1].c ? '#f0625dcc' : '#2fbf88cc', label: `${f2(l.price)} · ${l.n} touches`, dash: [6, 3], width: 1.2 })); info.push({ label: 'S/R levels', color: '#8a96a7', at: () => null }); break; }
          case 'pivots': { const pv = T.pivots(bars), l = pv[pv.length - 1]; if (l) [['P', l.P, '#e0e0e0'], ['R1', l.R1, '#f0625d'], ['R2', l.R2, '#f0625d'], ['S1', l.S1, '#2fbf88'], ['S2', l.S2, '#2fbf88']].forEach(([n, v, c]) => overlays.push({ type: 'hline', price: v, color: c + 'aa', label: `${n} ${f2(v)}`, dash: [2, 3] })); break; }
          case 'rsi': { const d = T.rsi(bars, p.n); panes.push({ id: k, title: name, height: 0.18, range: [0, 100], guides: [30, 50, 70], zones: [{ from: 70, to: 100, color: 'rgba(240,98,93,.06)' }, { from: 0, to: 30, color: 'rgba(47,191,136,.06)' }], series: [{ data: d, color: '#c58cff', width: 1.5 }] }); info.push({ label: name, color: '#c58cff', at: i => d[i] == null ? null : d[i].toFixed(1) }); const v = last(d); if (v != null) notes.push(`RSI(${p.n}) ${v.toFixed(1)}: ${v >= 70 ? 'overbought zone' : v <= 30 ? 'oversold zone' : v > 50 ? 'above the 50 midline' : 'below the 50 midline'}.`); break; }
          case 'macd': { const d = T.macd(bars, p.f, p.s, p.g); panes.push({ id: k, title: name, height: 0.18, guides: [0], series: [{ type: 'hist', data: d.hist, colorFn: (v, pv) => v >= 0 ? (pv != null && v < pv ? '#2fbf8870' : '#2fbf88d0') : (pv != null && v > pv ? '#f0625d70' : '#f0625dd0') }, { data: d.line, color: '#5aa9ff' }, { data: d.signal, color: '#ff8f5a' }] }); info.push({ label: 'MACD', color: '#5aa9ff', at: i => d.line[i] == null ? null : `${d.line[i].toFixed(3)} / ${d.signal[i] == null ? '–' : d.signal[i].toFixed(3)}` }); break; }
          case 'stoch': { const d = T.stochastic(bars, p.n, p.k, p.d); panes.push({ id: k, title: name, height: 0.16, range: [0, 100], guides: [20, 80], series: [{ data: d.k, color: '#5aa9ff' }, { data: d.d, color: '#ff8f5a' }] }); info.push({ label: name, color: '#5aa9ff', at: i => d.k[i] == null ? null : `${d.k[i].toFixed(1)} / ${d.d[i] == null ? '–' : d.d[i].toFixed(1)}` }); break; }
          case 'cci': { const d = T.cci(bars, p.n); panes.push({ id: k, title: name, height: 0.15, guides: [-100, 0, 100], series: [{ data: d, color: '#3fd0c9' }] }); info.push({ label: name, color: '#3fd0c9', at: i => d[i] == null ? null : d[i].toFixed(0) }); break; }
          case 'willr': { const d = T.williamsR(bars, p.n); panes.push({ id: k, title: name, height: 0.15, range: [-100, 0], guides: [-80, -20], series: [{ data: d, color: '#ff6fa8' }] }); info.push({ label: name, color: '#ff6fa8', at: i => d[i] == null ? null : d[i].toFixed(1) }); break; }
          case 'roc': { const d = T.roc(bars, p.n); panes.push({ id: k, title: name, height: 0.15, guides: [0], series: [{ data: d, color: '#9ad04f' }] }); info.push({ label: name, color: '#9ad04f', at: i => d[i] == null ? null : d[i].toFixed(2) + '%' }); break; }
          case 'trix': { const d = T.trix(bars, p.n, p.g); panes.push({ id: k, title: name, height: 0.15, guides: [0], series: [{ data: d.line, color: '#5aa9ff' }, { data: d.signal, color: '#ff8f5a', width: 1 }] }); info.push({ label: name, color: '#5aa9ff', at: i => d.line[i] == null ? null : d.line[i].toFixed(3) + '%' }); break; }
          case 'dpo': { const d = T.dpo(bars, p.n); panes.push({ id: k, title: name, height: 0.15, guides: [0], series: [{ data: d, color: '#3fd0c9' }] }); info.push({ label: name, color: '#3fd0c9', at: i => d[i] == null ? null : f2(Math.abs(d[i])).replace(/^/, d[i] < 0 ? '−' : '') }); break; }
          case 'ult': { const d = T.ultimate(bars, p.a, p.b, p.c); panes.push({ id: k, title: name, height: 0.15, range: [0, 100], guides: [30, 50, 70], series: [{ data: d, color: '#ff6fa8' }] }); info.push({ label: name, color: '#ff6fa8', at: i => d[i] == null ? null : d[i].toFixed(1) }); break; }
          case 'pctb': { const d = T.bollinger(bars, p.n, p.k).pctB; panes.push({ id: k, title: name, height: 0.15, guides: [0, 0.5, 1], series: [{ data: d, color: '#f2c14e' }] }); info.push({ label: name, color: '#f2c14e', at: i => d[i] == null ? null : d[i].toFixed(2) }); break; }
          case 'bw': { const d = T.bollinger(bars, p.n, p.k).bw; panes.push({ id: k, title: name, height: 0.15, series: [{ data: d, color: '#3fd0c9' }] }); info.push({ label: name, color: '#3fd0c9', at: i => d[i] == null ? null : (d[i] * 100).toFixed(2) + '%' }); break; }
          case 'atr': { const d = T.atr(bars, p.n); panes.push({ id: k, title: name, height: 0.14, series: [{ data: d, color: '#ff8f5a' }] }); info.push({ label: name, color: '#ff8f5a', at: i => f2(d[i]) }); break; }
          case 'adx': { const d = T.adx(bars, p.n); panes.push({ id: k, title: name + '  (ADX, +DI, −DI)', height: 0.16, guides: [20, 40], series: [{ data: d.adx, color: '#e0e0e0', width: 1.6 }, { data: d.pdi, color: '#2fbf88', width: 1 }, { data: d.mdi, color: '#f0625d', width: 1 }] }); info.push({ label: 'ADX', color: '#e0e0e0', at: i => d.adx[i] == null ? null : d.adx[i].toFixed(1) }); const v = last(d.adx); if (v != null) notes.push(`ADX ${v.toFixed(0)}: ${v > 25 ? 'trending market' : v < 20 ? 'weak or no trend (range conditions)' : 'trend strength is moderate'}.`); break; }
          case 'obv': { const d = T.obv(bars); panes.push({ id: k, title: 'OBV', height: 0.15, series: [{ data: d, color: '#5aa9ff' }] }); info.push({ label: 'OBV', color: '#5aa9ff', at: i => G.PriceChart.fmtV(d[i]) }); break; }
          case 'mfi': { const d = T.mfi(bars, p.n); panes.push({ id: k, title: name, height: 0.15, range: [0, 100], guides: [20, 80], series: [{ data: d, color: '#9ad04f' }] }); info.push({ label: name, color: '#9ad04f', at: i => d[i] == null ? null : d[i].toFixed(1) }); break; }
          case 'ad': { const d = T.adLine(bars); panes.push({ id: k, title: 'Accumulation/distribution', height: 0.15, series: [{ data: d, color: '#9ad04f' }] }); info.push({ label: 'A/D', color: '#9ad04f', at: i => G.PriceChart.fmtV(d[i]) }); break; }
          case 'cmf': { const d = T.cmf(bars, p.n); panes.push({ id: k, title: name, height: 0.15, guides: [0], series: [{ type: 'hist', data: d }] }); info.push({ label: name, color: '#2fbf88', at: i => d[i] == null ? null : d[i].toFixed(2) }); break; }
          case 'ii': { const d = T.intradayIntensity(bars, p.n); panes.push({ id: k, title: name, height: 0.15, guides: [0], series: [{ type: 'hist', data: d }] }); info.push({ label: name, color: '#9ad04f', at: i => d[i] == null ? null : d[i].toFixed(1) }); break; }
          case 'value': { const d = T.valueChart(bars, p.n); panes.push({ id: k, title: name + '  (±8 overbought/oversold)', height: 0.2, range: [-12, 12], guides: [-8, -4, 0, 4, 8], zones: [{ from: 8, to: 12, color: 'rgba(240,98,93,.08)' }, { from: -8, to: -12, color: 'rgba(47,191,136,.08)' }], series: [{ type: 'candles', data: d }] }); info.push({ label: name, color: '#e0e0e0', at: i => d[i] ? d[i].c.toFixed(1) : null }); break; }
        }
      } catch (err) { console.warn('study failed', st.id, err); }
    });
    return { overlays, panes, info, notes };
  }
  function hexA(hex, a) { if (!/^#[0-9a-f]{6}$/i.test(hex)) return `rgba(90,169,255,${a})`; const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

  /* Plain-language reading of the chart, used in the Markets "Analysis" panel */
  function analyze(bars) {
    if (!bars || bars.length < 30) return null;
    const c = T.closes(bars), n = bars.length - 1, px = c[n];
    const s20 = T.sma(c, 20)[n], s50 = T.sma(c, 50)[n], s200 = T.sma(c, 200)[n];
    const rs = T.rsi(bars)[n], m = T.macd(bars), bb = T.bollinger(bars), ad = T.adx(bars).adx[n], at = T.atr(bars)[n];
    const out = [];
    let score = 0;
    const add = (group, name, val, tone, desc) => { out.push({ group, name, val, tone, desc }); score += tone === 'up' ? 1 : tone === 'down' ? -1 : 0; };
    if (s20) add('Trend', 'Price vs 20 SMA', `${pct(px / s20 - 1)}`, px > s20 ? 'up' : 'down', 'Short-term trend');
    if (s50) add('Trend', 'Price vs 50 SMA', `${pct(px / s50 - 1)}`, px > s50 ? 'up' : 'down', 'Intermediate trend');
    if (s200) add('Trend', 'Price vs 200 SMA', `${pct(px / s200 - 1)}`, px > s200 ? 'up' : 'down', 'Long-term trend (primary)');
    if (s50 && s200) add('Trend', '50 vs 200 SMA', s50 > s200 ? 'Golden alignment' : 'Death alignment', s50 > s200 ? 'up' : 'down', 'Moving-average crossover state');
    if (ad != null) add('Trend', 'ADX(14)', ad.toFixed(0), 'flat', ad > 25 ? 'Trending: favour trend-following tools' : 'Not trending: oscillators work better');
    if (rs != null) add('Momentum', 'RSI(14)', rs.toFixed(1), rs > 70 ? 'down' : rs < 30 ? 'up' : rs > 50 ? 'up' : 'down', rs > 70 ? 'Overbought (can stay so in strong trends)' : rs < 30 ? 'Oversold' : 'Neutral zone');
    if (m.hist[n] != null) add('Momentum', 'MACD histogram', m.hist[n].toFixed(3), m.hist[n] > 0 ? 'up' : 'down', m.hist[n] > (m.hist[n - 1] || 0) ? 'Momentum improving' : 'Momentum fading');
    if (bb.pctB[n] != null) add('Volatility', 'Bollinger %b', bb.pctB[n].toFixed(2), 'flat', bb.pctB[n] > 1 ? 'Closed above the upper band' : bb.pctB[n] < 0 ? 'Closed below the lower band' : 'Inside the bands');
    if (bb.bw[n] != null) { const bw = bb.bw.filter(v => v != null).slice(-125), mn = Math.min(...bw); add('Volatility', 'BandWidth', (bb.bw[n] * 100).toFixed(1) + '%', 'flat', bb.bw[n] <= mn * 1.05 ? 'Squeeze: lowest in 125 bars' : 'Normal'); }
    if (at) add('Volatility', 'ATR(14)', G.PriceChart.fmtP(at) + ` (${(at / px * 100).toFixed(1)}%)`, 'flat', 'Typical range per bar; a 2×ATR stop sits at ' + G.PriceChart.fmtP(px - 2 * at));
    const hi52 = T.highest(bars, 252), lo52 = T.lowest(bars, 252);
    add('Range', 'Position in range', `${(((px - lo52) / (hi52 - lo52 || 1)) * 100).toFixed(0)}%`, 'flat', `Low ${G.PriceChart.fmtP(lo52)} — High ${G.PriceChart.fmtP(hi52)} (last ${Math.min(252, bars.length)} bars)`);
    return { items: out, score, max: out.filter(x => x.tone !== 'flat').length };
  }
  const pct = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
  G.Studies = { CATALOG, byId, defaults, label, build, analyze, PAL };
})(window);
