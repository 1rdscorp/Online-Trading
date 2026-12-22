/* Canvas price chart: candles/line/bars, overlays, indicator panes,
   pan & zoom (mouse, wheel, touch), crosshair, and drawing tools
   (registry, rendering and editing live in drawings.js). */
(function (G) {
  'use strict';
  const DPR = () => Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const css = (el, name, fb) => (getComputedStyle(el).getPropertyValue(name) || '').trim() || fb;
  const fmtP = v => { if (v == null || !isFinite(v)) return ''; const a = Math.abs(v); return a >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : a >= 1 ? v.toFixed(2) : a >= 0.01 ? v.toFixed(4) : v.toPrecision(3); };
  const fmtV = v => { const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(a < 10 ? 2 : 0); };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* Daily and longer bars are stamped at 00:00 UTC, so their dates must be read in UTC; intraday bars show local time. */
  const pad2 = v => String(v).padStart(2, '0');
  function dparts(t, intra) { const d = new Date(t); return intra ? { d: d.getDate(), m: d.getMonth(), y: d.getFullYear(), hm: pad2(d.getHours()) + ':' + pad2(d.getMinutes()) } : { d: d.getUTCDate(), m: d.getUTCMonth(), y: d.getUTCFullYear(), hm: '' }; }

  class PriceChart {
    constructor(el, opts = {}) {
      this.el = el; this.opts = Object.assign({ type: 'candle', volume: true, axisW: 64, timeH: 22, rightPad: 4, interactive: true, minBars: 12, log: false, intraday: false, magnet: true }, opts);
      this.bars = []; this.overlays = []; this.panes = []; this.drawings = []; this.tool = null; this.pending = null;
      this.selId = null; this.hist = []; this.redo = []; this.keepTool = false; this.hideDrawings = false; this.dstyle = { color: '#f2c14e', width: 1.5, dash: 'solid' };
      this.view = { start: 0, end: 0 }; this.hover = null; this.listeners = {};
      this.canvas = document.createElement('canvas'); this.canvas.className = 'pc-canvas'; this.canvas.tabIndex = 0;
      this.canvas.setAttribute('role', 'img'); this.canvas.setAttribute('aria-label', opts.label || 'Price chart');
      el.appendChild(this.canvas);
      this.ctx = this.canvas.getContext('2d');
      this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
      if (this.opts.interactive) this.bind();
      this.resize();
    }
    on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); return this; }
    off(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter(f => f !== fn); return this; }
    get intra() { const b = this.bars; return b.length > 1 && b[1].t - b[0].t < 864e5 * 0.9; }
    dateStr(t) { const p = dparts(t, this.intra); return p.d + ' ' + MON[p.m] + ' ' + p.y + (p.hm ? ' ' + p.hm : ''); }
    emit(ev, d) { (this.listeners[ev] || []).forEach(f => f(d)); }
    destroy() { this.ro.disconnect(); this.canvas.remove(); if (this.bar) this.bar.remove(); this.dead = true; }
    resize() {
      const r = this.el.getBoundingClientRect(), d = DPR();
      this.w = Math.max(50, r.width); this.h = Math.max(80, r.height);
      this.canvas.width = Math.round(this.w * d); this.canvas.height = Math.round(this.h * d);
      this.canvas.style.width = this.w + 'px'; this.canvas.style.height = this.h + 'px';
      this.ctx.setTransform(d, 0, 0, d, 0, 0); this.draw();
    }
    setData(bars, { keepView = false } = {}) {
      const wasEnd = this.view.end >= this.bars.length - 1;
      this.bars = bars || [];
      if (!keepView || !this.view.end) this.fit(); else if (wasEnd) { const span = this.view.end - this.view.start; this.view.end = this.bars.length - 1 + this.opts.rightPad; this.view.start = this.view.end - span; }
      this.draw();
    }
    setOverlays(o) {
      this.overlays = o || [];
      // a cloud runs ahead of the last bar: make room for it on the right
      const cl = this.overlays.find(x => x.type === 'cloud'), ahead = cl ? cl.a.length - this.bars.length + 1 : 0, base = this._pad == null ? this.opts.rightPad : this._pad, want = Math.max(base, ahead);
      if (want !== this.opts.rightPad) { const atEnd = this.view.end >= this.bars.length - 1; this._pad = base; const dv = want - this.opts.rightPad; this.opts.rightPad = want; if (atEnd && this.view.end) this.view.end += dv; }
      this.draw();
    }
    setPanes(p) { this.panes = p || []; this.draw(); }
    setType(t) { this.opts.type = t; this.draw(); }
    setOption(k, v) { this.opts[k] = v; this.draw(); }
    setTool(t) {
      this.tool = t || null; this.pending = null; this.canvas.style.cursor = t ? 'crosshair' : '';
      if (t) this.selId = null; if (G.Drawings) G.Drawings.showBar(this);
      this.emit('tool', this.tool); this.emit('toolprogress', 0); this.draw();
    }
    setDrawings(d) {
      const N = G.Drawings ? G.Drawings.normalize : x => x;
      this.drawings = (d || []).map(x => N(Object.assign({}, x))).filter(x => x && x.pts && x.pts.length).map(x => Object.assign(x, { id: x.id || Date.now() + Math.random() }));
      this.selId = null; this.pending = null; this.hist = []; this.redo = []; if (G.Drawings) G.Drawings.showBar(this); this.draw();
    }
    fit(n) {
      const len = this.bars.length, show = Math.min(len, n || this.opts.fitBars || 160);
      this.view.end = len - 1 + this.opts.rightPad; this.view.start = Math.max(-2, len - show - 0.5);
      this.draw();
    }
    showRange(a, b) { this.view.start = a - 1; this.view.end = b + this.opts.rightPad; this.draw(); }
    /* ---------- layout ---------- */
    layout() {
      const W = this.w - this.opts.axisW, H = this.h - this.opts.timeH;
      const paneH = this.panes.map(p => p.height || 0.22);
      const tot = paneH.reduce((a, b) => a + b, 0), mainFrac = Math.max(0.35, 1 - tot);
      const scale = (1 - mainFrac) / (tot || 1);
      let y = 0; const main = { x: 0, y: 0, w: W, h: H * mainFrac }; y = main.h;
      const panes = this.panes.map((p, k) => { const h = H * paneH[k] * scale; const r = { x: 0, y, w: W, h, p }; y += h; return r; });
      return { W, H, main, panes };
    }
    xOf(i) { const { W } = this.L; return (i - this.view.start) / (this.view.end - this.view.start) * W; }
    iOf(x) { const { W } = this.L; return this.view.start + x / W * (this.view.end - this.view.start); }
    yOf(p, r = this.L.main, rng = this.rng) {
      const pad = 10;
      if (this.opts.log && r === this.L.main && p > 0 && rng[0] > 0) { const a = Math.log(rng[0]), b = Math.log(rng[1]); return r.y + pad + (1 - (Math.log(p) - a) / (b - a)) * (r.h - 2 * pad); }
      return r.y + pad + (1 - (p - rng[0]) / (rng[1] - rng[0] || 1)) * (r.h - 2 * pad);
    }
    pOf(y, r = this.L.main, rng = this.rng) {
      const pad = 10, f = 1 - (y - r.y - pad) / (r.h - 2 * pad);
      if (this.opts.log && r === this.L.main && rng[0] > 0) { const a = Math.log(rng[0]), b = Math.log(rng[1]); return Math.exp(a + f * (b - a)); }
      return rng[0] + f * (rng[1] - rng[0]);
    }
    tOf(i) { const b = this.bars; if (!b.length) return 0; if (i >= 0 && i < b.length) return b[Math.round(i)].t; const step = b.length > 1 ? b[b.length - 1].t - b[b.length - 2].t : 864e5; return i < 0 ? b[0].t + i * step : b[b.length - 1].t + (i - b.length + 1) * step; }
    idxOfT(t) { // fractional bar index of a timestamp; extrapolates beyond both ends so drawings keep their shape
      const b = this.bars, n = b.length; if (!n) return 0;
      const step = n > 1 ? b[n - 1].t - b[n - 2].t : 864e5;
      if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / step;
      if (t <= b[0].t) return (t - b[0].t) / (n > 1 ? b[1].t - b[0].t : step);
      let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m].t < t) lo = m + 1; else hi = m; }
      return b[lo].t === t ? lo : lo - 1 + (t - b[lo - 1].t) / (b[lo].t - b[lo - 1].t);
    }
    tAt(i) { // timestamp at a fractional bar index
      const b = this.bars, n = b.length; if (!n) return 0;
      if (i >= 0 && i <= n - 1) { const f = Math.floor(i); return f >= n - 1 ? b[n - 1].t : b[f].t + (b[f + 1].t - b[f].t) * (i - f); }
      return this.tOf(i);
    }
    /* ---------- drawing ---------- */
    colors() {
      const e = this.el; return {
        bg: css(e, '--chart-bg', '#0f1620'), grid: css(e, '--chart-grid', 'rgba(255,255,255,.06)'), text: css(e, '--chart-text', '#8a96a7'),
        up: css(e, '--up', '#2fbf88'), down: css(e, '--down', '#f0625d'), cross: css(e, '--chart-cross', '#9fb3cf'), accent: css(e, '--accent', '#5aa9ff'), ink: css(e, '--ink', '#e9edf2')
      };
    }
    draw() {
      if (this.dead || !this.w) return;
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => { this._raf = 0; this.render(); });
    }
    render() {
      const ctx = this.ctx, C = this.colors(); this.C = C;
      this.L = this.layout(); const { W, H, main, panes } = this.L;
      ctx.clearRect(0, 0, this.w, this.h); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, this.w, this.h);
      const bars = this.bars; if (!bars.length) return;
      const i0 = Math.max(0, Math.floor(this.view.start)), i1 = Math.min(bars.length - 1, Math.ceil(this.view.end)), i2 = Math.ceil(this.view.end); // i2 may lie past the last bar (cloud ahead of price)
      // Heikin-Ashi draws averaged candles; indicators, volume and the price tag keep using the real bars
      const px = this.opts.type === 'heikin' && G.TA ? (this._ha && this._ha.of === bars ? this._ha.b : (this._ha = { of: bars, b: G.TA.heikinAshi(bars) }).b) : bars;
      // price range over visible bars + overlays
      let lo = Infinity, hi = -Infinity;
      for (let i = i0; i <= i1; i++) { const b = bars[i]; if (this.opts.type === 'line') { lo = Math.min(lo, b.c); hi = Math.max(hi, b.c); } else { lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); } }
      for (const o of this.overlays) {
        if (o.noScale) continue;
        const arrs = o.type === 'line' ? [o.data] : o.type === 'band' ? [o.upper, o.lower] : o.type === 'cloud' ? [o.a, o.b] : [];
        for (const a of arrs) for (let i = i0; i <= (o.type === 'cloud' ? i2 : i1); i++) { const v = a && a[i]; if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
        if (o.type === 'hline' && o.scale) { lo = Math.min(lo, o.price); hi = Math.max(hi, o.price); }
      }
      if (!isFinite(lo)) { lo = 0; hi = 1; }
      if (hi === lo) { hi += 1; lo -= 1; }
      const padP = (hi - lo) * 0.04; this.rng = [lo - padP, hi + padP];
      if (this.opts.log && this.rng[0] <= 0) this.rng[0] = lo * 0.96;
      const bw = W / (this.view.end - this.view.start), cw = Math.max(1, Math.min(18, bw * 0.68));
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      this.grid(main, this.rng, C);
      // zones
      for (const o of this.overlays) if (o.type === 'zone') { ctx.fillStyle = o.color || 'rgba(90,169,255,.08)'; const x1 = this.xOf(o.i1 - 0.5), x2 = this.xOf(o.i2 + 0.5); ctx.fillRect(x1, main.y, x2 - x1, main.h); if (o.label) { ctx.fillStyle = C.text; ctx.font = '11px ' + this.font(); ctx.fillText(o.label, x1 + 4, main.y + 14); } }
      // volume
      if (this.opts.volume && bars[0].v != null) {
        let vmax = 0; for (let i = i0; i <= i1; i++) vmax = Math.max(vmax, bars[i].v || 0);
        const vh = main.h * 0.18;
        for (let i = i0; i <= i1; i++) { const b = bars[i], x = this.xOf(i), h = vmax ? (b.v / vmax) * vh : 0; ctx.fillStyle = (b.c >= b.o ? C.up : C.down) + '40'; ctx.fillRect(x - cw / 2, main.y + main.h - h, cw, h); }
      }
      // bands and clouds below price
      for (const o of this.overlays) {
        if (o.type === 'band') this.fillBetween(o.upper, o.lower, o.fill || 'rgba(90,169,255,.08)', i0, i1);
        if (o.type === 'cloud') { this.fillBetween(o.a, o.b, o.upFill || 'rgba(47,191,136,.12)', i0, i2, (a, b) => a >= b); this.fillBetween(o.a, o.b, o.downFill || 'rgba(240,98,93,.12)', i0, i2, (a, b) => a < b); }
      }
      // price
      if (this.opts.type === 'line' || this.opts.type === 'area') {
        ctx.beginPath(); for (let i = i0; i <= i1; i++) { const x = this.xOf(i), y = this.yOf(bars[i].c); i === i0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.strokeStyle = C.accent; ctx.lineWidth = 1.8; ctx.stroke();
        if (this.opts.type === 'area') { ctx.lineTo(this.xOf(i1), main.y + main.h); ctx.lineTo(this.xOf(i0), main.y + main.h); ctx.fillStyle = C.accent + '22'; ctx.fill(); }
      } else {
        for (let i = i0; i <= i1; i++) {
          const b = px[i], x = Math.round(this.xOf(i)) + 0.5, up = b.c >= b.o, col = b.color || (up ? C.up : C.down);
          const yo = this.yOf(b.o), yc = this.yOf(b.c), yh = this.yOf(b.h), yl = this.yOf(b.l);
          ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
          if (this.opts.type === 'ohlc') { ctx.beginPath(); ctx.moveTo(x, yh); ctx.lineTo(x, yl); ctx.moveTo(x - cw / 2, yo); ctx.lineTo(x, yo); ctx.moveTo(x, yc); ctx.lineTo(x + cw / 2, yc); ctx.stroke(); continue; }
          ctx.beginPath(); ctx.moveTo(x, yh); ctx.lineTo(x, yl); ctx.stroke();
          const top = Math.min(yo, yc), hh = Math.max(1, Math.abs(yc - yo));
          if (cw <= 2) { ctx.fillRect(x - 0.5, top, 1, hh); }
          else if (up && this.opts.hollow) { ctx.fillStyle = C.bg; ctx.fillRect(x - cw / 2, top, cw, hh); ctx.strokeRect(x - cw / 2, top, cw, hh); }
          else ctx.fillRect(x - cw / 2, top, cw, hh);
        }
      }
      // line overlays & others
      for (const o of this.overlays) {
        if (o.type === 'band') { if (o.mid) this.line(o.mid, o.color, 1, i0, i1, o.dash); this.line(o.upper, o.color, 1, i0, i1); this.line(o.lower, o.color, 1, i0, i1); }
        else if (o.type === 'cloud') { this.line(o.a, o.colorA || C.up, 1, i0, i2); this.line(o.b, o.colorB || C.down, 1, i0, i2); }
        else if (o.type === 'line') this.line(o.data, o.color, o.width || 1.4, i0, i1, o.dash);
        else if (o.type === 'dots') { for (let i = i0; i <= i1; i++) { const d = o.data[i]; if (!d) continue; ctx.fillStyle = d.up ? C.up : C.down; ctx.beginPath(); ctx.arc(this.xOf(i), this.yOf(d.v), Math.max(1.5, Math.min(3, cw / 3)), 0, 7); ctx.fill(); } }
        else if (o.type === 'hline') { const y = Math.round(this.yOf(o.price)) + 0.5; ctx.strokeStyle = o.color || C.text; ctx.setLineDash(o.dash || [4, 4]); ctx.lineWidth = o.width || 1; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]); if (o.label) this.tag(o.label, 6, y - 3, o.color || C.text, 'left'); }
        else if (o.type === 'segments') {
          for (const s of o.items || []) { ctx.strokeStyle = s.color || o.color || C.accent; ctx.lineWidth = s.width || 1.6; ctx.setLineDash(s.dash || []); ctx.beginPath(); ctx.moveTo(this.xOf(s.i1), this.yOf(s.p1)); ctx.lineTo(this.xOf(s.i2), this.yOf(s.p2)); ctx.stroke(); ctx.setLineDash([]); }
          for (const l of o.labels || []) this.bubble(l.text, this.xOf(l.i), this.yOf(l.price) + (l.pos === 'below' ? 14 : -14), l.color || o.color || C.accent);
        }
        else if (o.type === 'markers') for (const m of o.items || []) {
          const x = this.xOf(m.i), y = this.yOf(m.price), col = m.color || C.accent; ctx.fillStyle = col;
          if (m.shape === 'up' || m.shape === 'down') { const d = m.shape === 'up' ? 1 : -1, yy = y + d * 8; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x - 5, yy + d * 8); ctx.lineTo(x + 5, yy + d * 8); ctx.closePath(); ctx.fill(); if (m.text) { ctx.font = '600 11px ' + this.font(); const tw = ctx.measureText(m.text).width / 2 + 3; this.tag(m.text, Math.max(tw, Math.min(W - tw, x)), Math.max(12, yy + d * 20), col, 'center'); } }
          else { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); if (m.text) this.bubble(m.text, x, y - 14, col); }
        }
      }
      this.drawDrawings(C);
      ctx.restore();
      // panes
      for (const r of panes) this.renderPane(r, i0, i1, C, cw);
      // axes
      this.axes(C);
      this.crosshair(C);
    }
    font() { return css(document.body, '--font', 'system-ui, sans-serif'); }
    grid(r, rng, C, ticksOverride) {
      const ctx = this.ctx, ticks = ticksOverride || this.ticks(rng[0], rng[1], Math.max(2, Math.floor(r.h / 48)));
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
      for (const t of ticks) { const y = Math.round(this.yOf(t, r, rng)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.L.W, y); }
      ctx.stroke(); r.ticks = ticks; r.rng = rng;
    }
    ticks(a, b, n) {
      if (this.opts.log && n && a > 0 && b / a > 3) { const out = []; let p = Math.pow(10, Math.floor(Math.log10(a))); while (p <= b) { for (const m of [1, 2, 5]) { const v = p * m; if (v >= a && v <= b) out.push(v); } p *= 10; } if (out.length >= 2) return out; }
      const span = b - a, step0 = span / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(step0))), f = step0 / mag;
      const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = [];
      for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
      return out;
    }
    line(arr, color, width, i0, i1, dash, r = this.L.main, rng = this.rng) {
      if (!arr) return; const ctx = this.ctx; ctx.strokeStyle = color || this.C.accent; ctx.lineWidth = width; ctx.setLineDash(dash || []);
      ctx.beginPath(); let pen = false;
      for (let i = Math.max(0, i0 - 1); i <= Math.min(arr.length - 1, i1 + 1); i++) { const v = arr[i]; if (v == null || !isFinite(v)) { pen = false; continue; } const x = this.xOf(i), y = this.yOf(v, r, rng); pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true; }
      ctx.stroke(); ctx.setLineDash([]);
    }
    fillBetween(a, b, fill, i0, i1, cond, r = this.L.main, rng = this.rng) {
      if (!a || !b) return; const ctx = this.ctx; ctx.fillStyle = fill;
      let seg = [];
      const flush = () => { if (seg.length > 1) { ctx.beginPath(); seg.forEach((i, k) => { const x = this.xOf(i), y = this.yOf(a[i], r, rng); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); for (let k = seg.length - 1; k >= 0; k--) { const i = seg[k]; ctx.lineTo(this.xOf(i), this.yOf(b[i], r, rng)); } ctx.closePath(); ctx.fill(); } seg = []; };
      for (let i = Math.max(0, i0 - 1); i <= Math.min(a.length - 1, i1 + 1); i++) { if (a[i] == null || b[i] == null || (cond && !cond(a[i], b[i]))) { flush(); continue; } seg.push(i); }
      flush();
    }
    renderPane(r, i0, i1, C, cw) {
      const ctx = this.ctx, p = r.p;
      let lo = Infinity, hi = -Infinity;
      if (p.range) [lo, hi] = p.range; else {
        for (const s of p.series) { const arrs = s.type === 'band' ? [s.upper, s.lower] : [s.data]; for (const a of arrs) for (let i = i0; i <= i1; i++) { const v = a && a[i]; if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } }
        for (const g of p.guides || []) { lo = Math.min(lo, g); hi = Math.max(hi, g); }
        if (!isFinite(lo)) { lo = 0; hi = 1; } if (lo === hi) { lo -= 1; hi += 1; }
        const pd = (hi - lo) * 0.08; lo -= pd; hi += pd;
      }
      const rng = [lo, hi];
      ctx.save(); ctx.beginPath(); ctx.rect(0, r.y, this.L.W, r.h); ctx.clip();
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(0, r.y + 0.5); ctx.lineTo(this.w, r.y + 0.5); ctx.stroke();
      const ticks = p.guides && p.guides.length ? p.guides : this.ticks(lo, hi, 2);
      ctx.setLineDash([3, 4]); ctx.strokeStyle = C.grid; ctx.beginPath(); for (const t of ticks) { const y = Math.round(this.yOf(t, r, rng)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.L.W, y); } ctx.stroke(); ctx.setLineDash([]);
      r.ticks = ticks; r.rng = rng;
      if (p.zones) for (const z of p.zones) { ctx.fillStyle = z.color; const y1 = this.yOf(z.from, r, rng), y2 = this.yOf(z.to, r, rng); ctx.fillRect(0, Math.min(y1, y2), this.L.W, Math.abs(y2 - y1)); }
      for (const s of p.series) {
        if (s.type === 'hist') { const y0 = this.yOf(0, r, rng); for (let i = i0; i <= i1; i++) { const v = s.data[i]; if (v == null) continue; const y = this.yOf(v, r, rng); const prev = s.data[i - 1]; ctx.fillStyle = s.colorFn ? s.colorFn(v, prev) : (v >= 0 ? C.up : C.down) + 'b0'; ctx.fillRect(this.xOf(i) - cw / 2, Math.min(y, y0), cw, Math.max(1, Math.abs(y - y0))); } }
        else if (s.type === 'band') { this.fillBetween(s.upper, s.lower, s.fill || 'rgba(90,169,255,.08)', i0, i1, null, r, rng); this.line(s.upper, s.color, 1, i0, i1, null, r, rng); this.line(s.lower, s.color, 1, i0, i1, null, r, rng); }
        else if (s.type === 'candles') { for (let i = i0; i <= i1; i++) { const b = s.data[i]; if (!b) continue; const x = Math.round(this.xOf(i)) + .5, col = b.c >= b.o ? C.up : C.down; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, this.yOf(b.h, r, rng)); ctx.lineTo(x, this.yOf(b.l, r, rng)); ctx.stroke(); const yo = this.yOf(b.o, r, rng), yc = this.yOf(b.c, r, rng); ctx.fillRect(x - cw / 2, Math.min(yo, yc), cw, Math.max(1, Math.abs(yo - yc))); } }
        else this.line(s.data, s.color, s.width || 1.3, i0, i1, s.dash, r, rng);
      }
      if (p.markers) for (const m of p.markers) { const x = this.xOf(m.i), y = this.yOf(m.v, r, rng); ctx.fillStyle = m.color || C.accent; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); }
      if (p.segments) for (const s of p.segments) { ctx.strokeStyle = s.color || C.accent; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(this.xOf(s.i1), this.yOf(s.v1, r, rng)); ctx.lineTo(this.xOf(s.i2), this.yOf(s.v2, r, rng)); ctx.stroke(); }
      ctx.fillStyle = C.text; ctx.font = '11px ' + this.font(); ctx.fillText(p.title || '', 6, r.y + 13);
      ctx.restore();
    }
    axes(C) {
      const ctx = this.ctx, { W, H, main, panes } = this.L, f = '11px ' + this.font();
      ctx.fillStyle = C.bg; ctx.fillRect(W, 0, this.opts.axisW, this.h); ctx.fillRect(0, H, this.w, this.opts.timeH);
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(W + 0.5, 0); ctx.lineTo(W + 0.5, H); ctx.moveTo(0, H + 0.5); ctx.lineTo(this.w, H + 0.5); ctx.stroke();
      ctx.fillStyle = C.text; ctx.font = f; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (const t of main.ticks || []) { const y = this.yOf(t); if (y > main.y + 6 && y < main.y + main.h - 4) ctx.fillText(fmtP(t), W + 6, y); }
      for (const r of panes) for (const t of r.ticks || []) { const y = this.yOf(t, r, r.rng); if (y > r.y + 6 && y < r.y + r.h - 4) ctx.fillText(Math.abs(t) >= 1e4 ? fmtV(t) : +t.toFixed(2), W + 6, y); }
      // last price tag
      const last = this.bars[this.bars.length - 1];
      if (last) { const y = this.yOf(last.c); if (y >= main.y && y <= main.y + main.h) { ctx.fillStyle = last.c >= last.o ? C.up : C.down; ctx.fillRect(W + 1, y - 9, this.opts.axisW - 1, 18); ctx.fillStyle = '#fff'; ctx.fillText(fmtP(last.c), W + 6, y); } }
      // time labels
      ctx.fillStyle = C.text; ctx.textAlign = 'center';
      const span = this.view.end - this.view.start, every = Math.max(1, Math.ceil(span / (W / 90)));
      const i0 = Math.max(0, Math.ceil(this.view.start)), i1 = Math.min(this.bars.length - 1, Math.floor(this.view.end));
      const step = this.bars.length > 1 ? this.bars[1].t - this.bars[0].t : 864e5, intra = step < 864e5 * 0.9;
      let lastLbl = -1e9;
      for (let i = i0; i <= i1; i++) {
        const d = dparts(this.bars[i].t, intra), pd = i > 0 ? dparts(this.bars[i - 1].t, intra) : null;
        let lbl = null;
        if (intra) { if (!pd || d.d !== pd.d) lbl = d.d + ' ' + MON[d.m]; else if (i % every === 0) lbl = d.hm; }
        else if (step > 864e5 * 25) { if (!pd || d.y !== pd.y) lbl = String(d.y); else if (span <= 40 && step < 864e5 * 80) lbl = MON[d.m]; } // monthly and longer bars
        else if (span > 500) { if (pd && d.y !== pd.y) lbl = String(d.y); }
        else if (span > 60) { if (pd && d.m !== pd.m) lbl = d.m === 0 ? String(d.y) : MON[d.m]; }
        else if (i % every === 0) lbl = d.d + ' ' + MON[d.m];
        if (!lbl) continue; const x = this.xOf(i); if (x - lastLbl < 52) continue; lastLbl = x;
        ctx.fillText(lbl, x, H + this.opts.timeH / 2);
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
    crosshair(C) {
      const hv = this.hover; if (!hv || !this.opts.interactive) return;
      const ctx = this.ctx, { W, H } = this.L;
      ctx.strokeStyle = C.cross + '90'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath();
      const x = Math.round(this.xOf(hv.i)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); if (hv.y < H) { ctx.moveTo(0, Math.round(hv.y) + .5); ctx.lineTo(W, Math.round(hv.y) + .5); } ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '11px ' + this.font(); ctx.textBaseline = 'middle';
      if (hv.y < H) { const r = this.regionAt(hv.y); if (r) { const v = this.pOf(hv.y, r, r === this.L.main ? this.rng : r.rng); ctx.fillStyle = '#33465e'; ctx.fillRect(W + 1, hv.y - 9, this.opts.axisW - 1, 18); ctx.fillStyle = '#fff'; ctx.fillText(r === this.L.main ? fmtP(v) : (Math.abs(v) > 1e4 ? fmtV(v) : v.toFixed(2)), W + 6, hv.y); } }
      const b = this.bars[Math.max(0, Math.min(this.bars.length - 1, hv.i))];
      if (b) { const s = this.dateStr(b.t); const tw = ctx.measureText(s).width + 12; ctx.fillStyle = '#33465e'; ctx.fillRect(x - tw / 2, H + 2, tw, this.opts.timeH - 4); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(s, x, H + this.opts.timeH / 2); ctx.textAlign = 'left'; }
      ctx.textBaseline = 'alphabetic';
    }
    regionAt(y) { const L = this.L; if (y <= L.main.y + L.main.h) return L.main; return L.panes.find(r => y >= r.y && y <= r.y + r.h) || null; }
    tag(text, x, y, color, align) { const ctx = this.ctx; ctx.font = '600 11px ' + this.font(); ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.fillText(text, x, y); ctx.textAlign = 'left'; }
    bubble(text, x, y, color) {
      const ctx = this.ctx; ctx.font = '600 11px ' + this.font(); const w = ctx.measureText(text).width + 10;
      ctx.fillStyle = color; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 9, w, 18, 9); else ctx.rect(x - w / 2, y - 9, w, 18); ctx.fill();
      ctx.fillStyle = '#0b1118'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
    drawDrawings() { if (G.Drawings) G.Drawings.render(this); }
    snap(i, y) { // magnet to the nearest OHLC value of the bar under the cursor
      const b = this.bars[Math.max(0, Math.min(this.bars.length - 1, Math.round(i)))]; if (!b || this.opts.magnet === false) return this.pOf(y);
      const p = this.pOf(y), cand = [b.o, b.h, b.l, b.c]; let best = p, bd = Infinity;
      for (const v of cand) { const d = Math.abs(this.yOf(v) - y); if (d < bd) { bd = d; best = v; } }
      return bd < 14 ? best : p;
    }
    swingSnap(i, y) { // Elliott points: magnet to the extreme high/low within a few bars of the click
      const n = this.bars.length; if (!n) return null; i = Math.max(0, Math.min(n - 1, Math.round(i)));
      const b = this.bars[i], above = y < this.yOf((b.h + b.l) / 2), w = Math.max(2, Math.round((this.view.end - this.view.start) / 40));
      let bi = i; for (let k = Math.max(0, i - w); k <= Math.min(n - 1, i + w); k++) { if (above ? this.bars[k].h > this.bars[bi].h : this.bars[k].l < this.bars[bi].l) bi = k; }
      return { i: bi, p: above ? this.bars[bi].h : this.bars[bi].l };
    }
    point(e) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    bind() {
      const cv = this.canvas, D = () => G.Drawings; let drag = null, pinch = null; const touches = new Map();
      cv.addEventListener('pointerdown', e => {
        cv.setPointerCapture(e.pointerId); touches.set(e.pointerId, this.point(e));
        if (touches.size === 2) {
          const [a, b] = [...touches.values()]; pinch = { d: Math.abs(a.x - b.x) || 1, view: Object.assign({}, this.view), cx: (a.x + b.x) / 2 };
          if (drag && drag.own && drag.own.mode === 'place' && drag.own.fresh) this.pending = null;
          drag = null; return;
        }
        const p = this.point(e);
        drag = { x: p.x, y: p.y, view: Object.assign({}, this.view), moved: false, own: D() ? D().down(this, e, p) : false };
        this.draw();
      });
      cv.addEventListener('pointermove', e => {
        const p = this.point(e);
        if (touches.has(e.pointerId)) touches.set(e.pointerId, p);
        if (pinch && touches.size === 2) { const [a, b] = [...touches.values()]; const d = Math.abs(a.x - b.x) || 1, f = pinch.d / d; this.zoomAt(pinch.cx, f, pinch.view); return; }
        if (drag && (Math.abs(p.x - drag.x) > 3 || Math.abs(p.y - drag.y) > 3)) drag.moved = true;
        if (drag && drag.own) D().move(this, e, p, drag.own, drag.moved);
        else if (drag && drag.moved) {
          const span = drag.view.end - drag.view.start, di = (p.x - drag.x) / this.L.W * span;
          this.view.start = drag.view.start - di; this.view.end = drag.view.end - di; this.clampView();
        } else if (!drag && D()) D().hover(this, e, p);
        this.hover = { i: Math.round(this.iOf(Math.min(p.x, this.L.W))), x: p.x, y: p.y };
        this.emit('crosshair', this.hoverInfo()); this.draw();
      });
      const up = e => {
        touches.delete(e.pointerId); if (touches.size < 2) pinch = null;
        if (drag) {
          const p = this.point(e);
          if (drag.own) D().up(this, e, p, drag.own, drag.moved);
          else if (!drag.moved) { const i = Math.round(this.iOf(p.x)); this.emit('click', { i, price: this.pOf(p.y), x: p.x, y: p.y, bar: this.bars[i] }); }
        }
        drag = null; this.draw();
      };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('pointerleave', () => { if (!drag) { this.hover = null; this.emit('crosshair', null); this.draw(); } });
      cv.addEventListener('wheel', e => { e.preventDefault(); const p = this.point(e); const f = Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0016)); if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const span = this.view.end - this.view.start, di = (e.deltaX || e.deltaY) / this.L.W * span * 0.5; this.view.start += di; this.view.end += di; this.clampView(); this.draw(); } else this.zoomAt(p.x, f); }, { passive: false });
      cv.addEventListener('dblclick', e => { if (D() && D().dblclick(this, this.point(e))) return; if (!this.tool) this.fit(); });
      cv.addEventListener('keydown', e => {
        if (D() && D().key(this, e)) { e.preventDefault(); return; }
        const span = this.view.end - this.view.start;
        if (e.key === 'ArrowLeft') { this.view.start -= span * 0.1; this.view.end -= span * 0.1; }
        else if (e.key === 'ArrowRight') { this.view.start += span * 0.1; this.view.end += span * 0.1; }
        else if (e.key === '+' || e.key === '=') this.zoomAt(this.L.W / 2, 0.8);
        else if (e.key === '-') this.zoomAt(this.L.W / 2, 1.25);
        else return;
        e.preventDefault(); this.clampView(); this.draw();
      });
    }
    zoomAt(x, f, base = null) {
      const v = base || this.view, at = v.start + Math.min(x, this.L.W) / this.L.W * (v.end - v.start);
      let span = (v.end - v.start) * f; span = Math.max(this.opts.minBars, Math.min(Math.max(this.bars.length * 1.5, 50), span));
      const frac = (at - v.start) / (v.end - v.start);
      this.view.start = at - frac * span; this.view.end = this.view.start + span; this.clampView(); this.draw();
    }
    clampView() { const n = this.bars.length, span = this.view.end - this.view.start; if (this.view.end > n - 1 + span * 0.7) { this.view.end = n - 1 + span * 0.7; this.view.start = this.view.end - span; } if (this.view.start < -span * 0.7) { this.view.start = -span * 0.7; this.view.end = this.view.start + span; } }
    addDrawing(d) { const D = G.Drawings; d = D ? D.normalize(d) : d; if (D) D.commit(this); d.id = Date.now() + Math.random(); this.drawings.push(d); if (D) D.changed(this); else this.draw(); }
    undoDrawing() { if (G.Drawings) G.Drawings.undo(this); }
    redoDrawing() { if (G.Drawings) G.Drawings.redo(this); }
    deleteSelected() { if (G.Drawings && this.selId) G.Drawings.remove(this, this.selId); }
    clearDrawings() { const D = G.Drawings; this.pending = null; if (!this.drawings.length) { this.draw(); return; } if (D) D.commit(this); this.drawings = []; this.selId = null; if (D) D.changed(this); else this.draw(); }
    hoverInfo() {
      if (!this.hover) return null; const i = Math.max(0, Math.min(this.bars.length - 1, this.hover.i));
      return { i, bar: this.bars[i], prev: this.bars[i - 1] };
    }
  }
  PriceChart.fmtP = fmtP; PriceChart.fmtV = fmtV; PriceChart.MON = MON;
  G.PriceChart = PriceChart;
})(window);
