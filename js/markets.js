/* Markets terminal: live charts, indicators, drawing tools, watchlists, notes, alerts. */
(function (G) {
  'use strict';
  const { h, store, fmt, icon, toast, modal, esc } = G.U;
  const D = G.Data;
  const keyOf = s => s.type + ':' + s.symbol;
  const DEFAULT_LISTS = [
    { id: 'main', name: 'My watchlist', items: [{ type: 'crypto', symbol: 'BTC', name: 'Bitcoin' }, { type: 'crypto', symbol: 'ETH', name: 'Ethereum' }, { type: 'crypto', symbol: 'SOL', name: 'Solana' }, { type: 'stock', symbol: 'AAPL', name: 'Apple Inc.' }, { type: 'stock', symbol: 'QQQ', name: 'Invesco QQQ (Nasdaq-100)' }, { type: 'stock', symbol: 'SPY', name: 'SPDR S&P 500 ETF' }, { type: 'stock', symbol: 'NVDA', name: 'NVIDIA Corp.' }] },
    { id: 'crypto', name: 'Crypto majors', items: ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'ADA', 'DOGE', 'AVAX', 'LINK', 'DOT'].map(s => ({ type: 'crypto', symbol: s, name: D.coinName(s) })) }
  ];
  const DEFAULT_STUDIES = [{ id: 'sma', p: { n: 50 } }, { id: 'sma', p: { n: 200 } }, { id: 'bb', p: { n: 20, k: 2 } }, { id: 'rsi', p: { n: 14 } }];
  const st = {
    get lists() { return store.get('lists', DEFAULT_LISTS); }, set lists(v) { store.set('lists', v); },
    get listId() { return store.get('listId', 'main'); }, set listId(v) { store.set('listId', v); },
    get sym() { return store.get('sym', DEFAULT_LISTS[0].items[0]); }, set sym(v) { store.set('sym', v); },
    get tf() { const v = store.get('tf', '1d'); return G.Data.TF[v] ? v : '1d'; }, set tf(v) { store.set('tf', v); },
    get studies() { return store.get('studies', DEFAULT_STUDIES); }, set studies(v) { store.set('studies', v); },
    get ctype() { return store.get('ctype', 'candle'); }, set ctype(v) { store.set('ctype', v); },
    get log() { return store.get('log', false); }, set log(v) { store.set('log', v); },
    get notes() { return store.get('notes', {}); }, set notes(v) { store.set('notes', v); },
    get alerts() { return store.get('alerts', []); }, set alerts(v) { store.set('alerts', v); },
    get recent() { return store.get('recent', []); }, set recent(v) { store.set('recent', v); }
  };
  let ui = null, timers = [], quotes = new Map();
  const curList = () => st.lists.find(l => l.id === st.listId) || st.lists[0];
  const inAnyList = s => st.lists.some(l => l.items.some(i => keyOf(i) === keyOf(s)));

  function addToList(sym, listId) {
    const lists = st.lists, l = lists.find(x => x.id === (listId || st.listId)) || lists[0];
    if (!l.items.some(i => keyOf(i) === keyOf(sym))) { l.items.push({ type: sym.type, symbol: sym.symbol, name: sym.name || sym.symbol }); st.lists = lists; toast(`${sym.symbol} saved to ${l.name}`, 'good'); }
    renderList(); updateStar(); refreshQuotes();
  }
  function removeFromList(sym, listId) { const lists = st.lists, l = lists.find(x => x.id === (listId || st.listId)); if (!l) return; l.items = l.items.filter(i => keyOf(i) !== keyOf(sym)); st.lists = lists; renderList(); updateStar(); }

  /* ---------- view ---------- */
  function view(el) {
    stop();
    const side = h('aside', { class: 'mk-side', 'aria-label': 'Watchlist' });
    const center = h('section', { class: 'mk-center', 'aria-label': 'Chart' });
    const right = h('aside', { class: 'mk-right', 'aria-label': 'Analysis' });
    el.append(h('div', { class: 'mk' }, side, center, right));
    ui = { side, center, right };
    // side
    const sel = h('select', { 'aria-label': 'Choose watchlist', onchange: e => { if (e.target.value === '__new') { newList(); return; } st.listId = e.target.value; renderList(); refreshQuotes(); } });
    ui.listSel = sel; ui.wl = h('div', { class: 'wl', role: 'list' });
    ui.movers = h('div', { class: 'side-f' });
    side.append(h('div', { class: 'side-h' }, sel, h('button', { class: 'btn small ghost', title: 'Manage watchlists', onclick: () => location.hash = '#saved' }, 'Manage')), ui.wl, ui.movers);
    // center
    ui.head = h('div', { class: 'sym-head' });
    ui.toolbar = h('div', { class: 'toolbar' });
    ui.chips = h('div', { class: 'studies' });
    ui.legend = h('div', { class: 'legend chart-legend' });
    ui.banner = h('div');
    ui.box = h('div', { class: 'chart-box' });
    ui.rail = h('div', { class: 'drail', role: 'toolbar', 'aria-label': 'Drawing tools', 'aria-orientation': 'vertical' });
    center.append(ui.head, ui.toolbar, ui.chips, ui.legend, ui.banner, h('div', { class: 'chart-row' }, ui.rail, ui.box));
    ui.chart = G.Demos.mkChart(ui.box, { type: st.ctype, log: st.log, fitBars: 180, label: 'Price chart', elliottLen: 9, magnet: store.get('magnet', true) });
    ui.chart.keepTool = store.get('drawKeep', false);
    ui.toolHint = h('div', { class: 'chart-hint', hidden: true, 'aria-live': 'polite' }); ui.box.append(ui.toolHint);
    ui.chart.on('crosshair', hv => drawLegend(hv));
    // drawings belong to the symbol and show on every interval
    ui.chart.on('drawings', d => store.set('draw.' + keyOf(st.sym), d.map(({ id, ...x }) => x)));
    ui.chart.on('tool', t => { syncRail(t); toolHint(t, 0); });
    ui.chart.on('toolprogress', n => toolHint(ui.chart.tool, n));
    ui.keys = e => drawKeys(e); document.addEventListener('keydown', ui.keys);
    // right
    ui.tabs = h('div', { class: 'tabs', role: 'tablist' }); ui.pane = h('div', { class: 'pane' });
    right.append(ui.tabs, ui.pane);
    buildToolbar(); renderList(); renderMovers(); renderTabs('analysis');
    load(st.sym);
    timers.push(setInterval(() => refreshQuotes(), 30000));
    timers.push(setInterval(() => { if (document.visibilityState === 'visible' && ui && st.sym.type === 'crypto') load(st.sym, { quiet: true, force: true }); }, 20000));
    refreshQuotes();
  }
  function stop() { timers.forEach(clearInterval); timers = []; if (ui && ui.keys) document.removeEventListener('keydown', ui.keys); ui = null; }

  function buildToolbar() {
    const tb = ui.toolbar; tb.replaceChildren();
    // Timeframe dropdown, 5 minutes to 6 months, grouped by unit
    const groups = new Map(); Object.entries(D.TF).forEach(([k, v]) => { if (!groups.has(v.group)) groups.set(v.group, []); groups.get(v.group).push([k, v]); });
    const tfSel = h('select', { 'aria-label': 'Time interval', title: 'Time interval (one candle =)', onchange: e => { st.tf = e.target.value; load(st.sym); } },
      [...groups].map(([g, list]) => h('optgroup', { label: g }, list.map(([k, v]) => h('option', { value: k, selected: st.tf === k }, v.name)))));
    const tfs = h('label', { class: 'tf-select' }, icon('clock', 16), tfSel);
    const types = h('div', { class: 'seg', role: 'group', 'aria-label': 'Chart type' });
    [['candle', 'Candles'], ['hollow', 'Hollow'], ['ohlc', 'Bars'], ['line', 'Line'], ['area', 'Area']].forEach(([k, l]) => types.append(h('button', { 'aria-pressed': String(st.ctype === k), onclick: () => { st.ctype = k; ui.chart.setOption('hollow', k === 'hollow'); ui.chart.setType(k === 'hollow' ? 'candle' : k); [...types.children].forEach(b => b.setAttribute('aria-pressed', String(b.textContent === l))); } }, l)));
    ui.chart.setOption('hollow', st.ctype === 'hollow'); ui.chart.setType(st.ctype === 'hollow' ? 'candle' : st.ctype);
    const ind = h('button', { class: 'btn small', onclick: e => studyMenu(e.currentTarget) }, icon('chart', 16), 'Indicators');
    buildRail();
    tb.append(tfs, types, ind, h('span', { class: 'sep' }),
      h('button', { class: 'btn small ghost', 'aria-pressed': String(st.log), title: 'Logarithmic price scale', onclick: e => { st.log = !st.log; e.currentTarget.setAttribute('aria-pressed', String(st.log)); ui.chart.setOption('log', st.log); } }, 'Log'),
      h('button', { class: 'btn small ghost', title: 'Fit chart', onclick: () => ui.chart.fit() }, 'Fit'),
      h('button', { class: 'btn small ghost', title: 'Reload prices', onclick: () => load(st.sym, { force: true }) }, icon('refresh', 16)));
  }
  /* ---------- drawing tools rail ---------- */
  function loadDrawings(sym) {
    const k = 'draw.' + keyOf(sym); let d = store.get(k, null);
    if (d == null) { // drawings used to be saved per interval: merge them once
      d = []; try { Object.keys(localStorage).filter(x => x.startsWith('tl.' + k + '.')).forEach(x => { d = d.concat(JSON.parse(localStorage.getItem(x)) || []); }); } catch (e) { }
      if (d.length) store.set(k, d);
    }
    return d;
  }
  function toolHint(t, n) {
    if (!ui || !ui.toolHint) return; const T = G.Drawings.TOOLS[t];
    ui.toolHint.textContent = !T ? '' : T.name + ': ' + T.hint + (n && T.n > 1 ? `  (point ${n + 1} of ${t === 'elliott' ? '6–9' : T.n})` : '') + '  Esc cancels.';
    ui.toolHint.hidden = !T;
  }
  function railBtn(title, ic, onclick, extra) { return h('button', Object.assign({ type: 'button', class: 'rb', title, 'aria-label': title, onclick }, extra), icon(ic, 18)); }
  function buildRail() {
    const R = ui.rail, DR = G.Drawings, last = store.get('drawLast', {}); R.replaceChildren(); ui.railBtns = [];
    const cur = railBtn('Cursor: select, move and edit drawings (Esc)', 'cursor', () => ui.chart.setTool(null), { 'aria-pressed': 'true', 'data-tool': '' });
    R.append(cur); ui.railBtns.push(cur);
    DR.GROUPS.forEach(([g, gname]) => {
      const list = Object.keys(DR.TOOLS).filter(k => DR.TOOLS[k].group === g), k0 = list.includes(last[g]) ? last[g] : list[0];
      const main = railBtn(DR.TOOLS[k0].name, 'd-' + k0, () => pickTool(main.dataset.tool), { 'aria-pressed': 'false', 'data-tool': k0 });
      main.addEventListener('contextmenu', e => { e.preventDefault(); toolMenu(main, g, gname); });
      const more = h('button', { type: 'button', class: 'rb-more', title: gname, 'aria-label': 'More ' + gname.toLowerCase(), 'aria-haspopup': 'menu', onclick: () => toolMenu(main, g, gname) }, h('span', { 'aria-hidden': 'true' }));
      R.append(h('div', { class: 'rgrp' }, main, more)); ui.railBtns.push(main);
    });
    const tog = (title, ic, on, fn) => { const b = railBtn(title, ic, () => { const v = fn(); b.setAttribute('aria-pressed', String(v)); }, { 'aria-pressed': String(on) }); return b; };
    const hide = railBtn('Hide all drawings', 'eye', () => { ui.chart.hideDrawings = !ui.chart.hideDrawings; hide.setAttribute('aria-pressed', String(ui.chart.hideDrawings)); hide.replaceChildren(icon(ui.chart.hideDrawings ? 'eyeoff' : 'eye', 18)); hide.title = ui.chart.hideDrawings ? 'Show drawings' : 'Hide all drawings'; ui.chart.selId = null; DR.showBar(ui.chart); ui.chart.draw(); }, { 'aria-pressed': 'false' });
    R.append(h('span', { class: 'rsep' }),
      tog('Magnet: snap points to open, high, low and close', 'magnet', ui.chart.opts.magnet !== false, () => { const v = ui.chart.opts.magnet === false; ui.chart.opts.magnet = v; store.set('magnet', v); return v; }),
      tog('Keep drawing: stay in the tool after each drawing', 'pencil', ui.chart.keepTool, () => { ui.chart.keepTool = !ui.chart.keepTool; store.set('drawKeep', ui.chart.keepTool); return ui.chart.keepTool; }),
      hide,
      h('span', { class: 'rsep' }),
      railBtn('Undo (Ctrl+Z)', 'undo', () => ui.chart.undoDrawing()),
      railBtn('Redo (Ctrl+Shift+Z)', 'redo', () => ui.chart.redoDrawing()),
      railBtn('Remove all drawings on this symbol', 'trash', () => { if (!ui.chart.drawings.length) return; ui.chart.clearDrawings(); toast('Drawings removed. Undo (Ctrl+Z) brings them back.'); }));
  }
  function pickTool(k) { if (!ui) return; ui.chart.setTool(ui.chart.tool === k ? null : k); ui.chart.canvas.focus({ preventScroll: true }); }
  function syncRail(t) {
    if (!ui || !ui.railBtns) return;
    ui.railBtns.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.tool || null) === (t || null))));
  }
  function toolMenu(main, g, gname) {
    document.querySelectorAll('.menu').forEach(m => m.remove());
    const DR = G.Drawings, r = main.getBoundingClientRect(), narrow = innerWidth < 1000;
    const menu = h('div', { class: 'menu tool-menu', role: 'menu', 'aria-label': gname, style: narrow ? { left: Math.max(8, Math.min(r.left, innerWidth - 280)) + 'px', top: (r.bottom + 6 + scrollY) + 'px' } : { left: (r.right + 22) + 'px', top: (r.top + scrollY) + 'px' } }, h('h5', null, gname));
    Object.keys(DR.TOOLS).filter(k => DR.TOOLS[k].group === g).forEach(k => menu.append(h('button', { class: 'mi', role: 'menuitem', 'aria-current': String(ui.chart.tool === k), onclick: () => {
      const last = store.get('drawLast', {}); last[g] = k; store.set('drawLast', last);
      main.dataset.tool = k; main.title = DR.TOOLS[k].name; main.setAttribute('aria-label', DR.TOOLS[k].name); main.replaceChildren(icon('d-' + k, 18));
      menu.remove(); ui.chart.setTool(k); ui.chart.canvas.focus({ preventScroll: true });
    } }, icon('d-' + k, 18), h('span', null, DR.TOOLS[k].name), DR.TOOLS[k].key ? h('kbd', null, 'Alt+' + DR.TOOLS[k].key.toUpperCase()) : null)));
    document.body.append(menu);
    const fr = menu.getBoundingClientRect(); if (fr.bottom > innerHeight - 8) menu.style.top = Math.max(8 + scrollY, innerHeight - fr.height - 8 + scrollY) + 'px';
    menu.querySelector('.mi').focus();
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('pointerdown', off); } }));
    menu.addEventListener('keydown', e => { if (e.key === 'Escape') { menu.remove(); main.focus(); } });
  }
  function drawKeys(e) { // Alt+letter shortcuts for common tools; the chart itself handles Esc, Delete, Enter and undo
    if (!ui || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('.modal-bg')) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = Object.keys(G.Drawings.TOOLS).find(x => G.Drawings.TOOLS[x].key === e.key.toLowerCase() || 'Key' + (G.Drawings.TOOLS[x].key || '').toUpperCase() === e.code);
      if (k) { e.preventDefault(); ui.chart.setTool(k); ui.chart.canvas.focus({ preventScroll: true }); }
      return;
    }
    if (e.target === ui.chart.canvas || e.target.closest('.menu, .dbar')) return; // the chart handles its own keys when focused
    if (G.Drawings.key(ui.chart, e)) e.preventDefault();
  }
  function studyMenu(anchor) {
    document.querySelectorAll('.menu').forEach(m => m.remove());
    const r = anchor.getBoundingClientRect(), menu = h('div', { class: 'menu', style: { left: Math.min(r.left, innerWidth - 340) + 'px', top: (r.bottom + 6 + scrollY) + 'px' } });
    const active = st.studies, groups = {};
    G.Studies.CATALOG.forEach(s => (groups[s.group] = groups[s.group] || []).push(s));
    menu.append(h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', padding: '4px 6px 8px' } }, h('span', { class: 'muted', style: { fontSize: '13px', width: '100%' } }, 'Presets'),
      [['Trend', [{ id: 'sma', p: { n: 50 } }, { id: 'sma', p: { n: 200 } }, { id: 'adx' }]], ['Bollinger method', [{ id: 'bb' }, { id: 'pctb' }, { id: 'bw' }, { id: 'mfi' }]], ['Momentum', [{ id: 'ema', p: { n: 21 } }, { id: 'rsi' }, { id: 'macd' }]], ['Elliott & Fib', [{ id: 'elliott' }, { id: 'rsi' }]], ['Ichimoku', [{ id: 'ichimoku' }]], ['Volume', [{ id: 'vwap' }, { id: 'midas' }, { id: 'obv' }]], ['Clear', []]].map(([n, list]) => h('button', { class: 'chip', onclick: () => { st.studies = list; menu.remove(); refreshStudies(); } }, n))));
    Object.entries(groups).forEach(([g, list]) => { menu.append(h('h5', null, g)); list.forEach(s => { const n = active.filter(a => a.id === s.id).length; menu.append(h('button', { class: 'mi', onclick: () => { st.studies = st.studies.concat({ id: s.id, p: G.Studies.defaults(s.id) }); refreshStudies(); menu.remove(); } }, h('span', null, s.name), n ? h('span', { class: 'on' }, '✓ ' + (n > 1 ? n : 'on')) : null)); }); });
    document.body.append(menu);
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('pointerdown', off); } }));
  }
  function editStudy(idx) {
    const list = st.studies, s = list[idx], def = G.Studies.byId[s.id], p = Object.assign(G.Studies.defaults(s.id), s.p);
    if (!def.params.length) { toast(def.name + ' has no settings'); return; }
    const form = h('div', { class: 'param-form' }, def.params.map(q => h('div', { class: 'row' }, h('label', { for: 'sp-' + q.k }, q.label), h('input', { id: 'sp-' + q.k, type: 'number', value: p[q.k], min: q.min, max: q.max, step: q.step || 1 }))));
    modal(def.name, h('div', null, def.lesson ? h('p', { class: 'lead' }, 'Learn more in the ', h('a', { href: '#module-' + def.lesson, onclick: () => document.querySelector('.modal-bg').remove() }, 'course module'), '.') : null, form), close => [h('button', { class: 'btn ghost', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { def.params.forEach(q => { const v = parseFloat(form.querySelector('#sp-' + q.k).value); if (isFinite(v)) p[q.k] = Math.max(q.min, Math.min(q.max, v)); }); const l = st.studies; l[idx] = { id: s.id, p }; st.studies = l; refreshStudies(); close(); } }, 'Apply')]);
  }
  function renderChips() {
    ui.chips.replaceChildren(...st.studies.map((s, i) => { const d = G.Studies.byId[s.id]; if (!d) return ''; return h('span', { class: 'chip' }, h('span', { class: 'lb', title: 'Edit settings', onclick: () => editStudy(i) }, G.Studies.label({ id: s.id, p: Object.assign(G.Studies.defaults(s.id), s.p) })), h('button', { 'aria-label': 'Remove ' + d.name, onclick: () => { const l = st.studies; l.splice(i, 1); st.studies = l; refreshStudies(); } }, '×')); }),
      st.studies.length ? '' : h('span', { class: 'muted', style: { fontSize: '13px' } }, 'No indicators. Use Indicators to add moving averages, Bollinger Bands, RSI, Elliott waves and more.'));
  }
  let lastBuild = null;
  function refreshStudies() {
    if (!ui) return; renderChips();
    const bars = ui.chart.bars; if (!bars.length) return;
    lastBuild = G.Studies.build(bars, st.studies);
    ui.chart.setOverlays(lastBuild.overlays); ui.chart.setPanes(lastBuild.panes); drawLegend(null);
    if (ui.tab === 'analysis' || ui.tab === 'waves') renderTabs(ui.tab);
  }
  function drawLegend(hv) {
    if (!ui) return; const bars = ui.chart.bars; if (!bars.length) return;
    const i = hv ? hv.i : bars.length - 1, b = bars[i], p = bars[i - 1];
    const ch = p ? (b.c / p.c - 1) * 100 : 0;
    ui.legend.replaceChildren(h('span', null, 'O ', h('b', null, fmt.price(b.o)), ' H ', h('b', null, fmt.price(b.h)), ' L ', h('b', null, fmt.price(b.l)), ' C ', h('b', { class: fmt.pct(ch).startsWith('+') ? 'up' : 'down' }, fmt.price(b.c)), ' ', h('span', { class: ch >= 0 ? 'up' : 'down' }, fmt.pct(ch)), b.v ? [' Vol ', h('b', null, fmt.big(b.v))] : null),
      ...(lastBuild ? lastBuild.info.map(x => { const v = x.at(i); return h('span', null, h('i', { style: { background: x.color } }), x.label, v == null ? null : [' ', h('b', null, typeof v === 'number' ? fmt.price(v) : v)]); }) : []));
  }

  /* ---------- loading ---------- */
  let loadSeq = 0, cur = null;
  async function load(sym, { quiet = false, force = false } = {}) {
    if (!ui) return;
    const seq = ++loadSeq, changed = !cur || keyOf(cur.sym) !== keyOf(sym) || cur.tf !== st.tf;
    st.sym = sym; st.recent = [sym].concat(st.recent.filter(r => keyOf(r) !== keyOf(sym))).slice(0, 12);
    renderHead(sym, null); renderList();
    let spin = null; if (!quiet) { spin = h('div', { class: 'loading' }, 'Loading ' + sym.symbol + '…'); ui.box.append(spin); }
    try {
      const d = await D.candles(sym, st.tf, { force });
      if (seq !== loadSeq || !ui) return;
      cur = { sym, tf: st.tf, data: d };
      ui.chart.setOption('intraday', d.intraday);
      ui.chart.setData(d.bars, { keepView: !changed });
      if (changed) ui.chart.setDrawings(loadDrawings(sym));
      refreshStudies(); renderHead(sym, d); renderBanner(d);
      checkAlerts(sym, d.bars[d.bars.length - 1].c, d.demo);
    } catch (e) { console.error(e); toast('Could not load ' + sym.symbol, 'warn'); }
    finally { if (spin) spin.remove(); }
  }
  function renderBanner(d) {
    ui.banner.replaceChildren();
    if (!d.demo) return;
    const msg = d.reason === 'nokey' ? h('span', null, h('b', null, 'Simulated prices. '), 'Real stock and ETF prices need a free Twelve Data key (AAPL and QQQ work without one). Crypto is always live.')
      : d.reason === 'offline' ? h('span', null, h('b', null, 'Simulated prices. '), 'This page cannot reach the price servers from where it is open (for example inside a sandboxed preview). Open the site directly to see real prices.')
        : h('span', null, h('b', null, 'Simulated prices. '), 'The data source did not answer: ' + esc((d.errors || []).filter(x => x !== 'nokey').join('; ') || 'unknown error'));
    ui.banner.append(h('div', { class: 'banner warn' }, msg, h('span', { class: 'sp' }), d.reason !== 'offline' ? h('button', { class: 'btn small', onclick: () => G.App.settings() }, 'Add API key') : null));
  }
  function updateStar() { if (ui && ui.star) { const on = inAnyList(st.sym); ui.star.setAttribute('aria-pressed', String(on)); ui.star.lastChild.textContent = on ? ' Saved' : ' Save'; } }
  function renderHead(sym, d) {
    const b = d && d.bars, n = b ? b.length - 1 : 0, q = quotes.get(sym.symbol);
    const px = q && q.price && !(d && d.demo) ? q.price : b ? b[n].c : null;
    const chg = q && q.changePct != null && !(d && d.demo) ? q.changePct : b && n ? (b[n].c / b[n - 1].c - 1) * 100 : null;
    ui.star = h('button', { class: 'btn small', 'aria-pressed': String(inAnyList(sym)), onclick: () => inAnyList(sym) ? saveMenu(ui.star) : addToList(sym) }, icon('star', 16), inAnyList(sym) ? ' Saved' : ' Save');
    const note = st.notes[keyOf(sym)];
    ui.head.replaceChildren(
      h('div', null, h('h1', null, sym.symbol, h('span', { class: 'tag ' + sym.type }, sym.type === 'crypto' ? 'Crypto' : 'Stock / ETF'), d && d.demo ? h('span', { class: 'tag demo' }, 'Simulated') : null), h('div', { class: 'nm' }, (sym.name || D.coinName(sym.symbol) || '') + (d ? ' · ' + d.source : ''))),
      h('div', null, h('span', { class: 'px' }, px == null ? '–' : fmt.price(px)), h('span', { class: 'chg ' + (chg >= 0 ? 'up' : 'down') }, chg == null ? '' : fmt.pct(chg)), h('div', { class: 'nm' }, sym.type === 'crypto' ? '24h change' : 'Change vs prior close')),
      h('div', { class: 'acts' }, ui.star,
        h('button', { class: 'btn small', onclick: () => noteModal(sym) }, icon('pencil', 16), note ? ' Edit note' : ' Note'),
        h('button', { class: 'btn small', onclick: () => alertModal(sym, px) }, icon('bell', 16), ' Alert')));
  }
  function saveMenu(anchor) {
    document.querySelectorAll('.menu').forEach(m => m.remove());
    const r = anchor.getBoundingClientRect(), menu = h('div', { class: 'menu', style: { left: Math.min(r.left, innerWidth - 340) + 'px', top: (r.bottom + 6 + scrollY) + 'px' } }, h('h5', null, 'Save ' + st.sym.symbol + ' to'));
    st.lists.forEach(l => { const has = l.items.some(i => keyOf(i) === keyOf(st.sym)); menu.append(h('button', { class: 'mi', onclick: () => { has ? removeFromList(st.sym, l.id) : addToList(st.sym, l.id); menu.remove(); } }, h('span', null, l.name), h('span', { class: 'on' }, has ? '✓ remove' : '+ add'))); });
    menu.append(h('button', { class: 'mi', onclick: () => { menu.remove(); newList(st.sym); } }, h('span', null, '+ New list…')));
    document.body.append(menu);
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('pointerdown', off); } }));
  }
  function newList(withSym) {
    const inp = h('input', { type: 'text', id: 'newListName', placeholder: 'e.g. Breakout candidates', style: { width: '100%' } });
    modal('New watchlist', h('div', { class: 'fld' }, h('label', { for: 'newListName' }, 'Name'), inp), close => [h('button', { class: 'btn ghost', onclick: () => { close(); if (ui) renderList(); } }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { const name = inp.value.trim() || 'New list'; const l = { id: 'l' + Date.now(), name, items: withSym ? [{ type: withSym.type, symbol: withSym.symbol, name: withSym.name }] : [] }; st.lists = st.lists.concat(l); st.listId = l.id; close(); if (ui) { renderList(); updateStar(); } if (G.Saved) G.Saved.refresh(); toast('Created ' + name, 'good'); } }, 'Create')]);
  }
  function noteModal(sym) {
    const ta = h('textarea', { id: 'symNote', rows: 6, style: { width: '100%' }, placeholder: 'Your thesis, levels to watch, what would make you wrong…' }); ta.value = st.notes[keyOf(sym)] || '';
    modal('Note on ' + sym.symbol, h('div', { class: 'fld' }, h('label', { for: 'symNote' }, 'Saved in this browser'), ta), close => [h('button', { class: 'btn ghost', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { const n = st.notes; if (ta.value.trim()) n[keyOf(sym)] = ta.value.trim(); else delete n[keyOf(sym)]; st.notes = n; close(); if (ui) renderHead(sym, cur && cur.data); if (G.Saved) G.Saved.refresh(); toast('Note saved', 'good'); } }, 'Save note')]);
  }
  function alertModal(sym, px) {
    const inp = h('input', { type: 'number', id: 'alertPx', step: 'any', value: px ? +(px * 1.05).toPrecision(5) : '' });
    const dir = h('select', { id: 'alertDir' }, h('option', { value: 'above' }, 'rises above'), h('option', { value: 'below' }, 'falls below'));
    modal('Price alert for ' + sym.symbol, h('div', null, h('p', { class: 'lead' }, 'Checked while this site is open; you will see a notice on the page when it triggers.'), h('div', { class: 'fld' }, h('label', { for: 'alertDir' }, 'When price'), dir), h('div', { class: 'fld' }, h('label', { for: 'alertPx' }, 'Price'), inp)),
      close => [h('button', { class: 'btn ghost', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { const v = parseFloat(inp.value); if (!isFinite(v)) return; st.alerts = st.alerts.concat({ id: Date.now(), key: keyOf(sym), symbol: sym.symbol, type: sym.type, name: sym.name, dir: dir.value, price: v, created: Date.now() }); close(); toast(`Alert set: ${sym.symbol} ${dir.value} ${fmt.price(v)}`, 'good'); if (G.Saved) G.Saved.refresh(); } }, 'Set alert')]);
  }
  function checkAlerts(sym, price, demo) {
    if (demo || price == null) return;
    const list = st.alerts; let hit = false;
    list.forEach(a => { if (a.key === keyOf(sym) && !a.fired && ((a.dir === 'above' && price >= a.price) || (a.dir === 'below' && price <= a.price))) { a.fired = Date.now(); hit = true; toast(`🔔 ${a.symbol} is ${a.dir} ${fmt.price(a.price)} (now ${fmt.price(price)})`, 'good'); } });
    if (hit) st.alerts = list;
  }

  /* ---------- watchlist ---------- */
  function renderList() {
    if (!ui) return;
    const lists = st.lists, l = curList();
    ui.listSel.replaceChildren(...lists.map(x => h('option', { value: x.id, selected: x.id === l.id }, `${x.name} (${x.items.length})`)), h('option', { value: '__new' }, '+ New list…'));
    ui.wl.replaceChildren(...l.items.map(s => {
      const q = quotes.get(s.symbol), on = keyOf(s) === keyOf(st.sym);
      return h('div', { class: 'wl-row' + (on ? ' on' : ''), role: 'listitem', tabindex: 0, onclick: () => load(s), onkeydown: e => { if (e.key === 'Enter') load(s); } },
        h('span', { class: 's' }, s.symbol, st.notes[keyOf(s)] ? h('span', { title: 'Has a note', style: { color: 'var(--warn)', fontSize: '11px' } }, '✎') : null, st.alerts.some(a => a.key === keyOf(s) && !a.fired) ? h('span', { title: 'Alert set', style: { color: 'var(--warn)' } }, icon('bell', 12)) : null),
        h('span', { class: 'p' }, q ? fmt.price(q.price) : '–'), h('span', { class: 'n' }, s.name || ''), h('span', { class: 'c ' + (q ? G.U.tone(q.changePct) : '') }, q ? fmt.pct(q.changePct) : ''),
        h('button', { class: 'x', 'aria-label': 'Remove ' + s.symbol, onclick: e => { e.stopPropagation(); removeFromList(s); } }, '×'));
    }), l.items.length ? '' : h('p', { class: 'muted', style: { padding: '10px', fontSize: '14px' } }, 'Empty list. Search for a stock or coin above and press Save.'));
  }
  async function refreshQuotes() {
    if (!ui) return;
    const items = curList().items.concat([st.sym]);
    const uniq = [...new Map(items.map(i => [keyOf(i), i])).values()];
    try { const q = await D.quotes(uniq); q.forEach((v, k) => quotes.set(k, v)); } catch (e) { }
    if (!ui) return;
    renderList(); if (cur) renderHead(st.sym, cur.data);
    uniq.forEach(s => { const q = quotes.get(s.symbol); if (q) checkAlerts(s, q.price, false); });
  }
  async function renderMovers() {
    const box = ui.movers; box.replaceChildren(h('h3', null, 'Crypto movers (24h)'), h('p', { class: 'muted', style: { fontSize: '13px', margin: 0 } }, 'Loading…'));
    try {
      const m = await D.cryptoMovers(); if (!ui) return;
      if (!m.length) throw new Error('none');
      const up = m.slice().sort((a, b) => b.changePct - a.changePct).slice(0, 5), dn = m.slice().sort((a, b) => a.changePct - b.changePct).slice(0, 5);
      const row = x => h('button', { class: 'mv', onclick: () => load({ type: 'crypto', symbol: x.symbol, name: x.name }) }, h('b', null, x.symbol), h('span', { class: 'num' }, fmt.price(x.price)), h('span', { class: 'num ' + G.U.tone(x.changePct) }, fmt.pct(x.changePct, 1)));
      box.replaceChildren(h('h3', null, 'Top gainers (24h)'), ...up.map(row), h('h3', null, 'Top losers (24h)'), ...dn.map(row));
    } catch (e) { if (ui) box.replaceChildren(h('h3', null, 'Crypto movers'), h('p', { class: 'muted', style: { fontSize: '13px', margin: 0 } }, 'Live movers are not reachable from here.')); }
  }

  /* ---------- right tabs ---------- */
  function renderTabs(tab) {
    if (!ui) return; ui.tab = tab;
    const T = [['analysis', 'Analysis'], ['waves', 'Elliott & Fib'], ['learn', 'Learn'], ['news', 'News']];
    ui.tabs.replaceChildren(...T.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => renderTabs(k) }, l)));
    const p = ui.pane; p.replaceChildren();
    const bars = ui.chart.bars;
    if (tab === 'analysis') {
      const a = G.Studies.analyze(bars);
      if (!a) { p.append(h('p', { class: 'muted' }, 'Not enough history for an analysis.')); return; }
      const s = a.score / (a.max || 1), lbl = s > 0.5 ? 'Strong uptrend signals' : s > 0.15 ? 'Leaning bullish' : s < -0.5 ? 'Strong downtrend signals' : s < -0.15 ? 'Leaning bearish' : 'Mixed / neutral';
      p.append(h('div', { class: 'gauge' }, gauge(s), h('div', null, h('h3', null, lbl), h('p', null, `${a.items.filter(x => x.tone === 'up').length} bullish and ${a.items.filter(x => x.tone === 'down').length} bearish readings on the ${D.TF[st.tf].label} chart.`))));
      if (lastBuild && lastBuild.notes.length) p.append(h('ul', { class: 'notes-list' }, lastBuild.notes.map(n => h('li', null, n))));
      const groups = {}; a.items.forEach(i => (groups[i.group] = groups[i.group] || []).push(i));
      p.append(h('div', { class: 'ana' }, Object.entries(groups).map(([g, list]) => [h('h4', null, g), list.map(i => h('div', { class: 'it' }, h('span', null, i.name), h('span', { class: 'v ' + i.tone }, i.val), h('span', { class: 'd' }, i.desc)))])));
      p.append(h('p', { class: 'disc' }, 'An educational summary of indicator readings, not a recommendation. Indicators describe the past; combine them with risk management (see the Risk & psychology module).'));
    } else if (tab === 'waves') {
      const e = G.TA.elliottCount(bars);
      p.append(h('p', { style: { marginTop: 0, fontSize: '14px', color: 'var(--ink-2)' } }, 'Automatic search for the most recent five-wave impulse that obeys Elliott\'s three hard rules. Add the "Elliott wave count" indicator to draw it, or label your own with the Elliott tool.'));
      if (!e) p.append(h('div', { class: 'callout warn' }, h('p', null, 'No valid impulse found on this timeframe. Try another timeframe.')));
      else {
        p.append(h('h4', { style: { margin: '6px 0' } }, `${e.up ? 'Upward' : 'Downward'} impulse · ${e.pct}% swings`));
        p.append(h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Wave'), h('th', { class: 'r' }, 'Ends at'), h('th', { class: 'r' }, 'Date'))), h('tbody', null, e.points.slice(1).map((q, j) => h('tr', null, h('td', null, String(j + 1)), h('td', { class: 'r' }, fmt.price(q.price)), h('td', { class: 'r' }, fmt.date(bars[q.i].t))))))));
        p.append(h('ul', { class: 'rules' }, e.rules.map(r => h('li', { class: r.ok ? 'ok' : 'bad' }, (r.ok ? '✓ ' : '✗ ') + r.rule + (r.soft ? ' (guideline)' : '')))));
        p.append(h('p', { style: { fontSize: '14px' } }, `Wave 2 retraced ${(e.r2 * 100).toFixed(0)}% of wave 1 (typical: 50–61.8%). Wave 4 retraced ${(e.r4 * 100).toFixed(0)}% of wave 3 (typical: 38.2%). Wave 3 was ${e.w3w1.toFixed(2)}× wave 1 (often 1.618×).`));
        const fl = G.TA.fibLevels(e.points[0].price, e.points[5].price);
        p.append(h('h4', { style: { margin: '10px 0 4px' } }, 'Fibonacci retracements of waves 1–5'), h('div', { class: 'tbl' }, h('table', null, h('tbody', null, fl.slice(1, 6).map(l => h('tr', null, h('td', null, (l.r * 100).toFixed(1) + '%'), h('td', { class: 'r' }, fmt.price(l.price))))))));
        p.append(h('button', { class: 'btn small', onclick: () => { if (!st.studies.some(s => s.id === 'elliott')) { st.studies = st.studies.concat({ id: 'elliott', p: { pct: 0 } }); refreshStudies(); } } }, 'Draw the count on the chart'));
      }
      p.append(h('p', { class: 'disc' }, 'Wave counts are interpretations; Elliott practitioners keep an alternate count and an invalidation level for each.'));
    } else if (tab === 'learn') {
      const used = [...new Set(st.studies.map(s => G.Studies.byId[s.id] && G.Studies.byId[s.id].lesson).filter(Boolean))];
      const mods = (used.length ? used : ['dow-trends', 'moving-averages', 'bollinger', 'oscillators']).map(id => G.COURSE.modules.find(m => m.id === id)).filter(Boolean);
      p.append(h('p', { style: { marginTop: 0, color: 'var(--ink-2)', fontSize: '14px' } }, 'Lessons for the tools on this chart:'), h('div', { style: { display: 'grid', gap: '10px' } }, mods.map(m => G.Learn.moduleCard(m))));
    } else if (tab === 'news') {
      p.append(h('p', { class: 'muted' }, 'Loading headlines…'));
      D.news(st.sym).then(list => {
        if (!ui || ui.tab !== 'news') return; p.replaceChildren();
        if (list == null) { p.append(h('div', { class: 'callout tip' }, h('p', null, 'Headlines come from Finnhub\'s free news API. Add a free Finnhub key in Settings to turn them on.')), h('button', { class: 'btn primary small', onclick: () => G.App.settings() }, 'Add API key')); return; }
        if (!list.length) { p.append(h('p', { class: 'muted' }, 'No recent headlines.')); return; }
        list.forEach(n => p.append(h('div', { class: 'news-i' }, h('a', { href: n.url, target: '_blank', rel: 'noopener' }, n.title), h('div', { class: 'm' }, `${n.source} · ${fmt.ago(n.t)}`))));
      });
    }
  }
  function gauge(s) {
    const a = Math.PI * (1 - (s + 1) / 2), x = 45 + 34 * Math.cos(a), y = 48 - 34 * Math.sin(a);
    const svg = `<svg viewBox="0 0 90 56" width="90" height="56" aria-hidden="true"><path d="M8 48 A37 37 0 0 1 82 48" fill="none" stroke="#223044" stroke-width="9" stroke-linecap="round"/><path d="M8 48 A37 37 0 0 1 27 16" fill="none" stroke="#f0625d" stroke-width="9" stroke-linecap="round" opacity=".8"/><path d="M63 16 A37 37 0 0 1 82 48" fill="none" stroke="#2fbf88" stroke-width="9" stroke-linecap="round" opacity=".8"/><line x1="45" y1="48" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e8edf3" stroke-width="3" stroke-linecap="round"/><circle cx="45" cy="48" r="4" fill="#e8edf3"/></svg>`;
    return h('div', { html: svg });
  }
  function open(sym) { st.sym = sym; if (location.hash !== '#markets') location.hash = '#markets'; else load(sym); }
  function setStudies(list) { st.studies = list; }
  G.Markets = { view, stop, open, addToList, removeFromList, newList, noteModal, alertModal, st, keyOf, setStudies, get quotes() { return quotes; }, get chart() { return ui ? ui.chart : null; } };
})(window);
