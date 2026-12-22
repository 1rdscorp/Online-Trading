/* Drawing tools for PriceChart: tool registry, geometry, rendering, hit-testing, selection and editing.
   A drawing is stored in time/price coordinates so it survives reloads and interval changes:
   { id, kind, pts: [{ t, p }], color, width, dash, text, locked } */
(function (G) {
  'use strict';
  const { h, icon } = G.U;
  const fmtP = v => G.PriceChart.fmtP(v), MON = () => G.PriceChart.MON;

  const FIB_RET = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618];
  const FIB_EXT = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
  const FIB_TIME = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
  const FIB_FAN = [0, 0.382, 0.5, 0.618];
  const GANN = [[8, '1×8'], [4, '1×4'], [3, '1×3'], [2, '1×2'], [1, '1×1'], [1 / 2, '2×1'], [1 / 3, '3×1'], [1 / 4, '4×1'], [1 / 8, '8×1']];
  const FIB_COL = ['#8592a4', '#f0625d', '#ff9f43', '#2fbf88', '#5aa9ff', '#c08cff', '#8592a4', '#f2c14e', '#f2c14e'];
  const COLORS = ['#f2c14e', '#5aa9ff', '#2fbf88', '#f0625d', '#c08cff', '#ff9f43', '#e8edf3', '#8592a4'];
  const UP = '#2fbf88', DOWN = '#f0625d', LEVEL = '#8fb3d9';
  const DASH = { solid: [], dash: [7, 5], dot: [2, 4] };
  const SEQ = { elliott: ['0', '1', '2', '3', '4', '5', 'A', 'B', 'C'], abc: ['', 'A', 'B', 'C'], hs: ['', 'Left shoulder', '', 'Head', '', 'Right shoulder', ''] };

  /* ---------- icons (24×24 stroke paths) ---------- */
  const DOT = (x, y) => `M${x - 2} ${y}a2 2 0 1 0 4 0a2 2 0 1 0-4 0`;
  Object.assign(G.U.ICONS, {
    cursor: 'M6 3l12 7.5-5.5 1.5L10 17.5z', magnet: 'M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4zM6 8h4M14 8h4',
    pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', eye: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    eyeoff: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3 3l18 18',
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3', unlock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 7.7-1.5', copy: 'M9 9h11v11H9zM5 15V4h11', text: 'M5 6V4h14v2M12 4v16M9 20h6',
    'd-trend': 'M6 18L18 6' + DOT(5, 19) + DOT(19, 5), 'd-ray': 'M6 18L21 3' + DOT(5, 19) + DOT(12, 12), 'd-extended': 'M2 22L22 2' + DOT(8, 16) + DOT(16, 8),
    'd-arrow': 'M5 19L19 5m0 0h-7m7 0v7', 'd-hline': 'M2 12h20' + DOT(12, 12), 'd-hray': 'M7 12h15' + DOT(5, 12), 'd-vline': 'M12 2v20' + DOT(12, 12),
    'd-channel': 'M3 13L13 3M11 21L21 11M6 18l1-1M10 14l1-1M14 10l1-1',
    'd-fib': 'M3 4h18M3 8h18M3 12h18M3 16h18M3 20h18', 'd-fibext': 'M3 20l5-9 4 5M13 4h8M13 8h8M13 12h8',
    'd-fibtime': 'M3 3v18M5 3v18M8 3v18M13 3v18M21 3v18', 'd-fibfan': 'M3 21L21 3M3 21l18-8M3 21l18-3',
    'd-pitchfork': 'M3 12h18M9 5h12M9 19h12M9 5v14M3 12l6-7M3 12l6 7', 'd-gannfan': 'M3 21L21 3M3 21L12 3M3 21l18-9M3 21h18',
    'd-elliott': 'M2 19l4-8 3 4 6-11 3 6 4-4', 'd-abc': 'M3 5l6 12 5-7 6 9', 'd-hs': 'M2 18l3-7 3 4 4-10 4 10 3-4 3 7M4 15h16',
    'd-rect': 'M4 6h16v12H4z', 'd-ellipse': 'M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6z', 'd-triangle': 'M12 4l9 16H3z',
    'd-brush': 'M3 17c3-6 5 2 8-3s4-8 6-6 1 6 4 6', 'd-highlighter': 'M15 4l5 5-9 9H6v-5zM4 21h16',
    'd-text': 'M5 6V4h14v2M12 4v16M9 20h6', 'd-callout': 'M4 4h16v11h-9l-4 4v-4H4z', 'd-pricelabel': 'M3 12l5-6h13v12H8zM11 12h6',
    'd-arrowup': 'M12 4l7 8h-4v8H9v-8H5z', 'd-arrowdown': 'M12 20l7-8h-4V4H9v8H5z',
    'd-measure': 'M4 20V4M20 20V4M4 12h16M17 9l3 3-3 3M7 9l-3 3 3 3',
    'd-long': 'M4 4h16v9H4zM4 13h16v7H4zM9 9l3-3 3 3', 'd-short': 'M4 4h16v7H4zM4 11h16v9H4zM9 15l3 3 3-3'
  });

  /* ---------- tool registry ---------- */
  const T = (name, group, n, hint, extra) => Object.assign({ name, group, n, hint }, extra);
  const TOOLS = {
    trend: T('Trend line', 'lines', 2, 'Click two points, or press and drag. Hold Shift for a level line.'),
    ray: T('Ray', 'lines', 2, 'Click a start point and a second point; the line continues to the right.'),
    extended: T('Extended line', 'lines', 2, 'Click two points; the line extends in both directions.'),
    arrow: T('Arrow', 'lines', 2, 'Click the tail, then the head.'),
    hline: T('Horizontal line', 'lines', 1, 'Click a price level.', { key: 'h' }),
    hray: T('Horizontal ray', 'lines', 1, 'Click a starting point; the level continues to the right.'),
    vline: T('Vertical line', 'lines', 1, 'Click a date.', { key: 'v' }),
    channel: T('Parallel channel', 'lines', 3, 'Click two points for the trend line, then a third point for the channel width.'),
    fib: T('Fib retracement', 'fib', 2, 'Click the start of the move, then its end.', { key: 'f' }),
    fibext: T('Fib extension (trend-based)', 'fib', 3, 'Click the start and end of the move, then the end of the pullback.'),
    fibtime: T('Fib time zones', 'fib', 2, 'Click a turning point, then the next one. Zones follow the Fibonacci sequence.'),
    fibfan: T('Fib speed fan', 'fib', 2, 'Click the start of the move, then its end.'),
    pitchfork: T('Andrews pitchfork', 'fib', 3, 'Click the pivot, then the next high and low (or low and high).'),
    gannfan: T('Gann fan', 'fib', 2, 'Click the pivot, then a point that sets the 1×1 angle.'),
    elliott: T('Elliott impulse 0-5 (+ ABC)', 'patterns', 9, 'Click 0, 1 … 5, then A, B, C if you want. Points snap to highs and lows. Enter or double-click finishes early.', { min: 2, swing: true }),
    abc: T('Elliott correction ABC', 'patterns', 4, 'Click the start, then the ends of waves A, B and C.', { swing: true }),
    hs: T('Head and shoulders', 'patterns', 7, 'Click 7 points: start, left shoulder, neckline low, head, neckline low, right shoulder, breakout.', { swing: true }),
    rect: T('Rectangle', 'shapes', 2, 'Click two corners, or press and drag.', { key: 'r' }),
    ellipse: T('Ellipse', 'shapes', 2, 'Click two corners, or press and drag.'),
    triangle: T('Triangle', 'shapes', 3, 'Click three corners.'),
    brush: T('Brush', 'shapes', 0, 'Press and drag to draw freehand.'),
    highlighter: T('Highlighter', 'shapes', 0, 'Press and drag to highlight.'),
    text: T('Text', 'notes', 1, 'Click where the text goes.', { text: true }),
    callout: T('Callout', 'notes', 2, 'Click the point to annotate, then where the label goes.', { text: true }),
    pricelabel: T('Price label', 'notes', 1, 'Click a point to label its price.'),
    arrowup: T('Arrow mark up', 'notes', 1, 'Click under a bar to mark a buy or a low.'),
    arrowdown: T('Arrow mark down', 'notes', 1, 'Click over a bar to mark a sell or a high.'),
    measure: T('Price & date range', 'measure', 2, 'Click two points, or press and drag, to measure change, %, bars and time.', { key: 'm' }),
    long: T('Long position', 'measure', 2, 'Click the entry, then the stop-loss below it. The target starts at 2R; drag it to adjust.'),
    short: T('Short position', 'measure', 2, 'Click the entry, then the stop-loss above it. The target starts at 2R; drag it to adjust.')
  };
  TOOLS.trend.key = 't';
  const GROUPS = [['lines', 'Lines'], ['fib', 'Fibonacci & Gann'], ['patterns', 'Patterns & Elliott waves'], ['shapes', 'Shapes & brushes'], ['notes', 'Text & marks'], ['measure', 'Measure & positions']];
  const nOf = (c, k) => k === 'elliott' ? (c.opts.elliottLen || TOOLS.elliott.n) : (TOOLS[k] ? TOOLS[k].n : 2);
  const defColor = (c, k) => k === 'arrowup' ? UP : k === 'arrowdown' ? DOWN : k === 'highlighter' ? '#f2c14e' : (c.dstyle && c.dstyle.color) || COLORS[0];
  const clone = pts => pts.map(q => ({ t: q.t, p: q.p }));
  const uid = () => Date.now() + Math.random();

  /* Old format ({a, b} or {points}) → { pts } */
  function normalize(d) {
    if (!d || d.pts) return d;
    const { a, b, points, ...rest } = d;
    return Object.assign(rest, { pts: points ? points.slice() : [a, b].filter(Boolean) });
  }

  /* Turn the clicked points into the stored points (long/short positions add the target). */
  function build(c, kind, pts) {
    if ((kind === 'long' || kind === 'short') && pts.length === 2) {
      const [e, s] = pts, ie = c.idxOfT(e.t); let is = c.idxOfT(s.t); if (is < ie + 3) is = ie + 20;
      const t2 = c.tAt(is), risk = Math.abs(e.p - s.p) || e.p * 0.02, dir = kind === 'long' ? 1 : -1;
      return [e, { t: t2, p: e.p - dir * risk }, { t: t2, p: e.p + dir * 2 * risk }];
    }
    return pts;
  }

  /* ---------- formatting ---------- */
  const two = n => String(n).padStart(2, '0');
  function fmtDate(c, t) { const d = new Date(t), M = MON(); return d.getDate() + ' ' + M[d.getMonth()] + ' ' + d.getFullYear() + (c.opts.intraday ? ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) : ''); }
  function fmtDur(ms) {
    ms = Math.abs(ms); if (ms < 36e5) return Math.round(ms / 6e4) + 'm';
    if (ms < 864e5) { const hh = Math.floor(ms / 36e5), mm = Math.round((ms % 36e5) / 6e4); return hh + 'h' + (mm ? ' ' + mm + 'm' : ''); }
    if (ms < 864e5 * 60) return Math.round(ms / 864e5) + ' days';
    if (ms < 864e5 * 730) return (ms / 2629746e3).toFixed(1) + ' months';
    return (ms / 31556952e3).toFixed(1) + ' years';
  }
  const pct = (a, b) => { const v = (b / a - 1) * 100; return (v >= 0 ? '+' : '') + v.toFixed(2) + '%'; };

  /* ---------- geometry: one description used for painting AND hit-testing ----------
     L: line segments [x1,y1,x2,y2,style]; P: polylines {pts, s}; F: fills {pts, a, color, hit}; T: labels; D: dots */
  function shape(c, d) {
    const W = c.L.W, H = c.L.main.h, col = d.color || defColor(c, d.kind), o = { L: [], P: [], F: [], T: [], D: [] };
    const px = d.pts.map(q => [c.xOf(c.idxOfT(q.t)), c.yOf(q.p)]), pr = d.pts.map(q => q.p);
    const line = (a, b, s) => o.L.push([a[0], a[1], b[0], b[1], s || {}]);
    const seg = (x1, y1, x2, y2, s) => o.L.push([x1, y1, x2, y2, s || {}]);
    const poly = (pts, s) => pts.forEach((a, k) => line(a, pts[(k + 1) % pts.length], s));
    const fill = (pts, a, color, hit = true) => o.F.push({ pts, a, color: color || col, hit });
    const txt = (t, x, y, s) => o.T.push(Object.assign({ t, x, y, kind: 'bubble', color: col }, s));
    const far = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy); return n < 1e-6 ? b : [a[0] + dx / n * 1e4, a[1] + dy / n * 1e4]; };
    const [a, b, e] = px;
    switch (d.kind) {
      case 'trend': if (b) line(a, b); break;
      case 'arrow': if (b) { line(a, b); const ang = Math.atan2(b[1] - a[1], b[0] - a[0]); [-1, 1].forEach(s => seg(b[0], b[1], b[0] - 13 * Math.cos(ang + s * 0.45), b[1] - 13 * Math.sin(ang + s * 0.45))); } break;
      case 'ray': if (b) line(a, far(a, b)); break;
      case 'extended': if (b) line(far(b, a), far(a, b)); break;
      case 'hline': seg(0, a[1], W, a[1]); txt(fmtP(pr[0]), W - 4, a[1] - 5, { kind: 'tag', align: 'right' }); break;
      case 'hray': seg(a[0], a[1], W, a[1]); o.D.push(a); txt(fmtP(pr[0]), W - 4, a[1] - 5, { kind: 'tag', align: 'right' }); break;
      case 'vline': seg(a[0], 0, a[0], H); txt(fmtDate(c, d.pts[0].t), a[0], H - 14); break;
      case 'channel': {
        if (!b) break; line(a, b); if (!e) break;
        const k = Math.abs(b[0] - a[0]) > 1e-6 ? (b[1] - a[1]) / (b[0] - a[0]) : 0, off = e[1] - (a[1] + k * (e[0] - a[0]));
        const a2 = [a[0], a[1] + off], b2 = [b[0], b[1] + off];
        line(a2, b2); seg(a[0], a[1] + off / 2, b[0], b[1] + off / 2, { dash: [5, 5], alpha: 0.6 }); fill([a, b, b2, a2], 0.08); break;
      }
      case 'fib': {
        if (!b) break; const xl = Math.min(a[0], b[0]); let py = null;
        FIB_RET.forEach((r, k) => { const p = pr[1] - (pr[1] - pr[0]) * r, y = c.yOf(p); seg(xl, y, W, y, { color: FIB_COL[k], w: 1 }); if (py != null) fill([[xl, py], [W, py], [W, y], [xl, y]], 0.05, FIB_COL[k], false); py = y; txt(`${r} (${fmtP(p)})`, xl + 4, y - 4, { kind: 'tag', color: FIB_COL[k] }); });
        line(a, b, { dash: [3, 3], alpha: 0.7 }); break;
      }
      case 'fibext': {
        if (!b) break; line(a, b, { dash: [3, 3], alpha: 0.7 }); if (!e) break; line(b, e, { dash: [3, 3], alpha: 0.7 });
        const mv = pr[1] - pr[0]; let py = null;
        FIB_EXT.forEach((r, k) => { const p = pr[2] + mv * r, y = c.yOf(p); seg(e[0], y, W, y, { color: FIB_COL[k], w: 1 }); if (py != null) fill([[e[0], py], [W, py], [W, y], [e[0], y]], 0.05, FIB_COL[k], false); py = y; txt(`${r} (${fmtP(p)})`, e[0] + 4, y - 4, { kind: 'tag', color: FIB_COL[k] }); });
        break;
      }
      case 'fibtime': {
        if (!b) break; const ia = c.idxOfT(d.pts[0].t), unit = c.idxOfT(d.pts[1].t) - ia; if (Math.abs(unit) < 0.5) break;
        FIB_TIME.forEach((f, k) => { const x = c.xOf(ia + unit * f); if (x < -40 || x > W + 40) return; seg(x, 0, x, H, { color: k % 2 ? col : LEVEL, w: 1 }); txt(String(f), x + 3, 13, { kind: 'tag', color: k % 2 ? col : LEVEL }); });
        break;
      }
      case 'fibfan': {
        if (!b) break; seg(a[0], a[1], b[0], a[1], { dash: [3, 3], alpha: 0.5 }); seg(b[0], a[1], b[0], b[1], { dash: [3, 3], alpha: 0.5 });
        FIB_FAN.forEach(r => { const p = pr[1] - (pr[1] - pr[0]) * r, tg = [b[0], c.yOf(p)]; line(a, far(a, tg), { color: r ? LEVEL : col, w: r ? 1 : undefined }); if (r) txt(String(r), b[0] + 4, tg[1] - 4, { kind: 'tag', color: LEVEL }); });
        break;
      }
      case 'gannfan': {
        if (!b) break; const dx = b[0] - a[0], dy = b[1] - a[1]; if (Math.abs(dx) < 1) break;
        GANN.forEach(([r, l]) => { const tg = [a[0] + dx, a[1] + dy * r]; line(a, far(a, tg), { color: r === 1 ? col : LEVEL, w: r === 1 ? undefined : 1 }); txt(l, tg[0] + (dx > 0 ? 4 : -4), tg[1] - 3, { kind: 'tag', color: LEVEL, align: dx > 0 ? 'left' : 'right' }); });
        break;
      }
      case 'pitchfork': {
        if (!b) break; if (!e) { line(a, b); break; }
        const m = [(b[0] + e[0]) / 2, (b[1] + e[1]) / 2], dir = [m[0] - a[0], m[1] - a[1]];
        const fb = far(b, [b[0] + dir[0], b[1] + dir[1]]), fe = far(e, [e[0] + dir[0], e[1] + dir[1]]);
        line(a, far(a, m)); line(b, fb); line(e, fe); line(b, e, { dash: [4, 4], alpha: 0.7 }); fill([b, fb, fe, e], 0.06, null, false); break;
      }
      case 'rect': if (b) { const r = [a, [b[0], a[1]], b, [a[0], b[1]]]; poly(r); fill(r, 0.12); } break;
      case 'ellipse': if (b) { const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2, pts = []; for (let k = 0; k <= 48; k++) { const t = k / 48 * Math.PI * 2; pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); } o.P.push({ pts, s: {} }); fill(pts, 0.1); } break;
      case 'triangle': if (b) { if (!e) line(a, b); else { poly([a, b, e]); fill([a, b, e], 0.12); } } break;
      case 'brush': if (px.length > 1) o.P.push({ pts: px, s: { cap: 'round' } }); break;
      case 'highlighter': if (px.length > 1) o.P.push({ pts: px, s: { cap: 'round', w: 12, alpha: 0.32 } }); break;
      case 'text': txt(d.text || 'Text', a[0], a[1], { kind: 'note' }); break;
      case 'callout': o.D.push(a); if (b) { line(a, b); txt(d.text || 'Note', b[0], b[1], { kind: 'note', align: 'center' }); } break;
      case 'pricelabel': o.D.push(a); seg(a[0], a[1], a[0] + 12, a[1] - 12); txt(fmtP(pr[0]), a[0] + 12, a[1] - 12, { align: 'left' }); break;
      case 'arrowup': case 'arrowdown': {
        const s = d.kind === 'arrowup' ? 1 : -1, x = a[0], y = a[1] + 4 * s;
        fill([[x, y], [x + 8, y + 10 * s], [x + 3, y + 10 * s], [x + 3, y + 22 * s], [x - 3, y + 22 * s], [x - 3, y + 10 * s], [x - 8, y + 10 * s]], 1);
        if (d.text) txt(d.text, x, y + 32 * s); break;
      }
      case 'measure': {
        if (!b) break; const up = pr[1] >= pr[0], cc = up ? UP : DOWN, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        fill([a, [b[0], a[1]], b, [a[0], b[1]]], 0.14, cc); seg(mx, a[1], mx, b[1], { color: cc }); seg(a[0], my, b[0], my, { color: cc });
        const ang = b[1] > a[1] ? 1 : -1; seg(mx, b[1], mx - 5, b[1] - 7 * ang, { color: cc }); seg(mx, b[1], mx + 5, b[1] - 7 * ang, { color: cc });
        const nb = Math.round(c.idxOfT(d.pts[1].t) - c.idxOfT(d.pts[0].t));
        txt(`${up ? '+' : ''}${fmtP(pr[1] - pr[0])} (${pct(pr[0], pr[1])})\n${nb} bars · ${fmtDur(d.pts[1].t - d.pts[0].t)}`, mx, Math.max(a[1], b[1]) + 24, { kind: 'note', align: 'center', color: cc });
        break;
      }
      case 'long': case 'short': {
        if (px.length < 3) break; const [E, S, Tg] = px, xl = Math.min(E[0], S[0]), xr = Math.max(E[0], S[0]), cx = (xl + xr) / 2;
        fill([[xl, E[1]], [xr, E[1]], [xr, Tg[1]], [xl, Tg[1]]], 0.18, UP); fill([[xl, E[1]], [xr, E[1]], [xr, S[1]], [xl, S[1]]], 0.18, DOWN);
        seg(xl, E[1], xr, E[1], { color: '#e8edf3', w: 1 });
        const rr = Math.abs(pr[2] - pr[0]) / (Math.abs(pr[0] - pr[1]) || 1e-9), st = outcome(c, d);
        txt(`Target ${fmtP(pr[2])} (${pct(pr[0], pr[2])})`, cx, Tg[1] + (Tg[1] < E[1] ? -11 : 11), { color: UP });
        txt(`Stop ${fmtP(pr[1])} (${pct(pr[0], pr[1])})`, cx, S[1] + (S[1] > E[1] ? 11 : -11), { color: DOWN });
        txt(`${d.kind === 'long' ? 'Long' : 'Short'} ${fmtP(pr[0])} · R:R ${rr.toFixed(2)}${st ? ' · ' + st : ''}`, cx, E[1] + (S[1] > E[1] ? 12 : -12), { color: '#c9d3df' });
        break;
      }
      case 'elliott': case 'abc': case 'hs': {
        for (let k = 0; k + 1 < px.length; k++) line(px[k], px[k + 1]);
        const seq = SEQ[d.kind];
        d.pts.forEach((q, k) => { const lbl = seq[k]; if (!lbl) return; const prev = d.pts[k - 1], next = d.pts[k + 1], hi = prev ? q.p >= prev.p : next ? q.p >= next.p : true; txt(lbl, px[k][0], px[k][1] + (hi ? -14 : 14)); });
        if (d.kind === 'hs' && px.length === 7) {
          const [n1, n2] = [px[2], px[4]], k = Math.abs(n2[0] - n1[0]) > 1e-6 ? (n2[1] - n1[1]) / (n2[0] - n1[0]) : 0, x0 = px[1][0];
          seg(x0, n1[1] + k * (x0 - n1[0]), W, n1[1] + k * (W - n1[0]), { dash: [6, 4] }); txt('Neckline', x0, n1[1] + k * (x0 - n1[0]) + 14, { kind: 'tag', align: 'left' });
          const i = q => c.idxOfT(q.t), [P2, P4] = [d.pts[2], d.pts[4]], neck = j => P2.p + (P4.p - P2.p) * (j - i(P2)) / ((i(P4) - i(P2)) || 1);
          const tgt = neck(i(d.pts[6])) - (d.pts[3].p - neck(i(d.pts[3]))), y = c.yOf(tgt);
          seg(px[6][0], y, Math.min(W, px[6][0] + 140), y, { dash: [3, 3] }); txt(`Target ${fmtP(tgt)}`, px[6][0] + 4, y - 5, { kind: 'tag', align: 'left' });
        }
        break;
      }
      default: for (let k = 0; k + 1 < px.length; k++) line(px[k], px[k + 1]);
    }
    return o;
  }
  /* Did price reach the target or the stop first, between entry and the right edge of the box? */
  function outcome(c, d) {
    const bars = c.bars, [E, S, Tg] = d.pts, long = d.kind === 'long';
    const i0 = Math.ceil(c.idxOfT(E.t) + 0.01), i1 = Math.min(bars.length - 1, Math.floor(c.idxOfT(S.t)));
    for (let i = i0; i <= i1; i++) {
      const b = bars[i], stop = long ? b.l <= S.p : b.h >= S.p, tgt = long ? b.h >= Tg.p : b.l <= Tg.p;
      if (stop) return 'stop hit'; if (tgt) return 'target hit';
    }
    return i1 >= i0 && i1 < Math.floor(c.idxOfT(S.t)) ? 'open' : '';
  }

  /* ---------- labels ---------- */
  function labelBox(c, t) {
    const ctx = c.ctx;
    if (t.kind === 'note') { ctx.font = '500 13px ' + c.font(); const lines = String(t.t).split('\n'), w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16, hh = lines.length * 17 + 9; return [t.align === 'center' ? t.x - w / 2 : t.x, t.y - hh / 2, w, hh, lines]; }
    ctx.font = '600 11px ' + c.font(); const w = ctx.measureText(t.t).width;
    if (t.kind === 'tag') return [t.align === 'right' ? t.x - w : t.align === 'center' ? t.x - w / 2 : t.x, t.y - 10, w, 13];
    const bw = w + 10; return [t.align === 'left' ? t.x : t.x - bw / 2, t.y - 9, bw, 18];
  }
  function paintLabel(c, t) {
    const ctx = c.ctx, [x, y, w, hh, lines] = labelBox(c, t);
    if (t.kind === 'tag') { ctx.fillStyle = t.color; ctx.fillText(t.t, x, y + 10); return; }
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, hh, t.kind === 'note' ? 6 : 9); else ctx.rect(x, y, w, hh);
    if (t.kind === 'note') { ctx.fillStyle = 'rgba(15,22,32,.94)'; ctx.fill(); ctx.strokeStyle = t.color; ctx.lineWidth = 1.2; ctx.setLineDash([]); ctx.stroke(); ctx.fillStyle = '#e8edf3'; ctx.textBaseline = 'middle'; lines.forEach((l, k) => ctx.fillText(l, x + 8, y + 4.5 + 8.5 + k * 17)); ctx.textBaseline = 'alphabetic'; return; }
    ctx.fillStyle = t.color; ctx.fill(); ctx.fillStyle = '#0b1118'; ctx.textBaseline = 'middle'; ctx.fillText(t.t, x + 5, y + 9.5); ctx.textBaseline = 'alphabetic';
  }

  /* ---------- painting ---------- */
  function paint(c, d, s, selected) {
    const ctx = c.ctx, col = d.color || defColor(c, d.kind), dash = DASH[d.dash] || [], w = d.width || 1.5;
    for (const f of s.F) { ctx.globalAlpha = f.a; ctx.fillStyle = f.color; ctx.beginPath(); f.pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.lineJoin = 'round';
    const stroke = st => { ctx.strokeStyle = st.color || col; ctx.lineWidth = (st.w || w) + (selected && !st.w ? 0.6 : 0); ctx.globalAlpha = st.alpha == null ? 1 : st.alpha; ctx.setLineDash(st.dash || dash); ctx.lineCap = st.cap || 'butt'; };
    for (const [x1, y1, x2, y2, st] of s.L) { stroke(st); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    for (const p of s.P) { stroke(p.s); ctx.beginPath(); p.pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.lineCap = 'butt';
    for (const [x, y] of s.D) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
    for (const t of s.T) paintLabel(c, t);
  }
  function handlePos(c, d) {
    if (d.kind === 'brush' || d.kind === 'highlighter') return [];
    const W = c.L.W, H = c.L.main.h;
    return d.pts.map(q => { let x = c.xOf(c.idxOfT(q.t)), y = c.yOf(q.p); if (d.kind === 'hline') x = Math.max(24, Math.min(W - 24, x)); if (d.kind === 'vline') y = Math.max(24, Math.min(H - 24, y)); return [x, y]; });
  }
  function render(c) {
    const ctx = c.ctx, m = c.L.main;
    const list = c.hideDrawings ? [] : c.drawings.slice(); if (c.pending && c.pending.preview) list.push(c.pending.preview);
    if (!list.length) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, m.y, c.L.W, m.h); ctx.clip();
    for (const d of list) {
      if (!d.pts || !d.pts.length) continue;
      const sel = d.id != null && d.id === c.selId;
      try { paint(c, d, shape(c, d), sel); } catch (err) { continue; }
      if (sel) { const col = d.color || defColor(c, d.kind); handlePos(c, d).forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fillStyle = '#0e141c'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = d.locked ? '#8592a4' : col; ctx.stroke(); }); }
    }
    ctx.restore();
  }

  /* ---------- hit-testing ---------- */
  function distSeg(x, y, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; let t = l2 ? ((x - x1) * dx + (y - y1) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)); }
  function inPoly(x, y, pts) { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
  function hits(c, d, x, y) {
    const s = shape(c, d), tol = Math.max(6, (d.width || 1.5) / 2 + 4);
    if (s.L.some(([x1, y1, x2, y2, st]) => distSeg(x, y, x1, y1, x2, y2) <= Math.max(tol, (st.w || 0) / 2 + 3))) return true;
    if (s.P.some(p => p.pts.some((a, k) => k && distSeg(x, y, p.pts[k - 1][0], p.pts[k - 1][1], a[0], a[1]) <= Math.max(tol, (p.s.w || 0) / 2 + 2)))) return true;
    if (s.F.some(f => f.hit && inPoly(x, y, f.pts))) return true;
    if (s.D.some(([dx, dy]) => Math.hypot(x - dx, y - dy) <= 7)) return true;
    return s.T.some(t => { const [bx, by, bw, bh] = labelBox(c, t); return x >= bx - 2 && x <= bx + bw + 2 && y >= by - 2 && y <= by + bh + 2; });
  }
  function hitDrawing(c, x, y) { for (let k = c.drawings.length - 1; k >= 0; k--) { const d = c.drawings[k]; try { if (hits(c, d, x, y)) return d; } catch (e) { } } return null; }
  function handleAt(c, d, p) { const hp = handlePos(c, d); for (let k = hp.length - 1; k >= 0; k--) if (Math.hypot(hp[k][0] - p.x, hp[k][1] - p.y) <= 9) return k; return -1; }

  /* ---------- history ---------- */
  function commit(c) { c.hist.push(JSON.stringify(c.drawings)); if (c.hist.length > 80) c.hist.shift(); c.redo = []; }
  function changed(c) { c.emit('drawings', c.drawings); showBar(c); c.draw(); }
  function undo(c) { if (!c.hist.length) return false; c.redo.push(JSON.stringify(c.drawings)); c.drawings = JSON.parse(c.hist.pop()); if (!c.drawings.some(d => d.id === c.selId)) c.selId = null; changed(c); return true; }
  function redo(c) { if (!c.redo.length) return false; c.hist.push(JSON.stringify(c.drawings)); c.drawings = JSON.parse(c.redo.pop()); if (!c.drawings.some(d => d.id === c.selId)) c.selId = null; changed(c); return true; }
  function select(c, id) { if (c.selId === id) return; c.selId = id; c.emit('select', id ? c.drawings.find(d => d.id === id) : null); showBar(c); c.draw(); }
  function remove(c, id) { if (!c.drawings.some(d => d.id === id)) return; commit(c); c.drawings = c.drawings.filter(d => d.id !== id); if (c.selId === id) c.selId = null; changed(c); }
  function add(c, d) {
    commit(c); d.id = uid(); c.drawings.push(d); c.selId = d.id; changed(c); c.emit('toolprogress', 0);
    if (!c.keepTool) c.setTool(null, true);
  }
  function update(c, d, patch) {
    commit(c); Object.assign(d, patch);
    ['color', 'width', 'dash'].forEach(k => { if (k in patch && !(k === 'color' && /arrow(up|down)|highlighter/.test(d.kind))) c.dstyle[k] = patch[k]; });
    changed(c);
  }

  /* ---------- placing points ---------- */
  function makePoint(c, p, kind, e) {
    const ir = Math.round(c.iOf(Math.min(p.x, c.L.W))); let q = { t: c.tAt(ir), p: c.snap(ir, p.y) };
    if (TOOLS[kind] && TOOLS[kind].swing && c.opts.magnet !== false) { const sw = c.swingSnap(ir, p.y); if (sw) q = { t: c.tAt(sw.i), p: sw.p }; }
    if (e && e.shiftKey && c.pending && c.pending.pts.length && /^(trend|ray|extended|arrow)$/.test(kind)) q.p = c.pending.pts[c.pending.pts.length - 1].p;
    return q;
  }
  function preview(c, p, e) {
    const pd = c.pending; if (!pd || TOOLS[pd.kind].n === 0) return;
    const n = nOf(c, pd.kind), pts = pd.pts.length < n ? pd.pts.concat([makePoint(c, p, pd.kind, e)]) : pd.pts;
    pd.preview = { kind: pd.kind, pts: build(c, pd.kind, pts), color: defColor(c, pd.kind), width: c.dstyle.width, dash: c.dstyle.dash, text: TOOLS[pd.kind].text ? '…' : undefined };
  }
  function finalize(c) {
    const pd = c.pending; if (!pd) return; c.pending = null;
    let pts = pd.pts.filter((q, k) => !k || q.t !== pd.pts[k - 1].t || q.p !== pd.pts[k - 1].p); // drop double-click duplicates
    const n = nOf(c, pd.kind); if (n) pts = pts.slice(0, n);
    const min = TOOLS[pd.kind].min || n || 2;
    if (pts.length < Math.min(min, n || 2)) { c.emit('toolprogress', 0); c.draw(); return; }
    const d = { kind: pd.kind, pts: build(c, pd.kind, pts), color: defColor(c, pd.kind), width: c.dstyle.width, dash: c.dstyle.dash };
    if (TOOLS[pd.kind].text) { c.emit('toolprogress', 0); c.draw(); askText(c, '', t => { if (t) add(c, Object.assign(d, { text: t })); else if (!c.keepTool) c.setTool(null, true); }); return; }
    add(c, d);
  }
  function askText(c, initial, done) {
    if (!G.U.modal) { done(window.prompt('Text', initial || '')); return; }
    const ta = h('textarea', { rows: 3, 'aria-label': 'Text', style: { width: '100%', font: 'inherit', background: 'var(--panel)', color: 'var(--ink)', border: '1px solid var(--line-2)', borderRadius: '8px', padding: '8px' } });
    ta.value = initial || '';
    const close = G.U.modal(initial ? 'Edit text' : 'Add text', ta, cl => [h('button', { class: 'btn ghost', onclick: () => { cl(); done(null); } }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { cl(); done(ta.value.trim()); } }, 'Save')]);
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); close(); done(ta.value.trim()); } });
    setTimeout(() => { ta.focus(); ta.select(); }, 40);
  }

  /* ---------- pointer handlers called by PriceChart ---------- */
  function down(c, e, p) {
    if (e.button === 2) return false;
    if (p.x > c.L.W || p.y > c.L.main.y + c.L.main.h) { if (c.selId && !c.tool) select(c, null); return false; }
    if (c.tool) {
      const kind = c.tool, q = makePoint(c, p, kind, e);
      if (TOOLS[kind].n === 0) { c.pending = { kind, pts: [q] }; c.pending.preview = { kind, pts: c.pending.pts, color: defColor(c, kind), width: c.dstyle.width, dash: c.dstyle.dash }; return { mode: 'brush' }; }
      if (!c.pending) { c.pending = { kind, pts: [q] }; preview(c, p, e); c.emit('toolprogress', 1); return { mode: 'place', fresh: true }; }
      return { mode: 'place', fresh: false };
    }
    if (c.opts.editable === false || c.hideDrawings) return false;
    const sel = c.drawings.find(d => d.id === c.selId);
    if (sel && !sel.locked) { const k = handleAt(c, sel, p); if (k >= 0) return { mode: 'handle', d: sel, k, orig: clone(sel.pts) }; }
    const d = hitDrawing(c, p.x, p.y);
    if (d) { select(c, d.id); return d.locked ? { mode: 'select' } : { mode: 'move', d, orig: clone(d.pts), x0: p.x, y0: p.y }; }
    if (c.selId) select(c, null);
    return false;
  }
  function move(c, e, p, own, moved) {
    if (own.mode === 'brush') { const pts = c.pending.pts, last = pts[pts.length - 1], lx = c.xOf(c.idxOfT(last.t)), ly = c.yOf(last.p); if (Math.hypot(p.x - lx, p.y - ly) > 3) pts.push({ t: c.tAt(c.iOf(p.x)), p: c.pOf(p.y) }); return; }
    if (own.mode === 'place') { preview(c, p, e); return; }
    if (!moved) return;
    if (!own.started) { commit(c); own.started = true; }
    if (own.mode === 'handle') {
      const d = own.d, k = own.k, q = makePoint(c, p, d.kind, null), pts = clone(own.orig);
      if (d.kind === 'hline') pts[0].p = q.p;
      else if (d.kind === 'vline') pts[0].t = q.t;
      else if ((d.kind === 'long' || d.kind === 'short') && k > 0) { pts[k].p = q.p; if (c.idxOfT(q.t) > c.idxOfT(pts[0].t) + 1) pts[1].t = pts[2].t = q.t; }
      else pts[k] = q;
      d.pts = pts;
    } else if (own.mode === 'move') {
      const di = Math.round(c.iOf(p.x) - c.iOf(own.x0)), p0 = c.pOf(own.y0), p1 = c.pOf(p.y), lg = c.opts.log && p0 > 0 && p1 > 0;
      own.d.pts = own.orig.map(q => ({ t: c.tAt(c.idxOfT(q.t) + di), p: lg ? q.p * p1 / p0 : q.p + (p1 - p0) }));
    }
  }
  function up(c, e, p, own, moved) {
    if (own.mode === 'brush') { if (c.pending && c.pending.pts.length > 1) finalize(c); else c.pending = null; return; }
    if (own.mode === 'place') {
      const pd = c.pending; if (!pd) return; const n = nOf(c, pd.kind);
      if (!(own.fresh && !moved)) pd.pts.push(makePoint(c, p, pd.kind, e));
      if (pd.pts.length >= n) finalize(c); else { c.emit('toolprogress', pd.pts.length); preview(c, p, e); }
      return;
    }
    if ((own.mode === 'handle' || own.mode === 'move') && own.started) changed(c);
  }
  function hover(c, e, p) {
    if (c.tool) { if (c.pending) preview(c, p, e); c.canvas.style.cursor = 'crosshair'; return; }
    if (c.opts.editable === false || c.hideDrawings || !c.drawings.length) { c.canvas.style.cursor = ''; return; }
    const sel = c.drawings.find(d => d.id === c.selId);
    if (sel && !sel.locked && handleAt(c, sel, p) >= 0) { c.canvas.style.cursor = 'move'; return; }
    c.canvas.style.cursor = p.x <= c.L.W && hitDrawing(c, p.x, p.y) ? 'pointer' : '';
  }
  function dblclick(c, p) {
    if (c.pending && (TOOLS[c.pending.kind].min)) { finalize(c); return true; }
    const sel = c.drawings.find(d => d.id === c.selId);
    if (sel && TOOLS[sel.kind] && TOOLS[sel.kind].text && !sel.locked && hits(c, sel, p.x, p.y)) { askText(c, sel.text, t => { if (t) update(c, sel, { text: t }); }); return true; }
    return !!(sel && hits(c, sel, p.x, p.y));
  }
  function key(c, e) {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.shiftKey ? redo(c) : undo(c); return true; }
    if (mod && k === 'y') { redo(c); return true; }
    if (e.key === 'Enter' && c.pending) { finalize(c); return true; }
    if (e.key === 'Escape') { if (c.pending) { c.pending = null; c.emit('toolprogress', 0); } else if (c.tool) c.setTool(null, true); else if (c.selId) select(c, null); else return false; c.draw(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && c.selId) { const d = c.drawings.find(x => x.id === c.selId); if (d && !d.locked) remove(c, c.selId); return true; }
    return false;
  }

  /* ---------- floating settings bar for the selected drawing ---------- */
  const WIDTHS = [1, 1.5, 2.5];
  function showBar(c) {
    const d = c.drawings.find(x => x.id === c.selId);
    if (!d || c.opts.editBar === false || c.tool) { if (c.bar) c.bar.hidden = true; return; }
    if (!c.bar) {
      if (getComputedStyle(c.el).position === 'static') c.el.style.position = 'relative';
      c.bar = h('div', { class: 'dbar', role: 'toolbar', 'aria-label': 'Selected drawing' });
      ['pointerdown', 'wheel', 'dblclick'].forEach(ev => c.bar.addEventListener(ev, e => e.stopPropagation()));
      c.el.append(c.bar);
    }
    const col = d.color || defColor(c, d.kind), btn = (title, content, onclick, pressed) => h('button', { type: 'button', title, 'aria-label': title, 'aria-pressed': pressed == null ? null : String(pressed), onclick }, content);
    const line = (w, dash) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('width', 22); s.setAttribute('height', 14); s.innerHTML = `<line x1="2" y1="7" x2="20" y2="7" stroke="currentColor" stroke-width="${w}" stroke-dasharray="${(DASH[dash] || []).join(' ')}" stroke-linecap="round"/>`; return s; };
    const fixedColor = d.kind === 'measure' || d.kind === 'long' || d.kind === 'short';
    c.bar.hidden = false; c.bar.title = (TOOLS[d.kind] || { name: 'Drawing' }).name;
    c.bar.replaceChildren(...[
      fixedColor ? h('span', { class: 'dbar-name' }, (TOOLS[d.kind] || { name: 'Drawing' }).name) : null,
      fixedColor ? null : h('span', { class: 'dbar-grp', role: 'group', 'aria-label': 'Colour' }, COLORS.map(cc => h('button', { type: 'button', class: 'sw', title: 'Colour', 'aria-label': 'Colour ' + cc, 'aria-pressed': String(cc === col), style: { background: cc }, onclick: () => update(c, d, { color: cc }) }))),
      fixedColor ? null : h('span', { class: 'dbar-grp', role: 'group', 'aria-label': 'Line width' }, WIDTHS.map(w => btn('Line width ' + w, line(w, 'solid'), () => update(c, d, { width: w }), (d.width || 1.5) === w))),
      fixedColor ? null : h('span', { class: 'dbar-grp', role: 'group', 'aria-label': 'Line style' }, ['solid', 'dash', 'dot'].map(s => btn({ solid: 'Solid line', dash: 'Dashed line', dot: 'Dotted line' }[s], line(1.6, s), () => update(c, d, { dash: s }), (d.dash || 'solid') === s))),
      h('span', { class: 'dbar-grp' },
        TOOLS[d.kind] && TOOLS[d.kind].text || /arrow(up|down)/.test(d.kind) ? btn('Edit text', icon('text', 16), () => askText(c, d.text, t => { if (t != null) update(c, d, { text: t }); })) : null,
        btn(d.locked ? 'Unlock' : 'Lock (stop accidental moves)', icon(d.locked ? 'lock' : 'unlock', 16), () => update(c, d, { locked: !d.locked }), !!d.locked),
        btn('Duplicate', icon('copy', 16), () => { const cp = JSON.parse(JSON.stringify(d)); cp.pts = cp.pts.map(q => ({ t: c.tAt(c.idxOfT(q.t) + 5), p: q.p })); cp.locked = false; add(c, cp); }),
        btn('Delete (Del)', icon('trash', 16), () => remove(c, d.id)))].filter(Boolean));
  }

  G.Drawings = { TOOLS, GROUPS, COLORS, normalize, render, down, move, up, hover, dblclick, key, undo, redo, remove, select, showBar, commit, changed, finalize };
})(window);
