/* Technical indicators. Every function takes an array of bars
   { t, o, h, l, c, v } (or plain numbers where noted) and returns
   arrays aligned with the input, using null during the warm-up period. */
(function (G) {
  'use strict';
  const closes = b => b.map(x => x.c);
  const nul = n => new Array(n).fill(null);

  function sma(vals, n) {
    const out = nul(vals.length); let s = 0, cnt = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (v == null) { s = 0; cnt = 0; continue; }
      s += v; cnt++;
      if (cnt > n) { s -= vals[i - n]; cnt = n; }
      if (cnt === n) out[i] = s / n;
    }
    return out;
  }
  function ema(vals, n, seedSma = true) {
    const out = nul(vals.length), k = 2 / (n + 1);
    let prev = null, start = vals.findIndex(v => v != null);
    if (start < 0) return out;
    if (seedSma) {
      if (vals.length - start < n) return out;
      let s = 0; for (let i = start; i < start + n; i++) s += vals[i];
      prev = s / n; out[start + n - 1] = prev;
      for (let i = start + n; i < vals.length; i++) { prev = vals[i] * k + prev * (1 - k); out[i] = prev; }
    } else {
      prev = vals[start]; out[start] = prev;
      for (let i = start + 1; i < vals.length; i++) { prev = vals[i] * k + prev * (1 - k); out[i] = prev; }
    }
    return out;
  }
  /* Wilder smoothing (RMA): alpha = 1/n */
  function rma(vals, n) {
    const out = nul(vals.length); let prev = null, s = 0, c = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i]; if (v == null) continue;
      if (prev == null) { s += v; c++; if (c === n) { prev = s / n; out[i] = prev; } }
      else { prev = (prev * (n - 1) + v) / n; out[i] = prev; }
    }
    return out;
  }
  function wma(vals, n) {
    const out = nul(vals.length), d = n * (n + 1) / 2;
    for (let i = n - 1; i < vals.length; i++) {
      let s = 0; for (let j = 0; j < n; j++) s += vals[i - j] * (n - j);
      out[i] = s / d;
    }
    return out;
  }
  function stdev(vals, n, mean) {
    const m = mean || sma(vals, n), out = nul(vals.length);
    for (let i = n - 1; i < vals.length; i++) {
      if (m[i] == null) continue;
      let s = 0; for (let j = 0; j < n; j++) { const d = vals[i - j] - m[i]; s += d * d; }
      out[i] = Math.sqrt(s / n); // population sigma, as Bollinger specifies
    }
    return out;
  }
  function bollinger(bars, n = 20, k = 2) {
    const c = closes(bars), mid = sma(c, n), sd = stdev(c, n, mid);
    const upper = mid.map((m, i) => m == null ? null : m + k * sd[i]);
    const lower = mid.map((m, i) => m == null ? null : m - k * sd[i]);
    const pctB = c.map((x, i) => upper[i] == null || upper[i] === lower[i] ? null : (x - lower[i]) / (upper[i] - lower[i]));
    const bw = mid.map((m, i) => m ? (upper[i] - lower[i]) / m : null);
    return { mid, upper, lower, pctB, bw };
  }
  function trueRange(bars) {
    return bars.map((b, i) => i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)));
  }
  function atr(bars, n = 14) { return rma(trueRange(bars), n); }
  function keltner(bars, n = 20, mult = 1.5, atrN = 10) {
    const mid = ema(closes(bars), n), a = atr(bars, atrN);
    return { mid, upper: mid.map((m, i) => m == null || a[i] == null ? null : m + mult * a[i]), lower: mid.map((m, i) => m == null || a[i] == null ? null : m - mult * a[i]) };
  }
  function donchian(bars, n = 20) {
    const up = nul(bars.length), lo = nul(bars.length);
    for (let i = n - 1; i < bars.length; i++) { let h = -Infinity, l = Infinity; for (let j = 0; j < n; j++) { h = Math.max(h, bars[i - j].h); l = Math.min(l, bars[i - j].l); } up[i] = h; lo[i] = l; }
    return { upper: up, lower: lo, mid: up.map((u, i) => u == null ? null : (u + lo[i]) / 2) };
  }
  function rsi(bars, n = 14) {
    const c = Array.isArray(bars) && typeof bars[0] === 'number' ? bars : closes(bars);
    const g = c.map((x, i) => i === 0 ? null : Math.max(x - c[i - 1], 0));
    const l = c.map((x, i) => i === 0 ? null : Math.max(c[i - 1] - x, 0));
    const ag = rma(g, n), al = rma(l, n);
    return ag.map((a, i) => a == null ? null : al[i] === 0 ? 100 : 100 - 100 / (1 + a / al[i]));
  }
  function macd(bars, f = 12, s = 26, sig = 9) {
    const c = closes(bars), ef = ema(c, f), es = ema(c, s);
    const line = ef.map((v, i) => v == null || es[i] == null ? null : v - es[i]);
    const signal = ema(line, sig);
    return { line, signal, hist: line.map((v, i) => v == null || signal[i] == null ? null : v - signal[i]) };
  }
  function stochastic(bars, n = 14, kS = 3, dS = 3) {
    const raw = nul(bars.length);
    for (let i = n - 1; i < bars.length; i++) {
      let h = -Infinity, l = Infinity; for (let j = 0; j < n; j++) { h = Math.max(h, bars[i - j].h); l = Math.min(l, bars[i - j].l); }
      raw[i] = h === l ? 50 : 100 * (bars[i].c - l) / (h - l);
    }
    const k = kS > 1 ? sma(raw, kS) : raw;
    return { k, d: sma(k, dS) };
  }
  function williamsR(bars, n = 14) { return stochastic(bars, n, 1, 1).k.map(v => v == null ? null : v - 100); }
  function roc(bars, n = 12) { const c = closes(bars); return c.map((x, i) => i < n ? null : 100 * (x / c[i - n] - 1)); }
  function momentum(bars, n = 10) { const c = closes(bars); return c.map((x, i) => i < n ? null : x - c[i - n]); }
  function cci(bars, n = 20) {
    const tp = bars.map(b => (b.h + b.l + b.c) / 3), m = sma(tp, n), out = nul(bars.length);
    for (let i = n - 1; i < bars.length; i++) { let md = 0; for (let j = 0; j < n; j++) md += Math.abs(tp[i - j] - m[i]); md /= n; out[i] = md ? (tp[i] - m[i]) / (0.015 * md) : 0; }
    return out;
  }
  function obv(bars) { let s = 0; return bars.map((b, i) => { if (i > 0) s += b.c > bars[i - 1].c ? b.v : b.c < bars[i - 1].c ? -b.v : 0; return s; }); }
  function mfi(bars, n = 14) {
    const tp = bars.map(b => (b.h + b.l + b.c) / 3), out = nul(bars.length);
    for (let i = n; i < bars.length; i++) {
      let pos = 0, neg = 0;
      for (let j = i - n + 1; j <= i; j++) { const f = tp[j] * bars[j].v; if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f; }
      out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
    }
    return out;
  }
  /* Intraday intensity (Bollinger Method III), normalised over n bars */
  function intradayIntensity(bars, n = 21) {
    const ii = bars.map(b => b.h === b.l ? 0 : (2 * b.c - b.h - b.l) / (b.h - b.l) * b.v), out = nul(bars.length);
    for (let i = n - 1; i < bars.length; i++) { let s = 0, v = 0; for (let j = 0; j < n; j++) { s += ii[i - j]; v += bars[i - j].v; } out[i] = v ? 100 * s / v : 0; }
    return out;
  }
  function adLine(bars) { let s = 0; return bars.map(b => { s += b.h === b.l ? 0 : ((b.c - b.l) - (b.h - b.c)) / (b.h - b.l) * b.v; return s; }); }
  /* Session VWAP that resets when the calendar day changes (UTC); for daily bars it becomes a cumulative VWAP from the first bar. */
  function vwap(bars, { daily = true } = {}) {
    let pv = 0, vv = 0, day = null;
    return bars.map(b => {
      const d = Math.floor(b.t / 864e5);
      if (daily && d !== day) { pv = 0; vv = 0; day = d; }
      const tp = (b.h + b.l + b.c) / 3; pv += tp * b.v; vv += b.v; return vv ? pv / vv : tp;
    });
  }
  /* Levine's MIDAS curve = VWAP anchored at a launch bar */
  function anchoredVwap(bars, from, sdMult = 0) {
    const out = nul(bars.length), up = nul(bars.length), lo = nul(bars.length);
    let pv = 0, vv = 0, pv2 = 0;
    for (let i = Math.max(0, from); i < bars.length; i++) {
      const b = bars[i], tp = (b.h + b.l + b.c) / 3, v = b.v || 1;
      pv += tp * v; vv += v; pv2 += tp * tp * v;
      const m = pv / vv; out[i] = m;
      if (sdMult) { const sd = Math.sqrt(Math.max(pv2 / vv - m * m, 0)); up[i] = m + sdMult * sd; lo[i] = m - sdMult * sd; }
    }
    return { mid: out, upper: up, lower: lo };
  }
  function adx(bars, n = 14) {
    const pdm = nul(bars.length), mdm = nul(bars.length), tr = trueRange(bars);
    for (let i = 1; i < bars.length; i++) {
      const up = bars[i].h - bars[i - 1].h, dn = bars[i - 1].l - bars[i].l;
      pdm[i] = up > dn && up > 0 ? up : 0; mdm[i] = dn > up && dn > 0 ? dn : 0;
    }
    tr[0] = null;
    const atrS = rma(tr, n), p = rma(pdm, n), m = rma(mdm, n);
    const pdi = p.map((v, i) => v == null || !atrS[i] ? null : 100 * v / atrS[i]);
    const mdi = m.map((v, i) => v == null || !atrS[i] ? null : 100 * v / atrS[i]);
    const dx = pdi.map((v, i) => v == null ? null : (v + mdi[i]) === 0 ? 0 : 100 * Math.abs(v - mdi[i]) / (v + mdi[i]));
    return { adx: rma(dx, n), pdi, mdi };
  }
  function psar(bars, step = 0.02, max = 0.2) {
    const out = nul(bars.length); if (bars.length < 2) return out;
    let up = bars[1].c >= bars[0].c, af = step, ep = up ? bars[0].h : bars[0].l, sar = up ? bars[0].l : bars[0].h;
    for (let i = 1; i < bars.length; i++) {
      const b = bars[i];
      sar = sar + af * (ep - sar);
      if (up) {
        sar = Math.min(sar, bars[i - 1].l, i > 1 ? bars[i - 2].l : bars[i - 1].l);
        if (b.l < sar) { up = false; sar = ep; ep = b.l; af = step; }
        else if (b.h > ep) { ep = b.h; af = Math.min(af + step, max); }
      } else {
        sar = Math.max(sar, bars[i - 1].h, i > 1 ? bars[i - 2].h : bars[i - 1].h);
        if (b.h > sar) { up = true; sar = ep; ep = b.h; af = step; }
        else if (b.l < ep) { ep = b.l; af = Math.min(af + step, max); }
      }
      out[i] = { v: sar, up };
    }
    return out;
  }
  function ichimoku(bars, t = 9, k = 26, s = 52) {
    const mid = n => { const o = nul(bars.length); for (let i = n - 1; i < bars.length; i++) { let h = -Infinity, l = Infinity; for (let j = 0; j < n; j++) { h = Math.max(h, bars[i - j].h); l = Math.min(l, bars[i - j].l); } o[i] = (h + l) / 2; } return o; };
    const tenkan = mid(t), kijun = mid(k), sb = mid(s), len = bars.length;
    // spans are plotted k bars ahead: we return them shifted onto the existing index (future part dropped)
    const spanA = nul(len), spanB = nul(len), chikou = nul(len);
    for (let i = 0; i < len; i++) {
      if (i - k >= 0 && tenkan[i - k] != null && kijun[i - k] != null) spanA[i] = (tenkan[i - k] + kijun[i - k]) / 2;
      if (i - k >= 0) spanB[i] = sb[i - k];
      if (i + k < len) chikou[i] = bars[i + k].c;
    }
    return { tenkan, kijun, spanA, spanB, chikou };
  }
  function pivots(bars) { // classic floor pivots from the previous bar
    return bars.map((b, i) => { if (!i) return null; const p = bars[i - 1], P = (p.h + p.l + p.c) / 3; return { P, R1: 2 * P - p.l, S1: 2 * P - p.h, R2: P + (p.h - p.l), S2: P - (p.h - p.l) }; });
  }
  /* Value Charts (Helweg & Stendahl): price relative to a floating axis, in units of 1/5 of the average range */
  function valueChart(bars, n = 5) {
    const out = [];
    for (let i = 0; i < bars.length; i++) {
      if (i < n - 1) { out.push(null); continue; }
      let mh = 0, ml = 0, r = 0;
      for (let j = 0; j < n; j++) { const b = bars[i - j]; mh += b.h; ml += b.l; r += b.h - b.l; }
      const axis = (mh + ml) / (2 * n), unit = (r / n) * 0.2 || 1, b = bars[i];
      out.push({ o: (b.o - axis) / unit, h: (b.h - axis) / unit, l: (b.l - axis) / unit, c: (b.c - axis) / unit });
    }
    return out;
  }
  /* Swing points with a minimum percentage reversal (ZigZag). Returns [{i, price, type:'H'|'L'}] */
  function zigzag(bars, pct = 5) {
    const th = pct / 100, piv = [];
    if (bars.length < 3) return piv;
    let dir = 0, extI = 0, ext = bars[0].c, hiI = 0, loI = 0;
    for (let i = 1; i < bars.length; i++) {
      const b = bars[i];
      if (dir === 0) {
        if (b.h > bars[hiI].h) hiI = i; if (b.l < bars[loI].l) loI = i;
        if (bars[hiI].h / bars[loI].l - 1 >= th) {
          if (hiI > loI) { piv.push({ i: loI, price: bars[loI].l, type: 'L' }); dir = 1; extI = hiI; ext = bars[hiI].h; }
          else { piv.push({ i: hiI, price: bars[hiI].h, type: 'H' }); dir = -1; extI = loI; ext = bars[loI].l; }
        }
      } else if (dir === 1) {
        if (b.h >= ext) { ext = b.h; extI = i; }
        else if (b.l <= ext * (1 - th)) { piv.push({ i: extI, price: ext, type: 'H' }); dir = -1; ext = b.l; extI = i; }
      } else {
        if (b.l <= ext) { ext = b.l; extI = i; }
        else if (b.h >= ext * (1 + th)) { piv.push({ i: extI, price: ext, type: 'L' }); dir = 1; ext = b.h; extI = i; }
      }
    }
    if (dir !== 0) piv.push({ i: extI, price: ext, type: dir === 1 ? 'H' : 'L', open: true });
    return piv;
  }
  /* Check a 6-point sequence p0..p5 against the three hard Elliott impulse rules. */
  function impulseRules(p, up) {
    const s = up ? 1 : -1, w = k => s * (p[k + 1].price - p[k].price);
    const w1 = w(0), w3 = w(2), w5 = w(4);
    const r = [];
    r.push({ rule: 'Wave 2 does not retrace more than 100% of wave 1', ok: s * (p[2].price - p[0].price) > 0 });
    r.push({ rule: 'Wave 3 is not the shortest of waves 1, 3 and 5', ok: !(w3 < w1 && w3 < w5) });
    r.push({ rule: 'Wave 4 does not enter the price territory of wave 1', ok: s * (p[4].price - p[1].price) > 0 });
    r.push({ rule: 'Wave 3 goes beyond the end of wave 1', ok: s * (p[3].price - p[1].price) > 0 });
    r.push({ rule: 'Wave 5 goes beyond the end of wave 3 (no truncation)', ok: s * (p[5].price - p[3].price) > 0, soft: true });
    return r;
  }
  /* Auto Elliott: scan the latest swing points for the best-scoring 5-wave impulse (optionally followed by A-B-C). */
  function elliottCount(bars, pct) {
    if (!bars.length) return null;
    const tries = pct ? [pct] : [3, 5, 8, 12, 18, 25];
    let best = null;
    for (const p of tries) {
      const piv = zigzag(bars, p);
      if (piv.length < 6) continue;
      for (let start = piv.length - 6; start >= Math.max(0, piv.length - 14); start--) {
        const seq = piv.slice(start, start + 6), up = seq[0].type === 'L';
        const rules = impulseRules(seq, up), hard = rules.filter(r => !r.soft);
        const okHard = hard.every(r => r.ok);
        if (!okHard) continue;
        const s = up ? 1 : -1;
        const w1 = s * (seq[1].price - seq[0].price), w3 = s * (seq[3].price - seq[2].price);
        const r2 = s * (seq[1].price - seq[2].price) / w1, r4 = s * (seq[3].price - seq[4].price) / w3;
        // score: recency, ratio fit to common Fibonacci relationships, span
        let score = 0;
        score += 3 - Math.min(3, Math.abs(r2 - 0.618) * 4);
        score += 3 - Math.min(3, Math.abs(r4 - 0.382) * 5);
        score += 2 - Math.min(2, Math.abs(w3 / w1 - 1.618));
        score += (seq[5].i / bars.length) * 4;
        score += Math.min(2, (seq[5].i - seq[0].i) / bars.length * 4);
        const corr = piv.slice(start + 6, start + 9);
        if (!best || score > best.score) best = { pct: p, up, points: seq, abc: corr, rules, score, r2, r4, w3w1: w3 / w1 };
      }
    }
    return best;
  }
  function fibLevels(a, b) { // a = swing start, b = swing end
    const d = b - a;
    return [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618].map(r => ({ r, price: b - d * r }));
  }
  function fibExtensions(a, b, c) { const d = b - a; return [0.618, 1, 1.272, 1.618, 2.618].map(r => ({ r, price: c + d * r })); }
  function highest(bars, n) { let h = -Infinity; for (let i = Math.max(0, bars.length - n); i < bars.length; i++) h = Math.max(h, bars[i].h); return h; }
  function lowest(bars, n) { let l = Infinity; for (let i = Math.max(0, bars.length - n); i < bars.length; i++) l = Math.min(l, bars[i].l); return l; }
  /* Very small horizontal support/resistance finder: clusters of swing points */
  function levels(bars, pct = 4, tol = 0.012) {
    const piv = zigzag(bars, pct), cl = [];
    for (const p of piv) {
      const c = cl.find(c => Math.abs(c.price / p.price - 1) < tol);
      if (c) { c.price = (c.price * c.n + p.price) / (c.n + 1); c.n++; c.last = Math.max(c.last, p.i); } else cl.push({ price: p.price, n: 1, last: p.i });
    }
    return cl.filter(c => c.n >= 2).sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 6);
  }

  G.TA = { sma, ema, rma, wma, stdev, bollinger, atr, trueRange, keltner, donchian, rsi, macd, stochastic, williamsR, roc, momentum, cci, obv, mfi, intradayIntensity, adLine, vwap, anchoredVwap, adx, psar, ichimoku, pivots, valueChart, zigzag, impulseRules, elliottCount, fibLevels, fibExtensions, highest, lowest, levels, closes };
})(typeof window !== 'undefined' ? window : globalThis);
