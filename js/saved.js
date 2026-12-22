/* Saved: watchlists (create, rename, delete, reorder), notes, alerts, saved lessons, recent symbols. */
(function (G) {
  'use strict';
  const { h, store, fmt, icon, toast, modal } = G.U;
  let host = null;
  function view(el) { host = h('div', { class: 'wrap' }); el.append(host); draw(); }
  function refresh() { if (host && document.body.contains(host)) draw(); }
  function spark(bars) {
    if (!bars || bars.length < 2) return h('span');
    const b = bars.slice(-60), lo = Math.min(...b.map(x => x.c)), hi = Math.max(...b.map(x => x.c)), up = b[b.length - 1].c >= b[0].c;
    const pts = b.map((x, i) => `${(i / (b.length - 1) * 90).toFixed(1)},${(26 - (x.c - lo) / (hi - lo || 1) * 24).toFixed(1)}`).join(' ');
    return h('span', { html: `<svg class="spark" viewBox="0 0 90 28" aria-hidden="true"><polyline fill="none" stroke="${up ? '#2fbf88' : '#f0625d'}" stroke-width="1.6" points="${pts}"/></svg>` });
  }
  function draw() {
    const M = G.Markets, st = M.st, lists = st.lists, cur = lists.find(l => l.id === st.listId) || lists[0];
    host.replaceChildren(h('div', { class: 'prac-head' }, h('h1', null, 'Saved'), h('p', null, 'Your watchlists, notes, price alerts and saved lessons. Everything is stored in this browser.')));
    const bar = h('div', { class: 'lists-bar' }, lists.map(l => h('button', { class: 'chip', 'aria-pressed': String(l.id === cur.id), onclick: () => { st.listId = l.id; draw(); } }, `${l.name} (${l.items.length})`)),
      h('button', { class: 'btn small', onclick: () => M.newList() }, '+ New list'),
      h('button', { class: 'btn small ghost', onclick: () => rename(cur) }, icon('pencil', 15), 'Rename'),
      lists.length > 1 ? h('button', { class: 'btn small ghost', onclick: () => { modal('Delete "' + cur.name + '"?', h('p', { class: 'lead' }, `This removes the list and its ${cur.items.length} symbols. Notes and alerts are kept.`), close => [h('button', { class: 'btn ghost', onclick: close }, 'Cancel'), h('button', { class: 'btn bad', onclick: () => { st.lists = st.lists.filter(l => l.id !== cur.id); st.listId = st.lists[0].id; close(); draw(); } }, 'Delete list')]); } }, icon('trash', 15), 'Delete') : null);
    const addBox = h('div', { class: 'gsearch', style: { margin: '0 0 12px', maxWidth: '420px' } });
    G.App.searchBox(addBox, sym => { M.addToList(sym, cur.id); draw(); }, 'Add a stock or coin to this list…');
    const tbody = h('tbody');
    const table = h('div', { class: 'tbl' }, h('table', { class: 'symtbl' }, h('thead', null, h('tr', null, h('th', null, 'Symbol'), h('th', { class: 'r' }, 'Price'), h('th', { class: 'r' }, 'Change'), h('th', { class: 'hide-sm' }, '60 bars'), h('th', { class: 'hide-sm' }, 'Note'), h('th', { class: 'r' }, ''))), tbody));
    const rows = cur.items.map((s, idx) => {
      const q = M.quotes.get(s.symbol), note = st.notes[M.keyOf(s)];
      const sp = h('td', { class: 'hide-sm' }), pr = h('td', { class: 'r num' }, q ? fmt.price(q.price) : '…'), ch = h('td', { class: 'r num ' + (q ? G.U.tone(q.changePct) : '') }, q ? fmt.pct(q.changePct) : '');
      const tr = h('tr', { onclick: () => M.open(s) },
        h('td', null, h('div', { class: 's' }, s.symbol, ' ', h('span', { class: 'tag ' + s.type }, s.type === 'crypto' ? 'Crypto' : 'Stock')), h('div', { class: 'n' }, s.name || '')), pr, ch, sp,
        h('td', { class: 'hide-sm' }, h('div', { class: 'note-txt' }, note ? note.slice(0, 90) + (note.length > 90 ? '…' : '') : '')),
        h('td', null, h('div', { class: 'acts' },
          h('button', { class: 'icon-btn', title: 'Move up', 'aria-label': 'Move ' + s.symbol + ' up', disabled: idx === 0, onclick: e => { e.stopPropagation(); move(cur, idx, -1); } }, '↑'),
          h('button', { class: 'icon-btn', title: 'Note', 'aria-label': 'Note on ' + s.symbol, onclick: e => { e.stopPropagation(); M.noteModal(s); } }, icon('pencil', 16)),
          h('button', { class: 'icon-btn', title: 'Alert', 'aria-label': 'Alert on ' + s.symbol, onclick: e => { e.stopPropagation(); M.alertModal(s, q && q.price); } }, icon('bell', 16)),
          h('button', { class: 'icon-btn', title: 'Remove', 'aria-label': 'Remove ' + s.symbol, onclick: e => { e.stopPropagation(); M.removeFromList(s, cur.id); draw(); } }, '×'))));
      G.Data.candles(s, '1d').then(d => { if (d.demo) sp.replaceChildren(h('span', { class: 'muted', style: { fontSize: '13px' } }, '—')); else sp.replaceChildren(spark(d.bars)); if (!q && d.bars.length > 1 && !d.demo) { const b = d.bars, n = b.length - 1; pr.textContent = fmt.price(b[n].c); const c = (b[n].c / b[n - 1].c - 1) * 100; ch.textContent = fmt.pct(c); ch.className = 'r num ' + G.U.tone(c); } else if (d.demo && !q) { pr.textContent = 'needs key'; pr.className = 'r muted'; } }).catch(() => { });
      return tr;
    });
    tbody.append(...rows);
    if (!cur.items.length) tbody.append(h('tr', null, h('td', { colspan: 6, class: 'muted' }, 'This list is empty. Use the search box above to add symbols.')));
    const alerts = st.alerts;
    const side = h('div', null,
      h('div', { class: 'box', style: { marginBottom: '14px' } }, h('h4', null, 'Price alerts'), alerts.length ? alerts.slice().reverse().map(a => h('div', { class: 'alert-row' }, h('span', null, h('b', null, a.symbol), ` ${a.dir} ${fmt.price(a.price)}`, a.fired ? h('span', { class: 'up' }, ' · triggered ' + fmt.ago(a.fired)) : ''), h('button', { class: 'btn small ghost', onclick: () => { st.alerts = st.alerts.filter(x => x.id !== a.id); draw(); } }, 'Remove'))) : h('p', { class: 'muted', style: { margin: 0, fontSize: '14px' } }, 'No alerts. Set one from a chart with the Alert button.')),
      h('div', { class: 'box', style: { marginBottom: '14px' } }, h('h4', null, 'Saved lessons'), (() => { const bm = store.get('bookmarks', []); const list = bm.map(id => G.Learn.lessonIndex.get(id)).filter(Boolean); return list.length ? h('ol', null, list.map(x => h('li', null, h('a', { href: '#lesson-' + x.l.id }, x.l.title)))) : h('p', { class: 'muted', style: { margin: 0, fontSize: '14px' } }, 'Save lessons with the star button at the top of any lesson.'); })()),
      h('div', { class: 'box' }, h('h4', null, 'Recently viewed'), st.recent.length ? h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, st.recent.map(s => h('button', { class: 'chip', onclick: () => M.open(s) }, s.symbol))) : h('p', { class: 'muted', style: { margin: 0, fontSize: '14px' } }, 'Nothing yet.')),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '14px' } }, h('button', { class: 'btn small', onclick: exportData }, 'Copy backup'), h('button', { class: 'btn small ghost', onclick: importData }, 'Restore backup')));
    host.append(h('div', { class: 'saved-grid' }, h('div', null, bar, addBox, table), side));
  }
  function move(list, i, d) { const st = G.Markets.st, lists = st.lists, l = lists.find(x => x.id === list.id), j = i + d; if (j < 0 || j >= l.items.length) return; [l.items[i], l.items[j]] = [l.items[j], l.items[i]]; st.lists = lists; draw(); }
  function rename(l) {
    const inp = h('input', { type: 'text', id: 'renameList', value: l.name, style: { width: '100%' } });
    modal('Rename list', h('div', { class: 'fld' }, h('label', { for: 'renameList' }, 'Name'), inp), close => [h('button', { class: 'btn ghost', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { const st = G.Markets.st, lists = st.lists; lists.find(x => x.id === l.id).name = inp.value.trim() || l.name; st.lists = lists; close(); draw(); } }, 'Save')]);
  }
  const KEYS = ['lists', 'listId', 'notes', 'alerts', 'studies', 'progress', 'bookmarks', 'best'];
  const drawKeys = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('tl.draw.')) out.push(k.slice(3)); } } catch (e) { } return out; }; // chart drawings, one key per symbol
  function exportData() {
    const data = {}; KEYS.concat(drawKeys()).forEach(k => data[k] = store.get(k, null));
    const txt = JSON.stringify(data);
    const ta = h('textarea', { id: 'backupOut', rows: 6, readOnly: true, style: { width: '100%' } }); ta.value = txt;
    modal('Backup', h('div', null, h('p', { class: 'lead' }, 'Your watchlists, notes, alerts, chart drawings and course progress. Keep this text somewhere safe and paste it into Restore on another browser.'), ta), close => [h('button', { class: 'btn primary', onclick: async () => { try { await navigator.clipboard.writeText(txt); toast('Copied', 'good'); } catch (e) { ta.select(); toast('Select the text and copy it', 'warn'); } } }, 'Copy'), h('button', { class: 'btn ghost', onclick: close }, 'Close')]);
  }
  function importData() {
    const ta = h('textarea', { id: 'backupIn', rows: 6, style: { width: '100%' }, placeholder: 'Paste backup text' });
    modal('Restore backup', h('div', null, h('p', { class: 'lead' }, 'This replaces the saved data in this browser.'), ta), close => [h('button', { class: 'btn ghost', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { try { const d = JSON.parse(ta.value); KEYS.concat(Object.keys(d).filter(k => k.startsWith('draw.'))).forEach(k => { if (d[k] != null) store.set(k, d[k]); }); close(); toast('Restored', 'good'); draw(); } catch (e) { toast('That is not a valid backup', 'warn'); } } }, 'Restore')]);
  }
  G.Saved = { view, refresh };
})(window);
