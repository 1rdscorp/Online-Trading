/* Synthetic price series for lessons, demos and practice drills.
   Everything here is generated, never real market data. */
(function (G) {
  'use strict';
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296); }; }
  function gauss(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const DAY = 864e5;
  function startTime(n) { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.getTime() - n * DAY; }

  /* Turn a close path into OHLCV bars with realistic wicks. */
  function barsFromPath(path, { seed = 1, vol = 0.012, volume = 1e6, t0 } = {}) {
    const r = rng(seed * 7 + 3), out = [], start = t0 || startTime(path.length);
    let prev = path[0];
    for (let i = 0; i < path.length; i++) {
      const c = path[i], o = i ? prev * (1 + gauss(r) * vol * 0.25) : c * (1 - vol * 0.3);
      const span = Math.abs(c - o) + c * vol * (0.4 + r() * 0.9);
      const h = Math.max(o, c) + span * r() * 0.6, l = Math.min(o, c) - span * r() * 0.6;
      const mv = Math.abs(c / prev - 1) / vol;
      out.push({ t: start + i * DAY, o, h, l: Math.max(l, c * 0.2), c, v: Math.round(volume * (0.6 + r() * 0.8) * (1 + mv * 0.6)) });
      prev = c;
    }
    return out;
  }
  /* Piecewise-linear path through key points [[x, y], ...] (x in bar index) plus noise */
  function shape(points, { seed = 1, noise = 0.008, n } = {}) {
    const r = rng(seed), len = n || points[points.length - 1][0] + 1, path = [];
    let k = 0, drift = 0;
    for (let i = 0; i < len; i++) {
      while (k < points.length - 2 && i > points[k + 1][0]) k++;
      const [x0, y0] = points[k], [x1, y1] = points[k + 1];
      const f = x1 === x0 ? 1 : Math.min(1, Math.max(0, (i - x0) / (x1 - x0)));
      const base = y0 + (y1 - y0) * f;
      drift = drift * 0.7 + gauss(r) * noise;
      path.push(base * (1 + drift));
    }
    return path;
  }
  function walk(n = 300, { seed = 1, start = 100, mu = 0.0004, sigma = 0.018, regimes = true } = {}) {
    const r = rng(seed), p = [start]; let m = mu, s = sigma;
    for (let i = 1; i < n; i++) {
      if (regimes && r() < 0.02) { m = (r() - 0.45) * 0.004; s = sigma * (0.5 + r() * 1.2); }
      p.push(p[i - 1] * Math.exp(m + gauss(r) * s));
    }
    return barsFromPath(p, { seed, vol: sigma * 0.7 });
  }

  const P = {
    'double-top': s => [[0, 70], [30, 100], [42, 88], [55, 99.5], [70, 82], [80, 78]],
    'double-bottom': s => [[0, 130], [30, 100], [42, 113], [55, 100.5], [70, 118], [80, 122]],
    'head-shoulders': s => [[0, 70], [20, 92], [30, 84], [45, 104], [58, 85], [70, 93], [82, 83], [92, 76]],
    'inverse-head-shoulders': s => [[0, 130], [20, 108], [30, 116], [45, 96], [58, 115], [70, 107], [82, 117], [92, 124]],
    'triangle': s => [[0, 75], [15, 100], [27, 82], [39, 97], [50, 86], [59, 94], [66, 89], [72, 91], [80, 104]],
    'flag': s => [[0, 70], [12, 72], [24, 98], [30, 94], [33, 97], [38, 92], [41, 95], [46, 90], [56, 110]],
    'wedge': s => [[0, 80], [14, 92], [22, 88], [34, 98], [41, 95], [50, 102], [55, 100.5], [60, 104], [72, 90]],
    'rectangle': s => [[0, 70], [12, 90], [20, 100], [30, 90], [40, 100], [50, 90.5], [60, 99.5], [66, 92], [78, 108]],
    'cup-handle': s => [[0, 80], [10, 100], [22, 84], [34, 80], [46, 85], [58, 99], [64, 93], [70, 97], [80, 112]],
    'triple-top': s => [[0, 70], [20, 100], [30, 90], [40, 99.5], [50, 90], [60, 100.2], [72, 84]],
    'triple-bottom': s => [[0, 130], [20, 100], [30, 111], [40, 100.5], [50, 110.5], [60, 99.8], [72, 116], [80, 121]],
    'ascending-triangle': s => [[0, 75], [15, 100], [25, 85], [36, 100], [46, 91], [56, 100], [63, 95.5], [69, 99], [79, 113]],
    'descending-triangle': s => [[0, 125], [15, 100], [25, 115], [36, 100], [46, 109], [56, 100], [63, 104.5], [69, 101], [79, 87]],
    'falling-wedge': s => [[0, 125], [12, 104], [20, 112], [32, 97], [40, 103], [50, 93], [56, 96.5], [61, 91.5], [74, 109]],
    'bear-flag': s => [[0, 115], [12, 113], [24, 87], [30, 91], [33, 88.5], [38, 93], [41, 90.5], [46, 95], [57, 74]],
    'pennant': s => [[0, 70], [12, 72], [24, 98], [29, 89.5], [33, 96], [37, 91.3], [40, 95], [43, 92.4], [46, 94], [57, 115]],
    'rounding-bottom': s => [[0, 122], [8, 111], [16, 102], [26, 94.5], [38, 90.5], [50, 90.5], [62, 94.5], [72, 102], [80, 111], [88, 122]],
    'broadening-top': s => [[0, 75], [12, 95], [20, 90], [30, 99.5], [40, 86], [52, 104], [64, 82], [70, 88], [81, 71]],
    'diamond-top': s => [[0, 70], [12, 92], [18, 88], [26, 97], [34, 83], [42, 103], [50, 85], [57, 97], [63, 90], [68, 94], [80, 76]],
    'dead-cat-bounce': s => [[0, 97], [20, 103], [21, 74], [25, 68], [38, 81], [60, 62], [76, 57]],
    'pipe-bottom': s => [[0, 126], [39, 99], [43, 102], [58, 113], [72, 124]],
    'bump-and-run': s => [[0, 80], [9, 86], [15, 84], [22, 90], [30, 88], [42, 119], [48, 113], [54, 116], [64, 97], [69, 100], [82, 80]],
    'high-tight-flag': s => [[0, 50], [5, 52], [34, 101], [39, 92], [43, 97], [48, 91], [52, 95], [66, 124]],
    'measured-move': s => [[0, 70], [30, 98], [38, 87], [44, 93], [52, 84.5], [80, 110], [88, 105]],
    'horn-bottom': s => [[0, 126], [39, 99], [44, 102.5], [58, 113], [72, 124]],
    'choppy': s => [[0, 95], [9, 101], [17, 94], [24, 99], [33, 93], [41, 102], [50, 95.5], [58, 100.5], [66, 93.5], [74, 100], [80, 96]],
    'uptrend': s => [[0, 60], [12, 72], [18, 67], [32, 84], [40, 77], [55, 96], [63, 90], [78, 110]],
    'downtrend': s => [[0, 110], [12, 98], [18, 103], [32, 86], [40, 93], [55, 74], [63, 80], [78, 62]],
    'range': s => [[0, 90], [10, 100], [20, 90], [30, 100], [40, 90], [50, 100], [60, 90], [70, 100], [80, 94]],
    'elliott': s => [[0, 60], [10, 72], [16, 66], [34, 96], [42, 87], [54, 104], [62, 92], [68, 98], [78, 84]],
    'elliott-down': s => [[0, 110], [10, 99], [16, 104.5], [34, 76], [42, 84], [54, 68], [62, 79], [68, 73], [78, 87]],
    'elliott-ext5': s => [[0, 60], [10, 73], [18, 65.5], [32, 89], [40, 81], [59, 111], [67, 97], [73, 103], [82, 90]],
    'elliott-deep2': s => [[0, 60], [11, 74], [20, 63], [40, 97], [49, 85], [59, 101], [67, 89], [73, 95], [82, 82]],
    'elliott-wave3': s => [[0, 60], [12, 74], [20, 66], [30, 84]],
    'golden-cross': s => [[0, 110], [40, 80], [60, 84], [80, 100], [120, 122]],
    'death-cross': s => [[0, 80], [40, 110], [60, 106], [80, 92], [120, 72]],
    'bollinger-squeeze': s => [[0, 80], [30, 95], [50, 92], [70, 93], [100, 93.5], [112, 108]],
    'rsi-divergence': s => [[0, 70], [20, 90], [28, 84], [45, 96], [52, 92], [60, 97], [75, 84]],
    'bullish-divergence': s => [[0, 120], [20, 98], [28, 104], [45, 94], [52, 98], [60, 93], [75, 106]],
    'gap-breakaway': s => [[0, 90], [10, 96], [20, 90], [30, 96], [40, 91], [50, 95]],
    'gap-exhaustion': s => [[0, 70], [20, 80], [40, 92], [55, 104]],
    'gap-runaway': s => [[0, 70], [20, 84]],
    'pullback-ma': s => [[0, 70], [30, 95], [42, 88], [55, 105]],
    'breakout': s => [[0, 80], [10, 90], [20, 84], [30, 90], [40, 85], [50, 90], [56, 99]]
  };
  const PATTERN_NAMES = { 'double-top': 'Double top', 'double-bottom': 'Double bottom', 'head-shoulders': 'Head and shoulders top', 'inverse-head-shoulders': 'Inverse head and shoulders', 'triangle': 'Symmetrical triangle', 'flag': 'Bull flag', 'wedge': 'Rising wedge', 'rectangle': 'Rectangle', 'cup-handle': 'Cup with handle', 'triple-top': 'Triple top', 'triple-bottom': 'Triple bottom', 'ascending-triangle': 'Ascending triangle', 'descending-triangle': 'Descending triangle', 'falling-wedge': 'Falling wedge', 'bear-flag': 'Bear flag', 'pennant': 'Bull pennant', 'rounding-bottom': 'Rounding bottom', 'broadening-top': 'Broadening top', 'diamond-top': 'Diamond top', 'dead-cat-bounce': 'Dead-cat bounce', 'pipe-bottom': 'Pipe bottom', 'bump-and-run': 'Bump-and-run top', 'high-tight-flag': 'High and tight flag', 'measured-move': 'Measured move up', 'horn-bottom': 'Horn bottom' };
  /* Patterns that follow a decline: the lead-in comes down into them instead of up. */
  const AFTER_DECLINE = new Set(['double-bottom', 'triple-bottom', 'inverse-head-shoulders', 'downtrend', 'death-cross', 'golden-cross', 'bullish-divergence', 'descending-triangle', 'falling-wedge', 'rounding-bottom', 'pipe-bottom', 'horn-bottom', 'elliott', 'elliott-wave3', 'elliott-ext5', 'elliott-deep2']);
  const FLAT_LEAD = new Set(['flag', 'high-tight-flag', 'bear-flag', 'pennant', 'range', 'choppy', 'dead-cat-bounce']);

  /* Patterns that need special bar surgery (gaps, candlesticks) */
  function openGap(bars, at, dir) { // force a true gap between bar at-1 and bar at
    const g = bars[at], p = bars[at - 1];
    if (dir > 0) { const f = p.h * 1.005; g.c = Math.max(g.c, f * 1.006); g.l = f; g.o = f + (g.c - f) * 0.35; g.h = g.c + (g.c - f) * 0.35; }
    else { const f = p.l * 0.995; g.c = Math.min(g.c, f * 0.994); g.h = f; g.o = f - (f - g.c) * 0.35; g.l = g.c - (f - g.c) * 0.35; }
    g.v = Math.round(g.v * 2.4); return bars;
  }
  /* id → { path, gaps: [[bar, direction]], cut: last bar shown before the outcome is revealed } */
  const GAPS = {
    'gap-common': { pts: [[0, 96], [8, 101], [18, 95], [28, 101], [38, 95], [43, 96], [44, 98.8], [46, 98.6], [50, 95.2], [58, 101], [68, 95], [79, 99]], gaps: [[44, 1]], cut: 45 },
    'gap-breakaway': { pts: [[0, 90], [10, 96], [20, 90], [30, 96], [40, 91], [51, 95], [52, 100], [62, 106], [66, 104], [79, 116]], gaps: [[52, 1]], cut: 53 },
    'gap-runaway': { pts: [[0, 72], [14, 71], [28, 82], [31, 81], [39, 89], [40, 93.5], [54, 105], [57, 104], [66, 112], [79, 109]], gaps: [[40, 1]], cut: 41 },
    'gap-exhaustion': { pts: [[0, 66], [18, 72], [30, 80], [44, 92], [55, 105], [56, 111], [58, 112], [64, 104], [79, 92]], gaps: [[56, 1]], cut: 57 },
    'gap-island': { pts: [[0, 75], [30, 88], [49, 100], [50, 105.5], [53, 107], [55, 105.8], [56, 100], [66, 94], [79, 83]], gaps: [[50, 1], [56, -1]], cut: 57 },
    'gap-down-reversal': { pts: [[0, 74], [30, 80], [60, 88], [75, 102], [76, 100.5], [77, 97.5], [79, 101], [86, 106]], gaps: [[77, -1]], cut: 78 }
  };
  /* Candles as [open, close, high, low] multiples of the last close. down = appears after a decline. */
  const CANDLES = {
    doji: { name: 'Doji', b: [[1.004, 1.0042, 1.017, 0.991]] },
    hammer: { name: 'Hammer', down: 1, b: [[0.992, 1.0, 1.003, 0.965]] },
    'hanging-man': { name: 'Hanging man', b: [[1.010, 1.003, 1.013, 0.968]] },
    'shooting-star': { name: 'Shooting star', b: [[1.006, 1.0, 1.04, 0.997]] },
    engulfing: { name: 'Bullish engulfing', down: 1, b: [[1.0, 0.985, 1.004, 0.982], [0.981, 1.012, 1.016, 0.978]] },
    'bearish-engulfing': { name: 'Bearish engulfing', b: [[1, 1.015, 1.018, 0.997], [1.019, 0.988, 1.022, 0.985]] },
    star: { name: 'Morning star', down: 1, b: [[1, 0.97, 1.003, 0.967], [0.962, 0.964, 0.968, 0.955], [0.97, 0.995, 0.998, 0.968]] },
    'evening-star': { name: 'Evening star', b: [[1, 1.03, 1.033, 0.997], [1.038, 1.036, 1.045, 1.033], [1.029, 1.005, 1.032, 1.002]] },
    piercing: { name: 'Piercing line', down: 1, b: [[1, 0.975, 1.002, 0.973], [0.968, 0.991, 0.993, 0.965]] },
    'dark-cloud': { name: 'Dark cloud cover', b: [[1, 1.028, 1.031, 0.998], [1.036, 1.009, 1.039, 1.006]] },
    harami: { name: 'Bullish harami', down: 1, b: [[1, 0.965, 1.003, 0.961], [0.976, 0.984, 0.987, 0.973]] },
    'tweezer-bottom': { name: 'Tweezer bottom', down: 1, b: [[1, 0.977, 1.003, 0.967], [0.978, 0.993, 0.996, 0.967]] },
    'three-soldiers': { name: 'Three white soldiers', down: 1, b: [[0.992, 1.012, 1.014, 0.989], [1.005, 1.03, 1.032, 1.003], [1.021, 1.047, 1.049, 1.018]] },
    'three-crows': { name: 'Three black crows', b: [[1.004, 0.985, 1.007, 0.983], [0.993, 0.968, 0.995, 0.966], [0.976, 0.95, 0.979, 0.948]] },
    marubozu: { name: 'White marubozu', b: [[1, 1.035, 1.035, 1]] }
  };
  const CANDLE_NAMES = Object.fromEntries(Object.entries(CANDLES).map(([k, v]) => [k, v.name]));
  function candleTail(kind, seed) { // trend into the signal, then the signal candle(s)
    const K = CANDLES[kind] || CANDLES.hammer;
    const base = barsFromPath(shape(K.down ? [[0, 120], [40, 96]] : [[0, 80], [40, 104]], { seed, noise: 0.006 }), { seed, vol: 0.01 });
    const last = base[base.length - 1], c = last.c;
    K.b.forEach((q, j) => base.push({ t: last.t + (j + 1) * DAY, o: c * q[0], c: c * q[1], h: c * q[2], l: c * q[3], v: Math.round(last.v * 1.4) }));
    return base;
  }

  function scenario(id, seed = 1) {
    id = String(id || '').toLowerCase();
    const ck = id.replace(/^candle-/, '');
    if (CANDLES[ck]) return candleTail(ck, seed);
    if (id.startsWith('candle-')) return candleTail(Object.keys(CANDLES).sort((a, b) => b.length - a.length).find(c => ck.includes(c)) || 'hammer', seed);
    if (id === 'gaps' || id.startsWith('gap')) {
      const g = GAPS[id] || GAPS[/exhaust/.test(id) ? 'gap-exhaustion' : /island/.test(id) ? 'gap-island' : /reversal/.test(id) ? 'gap-down-reversal' : /runaway|measur/.test(id) ? 'gap-runaway' : /common/.test(id) ? 'gap-common' : 'gap-breakaway'];
      const bars = barsFromPath(shape(g.pts, { seed, noise: 0.0035 }), { seed, vol: 0.009 });
      g.gaps.forEach(([at, dir]) => openGap(bars, at, dir));
      return bars;
    }
    const key = Object.keys(P).find(k => id === k || id === 'pattern-' + k) || Object.keys(P).find(k => id.includes(k));
    if (key) {
      const pts = P[key](), pre = 60, n = pts[pts.length - 1][0] + 1;
      // add a lead-in so moving averages and bands have history
      const from = FLAT_LEAD.has(key) ? 0.985 : AFTER_DECLINE.has(key) ? 1.15 : 0.85;
      const lead = shape([[0, pts[0][1] * from], [pre, pts[0][1]]], { seed: seed + 11, noise: 0.006, n: pre });
      const body = shape(pts, { seed, noise: key === 'bollinger-squeeze' ? 0.003 : 0.006, n });
      const vol = key === 'bollinger-squeeze' ? 0.006 : 0.011;
      const bars = barsFromPath(lead.concat(body), { seed, vol });
      if (key === 'breakout') for (let i = pre; i < bars.length; i++) bars[i].v = Math.round(bars[i].v * (i >= pre + 51 ? 2.1 : bars[i].c >= bars[i].o ? 1.1 : 0.85)); // heavier on rallies, heaviest on the breakout
      if (key === 'dead-cat-bounce') { const b = bars[pre + 21]; b.o = b.c * 1.03; b.h = b.c * 1.045; b.l = Math.min(b.l, b.c * 0.985); b.v *= 5; bars[pre + 22].v *= 2.5; }
      if (key === 'pipe-bottom') { const lo = Math.min(...bars.slice(pre + 30, pre + 44).map(b => b.l)) * 0.93; [40, 41].forEach((j, k) => { const b = bars[pre + j]; b.l = lo * (1 + k * 0.006); b.v = Math.round(b.v * 1.9); }); }
      if (key === 'horn-bottom') { const lo = Math.min(...bars.slice(pre + 30, pre + 46).map(b => b.l)) * 0.93; [40, 42].forEach((j, k) => { const b = bars[pre + j]; b.l = lo * (1 + k * 0.004); b.v = Math.round(b.v * 1.8); }); const m = bars[pre + 41]; m.l = Math.min(m.o, m.c) * 0.997; }
      return bars;
    }
    return walk(260, { seed });
  }
  /* For "what happens next?" questions: how many bars to show before the answer is revealed (0 = all) */
  const CUT = { 'bollinger-squeeze': 60 + 101, 'rsi-divergence': 60 + 65, 'bullish-divergence': 60 + 65, 'elliott-wave3': 60 + 27, 'breakout': 60 + 53, 'pullback-ma': 60 + 45, 'dead-cat-bounce': 60 + 38 };
  function cutAt(id) { id = String(id || '').toLowerCase(); if (GAPS[id]) return GAPS[id].cut; const k = Object.keys(CUT).find(k => id === k || id.includes(k)); return k ? CUT[k] : 0; }
  const points = k => (P[k] ? P[k]() : null);
  G.Synth = { rng, gauss, walk, shape, barsFromPath, scenario, candleTail, CANDLES, cutAt, points, GAPS, PATTERN_NAMES, CANDLE_NAMES, patternIds: Object.keys(PATTERN_NAMES), DAY };
})(typeof window !== 'undefined' ? window : globalThis);
