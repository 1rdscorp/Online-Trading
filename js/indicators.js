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
      let s = 0, ok = true; for (let j = 0; j < n; j++) { if (vals[i - j] == null) { ok = false; break; } s += vals[i - j] * (n - j); }
      if (ok) out[i] = s / d;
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
  function donchian(bars, n = 20, prior = 0) { // prior = 1 leaves the current bar out, so a breakout shows as price beyond the line
    const up = nul(bars.length), lo = nul(bars.length);
    for (let i = n - 1 + prior; i < bars.length; i++) { let h = -Infinity, l = Infinity; for (let j = prior; j < n + prior; j++) { h = Math.max(h, bars[i - j].h); l = Math.min(l, bars[i - j].l); } up[i] = h; lo[i] = l; }
    return { upper: up, lower: lo, mid: up.map((u, i) => u == null ? null : (u + lo[i]) / 2) };
  }
  function rsi(bars, n = 14) {
    const c = Array.isArray(bars) && typeof bars[0] === 'number' ? bars : closes(bars);
    const g = c.map((x, i) => i === 0 ? null : Math.max(x - c[i - 1], 0));
    const l = c.map((x, i) => i === 0 ? null : Math.max(c[i - 1] - x, 0));
    const ag = rma(g, n), al = rma(l, n);
    return ag.map((a, i) => a == null ? null : al[i] === 0 ? (a === 0 ? 50 : 100) : 100 - 100 / (1 + a / al[i]));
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
      out[i] = neg === 0 ? (pos === 0 ? 50 : 100) : 100 - 100 / (1 + pos / neg);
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
  function anchoredVwap(bars, from, sdMult = 0, src) {
    const px = src || (b => (b.h + b.l + b.c) / 3);
    const out = nul(bars.length), up = nul(bars.length), lo = nul(bars.length);
    let pv = 0, vv = 0, pv2 = 0; const flat = !bars.some(b => b.v > 0); // no volume data at all: every bar counts the same
    for (let i = Math.max(0, from); i < bars.length; i++) {
      const b = bars[i], tp = px(b), v = flat ? 1 : b.v || 0;
      pv += tp * v; vv += v; pv2 += tp * tp * v; if (!vv) continue;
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
        if (b.l < sar) { up = false; sar = Math.max(ep, b.h); ep = b.l; af = step; }
        else if (b.h > ep) { ep = b.h; af = Math.min(af + step, max); }
      } else {
        sar = Math.max(sar, bars[i - 1].h, i > 1 ? bars[i - 2].h : bars[i - 1].h);
        if (b.h > sar) { up = true; sar = Math.min(ep, b.l); ep = b.h; af = step; }
        else if (b.l < ep) { ep = b.l; af = Math.min(af + step, max); }
      }
      out[i] = { v: sar, up };
    }
    return out;
  }
  function ichimoku(bars, t = 9, k = 26, s = 52) {
    const mid = n => { const o = nul(bars.length); for (let i = n - 1; i < bars.length; i++) { let h = -Infinity, l = Infinity; for (let j = 0; j < n; j++) { h = Math.max(h, bars[i - j].h); l = Math.min(l, bars[i - j].l); } o[i] = (h + l) / 2; } return o; };
    const tenkan = mid(t), kijun = mid(k), sb = mid(s), len = bars.length;
    // spans are plotted k bars ahead, so these arrays are k longer than the bars
    const spanA = nul(len), spanB = nul(len), chikou = nul(len);
    for (let i = 0; i < len + k; i++) { // spans run k bars past the last bar: the cloud ahead of price
      spanA[i] = spanB[i] = null;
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
  /* Helweg & Stendahl: bars measured from the n-bar average of (H+L)/2 in units of 0.2 x the average range.
     Up to 7 bars the unit uses single-bar ranges, as in the book's 5-bar version. Longer lengths use five
     successive blocks of round(n/5) bars, so the +/-4 and +/-8 zones keep their meaning. */
  function valueChart(bars, n = 5) {
    const out = [], k = n > 7 ? Math.round(n / 5) : 1, blocks = n > 7 ? 5 : n;
    for (let i = 0; i < bars.length; i++) {
      if (i < Math.max(n, k * blocks) - 1) { out.push(null); continue; }
      let mid = 0, r = 0;
      for (let j = 0; j < n; j++) mid += (bars[i - j].h + bars[i - j].l) / 2;
      for (let q = 0; q < blocks; q++) { let hi = -Infinity, lo = Infinity; for (let j = 0; j < k; j++) { const b = bars[i - q * k - j]; hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); } r += hi - lo; }
      const axis = mid / n, unit = r / blocks * 0.2, b = bars[i];
      out.push(unit > 0 ? { o: (b.o - axis) / unit, h: (b.h - axis) / unit, l: (b.l - axis) / unit, c: (b.c - axis) / unit } : null);
    }
    return out;
  }
  /* Price Action Profile: share of time each Value Chart level (step 1) was covered by a bar */
  function priceActionProfile(vc, from = -14, to = 14) {
    const levels = []; let total = 0;
    for (let v = from; v <= to; v++) { let c = 0; vc.forEach(b => { if (b && b.l < v + 0.5 && b.h >= v - 0.5) c++; }); levels.push({ v, c }); total += c; }
    levels.forEach(x => { x.p = total ? x.c / total : 0; });
    return { levels, within: k => levels.reduce((a, x) => a + (Math.abs(x.v) <= k ? x.p : 0), 0), above: k => levels.reduce((a, x) => a + (x.v > k ? x.p : 0), 0) };
  }
  /* ---------- more studies from the books ---------- */
  function cmf(bars, n = 20) { // Chaikin money flow: n-bar sum of money-flow volume ÷ n-bar sum of volume
    const mv = bars.map(b => b.h === b.l ? 0 : ((b.c - b.l) - (b.h - b.c)) / (b.h - b.l) * b.v), out = nul(bars.length);
    for (let i = n - 1; i < bars.length; i++) { let s = 0, v = 0; for (let j = 0; j < n; j++) { s += mv[i - j]; v += bars[i - j].v; } out[i] = v ? s / v : 0; }
    return out;
  }
  function trix(bars, n = 15, sig = 9) { // one-bar % change of a triple-smoothed EMA
    const e3 = ema(ema(ema(closes(bars), n), n), n);
    const line = e3.map((v, i) => i && v != null && e3[i - 1] ? 100 * (v / e3[i - 1] - 1) : null);
    return { line, signal: ema(line, sig) };
  }
  function dpo(bars, n = 20) { // centred: close minus the SMA whose window is centred on that bar, so the last n/2 + 1 bars stay blank
    const c = closes(bars), m = sma(c, n), back = Math.floor(n / 2) + 1;
    return c.map((x, i) => i + back < c.length && m[i + back] != null ? x - m[i + back] : null);
  }
  function linreg(bars, n = 100, k = 2) { // least-squares line through the last n closes with ±k standard-deviation parallels
    const c = closes(bars), N = Math.min(n, c.length), s = c.length - N; let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let i = 0; i < N; i++) { const y = c[s + i]; sx += i; sy += y; sxy += i * y; sxx += i * i; }
    const b = (N * sxy - sx * sy) / (N * sxx - sx * sx || 1), a = (sy - b * sx) / N; let e = 0, t = 0;
    for (let i = 0; i < N; i++) { e += (c[s + i] - a - b * i) ** 2; t += (c[s + i] - sy / N) ** 2; }
    const sd = Math.sqrt(e / N);
    return { i1: s, i2: c.length - 1, p1: a, p2: a + b * (N - 1), slope: b, off: k * sd, r2: t ? 1 - e / t : 0 };
  }
  function vwma(bars, n = 20) {
    const out = nul(bars.length); let pv = 0, v = 0;
    for (let i = 0; i < bars.length; i++) { pv += bars[i].c * bars[i].v; v += bars[i].v; if (i >= n) { pv -= bars[i - n].c * bars[i - n].v; v -= bars[i - n].v; } if (i >= n - 1) out[i] = v ? pv / v : bars[i].c; }
    return out;
  }
  function kama(bars, n = 10, fast = 2, slow = 30) { // Kaufman's adaptive average
    const c = closes(bars), out = nul(c.length), f = 2 / (fast + 1), s = 2 / (slow + 1); let prev = null;
    for (let i = n; i < c.length; i++) {
      let path = 0; for (let j = 0; j < n; j++) path += Math.abs(c[i - j] - c[i - j - 1]);
      const er = path ? Math.abs(c[i] - c[i - n]) / path : 0, sc = (er * (f - s) + s) ** 2;
      prev = prev == null ? c[i - 1] + sc * (c[i] - c[i - 1]) : prev + sc * (c[i] - prev); out[i] = prev;
    }
    return out;
  }
  function ultimate(bars, a = 7, b = 14, c = 28) { // Larry Williams's ultimate oscillator
    const bp = nul(bars.length), tr = nul(bars.length), out = nul(bars.length);
    for (let i = 1; i < bars.length; i++) { const lo = Math.min(bars[i].l, bars[i - 1].c), hi = Math.max(bars[i].h, bars[i - 1].c); bp[i] = bars[i].c - lo; tr[i] = hi - lo; }
    const r = (i, n) => { let x = 0, y = 0; for (let j = 0; j < n; j++) { x += bp[i - j]; y += tr[i - j]; } return y ? x / y : 0.5; };
    for (let i = c; i < bars.length; i++) out[i] = 100 * (4 * r(i, a) + 2 * r(i, b) + r(i, c)) / 7;
    return out;
  }
  function heikinAshi(bars) {
    let po = null, pc = null;
    return bars.map(b => { const c = (b.o + b.h + b.l + b.c) / 4, o = po == null ? (b.o + b.c) / 2 : (po + pc) / 2; po = o; pc = c; return Object.assign({}, b, { o, c, h: Math.max(b.h, o, c), l: Math.min(b.l, o, c) }); });
  }
  /* MIDAS topfinder/bottomfinder (Levine). Distances are cumulative volume since the launch bar, launch included:
     e = d(1 − d/D) and the curve is the volume-weighted average price of only the last e units of volume. */
  function topfinder(bars, launch, D, top = true) {
    if (!bars.some(b => b.v > 0)) bars = bars.map(b => ({ ...b, v: 1 }));
    const out = nul(bars.length), p = b => top ? b.l : b.h; let d = 0;
    for (let i = launch; i < bars.length; i++) {
      d += bars[i].v; const e = d * (1 - d / D); if (e <= 0) break;
      let left = e, pv = 0; for (let j = i; j >= launch && left > 0; j--) { const w = Math.min(left, bars[j].v); pv += p(bars[j]) * w; left -= w; }
      out[i] = pv / e;
    }
    return out;
  }
  function topfinderFit(bars, launch, fit, top = true) { // the D that makes the curve touch bar `fit`; null when the pullback reached the plain curve
    if (!bars.some(b => b.v > 0)) bars = bars.map(b => ({ ...b, v: 1 }));
    const p = b => top ? b.l : b.h, s = top ? 1 : -1, t = p(bars[fit]); let d = 0, S = 0;
    for (let i = launch; i <= fit; i++) { d += bars[i].v; S += p(bars[i]) * bars[i].v; }
    let e = d; if (s * (t - S / e) <= 0) return null;
    for (let j = launch; j < fit; j++) {
      const S2 = S - p(bars[j]) * bars[j].v, e2 = e - bars[j].v;
      if (s * (S2 / e2 - t) >= 0) { const x = (S - t * e) / (p(bars[j]) - t); return d * d / (d - e + x); }
      S = S2; e = e2;
    }
    return null;
  }
  /* Point-and-figure columns. Uses highs and lows; box = box size, rev = boxes needed to reverse. */
  function pointFigure(bars, box, rev = 3) {
    const cols = [], dn = v => Math.floor(v / box + 1e-9), up = v => Math.ceil(v / box - 1e-9); let c = null;
    for (let i = 0; i < bars.length; i++) {
      const H = dn(bars[i].h), L = up(bars[i].l);
      if (!c) { const m = Math.round(bars[0].c / box); if (H >= m + 1) c = { x: true, lo: m, hi: H, i }; else if (L <= m - 1) c = { x: false, lo: L, hi: m, i }; if (c) cols.push(c); continue; }
      if (c.x) { if (H > c.hi) c.hi = H; else if (L <= c.hi - rev) { c = { x: false, hi: c.hi - 1, lo: L, i }; cols.push(c); } }
      else if (L < c.lo) c.lo = L; else if (H >= c.lo + rev) { c = { x: true, lo: c.lo + 1, hi: H, i }; cols.push(c); }
    }
    return cols;
  }
  /* Black-Scholes value and greeks of a European option. T in years, r and v as decimals. */
  function ncdf(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI), p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - p : p; }
  function blackScholes(S, K, T, r, v, call = true) {
    if (!(T > 0) || !(v > 0) || !(S > 0) || !(K > 0)) { const px = Math.max(0, call ? S - K : K - S); return { price: px, delta: px > 0 ? (call ? 1 : -1) : 0, gamma: 0, theta: 0, vega: 0, rho: 0 }; }
    const q = Math.sqrt(T), d1 = (Math.log(S / K) + (r + v * v / 2) * T) / (v * q), d2 = d1 - v * q, pdf = Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI), disc = K * Math.exp(-r * T), s = call ? 1 : -1;
    return { price: s * (S * ncdf(s * d1) - disc * ncdf(s * d2)), delta: call ? ncdf(d1) : ncdf(d1) - 1, gamma: pdf / (S * v * q), theta: (-S * pdf * v / (2 * q) - s * r * disc * ncdf(s * d2)) / 365, vega: S * pdf * q / 100, rho: s * T * disc * ncdf(s * d2) / 100, d1, d2 };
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

  G.TA = { sma, ema, rma, wma, stdev, bollinger, atr, trueRange, keltner, donchian, rsi, macd, stochastic, williamsR, roc, momentum, cci, obv, mfi, intradayIntensity, adLine, vwap, anchoredVwap, adx, psar, ichimoku, pivots, valueChart, priceActionProfile, zigzag, impulseRules, elliottCount, fibLevels, fibExtensions, highest, lowest, levels, closes, cmf, trix, dpo, linreg, vwma, kama, ultimate, heikinAshi, topfinder, topfinderFit, pointFigure, blackScholes, ncdf };
})(typeof window !== 'undefined' ? window : globalThis);
