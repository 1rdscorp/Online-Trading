/* Small shared helpers: DOM builder, storage, formatting, toasts. */
(function (G) {
  'use strict';
  /* h('div', {class:'x', onclick: fn}, child, [children], 'text') */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = c => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c))); };
    kids.forEach(add);
    return el;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* **bold**, *italic* inline formatting on escaped text */
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/`(.+?)`/g, '<code>$1</code>');
  const store = (() => {
    let ok = false; const mem = {};
    try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); ok = true; } catch (e) { }
    return {
      get(k, d) { try { if (ok) { const v = localStorage.getItem('tl.' + k); return v == null ? d : JSON.parse(v); } } catch (e) { } return k in mem ? mem[k] : d; },
      set(k, v) { mem[k] = v; try { if (ok) localStorage.setItem('tl.' + k, JSON.stringify(v)); } catch (e) { } },
      del(k) { delete mem[k]; try { if (ok) localStorage.removeItem('tl.' + k); } catch (e) { } },
      ok
    };
  })();
  const fmt = {
    price: v => G.PriceChart ? G.PriceChart.fmtP(v) : String(v),
    pct: (v, d = 2) => v == null || !isFinite(v) ? '–' : (v >= 0 ? '+' : '') + v.toFixed(d) + '%',
    money: v => v == null || !isFinite(v) ? '–' : (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }),
    big: v => { if (v == null || !isFinite(v)) return '–'; const a = Math.abs(v); return a >= 1e12 ? (v / 1e12).toFixed(2) + 'T' : a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0); },
    day: t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), // for bar dates, which are UTC
    date: t => { const d = new Date(t); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); },
    ago: t => { const s = (Date.now() - t) / 1000; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }
  };
  const tone = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
  function toast(msg, kind) {
    let w = document.querySelector('.toasts'); if (!w) { w = h('div', { class: 'toasts', 'aria-live': 'polite' }); document.body.appendChild(w); }
    const t = h('div', { class: 'toast ' + (kind || '') }, msg); w.appendChild(t); setTimeout(() => t.remove(), 3800);
  }
  function modal(title, body, actions) {
    const bg = h('div', { class: 'modal-bg', onclick: e => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'modal-head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, '×')), body, actions ? h('div', { class: 'modal-actions' }, actions(close)) : null);
    bg.appendChild(box); document.body.appendChild(bg);
    const f = box.querySelector('input,select,button.primary'); if (f) setTimeout(() => f.focus(), 30);
    return close;
  }
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const shuffle = (a, r = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ICONS = {
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2', book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Zm2 14h13', chart: 'M4 19V5m0 14h16M8 15l3-4 3 2 5-6', candle: 'M8 3v4m0 10v4M6 7h4v10H6zM16 5v3m0 8v5m-2-13h4v8h-4z', trend: 'M3 17l6-6 4 4 8-8m0 0h-5m5 0v5', pattern: 'M3 18l4-9 3 5 4-10 3 7 4-5', gap: 'M4 16h4v-5H4zm12-4h4V6h-4zM6 11V7m0 9v3m12-13V3m0 9v5', average: 'M3 15c4-8 7 3 10-3s5-5 8-6M3 19c4-5 7 1 10-2s5-3 8-4', bands: 'M3 8c5-4 9 4 18-2M3 16c5-4 9 4 18-2M3 12c5-4 9 4 18-2', oscillator: 'M3 12h3l3-7 4 14 3-7h5', wave: 'M3 18l3-7 2 3 4-10 2 5 3-3 4 9', volume: 'M5 20v-6m4 6V9m4 11v-8m4 8V5m4 15v-4', lab: 'M9 3h6m-5 0v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3', robot: 'M6 9h12v9H6zM12 5v4m-3 4h.01M15 13h.01M9 17h6M4 12v3m16-3v3', option: 'M4 18h4l8-12h4M4 6h4l2 3m4 6 2 3h4', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-3-6c0 1 1 2 3 2s3-1 3-2-1-2-3-2-3-1-3-2 1-2 3-2 3 1 3 2m-3-4v2m0 10v2', etf: 'M4 6h16M4 12h16M4 18h10', brain: 'M12 5a3 3 0 0 0-5 1 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 5 2V5Zm0 0a3 3 0 0 1 5 1 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-5 2', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6 6 18', play: 'M7 5v14l11-7z', target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z', pencil: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', trash: 'M5 7h14M10 7V4h4v3m-7 0 1 13h8l1-13', refresh: 'M20 11a8 8 0 1 0-2 6m2-6V5m0 6h-6', bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zm4 4h4', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', flame: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1 2 2 3 3 3 0-3-1-5 0-7Z', grad: 'M12 4 2 9l10 5 10-5-10-5Zm-6 7v5c2 2 4 3 6 3s4-1 6-3v-5'
  };
  const icon = (name, size = 18) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name] || ICONS.chart); s.appendChild(p); return s; };
  G.U = { h, esc, md, store, fmt, tone, toast, modal, debounce, shuffle, icon, ICONS };
})(window);
