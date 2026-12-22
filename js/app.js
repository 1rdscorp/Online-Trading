/* App shell: hash router, home page, global symbol search, settings. */
(function (G) {
  'use strict';
  const { h, icon, store, fmt, toast, modal, debounce } = G.U;
  const view = document.getElementById('view');

  /* ---------- symbol search (used in the top bar and in Saved) ---------- */
  function searchBox(host, onPick, placeholder) {
    const inp = h('input', { type: 'search', placeholder: placeholder || 'Search stocks, ETFs, crypto…', 'aria-label': 'Search symbols', autocomplete: 'off', spellcheck: false, role: 'combobox', 'aria-expanded': 'false' });
    const res = h('div', { class: 'results', hidden: true, role: 'listbox' });
    let items = [], sel = 0, seq = 0;
    const close = () => { res.hidden = true; inp.setAttribute('aria-expanded', 'false'); };
    const pick = it => { close(); inp.value = ''; onPick(it); };
    const paint = () => {
      res.replaceChildren(); res.hidden = false; inp.setAttribute('aria-expanded', 'true');
      if (!items.length) { res.append(h('div', { class: 'empty' }, 'No matches yet. Try a ticker such as AAPL, SPY or BTC.')); return; }
      items.forEach((it, k) => res.append(h('div', { class: 'r', role: 'option', 'aria-selected': String(k === sel), onmousedown: e => { e.preventDefault(); pick(it); } }, h('span', { class: 's' }, it.symbol), h('span', { class: 'n' }, it.name || ''), h('span', { class: 'tag ' + it.type }, it.type === 'crypto' ? 'Crypto' : it.kind && /ETF|Fund/i.test(it.kind) || /ETF|Fund|Trust|SPDR|iShares|Vanguard/.test(it.name || '') ? 'ETF' : 'Stock'))));
    };
    const run = debounce(async q => {
      const my = ++seq; if (!q.trim()) { close(); return; }
      // instant local results, then network results
      const Q = q.trim().toUpperCase();
      items = G.Data.STOCKS.filter(([s, n]) => s.startsWith(Q) || n.toUpperCase().includes(Q)).slice(0, 6).map(([s, n]) => ({ type: 'stock', symbol: s, name: n })).concat(G.Data.COINS.filter(([s, n]) => s.startsWith(Q) || n.toUpperCase().includes(Q)).slice(0, 4).map(([s, n]) => ({ type: 'crypto', symbol: s, name: n })));
      sel = 0; paint();
      const r = await G.Data.search(q); if (my !== seq) return;
      if (r.length) { items = r; sel = 0; paint(); }
      if (!items.length && /^[A-Za-z.]{1,6}$/.test(q.trim())) { items = [{ type: 'stock', symbol: Q, name: 'Open ' + Q + ' as a stock ticker' }, { type: 'crypto', symbol: Q, name: 'Open ' + Q + ' as a crypto symbol' }]; paint(); }
    }, 180);
    inp.addEventListener('input', () => run(inp.value));
    inp.addEventListener('keydown', e => {
      if (res.hidden) return;
      if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); paint(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); paint(); e.preventDefault(); }
      else if (e.key === 'Enter') { if (items[sel]) pick(items[sel]); e.preventDefault(); }
      else if (e.key === 'Escape') close();
    });
    inp.addEventListener('blur', () => setTimeout(close, 120));
    host.replaceChildren(h('span', { class: 'ico' }, icon('search', 16)), inp, res);
    return inp;
  }

  /* ---------- settings ---------- */
  function settings() {
    const s = G.Data.settings();
    const fld = (k, label, hint, url) => h('div', { class: 'fld' }, h('label', { for: 'set-' + k }, label), h('input', { id: 'set-' + k, type: 'password', autocomplete: 'off', value: s[k] || '', placeholder: 'Paste your key', oninput: e => { s[k] = e.target.value.trim(); } }), h('span', { class: 'hint' }, hint, ' ', h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Get a free key')));
    modal('Data sources', h('div', null,
      h('p', { class: 'lead' }, 'Crypto prices are live with no setup (Binance public market data, with Coinbase as a fallback). For real US stock and ETF prices, add a free key below. Keys are stored only in this browser and are sent only to the provider they belong to.'),
      fld('twelveKey', 'Twelve Data key (stock and ETF charts)', 'Free plan: 800 requests a day, 8 a minute.', 'https://twelvedata.com/pricing'),
      fld('finnhubKey', 'Finnhub key (live stock quotes, search, news, company data)', 'Free plan: 60 requests a minute.', 'https://finnhub.io/register'),
      fld('avKey', 'Alpha Vantage key (company data, news with sentiment, daily/weekly fallback)', 'Free plan: 25 requests a day; results are cached for a day.', 'https://www.alphavantage.co/support/#api-key'),
      h('div', { class: 'fld' }, h('label', { for: 'set-src' }, 'Crypto source'), h('select', { id: 'set-src', onchange: e => { s.cryptoSource = e.target.value; } }, [['auto', 'Binance public data, then Coinbase'], ['coinbase', 'Coinbase first']].map(([v, l]) => h('option', { value: v, selected: (s.cryptoSource || 'auto') === v }, l)))),
      h('details', { class: 'fld' }, h('summary', { style: { cursor: 'pointer', fontWeight: 600, fontSize: '14px' } }, 'Advanced: request proxy'), h('span', { class: 'hint', style: { display: 'block', margin: '6px 0' } }, 'Only if a provider refuses browser requests on your network. Failed requests are retried through this URL prefix ({url} is replaced by the target). Use a proxy you run yourself, because API keys pass through it.'), h('input', { id: 'set-proxy', type: 'text', value: s.proxy || '', placeholder: 'https://your-proxy.example/?url={url}', oninput: e => { s.proxy = e.target.value.trim(); } }))),
      close => [h('button', { class: 'btn ghost', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { G.Data.saveSettings(s); close(); toast('Settings saved', 'good'); route(); } }, 'Save')]);
  }

  /* ---------- home ---------- */
  function home(el) {
    const C = G.COURSE, t = G.Learn.P.totals(), nx = G.Learn.P.next();
    const books = [...new Map(C.modules.flatMap(m => m.sources || []).map(s => [s.book, s])).values()];
    const chartBox = h('div', { class: 'hero-chart' });
    const cap = h('div', { class: 'cap' }, h('b', null, 'BTC/USD'), h('span', { class: 'muted' }, 'Daily'), h('span', { class: 'chips' }));
    const chartBody = h('div', { class: 'body' });
    chartBox.append(cap, chartBody);
    const w = h('div', { class: 'wrap' },
      h('section', { class: 'hero' },
        h('div', null,
          h('h1', null, 'Learn to read markets, then practise on real charts'),
          h('p', { class: 'lead' }, `${C.modules.length} modules and ${C.stats.lessons} lessons distilled from ${books.length} classic books on investing, technical analysis and options, with ${C.stats.quiz + C.stats.exercises} quiz questions and exercises, interactive indicator charts, and a live markets terminal.`),
          h('div', { class: 'acts' }, nx ? h('a', { class: 'btn primary', href: '#lesson-' + nx.l.id }, t.done ? 'Continue: ' + nx.l.title : 'Start the first lesson') : h('a', { class: 'btn primary', href: '#practice' }, 'Practise'), h('a', { class: 'btn', href: '#markets' }, icon('chart', 16), 'Open live charts'))),
        chartBox),
      h('div', { class: 'stats-row' }, st(t.done + ' / ' + t.lessons, 'Lessons completed'), st(t.correct + ' / ' + (C.stats.quiz + C.stats.exercises), 'Questions answered correctly'), st(t.xp, 'Points earned'), st(t.streak + (t.streak === 1 ? ' day' : ' days'), 'Study streak')),
      h('div', { class: 'sec-h' }, h('h2', null, 'The curriculum'), h('a', { href: '#learn' }, 'All modules ›')),
      h('div', { class: 'mods' }, C.modules.map(G.Learn.moduleCard)),
      h('div', { class: 'sec-h' }, h('h2', null, 'Practise what you learn'), h('a', { href: '#practice' }, 'All drills ›')),
      h('div', { class: 'cards3' },
        tile('#practice-replay', 'trend', 'Trade the chart', 'Replay real Bitcoin, Ethereum or simulated history bar by bar and test your decisions.'),
        tile('#practice-patterns', 'pattern', 'Spot the pattern', 'Twenty-six formations and fifteen candle signals, with fresh charts every time.'),
        tile('#practice-elliott', 'wave', 'Label Elliott waves', 'Mark waves 1 to 5 and get your count checked against the rules.'),
        tile('#markets', 'chart', 'Live markets terminal', 'Search any stock or coin, add moving averages, Bollinger Bands, RSI, MACD, Elliott counts and Fibonacci, and save it to a watchlist.'),
        tile('#practice-calc', 'target', 'Number drills', 'Position sizing, Fibonacci levels, option break-evens and more.'),
        tile('#glossary', 'book', 'Glossary', `${G.GLOSSARY.length} terms explained in plain language.`)),
      h('footer', { class: 'foot' },
        h('p', null, h('b', null, 'Sources. '), 'Lessons paraphrase and summarise these books; statistics are the authors\' figures from the markets and periods they studied:'),
        h('div', { class: 'books' }, books.map(b => h('span', null, h('i', null, b.book), b.author ? ' — ' + b.author : ''))),
        h('p', null, 'Educational material only, not investment advice. Live prices come from public market-data APIs and may be delayed; simulated charts are labelled.')));
    el.append(w);
    // hero chart: live BTC with SMA 50/200 + Bollinger
    const ch = G.Demos.mkChart(chartBody, { fitBars: 200, rightPad: 3, interactive: true });
    const studies = [{ id: 'sma', p: { n: 50 } }, { id: 'sma', p: { n: 200 } }, { id: 'bb', p: { n: 20, k: 2 } }];
    const show = (bars, label) => { ch.setData(bars); const r = G.Studies.build(bars, studies); ch.setOverlays(r.overlays); const last = bars[bars.length - 1], prev = bars[bars.length - 2]; cap.children[0].textContent = label; cap.children[1].textContent = fmt.price(last.c) + '  ' + fmt.pct((last.c / prev.c - 1) * 100); cap.children[1].className = last.c >= prev.c ? 'up' : 'down'; cap.children[2].replaceChildren(...r.info.slice(0, 3).map(x => h('span', { class: 'chip' }, h('i', { style: { background: x.color } }), x.label))); };
    show(G.Synth.walk(400, { seed: 9, start: 30000, sigma: 0.03 }), 'Simulated market');
    G.Data.candles({ type: 'crypto', symbol: 'BTC', name: 'Bitcoin' }, '1d').then(d => { if (!d.demo && document.body.contains(chartBox)) show(d.bars, 'BTC/USD · live daily'); }).catch(() => { });
  }
  const st = (b, s) => h('div', { class: 'stat' }, h('b', { class: 'num' }, b), h('span', null, s));
  const tile = (href, ic, t, d) => h('a', { class: 'tile', href }, h('h3', null, h('span', { class: 'ic' }, icon(ic, 22)), t), h('p', null, d));

  /* ---------- router ---------- */
  const STUDY_FOR = { 'intermarket-cycles': [{ id: 'sma', p: { n: 50 } }, { id: 'sma', p: { n: 200 } }, { id: 'dpo' }], 'market-indicators': [{ id: 'sma', p: { n: 200 } }, { id: 'obv' }, { id: 'ad' }], 'moving-averages': [{ id: 'sma', p: { n: 50 } }, { id: 'sma', p: { n: 200 } }, { id: 'ema', p: { n: 21 } }], bollinger: [{ id: 'bb' }, { id: 'pctb' }, { id: 'bw' }], oscillators: [{ id: 'rsi' }, { id: 'macd' }, { id: 'stoch' }], 'elliott-fibonacci': [{ id: 'elliott' }, { id: 'fib' }], 'volume-midas': [{ id: 'vwap' }, { id: 'midas' }, { id: 'obv' }, { id: 'mfi' }], 'dow-trends': [{ id: 'sr' }, { id: 'zigzag' }, { id: 'sma', p: { n: 50 } }], 'chart-patterns': [{ id: 'zigzag' }, { id: 'sr' }], gaps: [{ id: 'sma', p: { n: 20 } }], candlesticks: [{ id: 'sma', p: { n: 20 } }], 'etf-trading': [{ id: 'sma', p: { n: 50 } }, { id: 'sma', p: { n: 200 } }, { id: 'sr' }] };
  function studiesFor(mod) { if (STUDY_FOR[mod]) G.Markets.setStudies(STUDY_FOR[mod]); }
  function route() {
    const hash = (location.hash || '#home').slice(1);
    G.Demos.cleanup(); G.Markets.stop(); document.querySelectorAll('.menu').forEach(m => m.remove());
    view.replaceChildren();
    const section = hash.startsWith('lesson-') || hash.startsWith('module-') || hash === 'glossary' ? 'learn' : hash.startsWith('practice') ? 'practice' : hash;
    document.querySelectorAll('[data-nav]').forEach(a => { if (a.dataset.nav === section) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    try {
      if (hash === 'home' || hash === '') home(view);
      else if (hash === 'learn') G.Learn.viewLearn(view);
      else if (hash.startsWith('module-')) G.Learn.viewModule(view, hash.slice(7));
      else if (hash.startsWith('lesson-')) G.Learn.viewLesson(view, hash.slice(7));
      else if (hash === 'glossary') G.Learn.viewGlossary(view);
      else if (hash === 'markets') G.Markets.view(view);
      else if (hash === 'practice') G.Practice.view(view);
      else if (hash.startsWith('practice-')) G.Practice.view(view, hash.slice(9));
      else if (hash === 'saved') G.Saved.view(view);
      else home(view);
    } catch (e) { console.error(e); view.append(h('div', { class: 'wrap' }, h('p', null, 'Something went wrong drawing this page. ', h('a', { href: '#home' }, 'Go home')))); }
    window.scrollTo(0, 0);
    document.title = (section === 'home' ? 'TradeLearn' : 'TradeLearn · ' + section.charAt(0).toUpperCase() + section.slice(1));
  }
  document.getElementById('settingsBtn').append(icon('gear', 19));
  document.getElementById('settingsBtn').addEventListener('click', settings);
  searchBox(document.getElementById('gsearch'), sym => G.Markets.open(sym));
  addEventListener('hashchange', route);
  addEventListener('claude:export', e => { try { const rows = []; G.COURSE.modules.forEach(m => m.lessons.forEach(l => rows.push({ Module: m.title, Lesson: l.title, Source: l.source || '' }))); e.detail.setRows('#view', rows); } catch (err) { } });
  G.App = { route, settings, searchBox, studiesFor };
  route();
})(window);
