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
    'uptrend': s => [[0, 60], [12, 72], [18, 67], [32, 84], [40, 77], [55, 96], [63, 90], [78, 110]],
    'downtrend': s => [[0, 110], [12, 98], [18, 103], [32, 86], [40, 93], [55, 74], [63, 80], [78, 62]],
    'range': s => [[0, 90], [10, 100], [20, 90], [30, 100], [40, 90], [50, 100], [60, 90], [70, 100], [80, 94]],
    'elliott': s => [[0, 60], [10, 72], [16, 66], [34, 96], [42, 87], [54, 104], [62, 92], [68, 98], [78, 84]],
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
  const PATTERN_NAMES = { 'double-top': 'Double top', 'double-bottom': 'Double bottom', 'head-shoulders': 'Head and shoulders top', 'inverse-head-shoulders': 'Inverse head and shoulders', 'triangle': 'Symmetrical triangle', 'flag': 'Bull flag', 'wedge': 'Rising wedge', 'rectangle': 'Rectangle', 'cup-handle': 'Cup with handle', 'triple-top': 'Triple top' };

  /* Patterns that need special bar surgery (gaps, candlesticks) */
  function withGap(bars, at, pct) { for (let i = at; i < bars.length; i++) { const f = 1 + pct; const b = bars[i]; b.o *= f; b.h *= f; b.l *= f; b.c *= f; } const g = bars[at]; const p = bars[at - 1]; if (pct > 0) { g.l = Math.max(g.l, p.h * 1.004); g.o = Math.max(g.o, g.l); } else { g.h = Math.min(g.h, p.l * 0.996); g.o = Math.min(g.o, g.h); } g.v *= 2.6; return bars; }
  function candleTail(kind, seed) {
    // trend into the signal, then the signal candle(s)
    const down = ['hammer', 'engulfing', 'star', 'morning-star', 'bullish-engulfing', 'piercing', 'doji'].includes(kind);
    const base = barsFromPath(shape(down ? [[0, 120], [40, 96]] : [[0, 80], [40, 104]], { seed, noise: 0.006 }), { seed, vol: 0.01 });
    const last = base[base.length - 1], c = last.c, t = last.t + DAY, push = b => base.push(Object.assign({ t: base[base.length - 1].t + DAY, v: last.v * 1.4 }, b));
    if (kind === 'doji') push({ o: c * 0.995, c: c * 0.9952, h: c * 1.012, l: c * 0.978 });
    if (kind === 'hammer') push({ o: c * 0.992, c: c * 1.0, h: c * 1.003, l: c * 0.965 });
    if (kind === 'shooting-star') push({ o: c * 1.006, c: c * 1.0, h: c * 1.04, l: c * 0.997 });
    if (kind === 'engulfing' || kind === 'bullish-engulfing') { push({ o: c * 1.0, c: c * 0.985, h: c * 1.004, l: c * 0.982 }); push({ o: c * 0.981, c: c * 1.012, h: c * 1.016, l: c * 0.978 }); }
    if (kind === 'bearish-engulfing') { push({ o: c, c: c * 1.015, h: c * 1.018, l: c * 0.997 }); push({ o: c * 1.019, c: c * 0.988, h: c * 1.022, l: c * 0.985 }); }
    if (kind === 'star' || kind === 'morning-star') { push({ o: c, c: c * 0.97, h: c * 1.003, l: c * 0.967 }); push({ o: c * 0.962, c: c * 0.964, h: c * 0.97, l: c * 0.955 }); push({ o: c * 0.97, c: c * 0.995, h: c * 0.998, l: c * 0.968 }); }
    if (kind === 'piercing') { push({ o: c, c: c * 0.975, h: c * 1.002, l: c * 0.973 }); push({ o: c * 0.968, c: c * 0.991, h: c * 0.993, l: c * 0.965 }); }
    if (kind === 'marubozu') push({ o: c, c: c * 1.035, h: c * 1.035, l: c });
    return base;
  }
  const CANDLE_NAMES = { doji: 'Doji', hammer: 'Hammer', engulfing: 'Bullish engulfing', 'bearish-engulfing': 'Bearish engulfing', star: 'Morning star', 'shooting-star': 'Shooting star', piercing: 'Piercing line', marubozu: 'Marubozu' };

  function scenario(id, seed = 1) {
    id = String(id || '').toLowerCase();
    if (CANDLE_NAMES[id] || id.startsWith('candle-')) { const k = id.replace('candle-', ''); return candleTail(CANDLE_NAMES[k] ? k : (Object.keys(CANDLE_NAMES).find(c => k.includes(c)) || 'hammer'), seed); }
    if (id === 'gaps' || id.startsWith('gap')) {
      const key = id === 'gaps' ? 'gap-breakaway' : /exhaust|reversal|island/.test(id) ? 'gap-exhaustion' : /runaway|measur|common/.test(id) ? 'gap-runaway' : 'gap-breakaway';
      const pts = (P[key] || P['gap-breakaway'])();
      const bars = barsFromPath(shape(pts, { seed, n: 80 }), { seed, vol: 0.01 });
      // continue path with trend after the gap
      if (key === 'gap-exhaustion') { withGap(bars, 56, 0.035); for (let i = 60; i < 80; i++) { const f = 1 - (i - 59) * 0.006; ['o', 'h', 'l', 'c'].forEach(k => bars[i][k] *= f); } }
      else if (key === 'gap-runaway') { withGap(bars, 30, 0.03); }
      else { withGap(bars, 52, 0.04); for (let i = 53; i < 80; i++) { const f = 1 + (i - 52) * 0.004; ['o', 'h', 'l', 'c'].forEach(k => bars[i][k] *= f); } }
      return bars;
    }
    const key = Object.keys(P).find(k => id === k || id === 'pattern-' + k) || Object.keys(P).find(k => id.includes(k));
    if (key) {
      const pts = P[key](), pre = 60, n = pts[pts.length - 1][0] + 1;
      // add a lead-in so moving averages and bands have history
      const lead = shape([[0, pts[0][1] * (key.includes('bottom') || key.includes('inverse') || key === 'downtrend' || key === 'death-cross' ? 1.15 : 0.85)], [pre, pts[0][1]]], { seed: seed + 11, noise: 0.006, n: pre });
      const body = shape(pts, { seed, noise: key === 'bollinger-squeeze' ? 0.003 : 0.006, n });
      const vol = key === 'bollinger-squeeze' ? 0.006 : 0.011;
      return barsFromPath(lead.concat(body), { seed, vol });
    }
    return walk(260, { seed });
  }
  G.Synth = { rng, gauss, walk, shape, barsFromPath, scenario, candleTail, PATTERN_NAMES, CANDLE_NAMES, patternIds: Object.keys(PATTERN_NAMES), DAY };
})(typeof window !== 'undefined' ? window : globalThis);
