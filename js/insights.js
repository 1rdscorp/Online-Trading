/* Details panel under the Markets chart: Overview, News, Health, Technical and Historical data.
   Price-based numbers (performance, technical signals, history, volatility) are computed here from
   the candles. Company figures come from Twelve Data, Finnhub or Alpha Vantage, and coin figures
   from CoinGecko (see data.js). */
(function (G) {
  'use strict';
  const { h, store, fmt, icon } = G.U;
  const D = G.Data, TA = G.TA;
  const TABS = [['overview', 'Overview'], ['news', 'News'], ['health', 'Health'], ['technical', 'Technical'], ['history', 'Historical data']];
  let root = null, S = null;

  /* ---------- small helpers ---------- */
  const isNum = v => v != null && isFinite(v);
  const last = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
  const pct = (v, d = 1) => isNum(v) ? (v * 100).toFixed(d) + '%' : '–';
  const spct = (v, d = 1) => isNum(v) ? (v >= 0 ? '+' : '') + (v * 100).toFixed(d) + '%' : '–';
  const ratio = (v, d = 2) => isNum(v) ? v.toFixed(d) : '–';
  const money = v => isNum(v) ? (v < 0 ? '−$' : '$') + fmt.big(Math.abs(v)) : '–';
  const big = v => isNum(v) ? fmt.big(v) : '–';
  const px = v => isNum(v) ? fmt.price(v) : '–';
  const dstr = s => { if (!s) return '–'; const t = typeof s === 'number' ? s : Date.parse(String(s).length <= 10 ? s + 'T12:00:00Z' : s); return isFinite(t) ? fmt.date(t) : String(s); };
  const kv = (k, v, title) => v == null || v === '–' ? null : h('div', { class: 'kv' }, h('span', { class: 'k', title: title || null }, k), h('b', { class: 'v' }, v));
  const sec = (title, ...kids) => h('section', { class: 'ins-sec' }, title ? h('h3', null, title) : null, ...kids);
  const lessonLink = (id, text) => { const m = G.COURSE.modules.find(x => x.id === id); return m ? h('a', { href: '#module-' + id }, text || m.title) : null; };
  const note = (...kids) => h('p', { class: 'ins-src' }, ...kids);
  const keyBtn = () => h('button', { class: 'btn small primary', onclick: () => G.App.settings() }, 'Add API key');
  const retryBtn = () => h('button', { class: 'linkbtn', onclick: () => { S.memo.delete('coin'); render(); } }, 'Try again');
  const loading = t => h('p', { class: 'muted' }, t || 'Loading…');
  const DAY = 864e5;
  const add = (el, ...kids) => el.append(...kids.flat(Infinity).filter(x => x != null && x !== false));

  function memo(k, fn) { if (!S.memo.has(k)) S.memo.set(k, fn().catch(e => { S.memo.delete(k); throw e; })); return S.memo.get(k); }
  const getBars = (tf) => memo('bars.' + tf, () => D.candles(S.sym, tf));
  const getFund = () => memo('fund', () => D.fundamentals(S.sym));
  const getFin = () => memo('fin', () => D.statements(S.sym));
  const getCoin = () => memo('coin', () => D.coinInfo(S.sym));
  const getNews = () => memo('news', () => D.news(S.sym));

  /* ---------- price statistics from daily bars ---------- */
  function barAt(bars, t) { // last bar at or before time t
    if (!bars.length || bars[0].t > t + DAY) return null;
    let lo = 0, hi = bars.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].t <= t) lo = m; else hi = m - 1; }
    return bars[lo];
  }
  function perf(bars) {
    const n = bars.length - 1; if (n < 1) return [];
    const L = bars[n], now = L.t, y0 = Date.UTC(new Date(now).getUTCFullYear(), 0, 1) - 1;
    const back = d => barAt(bars, now - d * DAY);
    const P = [['1D', bars[n - 1]], ['1W', back(7)], ['1M', back(30)], ['3M', back(91)], ['6M', back(182)], ['YTD', barAt(bars, y0)], ['1Y', back(365)], ['3Y', back(365 * 3)], ['5Y', back(365 * 5)]];
    return P.filter(([, b]) => b && b !== L).map(([k, b]) => [k, L.c / b.c - 1]);
  }
  function priceStats(bars, crypto) {
    const n = bars.length - 1, L = bars[n], yr = bars.filter(b => b.t > L.t - 365 * DAY);
    const hi = Math.max(...yr.map(b => b.h)), lo = Math.min(...yr.map(b => b.l));
    const per = crypto ? 365 : 252, rets = [];
    for (let i = Math.max(1, n - per + 1); i <= n; i++) rets.push(Math.log(bars[i].c / bars[i - 1].c));
    const mu = rets.reduce((a, b) => a + b, 0) / (rets.length || 1), sd = Math.sqrt(rets.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, rets.length - 1));
    let peak = -Infinity, mdd = 0; for (const b of yr) { peak = Math.max(peak, b.c); mdd = Math.min(mdd, b.c / peak - 1); }
    const v30 = bars.slice(-30).reduce((a, b) => a + b.v, 0) / Math.min(30, bars.length);
    const c = bars.map(b => b.c), s50 = last(TA.sma(c, 50)), s200 = last(TA.sma(c, 200));
    return { last: L, prev: bars[n - 1], hi52: hi, lo52: lo, vol: sd * Math.sqrt(per), mdd, avgVol: v30, sma50: s50, sma200: s200, fromHigh: L.c / hi - 1, years: (L.t - bars[0].t) / (365.25 * DAY) };
  }
  function rangeBar(lo, hi, cur, label) {
    const p = Math.max(0, Math.min(100, (cur - lo) / ((hi - lo) || 1) * 100));
    return h('div', { class: 'rng' }, h('div', { class: 'rng-h' }, h('span', null, label), h('span', { class: 'muted' }, Math.round(p) + '% of the range')), h('div', { class: 'bar' }, h('i', { style: { left: p + '%' }, title: 'Now ' + px(cur) })), h('div', { class: 'ends' }, h('span', null, px(lo)), h('span', null, px(hi))));
  }
  function perfStrip(list) {
    if (!list.length) return null;
    return h('div', { class: 'perf', role: 'list', 'aria-label': 'Performance' }, list.map(([k, v]) => h('div', { role: 'listitem' }, h('span', null, k), h('b', { class: G.U.tone(v) }, spct(v, Math.abs(v) >= 10 ? 0 : 1)))));
  }
  function about(text) {
    if (!text) return null;
    const p = h('p', { class: 'clamp' }, text.length > 1600 ? text.slice(0, 1600).replace(/\s\S*$/, '') + '…' : text);
    const more = text.length > 360 ? h('button', { class: 'linkbtn', onclick: () => { const c = p.classList.toggle('clamp'); more.textContent = c ? 'Read more' : 'Show less'; } }, 'Read more') : null;
    return [p, more];
  }
  function demoNote(d) {
    return d && d.demo ? h('div', { class: 'callout warn' }, h('p', null, h('b', null, 'Simulated prices. '), 'Price-based figures here are computed from simulated bars because no real price source answered for ' + S.sym.symbol + '. ', d.reason === 'nokey' ? 'Add a free Twelve Data key for real stock prices.' : '')) : null;
  }

  /* ---------- mounting ---------- */
  function mount(el) { root = el; S = { sym: null, tab: store.get('insTab', 'overview'), seq: 0, memo: new Map(), techTf: null, hist: { freq: '1d', range: '1Y', rows: 40 } }; if (!TABS.some(t => t[0] === S.tab)) S.tab = 'overview'; }
  function stop() { root = null; if (S) S.seq++; }
  function show(sym, { tf, force } = {}) {
    if (!root) return;
    const k = sym.type + ':' + sym.symbol;
    if (!force && S.sym && S.key === k) return;
    S.sym = sym; S.key = k; S.memo = new Map(); S.hist.rows = 40;
    const techList = techIntervals();
    S.techTf = techList.includes(tf) ? tf : '1d';
    render();
  }
  function render() {
    if (!root) return;
    const seq = ++S.seq;
    const tabs = h('div', { class: 'ins-tabs', role: 'tablist', 'aria-label': S.sym.symbol + ' details' }, TABS.map(([k, l]) => h('button', { role: 'tab', id: 'ins-t-' + k, 'aria-selected': String(k === S.tab), 'aria-controls': 'ins-body', tabindex: k === S.tab ? 0 : -1, onclick: () => { S.tab = k; store.set('insTab', k); render(); }, onkeydown: e => { const i = TABS.findIndex(t => t[0] === S.tab), j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null; if (j == null) return; e.preventDefault(); S.tab = TABS[(j + TABS.length) % TABS.length][0]; store.set('insTab', S.tab); render(); root.querySelector('#ins-t-' + S.tab).focus(); } }, l)));
    const body = h('div', { class: 'ins-body', id: 'ins-body', role: 'tabpanel', 'aria-labelledby': 'ins-t-' + S.tab });
    root.replaceChildren(tabs, body);
    const f = { overview, news, health, technical, history }[S.tab];
    f(body, () => seq === S.seq && !!root).catch(e => { console.error(e); if (seq === S.seq && root) body.replaceChildren(h('div', { class: 'callout warn' }, h('p', null, 'Could not load this section: ' + e.message))); });
  }

  /* ================= OVERVIEW ================= */
  async function overview(body, alive) {
    add(body, loading());
    const sym = S.sym, crypto = sym.type === 'crypto';
    const [d, extra] = await Promise.all([getBars('1d').catch(() => null), crypto ? getCoin() : getFund()]);
    if (!alive()) return;
    body.replaceChildren();
    const bars = d && d.bars && d.bars.length > 2 ? d.bars : null, ps = bars ? priceStats(bars, crypto) : null;
    add(body, demoNote(d));
    const left = h('div'), right = h('div');
    add(body, h('div', { class: 'ins-grid' }, left, right));
    if (bars) add(left, sec('Performance', perfStrip(perf(bars))));
    if (crypto) {
      const c = extra && !extra.none ? extra : null;
      const stats = h('div', { class: 'kvs' },
        kv('Price', px(ps && ps.last.c)), kv('Day range', ps ? px(ps.last.l) + ' – ' + px(ps.last.h) : null),
        kv('Market cap', c ? money(c.mcap) : null), kv('Rank by market cap', c && c.rank ? '#' + c.rank : null),
        kv('Fully diluted value', c ? money(c.fdv) : null, 'Price × maximum (or total) supply'),
        kv('24h volume', c ? money(c.volume) : null), kv('Volume / market cap', c && c.mcap ? pct(c.volume / c.mcap, 2) : null, 'Share of the market value that traded in 24 hours: a liquidity gauge'),
        kv('Circulating supply', c ? big(c.circ) + ' ' + sym.symbol : null), kv('Max supply', c ? (c.max ? big(c.max) : c.maxInfinite ? 'No cap' : '–') : null),
        kv('All-time high', c && c.ath ? px(c.ath) + ' · ' + dstr(c.athDate) : null), kv('Below all-time high', c ? spct(c.athChg / 100) : null),
        kv('All-time low', c && c.atl ? px(c.atl) + ' · ' + dstr(c.atlDate) : null),
        kv('52-week high', ps ? px(ps.hi52) : null), kv('52-week low', ps ? px(ps.lo52) : null),
        kv('Volatility (1Y, annualised)', ps ? pct(ps.vol, 0) : null, 'Standard deviation of daily returns scaled to a year'),
        kv('Launched', c && c.genesis ? dstr(c.genesis) : null), kv('Algorithm', c && c.algo));
      add(left, sec('Key statistics', stats));
      if (ps) add(left, rangeBar(ps.lo52, ps.hi52, ps.last.c, '52-week range'));
      if (c && c.max && c.circ) add(left, h('div', { class: 'rng' }, h('div', { class: 'rng-h' }, h('span', null, 'Supply issued'), h('span', { class: 'muted' }, pct(c.circ / c.max, 0) + ' of max supply')), h('div', { class: 'bar fill' }, h('b', { style: { width: Math.min(100, c.circ / c.max * 100) + '%' } }))));
      add(right, sec('About ' + ((c && c.name) || D.coinName(sym.symbol) || sym.symbol),
        c ? about(c.description) : h('p', { class: 'muted' }, extra && extra.none ? ['Coin details from CoinGecko are not reachable right now (its free API allows a few requests a minute). ', retryBtn()] : 'No CoinGecko listing found for ' + sym.symbol + '.'),
        c && c.categories.length ? h('div', { class: 'tagrow' }, c.categories.map(x => h('span', { class: 'chip' }, x))) : null,
        c ? h('div', { class: 'links' }, [[c.homepage, 'Website'], [c.whitepaper, 'Whitepaper'], [c.explorer, 'Block explorer'], [c.subreddit, 'Reddit'], ['https://www.coingecko.com/en/coins/' + c.id, 'CoinGecko']].filter(x => x[0]).map(([u, t]) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t, ' ↗'))) : null));
      add(right, sec('Learn', h('ul', { class: 'ins-learn' }, h('li', null, lessonLink('foundations', 'Investing foundations: what gives an asset value')), h('li', null, lessonLink('risk-psychology', 'Position sizing for volatile assets')))));
      add(body, note('Prices: ', d ? d.source : '–', '. Coin data: CoinGecko (cached for an hour).'));
      return;
    }
    // stocks and ETFs
    const f = extra && !extra.none ? extra : null, s = (f && f.stats) || {}, p = (f && f.profile) || {};
    const stats = h('div', { class: 'kvs' },
      kv('Previous close', px(ps && ps.prev.c)), kv('Day range', ps ? px(ps.last.l) + ' – ' + px(ps.last.h) : null),
      kv('52-week range', isNum(s.low52) ? px(s.low52) + ' – ' + px(s.high52) : ps ? px(ps.lo52) + ' – ' + px(ps.hi52) : null),
      kv('Market cap', money(s.mcap)), kv('P/E (TTM)', ratio(s.pe), 'Price ÷ earnings per share over the last 12 months'), kv('Forward P/E', ratio(s.fpe), 'Price ÷ expected earnings for the next year'),
      kv('EPS (TTM)', isNum(s.eps) ? '$' + s.eps.toFixed(2) : null), kv('Dividend', isNum(s.divRate) && s.divRate > 0 ? '$' + s.divRate.toFixed(2) + ' (' + pct(s.divYield, 2) + ')' : f ? (s.divYield === 0 || s.divRate === 0 ? 'None' : null) : null),
      kv('Ex-dividend date', s.exDiv ? dstr(s.exDiv) : null), kv('Beta', ratio(s.beta), 'Sensitivity to the market: 1 moves with the market, above 1 swings more'),
      kv('Avg volume (3M)', isNum(s.avgVol90) ? big(s.avgVol90) : ps ? big(ps.avgVol) : null), kv('Shares outstanding', big(s.shares)),
      kv('Revenue (TTM)', money(s.revenue)), kv('Net income (TTM)', money(s.netIncome)), kv('Profit margin', pct(s.netM)),
      kv('Price / book', ratio(s.pb)), kv('Held by institutions', pct(s.institutions, 0)), kv('Short interest', pct(s.shortPct, 2), 'Shares sold short as a share of shares outstanding'),
      kv('Analyst target', isNum(s.target) ? px(s.target) : null),
      kv('Volatility (1Y)', ps ? pct(ps.vol, 0) : null, 'Annualised standard deviation of daily returns'), kv('Max drawdown (1Y)', ps ? pct(ps.mdd, 0) : null, 'Largest fall from a peak during the last year'));
    add(left, sec('Key statistics', stats));
    if (ps) add(left, rangeBar(isNum(s.low52) ? s.low52 : ps.lo52, isNum(s.high52) ? s.high52 : ps.hi52, ps.last.c, '52-week range'));
    if (s.ratings && s.ratings.some(Boolean)) {
      const tot = s.ratings.reduce((a, b) => a + b, 0), lab = ['Strong buy', 'Buy', 'Hold', 'Sell', 'Strong sell'], col = ['#2fbf88', '#7de0b6', '#8592a4', '#ff9c98', '#f0625d'];
      add(left, sec('Analyst ratings (' + tot + ')', h('div', { class: 'stack' }, s.ratings.map((v, i) => v ? h('i', { style: { flex: v, background: col[i] }, title: lab[i] + ': ' + v }) : null)), h('div', { class: 'stack-l' }, s.ratings.map((v, i) => h('span', null, h('i', { style: { background: col[i] } }), lab[i] + ' ' + v)))));
    }
    if (f && f.earnings && f.earnings.length) {
      const rows = f.earnings.slice(0, 6);
      add(left, sec('Earnings per share', h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Report date'), h('th', { class: 'r' }, 'Estimate'), h('th', { class: 'r' }, 'Actual'), h('th', { class: 'r' }, 'Surprise'))),
        h('tbody', null, rows.map(e => h('tr', null, h('td', null, dstr(e.date), e.act == null ? h('span', { class: 'chip', style: { marginLeft: '6px' } }, 'Upcoming') : null), h('td', { class: 'r' }, isNum(e.est) ? e.est.toFixed(2) : '–'), h('td', { class: 'r' }, isNum(e.act) ? e.act.toFixed(2) : '–'), h('td', { class: 'r ' + (isNum(e.surprise) ? G.U.tone(e.surprise) : '') }, isNum(e.surprise) ? (e.surprise >= 0 ? '+' : '') + e.surprise.toFixed(1) + '%' : '–'))))))));
    }
    const facts = h('div', { class: 'kvs one' }, kv('Sector', p.sector), kv('Industry', p.industry), kv('Type', p.type), kv('Exchange', p.exchange), kv('Employees', isNum(p.employees) ? p.employees.toLocaleString('en-US') : null), kv('Headquarters', p.hq), kv('CEO', p.ceo), kv('Listed since', p.ipo ? dstr(p.ipo) : null), kv('Fiscal year ends', s.fyEnd ? dstr(s.fyEnd) : null));
    add(right, sec('About ' + (p.name || sym.name || sym.symbol), f ? about(p.description) : null, f ? facts : null,
      p.website ? h('div', { class: 'links' }, h('a', { href: p.website, target: '_blank', rel: 'noopener' }, p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), ' ↗')) : null));
    if (!f) add(right, fundNeed(extra));
    add(right, sec('Learn', h('ul', { class: 'ins-learn' }, h('li', null, lessonLink('value-investing', 'Reading P/E, P/B and the Graham tests')), h('li', null, lessonLink('foundations', 'Investing foundations')), /ETF|Fund/i.test(p.type || sym.name || '') ? h('li', null, lessonLink('passive-etf')) : null)));
    add(body, note('Prices: ', d ? d.source : '–', '.', f ? ' Company data: ' + f.source + ' (cached for a day).' : ''));
  }
  function fundNeed(r) {
    const sym = S.sym;
    return h('div', { class: 'callout tip' }, h('span', { class: 'ct' }, 'Company figures need a free data key'),
      h('p', null, r && r.hasKey ? 'Your keys did not return company data for ' + sym.symbol + ' (free plans limit some endpoints and calls per minute). ' + ((r.errors || [])[0] ? 'Last message: ' + r.errors[0] : '') : 'Profile, valuation, earnings and dividends come from Finnhub (free key), Alpha Vantage (free key, 25 calls a day) or Twelve Data. AAPL and QQQ work without a key, so you can try them now.'),
      h('p', null, keyBtn()));
  }

  /* ================= NEWS ================= */
  async function news(body, alive) {
    add(body, loading('Loading headlines…'));
    const r = await getNews(); if (!alive()) return;
    body.replaceChildren();
    if (!r || r.error && !r.items.length) { add(body, h('p', { class: 'muted' }, 'News sources are not reachable from here right now.')); return; }
    if (r.kind === 'discussion') add(body, h('div', { class: 'callout tip' }, h('span', { class: 'ct' }, 'No news key yet'), h('p', null, `Showing recent Hacker News stories that mention “${r.query}”. Some may not be about ${S.sym.symbol}. For company and coin headlines, add a free Finnhub key (or an Alpha Vantage key, which also scores each story's sentiment).`), h('p', null, keyBtn())));
    if (r.note) add(body, h('p', { class: 'muted', style: { fontSize: '14px' } }, r.note));
    if (!r.items.length) { add(body, h('p', { class: 'muted' }, 'No recent stories found.')); return; }
    const scored = r.items.filter(n => isNum(n.sentiment));
    if (scored.length) {
      const avg = scored.reduce((a, n) => a + n.sentiment, 0) / scored.length, cnt = k => scored.filter(n => k(n.sentiment)).length;
      const pos = cnt(v => v >= 0.15), neg = cnt(v => v <= -0.15), neu = scored.length - pos - neg;
      add(body, h('div', { class: 'sent-sum' }, h('div', null, h('b', { class: avg >= 0.15 ? 'up' : avg <= -0.15 ? 'down' : '' }, sentLabel(avg)), h('span', { class: 'muted' }, ` average sentiment score ${avg.toFixed(2)} across ${scored.length} stories`)),
        h('div', { class: 'stack' }, pos ? h('i', { style: { flex: pos, background: '#2fbf88' }, title: pos + ' bullish' }) : null, neu ? h('i', { style: { flex: neu, background: '#8592a4' }, title: neu + ' neutral' }) : null, neg ? h('i', { style: { flex: neg, background: '#f0625d' }, title: neg + ' bearish' }) : null),
        h('div', { class: 'stack-l' }, h('span', null, h('i', { style: { background: '#2fbf88' } }), pos + ' bullish'), h('span', null, h('i', { style: { background: '#8592a4' } }), neu + ' neutral'), h('span', null, h('i', { style: { background: '#f0625d' } }), neg + ' bearish'))));
    }
    const filt = h('input', { type: 'search', placeholder: 'Filter headlines', 'aria-label': 'Filter headlines', class: 'ins-filter' });
    const list = h('div', { class: 'news-list' });
    const draw = () => {
      const q = filt.value.trim().toLowerCase(), items = r.items.filter(n => !q || (n.title + ' ' + (n.summary || '')).toLowerCase().includes(q));
      list.replaceChildren(...items.map(n => h('article', { class: 'news-i' },
        h('a', { href: n.url, target: '_blank', rel: 'noopener' }, n.title),
        n.summary && n.summary !== n.title ? h('p', { class: 's' }, n.summary) : null,
        h('div', { class: 'm' }, n.source, ' · ', fmt.ago(n.t), isNum(n.sentiment) ? h('span', { class: 'pill ' + (n.sentiment >= 0.15 ? 'good' : n.sentiment <= -0.15 ? 'weak' : 'na') }, n.sentimentLabel || sentLabel(n.sentiment)) : null,
          n.discuss ? [' · ', h('a', { href: n.discuss, target: '_blank', rel: 'noopener', class: 'sub' }, (n.points || 0) + ' points, ' + (n.comments || 0) + ' comments')] : null))));
      if (!items.length) list.append(h('p', { class: 'muted' }, 'No headlines match.'));
    };
    filt.addEventListener('input', draw); draw();
    add(body, filt, list, note('Source: ', r.source, '. Headlines open on the publisher\'s site. ', lessonLink('risk-psychology', 'Why news-driven trades are risky')));
  }
  const sentLabel = v => v >= 0.35 ? 'Bullish' : v >= 0.15 ? 'Somewhat bullish' : v <= -0.35 ? 'Bearish' : v <= -0.15 ? 'Somewhat bearish' : 'Neutral';

  /* ================= HEALTH ================= */
  const R = { good: 1, fair: 0.5, weak: 0 };
  const grade = (v, good, fair, higherIsBetter = true) => !isNum(v) ? null : higherIsBetter ? (v >= good ? 'good' : v >= fair ? 'fair' : 'weak') : (v <= good ? 'good' : v <= fair ? 'fair' : 'weak');
  const chk = (name, val, r, nt) => ({ name, val, r, nt });
  function cagr(a, b, yrs) { return isNum(a) && isNum(b) && a > 0 && b > 0 && yrs > 0 ? Math.pow(b / a, 1 / yrs) - 1 : null; }

  async function health(body, alive) {
    add(body, loading('Checking the numbers…'));
    const sym = S.sym, crypto = sym.type === 'crypto';
    const [d, a, fin] = await Promise.all([getBars('1d').catch(() => null), crypto ? getCoin() : getFund(), crypto ? null : getFin().catch(() => null)]);
    if (!alive()) return;
    body.replaceChildren();
    const bars = d && d.bars && d.bars.length > 30 ? d.bars : null, ps = bars ? priceStats(bars, crypto) : null;
    add(body, demoNote(d));
    const cats = [];
    // price & risk (both kinds)
    const risk = ps ? [
      chk('Volatility (1Y, annualised)', pct(ps.vol, 0), crypto ? grade(ps.vol, 0.5, 0.9, false) : grade(ps.vol, 0.25, 0.45, false), 'How much the price swings. Lower means steadier.'),
      chk('Max drawdown (1Y)', pct(ps.mdd, 0), crypto ? grade(ps.mdd, -0.3, -0.6) : grade(ps.mdd, -0.15, -0.35), 'The deepest fall from a peak in the last year.'),
      chk('Distance from 52-week high', pct(ps.fromHigh, 0), crypto ? grade(ps.fromHigh, -0.2, -0.5) : grade(ps.fromHigh, -0.1, -0.3)),
      chk('Long-term trend', isNum(ps.sma200) ? (ps.last.c > ps.sma200 ? 'Above' : 'Below') + ' the 200-day average' : '–', isNum(ps.sma200) ? (ps.last.c > ps.sma200 ? (ps.sma50 > ps.sma200 ? 'good' : 'fair') : 'weak') : null, 'Price above a rising 200-day average is the classic sign of a primary uptrend.')
    ] : [];
    if (crypto) {
      const c = a && !a.none ? a : null;
      if (c) {
        const liq = c.mcap ? c.volume / c.mcap : null, issued = c.max && c.circ ? c.circ / c.max : null, fdvr = c.fdv && c.mcap ? c.fdv / c.mcap : null, age = c.genesis ? (Date.now() - Date.parse(c.genesis)) / (365.25 * DAY) : ps ? ps.years : null;
        cats.push({ name: 'Size & liquidity', items: [chk('Market-cap rank', c.rank ? '#' + c.rank : '–', c.rank ? grade(c.rank, 10, 50, false) : null), chk('Market cap', money(c.mcap), grade(c.mcap, 1e10, 1e9)), chk('24h volume ÷ market cap', pct(liq, 1), liq == null ? null : liq > 0.6 ? 'fair' : grade(liq, 0.03, 0.01), liq > 0.6 ? 'Unusually high turnover can mean speculative or inflated volume.' : 'Higher means easier to trade in size without moving the price.')] });
        cats.push({ name: 'Supply', items: [chk('Supply already issued', issued == null ? (c.maxInfinite ? 'No maximum' : '–') : pct(issued, 0), issued == null ? (c.maxInfinite ? 'fair' : null) : grade(issued, 0.8, 0.5), 'Coins still to be issued dilute holders, like new shares.'), chk('Fully diluted ÷ market cap', fdvr ? fdvr.toFixed(2) + '×' : '–', fdvr ? grade(fdvr, 1.1, 1.5, false) : null, 'Far above 1 means large future unlocks.'), chk('Track record', isNum(age) ? age.toFixed(1) + ' years' : '–', grade(age, 8, 3), 'Older networks have survived more cycles.')] });
      }
      if (risk.length) cats.push({ name: 'Price & risk', items: risk });
      drawHealth(body, cats, crypto);
      if (!c) add(body, h('p', { class: 'muted' }, 'Coin details from CoinGecko are not reachable right now, so only price-based checks are shown. ', retryBtn()));
      add(body, h('p', { class: 'disc' }, 'An educational checklist, not a rating or advice. Crypto assets have no earnings or balance sheet, so these checks look at size, liquidity, supply and price risk. ', lessonLink('risk-psychology', 'See Risk & psychology')));
      return;
    }
    const f = a && !a.none ? a : null, s = (f && f.stats) || {}, Y = fin && fin.years ? fin.years.filter(y => isNum(y.revenue)) : [];
    const y0 = Y[0] || {}, y1 = Y[1] || {}, yn = Y[Y.length - 1] || {}, yrs = Y.length > 1 ? y0.year - yn.year : 0;
    const price = ps ? ps.last.c : null;
    const isFund = (f && f.fund) || (f && !Y.length && s.revenue == null && s.netM == null);
    if (isFund) {
      const fundItems = [chk('Dividend yield', isNum(s.divYield) ? pct(s.divYield, 2) : '–', null, 'Paid out from the dividends of the fund\'s holdings.'), chk('P/E of the holdings', ratio(s.pe, 1), isNum(s.pe) ? grade(s.pe, 15, 25, false) : null, 'Weighted price/earnings of the companies the fund owns.'), chk('Average daily volume', big(s.avgVol90), isNum(s.avgVol90) ? grade(s.avgVol90, 1e6, 1e5) : null, 'Heavily traded funds have tight bid/ask spreads.')];
      cats.push({ name: 'Fund', items: fundItems });
    } else if (f || Y.length) {
      const roe = pickN(s.roe, y0.netIncome / y0.equity), netM = pickN(s.netM, y0.netIncome / y0.revenue), opM = pickN(s.opM, y0.opIncome / y0.revenue), roa = pickN(s.roa, y0.netIncome / y0.totalAssets);
      cats.push({ name: 'Profitability', items: [chk('Return on equity', pct(roe), y0.equity < 0 ? 'fair' : grade(roe, 0.15, 0.08), roe > 1 ? 'Very high because equity is small after buybacks; check debt too.' : 'Profit earned on shareholders\' money. Buffett looks for 15% or more.'), chk('Net profit margin', pct(netM), grade(netM, 0.15, 0.05)), chk('Operating margin', pct(opM), grade(opM, 0.15, 0.05)), chk('Return on assets', pct(roa), grade(roa, 0.08, 0.03))] });
      const rg1 = Y.length > 1 ? y0.revenue / y1.revenue - 1 : s.revGrowthQ, rc = cagr(yn.revenue, y0.revenue, yrs), ec = cagr(yn.eps, y0.eps, yrs);
      cats.push({ name: 'Growth', items: [chk('Revenue growth (latest year)', spct(rg1), grade(rg1, 0.1, 0)), chk(`Revenue growth per year${yrs ? ' (' + yrs + 'Y)' : ''}`, spct(pickN(rc, s.revGrowth5y)), grade(pickN(rc, s.revGrowth5y), 0.07, 0.02)), chk(`EPS growth per year${yrs ? ' (' + yrs + 'Y)' : ''}`, spct(pickN(ec, s.epsGrowth5y)), grade(pickN(ec, s.epsGrowth5y), 0.08, 0)), chk('Quarterly earnings growth (YoY)', spct(s.epsGrowthQ), grade(s.epsGrowthQ, 0.1, 0))] });
      const cr = pickN(s.current, y0.currentAssets / y0.currentLiab), totalDebt = pickN(s.debt, y0.ltDebt), eq = y0.equity, de = pickN(s.de, isNum(totalDebt) && eq > 0 ? totalDebt / eq : null), cash = pickN(s.cash, y0.cash), cov = y0.interest ? y0.ebit / Math.abs(y0.interest) : null;
      const z = altman(y0, s, price);
      cats.push({ name: 'Financial strength', items: [chk('Current ratio', ratio(cr), grade(cr, 1.5, 1), 'Current assets ÷ bills due within a year. Graham wanted 2 or more.'), chk('Debt ÷ equity', isNum(de) ? de.toFixed(2) : eq < 0 ? 'Negative equity' : '–', eq < 0 ? 'weak' : grade(de, 0.5, 1.5, false)), chk('Cash ÷ debt', isNum(cash) && totalDebt ? (cash / totalDebt).toFixed(2) + '×' : totalDebt === 0 ? 'No debt' : '–', totalDebt === 0 ? 'good' : isNum(cash) && totalDebt ? grade(cash / totalDebt, 1, 0.3) : null), chk('Interest coverage', isNum(cov) ? cov.toFixed(1) + '×' : '–', grade(cov, 8, 3), 'Operating profit ÷ interest expense.'), chk('Altman Z-score', z ? z.z.toFixed(2) : '–', z ? (z.z > 2.99 ? 'good' : z.z >= 1.81 ? 'fair' : 'weak') : null, z ? (z.z > 2.99 ? 'Safe zone' : z.z >= 1.81 ? 'Grey zone' : 'Distress zone') + ' (designed for manufacturers; less meaningful for banks).' : null)] });
      const fcf = pickN(s.fcf, y0.fcf), rev = pickN(s.revenue, y0.revenue), ocf = pickN(s.ocf, y0.ocf), ni = pickN(s.netIncome, y0.netIncome), fcfYears = Y.filter(y => isNum(y.fcf)), posYears = fcfYears.filter(y => y.fcf > 0).length;
      cats.push({ name: 'Cash flow', items: [chk('Free cash flow margin', isNum(fcf) && rev ? pct(fcf / rev) : '–', isNum(fcf) && rev ? (fcf <= 0 ? 'weak' : grade(fcf / rev, 0.1, 0)) : null, 'Cash left after investment, per dollar of sales.'), chk('Operating cash flow ÷ net income', isNum(ocf) && ni > 0 ? (ocf / ni).toFixed(2) + '×' : '–', isNum(ocf) && ni > 0 ? grade(ocf / ni, 1, 0.8) : null, 'Above 1 means profits are backed by cash (good earnings quality).'), chk('Years with positive free cash flow', fcfYears.length ? posYears + ' of ' + fcfYears.length : '–', fcfYears.length ? (posYears === fcfYears.length ? 'good' : posYears >= fcfYears.length / 2 ? 'fair' : 'weak') : null)] });
      const pe = pickN(s.pe, price && y0.eps > 0 ? price / y0.eps : null), pb = pickN(s.pb, price && s.bvps ? price / s.bvps : null);
      cats.push({ name: 'Valuation', items: [chk('P/E (TTM)', isNum(pe) ? (pe > 0 ? pe.toFixed(1) : 'Losses') : '–', isNum(pe) ? (pe <= 0 ? 'weak' : grade(pe, 15, 25, false)) : null, 'Graham\'s limit for a defensive investor: 15.'), chk('PEG ratio', ratio(s.peg), grade(s.peg, 1, 2, false), 'P/E divided by growth. Below 1 is often called cheap for its growth.'), chk('Price / book', ratio(pb), grade(pb, 1.5, 4, false)), chk('Price / sales', ratio(s.ps), grade(s.ps, 2, 6, false)), chk('EV / EBITDA', ratio(s.evEbitda), grade(s.evEbitda, 10, 18, false))] });
      const divYears = Y.filter(y => isNum(y.dividends)), paid = divYears.filter(y => y.dividends < 0).length;
      const divs = [chk('Dividend yield', isNum(s.divYield) ? pct(s.divYield, 2) : '–', isNum(s.divYield) && s.divYield > 0 ? grade(s.divYield, 0.02, 0) : null), chk('Payout ratio', pct(s.payout, 0), s.payout > 0 ? grade(s.payout, 0.6, 0.9, false) : null, 'Share of profit paid out. Very high payouts leave little room for a bad year.'), chk('Years with a dividend', divYears.length ? paid + ' of ' + divYears.length : '–', divYears.length && paid ? (paid === divYears.length ? 'good' : 'fair') : null)];
      if (divs.some(x => x.r)) cats.push({ name: 'Dividends', items: divs });
    }
    if (risk.length) cats.push({ name: 'Price & risk', items: risk });
    drawHealth(body, cats, false);
    if (isFund) add(body, h('div', { class: 'callout tip' }, h('p', null, 'Company balance-sheet checks do not apply to a fund. Judge an ETF by its costs, what it holds, how closely it tracks its index and how easily it trades. ', lessonLink('passive-etf', 'Passive investing and ETFs'), ' · ', lessonLink('etf-trading', 'Trading ETFs'))));
    else if (!f && !Y.length) add(body, fundNeed(a));
    if (Y.length && !isFund) {
      const cards = h('div', { class: 'hcards' });
      add(cards, grahamCard(Y, s, price), piotroskiCard(Y), finTable(Y));
      add(body, sec('Deeper checks', cards));
    }
    add(body, h('p', { class: 'disc' }, 'An educational checklist built from reported figures, not a rating or advice. Thresholds are rules of thumb from the course books; good companies can fail some of them (young growth firms, banks, cyclical firms). ',
      lessonLink('value-investing', 'Learn the Graham approach'), Y.length || f ? ' · Data: ' + [f && f.source, fin && fin.source].filter(Boolean).filter((v, i, x) => x.indexOf(v) === i).join(', ') + '.' : ''));
  }
  const pickN = (...v) => { for (const x of v) if (isNum(x)) return x; return null; };
  function altman(y, s, price) {
    const TA_ = y.totalAssets, mv = pickN(s.mcap, price && y.shares ? price * y.shares : null);
    if (!TA_ || !isNum(y.currentAssets) || !isNum(y.currentLiab) || !isNum(y.retained) || !isNum(y.ebit) || !y.totalLiab || !isNum(mv) || !isNum(y.revenue)) return null;
    const z = 1.2 * (y.currentAssets - y.currentLiab) / TA_ + 1.4 * y.retained / TA_ + 3.3 * y.ebit / TA_ + 0.6 * mv / y.totalLiab + 1.0 * y.revenue / TA_;
    return { z };
  }
  function drawHealth(body, cats, crypto) {
    const scored = cats.map(c => { const r = c.items.filter(i => i.r); return { ...c, score: r.length ? r.reduce((a, i) => a + R[i.r], 0) / r.length : null, n: r.length }; }).filter(c => c.n);
    if (!scored.length) { add(body, h('p', { class: 'muted' }, 'Not enough data for a health check.')); return; }
    const overall = scored.reduce((a, c) => a + c.score, 0) / scored.length, pctv = Math.round(overall * 100);
    const word = pctv >= 70 ? 'Strong' : pctv >= 50 ? 'Fair' : pctv >= 35 ? 'Mixed' : 'Weak';
    const col = s => s >= 0.7 ? 'var(--up)' : s >= 0.45 ? 'var(--warn)' : 'var(--down)';
    const ring = `<svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true"><circle cx="60" cy="60" r="50" fill="none" stroke="#223044" stroke-width="12"/><circle cx="60" cy="60" r="50" fill="none" stroke="${overall >= 0.7 ? '#2fbf88' : overall >= 0.45 ? '#e3b341' : '#f0625d'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(overall * 314.16).toFixed(1)} 400" transform="rotate(-90 60 60)"/><text x="60" y="58" text-anchor="middle" fill="#e8edf3" font-size="30" font-weight="700" font-family="inherit">${pctv}</text><text x="60" y="80" text-anchor="middle" fill="#8592a4" font-size="13" font-family="inherit">of 100</text></svg>`;
    add(body, h('div', { class: 'hs-top' }, h('div', { html: ring, role: 'img', 'aria-label': 'Health score ' + pctv + ' of 100' }),
      h('div', null, h('h3', { class: 'hs-word' }, word + (crypto || scored.every(c => c.name === 'Price & risk' || c.name === 'Fund') ? ' profile' : ' fundamentals')), h('p', { class: 'muted', style: { margin: '0 0 8px', fontSize: '14px' } }, `${scored.reduce((a, c) => a + c.n, 0)} checks scored: a pass counts 1, borderline ½, a miss 0.`),
        h('div', { class: 'hbars' }, scored.map(c => h('div', { class: 'hb' }, h('span', null, c.name), h('span', { class: 'tr' }, h('i', { style: { width: Math.max(4, c.score * 100) + '%', background: col(c.score) } })), h('b', null, Math.round(c.score * 100))))))));
    const cards = h('div', { class: 'hcards' });
    cats.forEach(c => { const items = c.items.filter(i => i.val !== '–' || i.r); if (!items.length) return; const sc = scored.find(x => x.name === c.name); add(cards, h('div', { class: 'hcard' }, h('h4', null, c.name, sc ? h('span', { class: 'pill ' + (sc.score >= 0.7 ? 'good' : sc.score >= 0.45 ? 'fair' : 'weak') }, Math.round(sc.score * 100) + '/100') : null), items.map(chkRow))); });
    add(body, cards);
  }
  function chkRow(i) {
    const sym = { good: '✓', fair: '~', weak: '✗' }[i.r] || '·', lab = { good: 'Pass', fair: 'Borderline', weak: 'Miss' }[i.r] || 'Not scored';
    return h('div', { class: 'chk' }, h('span', { class: 'ic ' + (i.r || 'na'), 'aria-label': lab, title: lab }, sym), h('span', null, i.name), h('span', { class: 'v' }, i.val), i.nt ? h('span', { class: 'nt' }, i.nt) : null);
  }
  function grahamCard(Y, s, price) {
    const y0 = Y[0], n = Y.length, eps = pickN(s.eps, y0.eps), bvps = pickN(s.bvps, y0.equity && y0.shares ? y0.equity / y0.shares : null);
    const pe = pickN(s.pe, price && eps > 0 ? price / eps : null), pb = pickN(s.pb, price && bvps > 0 ? price / bvps : null);
    const cr = pickN(s.current, y0.currentAssets / y0.currentLiab), wc = y0.currentAssets - y0.currentLiab;
    const third = Math.max(1, Math.floor(n / 3)), avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const epsNew = avg(Y.slice(0, third).map(y => y.eps).filter(isNum)), epsOld = avg(Y.slice(-third).map(y => y.eps).filter(isNum));
    const items = [
      ['Adequate size: sales of $2B or more', money(y0.revenue), y0.revenue >= 2e9],
      ['Strong finances: current ratio of 2 or more', ratio(cr), isNum(cr) ? cr >= 2 : null],
      ['Long-term debt no more than working capital', money(y0.ltDebt) + ' vs ' + money(wc), isNum(y0.ltDebt) && isNum(wc) ? y0.ltDebt <= wc : null],
      [`Earnings stability: profit every year (${n}Y)`, Y.filter(y => y.netIncome > 0).length + ' of ' + n, Y.every(y => y.netIncome > 0)],
      [`Dividend record: paid every year (${n}Y)`, Y.filter(y => y.dividends < 0).length + ' of ' + n, Y.some(y => isNum(y.dividends)) ? Y.every(y => y.dividends < 0) : null],
      [`Earnings growth of a third or more (${n}Y)`, isNum(epsNew) && isNum(epsOld) && epsOld > 0 ? spct(epsNew / epsOld - 1, 0) : '–', isNum(epsNew) && isNum(epsOld) && epsOld > 0 ? epsNew / epsOld - 1 >= 1 / 3 : null],
      ['Moderate P/E: 15 or less', ratio(pe, 1), isNum(pe) ? pe > 0 && pe <= 15 : null],
      ['Moderate price: P/E × P/B of 22.5 or less', isNum(pe) && isNum(pb) ? (pe * pb).toFixed(1) : '–', isNum(pe) && isNum(pb) ? pe > 0 && pe * pb <= 22.5 : null]
    ];
    const pass = items.filter(x => x[2] === true).length, known = items.filter(x => x[2] != null).length;
    const gn = eps > 0 && bvps > 0 ? Math.sqrt(22.5 * eps * bvps) : null;
    return h('div', { class: 'hcard' }, h('h4', null, 'Graham\'s defensive investor test', h('span', { class: 'pill ' + (pass >= 7 ? 'good' : pass >= 5 ? 'fair' : 'weak') }, pass + ' of ' + known)),
      items.map(([nm, v, ok]) => chkRow({ name: nm, val: v, r: ok == null ? null : ok ? 'good' : 'weak' })),
      gn ? h('p', { class: 'gn' }, 'Graham number √(22.5 × EPS × book value per share) = ', h('b', null, px(gn)), price ? [' vs price ', h('b', null, px(price)), ' → ', h('b', { class: price <= gn ? 'up' : 'down' }, price <= gn ? 'at or below' : spct(price / gn - 1, 0) + ' above')] : null) : null,
      h('p', { class: 'muted', style: { fontSize: '12.5px', margin: '6px 0 0' } }, 'From The Intelligent Investor, ch. 14. Graham used 10 years of earnings and 20 of dividends; here only ' + n + ' years are available. The size test uses a modern $2B in place of his 1970s $100M.'));
  }
  function piotroskiCard(Y) {
    if (Y.length < 2) return null;
    const [a, b] = Y, q = (x, y) => isNum(x) && isNum(y) && y ? x / y : null;
    const roa0 = q(a.netIncome, a.totalAssets), roa1 = q(b.netIncome, b.totalAssets), cfo0 = q(a.ocf, a.totalAssets);
    const lev0 = q(a.ltDebt || 0, a.totalAssets), lev1 = q(b.ltDebt || 0, b.totalAssets), cr0 = q(a.currentAssets, a.currentLiab), cr1 = q(b.currentAssets, b.currentLiab);
    const gm0 = q(a.grossProfit, a.revenue), gm1 = q(b.grossProfit, b.revenue), at0 = q(a.revenue, a.totalAssets), at1 = q(b.revenue, b.totalAssets);
    const t = (x, fn) => x.some(v => !isNum(v)) ? null : fn();
    const items = [
      ['Profitable (return on assets above 0)', pct(roa0), t([roa0], () => roa0 > 0)],
      ['Positive operating cash flow', money(a.ocf), t([a.ocf], () => a.ocf > 0)],
      ['Return on assets improved', pct(roa1) + ' → ' + pct(roa0), t([roa0, roa1], () => roa0 > roa1)],
      ['Cash flow exceeds profit (quality)', '', t([cfo0, roa0], () => cfo0 > roa0)],
      ['Less long-term debt relative to assets', pct(lev1) + ' → ' + pct(lev0), t([lev0, lev1], () => lev0 <= lev1)],
      ['Current ratio improved', ratio(cr1) + ' → ' + ratio(cr0), t([cr0, cr1], () => cr0 > cr1)],
      ['No new shares issued', big(b.shares) + ' → ' + big(a.shares), t([a.shares, b.shares], () => a.shares <= b.shares)],
      ['Gross margin improved', pct(gm1) + ' → ' + pct(gm0), t([gm0, gm1], () => gm0 > gm1)],
      ['Asset turnover improved', ratio(at1) + ' → ' + ratio(at0), t([at0, at1], () => at0 > at1)]
    ];
    const sc = items.filter(x => x[2] === true).length, known = items.filter(x => x[2] != null).length;
    return h('div', { class: 'hcard' }, h('h4', null, `Piotroski F-score (${b.year} → ${a.year})`, h('span', { class: 'pill ' + (sc >= 7 ? 'good' : sc >= 5 ? 'fair' : 'weak') }, sc + ' of ' + known)),
      items.map(([nm, v, ok]) => chkRow({ name: nm, val: v, r: ok == null ? null : ok ? 'good' : 'weak' })),
      h('p', { class: 'muted', style: { fontSize: '12.5px', margin: '6px 0 0' } }, 'Nine yes/no tests of improving profitability, finances and efficiency. 8–9 is strong, 0–3 weak.'));
  }
  function finTable(Y) {
    const rows = Y.slice(0, 6), cols = [['Revenue', y => money(y.revenue)], ['Net income', y => money(y.netIncome)], ['EPS', y => isNum(y.eps) ? y.eps.toFixed(2) : '–'], ['Free cash flow', y => money(y.fcf)], ['Dividends paid', y => isNum(y.dividends) ? money(Math.abs(y.dividends)) : '–'], ['Buybacks', y => isNum(y.buybacks) ? money(Math.abs(y.buybacks)) : '–'], ['Equity', y => money(y.equity)]];
    return h('div', { class: 'hcard wide' }, h('h4', null, 'Annual figures'), h('div', { class: 'tbl', style: { margin: 0 } }, h('table', { class: 'fin' }, h('thead', null, h('tr', null, h('th', null, 'Fiscal year'), rows.map(y => h('th', { class: 'r' }, String(y.year))))),
      h('tbody', null, cols.map(([nm, f]) => h('tr', null, h('td', null, nm), rows.map(y => h('td', { class: 'r' }, f(y)))))))));
  }

  /* ================= TECHNICAL ================= */
  const techIntervals = () => S.sym && S.sym.type === 'stock' ? ['15m', '1h', '1d', '1w', '1mo'] : ['15m', '1h', '4h', '1d', '1w', '1mo'];
  function signals(bars) {
    const n = bars.length - 1; if (n < 30) return null;
    const c = bars.map(b => b.c), p = c[n], ma = [];
    [5, 10, 20, 50, 100, 200].forEach(k => {
      if (n + 1 < k) return;
      const s = last(TA.sma(c, k)), e = last(TA.ema(c, k));
      ma.push({ k, s, e, as: p > s ? 'buy' : p < s ? 'sell' : 'neutral', ae: p > e ? 'buy' : p < e ? 'sell' : 'neutral' });
    });
    const o = [];
    const r = last(TA.rsi(bars, 14)); o.push({ name: 'RSI (14)', v: r.toFixed(1), a: r > 70 ? 'sell' : r < 30 ? 'buy' : r >= 55 ? 'buy' : r <= 45 ? 'sell' : 'neutral', note: r > 70 ? 'Overbought' : r < 30 ? 'Oversold' : null, lesson: 'oscillators' });
    const st = TA.stochastic(bars, 14, 3, 3), k = last(st.k), d = last(st.d); o.push({ name: 'Stochastic (14, 3, 3)', v: k.toFixed(1), a: k > 80 ? 'sell' : k < 20 ? 'buy' : k > d ? 'buy' : k < d ? 'sell' : 'neutral', note: k > 80 ? 'Overbought' : k < 20 ? 'Oversold' : null, lesson: 'oscillators' });
    const m = TA.macd(bars), ml = last(m.line), sg = last(m.signal); o.push({ name: 'MACD (12, 26, 9)', v: fmtSmall(ml - sg, p), a: ml > sg ? 'buy' : ml < sg ? 'sell' : 'neutral', note: 'Line ' + (ml > sg ? 'above' : 'below') + ' signal', lesson: 'oscillators' });
    const ax = TA.adx(bars, 14), av = last(ax.adx), pd = last(ax.pdi), md = last(ax.mdi); o.push({ name: 'ADX (14)', v: av.toFixed(1), a: av < 20 ? 'neutral' : pd > md ? 'buy' : 'sell', note: av < 20 ? 'No clear trend' : (pd > md ? '+DI' : '−DI') + ' leads, ' + (av >= 25 ? 'strong' : 'moderate') + ' trend', lesson: 'moving-averages' });
    const w = last(TA.williamsR(bars, 14)); o.push({ name: 'Williams %R (14)', v: w.toFixed(1), a: w > -20 ? 'sell' : w < -80 ? 'buy' : w > -50 ? 'buy' : 'sell', note: w > -20 ? 'Overbought' : w < -80 ? 'Oversold' : null, lesson: 'oscillators' });
    const cc = last(TA.cci(bars, 14)); o.push({ name: 'CCI (14)', v: cc.toFixed(1), a: cc > 200 ? 'sell' : cc < -200 ? 'buy' : cc > 100 ? 'buy' : cc < -100 ? 'sell' : 'neutral', note: cc > 200 ? 'Overbought' : cc < -200 ? 'Oversold' : null, lesson: 'oscillators' });
    const uo = ultimate(bars); if (isNum(uo)) o.push({ name: 'Ultimate Oscillator', v: uo.toFixed(1), a: uo > 70 ? 'sell' : uo < 30 ? 'buy' : uo > 50 ? 'buy' : uo < 50 ? 'sell' : 'neutral', note: uo > 70 ? 'Overbought' : uo < 30 ? 'Oversold' : null, lesson: 'oscillators' });
    const rc = last(TA.roc(bars, 12)); o.push({ name: 'Rate of change (12)', v: rc.toFixed(2) + '%', a: rc > 0 ? 'buy' : rc < 0 ? 'sell' : 'neutral', lesson: 'oscillators' });
    const e13 = last(TA.ema(c, 13)), bp = bars[n].h - e13 + (bars[n].l - e13); o.push({ name: 'Bull / bear power (13)', v: fmtSmall(bp, p), a: bp > 0 ? 'buy' : bp < 0 ? 'sell' : 'neutral', note: 'Elder: high and low vs 13-bar EMA', lesson: 'oscillators' });
    if (bars.slice(-20).some(b => b.v > 0)) { const mf = last(TA.mfi(bars, 14)); if (isNum(mf)) o.push({ name: 'Money flow index (14)', v: mf.toFixed(1), a: mf > 80 ? 'sell' : mf < 20 ? 'buy' : mf > 50 ? 'buy' : 'sell', note: mf > 80 ? 'Overbought' : mf < 20 ? 'Oversold' : null, lesson: 'volume-midas' }); }
    const atr = TA.atr(bars, 14), at = last(atr), atAvg = TA.sma(atr.map(v => v == null ? null : v), 50), aa = last(atAvg);
    const info = { atr: at, atrPct: at / p, atrHigh: isNum(aa) ? at > aa * 1.2 : null };
    const tally = arr => ({ buy: arr.filter(x => x === 'buy').length, sell: arr.filter(x => x === 'sell').length, neutral: arr.filter(x => x === 'neutral').length });
    const tm = tally(ma.flatMap(x => [x.as, x.ae])), to = tally(o.map(x => x.a));
    const all = { buy: tm.buy + to.buy, sell: tm.sell + to.sell, neutral: tm.neutral + to.neutral };
    return { ma, o, tm, to, all, price: p, info, t: bars[n].t };
  }
  function fmtSmall(v, ref) { const d = ref >= 1000 ? 2 : ref >= 1 ? 3 : 6; return (v >= 0 ? '' : '−') + Math.abs(v).toFixed(d); }
  function ultimate(bars) {
    const n = bars.length - 1; if (n < 29) return null;
    const bp = [], tr = []; for (let i = 1; i <= n; i++) { const pc = bars[i - 1].c, lo = Math.min(bars[i].l, pc), hi = Math.max(bars[i].h, pc); bp[i] = bars[i].c - lo; tr[i] = hi - lo; }
    const avg = k => { let a = 0, b = 0; for (let i = n - k + 1; i <= n; i++) { a += bp[i]; b += tr[i]; } return b ? a / b : 0; };
    return 100 * (4 * avg(7) + 2 * avg(14) + avg(28)) / 7;
  }
  function verdict(t) { const tot = t.buy + t.sell + t.neutral, s = tot ? (t.buy - t.sell) / tot : 0; return { s, label: s >= 0.5 ? 'Strong buy' : s >= 0.1 ? 'Buy' : s <= -0.5 ? 'Strong sell' : s <= -0.1 ? 'Sell' : 'Neutral', cls: s >= 0.1 ? 'buy' : s <= -0.1 ? 'sell' : 'neutral' }; }
  function gauge(s, title, t) {
    const a = Math.PI * (1 - (s + 1) / 2), x = 60 + 44 * Math.cos(a), y = 62 - 44 * Math.sin(a), v = verdict(t);
    const svg = `<svg viewBox="0 0 120 70" width="150" height="88" aria-hidden="true"><path d="M12 62 A48 48 0 0 1 108 62" fill="none" stroke="#223044" stroke-width="11" stroke-linecap="round"/><path d="M12 62 A48 48 0 0 1 26 28" fill="none" stroke="#f0625d" stroke-width="11" stroke-linecap="round" opacity=".85"/><path d="M94 28 A48 48 0 0 1 108 62" fill="none" stroke="#2fbf88" stroke-width="11" stroke-linecap="round" opacity=".85"/><line x1="60" y1="62" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e8edf3" stroke-width="3.5" stroke-linecap="round"/><circle cx="60" cy="62" r="5" fill="#e8edf3"/></svg>`;
    return h('div', { class: 'tg' }, h('div', { class: 'tt' }, title), h('div', { html: svg }), h('div', { class: 'lbl sig ' + v.cls }, v.label), h('div', { class: 'cnt' }, h('span', { class: 'up' }, 'Buy ' + t.buy), ' · ', h('span', null, 'Neutral ' + t.neutral), ' · ', h('span', { class: 'down' }, 'Sell ' + t.sell)));
  }
  const sigCell = a => h('td', { class: 'r sig ' + a }, a === 'buy' ? 'Buy' : a === 'sell' ? 'Sell' : 'Neutral');
  function pivotTable(b) {
    const { h: H, l: L, c: C, o: O } = b, P = (H + L + C) / 3, Rg = H - L;
    const W = (H + L + 2 * C) / 4, X = C < O ? H + 2 * L + C : C > O ? 2 * H + L + C : H + L + 2 * C;
    const rows = [
      ['Classic', [L - 2 * (H - P), P - Rg, 2 * P - H, P, 2 * P - L, P + Rg, H + 2 * (P - L)]],
      ['Fibonacci', [P - Rg, P - 0.618 * Rg, P - 0.382 * Rg, P, P + 0.382 * Rg, P + 0.618 * Rg, P + Rg]],
      ['Camarilla', [C - Rg * 1.1 / 4, C - Rg * 1.1 / 6, C - Rg * 1.1 / 12, P, C + Rg * 1.1 / 12, C + Rg * 1.1 / 6, C + Rg * 1.1 / 4]],
      ["Woodie's", [L - 2 * (H - W), W - Rg, 2 * W - H, W, 2 * W - L, W + Rg, H + 2 * (W - L)]],
      ["DeMark's", [null, null, X / 2 - H, X / 4, X / 2 - L, null, null]]
    ];
    return h('div', { class: 'tbl' }, h('table', { class: 'piv' }, h('thead', null, h('tr', null, h('th', null, 'Method'), ['S3', 'S2', 'S1', 'Pivot', 'R1', 'R2', 'R3'].map((x, i) => h('th', { class: 'r' + (i === 3 ? ' pv' : '') }, x)))),
      h('tbody', null, rows.map(([nm, v]) => h('tr', null, h('td', null, nm), v.map((x, i) => h('td', { class: 'r' + (i === 3 ? ' pv' : i < 3 ? ' down' : ' up') }, x == null ? '–' : px(x))))))));
  }
  async function technical(body, alive) {
    const tfs = techIntervals(), TF = D.TF;
    const chips = h('div', { class: 'tf-chips', role: 'group', 'aria-label': 'Interval' }, tfs.map(k => h('button', { class: 'chip', 'aria-pressed': String(k === S.techTf), onclick: () => { S.techTf = k; render(); } }, TF[k].name)));
    const main = h('div', null, loading('Calculating…')), across = h('div');
    add(body, chips, main, across);
    const d = await getBars(S.techTf).catch(() => null); if (!alive()) return;
    main.replaceChildren();
    if (!d || !d.bars || d.bars.length < 30) { add(main, h('p', { class: 'muted' }, 'Not enough price history on this interval.')); return; }
    const sg = signals(d.bars);
    add(main, demoNote(d));
    add(main, h('div', { class: 'tsum' }, gauge(verdict(sg.all).s, 'Summary', sg.all), gauge(verdict(sg.tm).s, 'Moving averages', sg.tm), gauge(verdict(sg.to).s, 'Oscillators', sg.to)));
    add(main, h('p', { class: 'muted', style: { fontSize: '13.5px', marginTop: 0 } }, `${TF[S.techTf].name} bars · last price ${px(sg.price)} · ${fmt.date(sg.t)}. ATR (14) ${px(sg.info.atr)} (${pct(sg.info.atrPct, 2)} of price)${sg.info.atrHigh == null ? '' : sg.info.atrHigh ? ', above its 50-bar average: volatility is expanding' : ', volatility is normal or contracting'}.`));
    const maT = h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Period'), h('th', { class: 'r' }, 'Simple'), h('th', { class: 'r' }, 'Signal'), h('th', { class: 'r' }, 'Exponential'), h('th', { class: 'r' }, 'Signal'))),
      h('tbody', null, sg.ma.map(m => h('tr', null, h('td', null, 'MA ' + m.k), h('td', { class: 'r' }, px(m.s)), sigCell(m.as), h('td', { class: 'r' }, px(m.e)), sigCell(m.ae))))));
    const oT = h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Indicator'), h('th', { class: 'r' }, 'Value'), h('th', { class: 'r' }, 'Signal'))),
      h('tbody', null, sg.o.map(x => h('tr', null, h('td', null, x.name, x.note ? h('span', { class: 'sub' }, x.note) : null), h('td', { class: 'r' }, x.v), sigCell(x.a))))));
    add(main, h('div', { class: 'ins-grid even' }, sec('Moving averages', maT, h('p', { class: 'muted small' }, 'Buy when price is above the average, Sell when below. ', lessonLink('moving-averages', 'Moving averages lesson'))), sec('Oscillators', oT, h('p', { class: 'muted small' }, 'Readings past the overbought or oversold lines count against the move. ', lessonLink('oscillators', 'Oscillators lesson')))));
    const pb = d.bars[d.bars.length - 2];
    add(main, sec('Pivot points', h('p', { class: 'muted small', style: { marginTop: '-4px' } }, `From the previous ${TF[S.techTf].name} bar (${fmt.date(pb.t)}): high ${px(pb.h)}, low ${px(pb.l)}, close ${px(pb.c)}. S = support, R = resistance.`), pivotTable(pb)));
    add(main, h('p', { class: 'disc' }, 'Mechanical signals from fixed rules, for learning. They often disagree across intervals and lag turning points; none of this is advice. See ', lessonLink('evidence-backtesting', 'Evidence-based TA'), ' for how such rules perform when tested.'));
    // summary across intervals (stocks: weekly and monthly come from daily bars to save API calls)
    const list = S.sym.type === 'stock' ? ['1d', '1w', '1mo'] : tfs;
    const tb = h('tbody'); add(across, sec('Across intervals', h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Interval'), h('th', { class: 'r' }, 'Moving averages'), h('th', { class: 'r' }, 'Oscillators'), h('th', { class: 'r' }, 'Summary'))), tb))));
    for (const k of list) {
      const row = h('tr', null, h('td', null, TF[k].name), h('td', { class: 'r muted', colspan: 3 }, '…')); tb.append(row);
      let bars = null;
      try {
        if (S.sym.type === 'stock' && k !== '1d') { const dd = await getBars('1d'); bars = dd.demo ? null : D.aggregate(dd.bars, k); }
        else { const dd = await getBars(k); bars = dd.demo && !d.demo ? null : dd.bars; }
      } catch (e) { }
      if (!alive()) return;
      const s = bars && bars.length >= 30 ? signals(bars) : null;
      const cell = t => { const v = verdict(t); return h('td', { class: 'r sig ' + v.cls }, v.label); };
      row.replaceChildren(h('td', null, TF[k].name), ...(s ? [cell(s.tm), cell(s.to), cell(s.all)] : [h('td', { class: 'r muted', colspan: 3 }, 'Not enough data')]));
    }
  }

  /* ================= HISTORICAL DATA ================= */
  async function history(body, alive) {
    const H = S.hist, FREQ = [['1d', 'Daily'], ['1w', 'Weekly'], ['1mo', 'Monthly']], RNG = [['1M', 31], ['3M', 92], ['6M', 183], ['YTD', 0], ['1Y', 366], ['5Y', 1827], ['Max', Infinity]];
    const seg = (opts, cur, on) => h('div', { class: 'seg' }, opts.map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: () => on(k) }, l || k)));
    const ctl = h('div', { class: 'hist-ctl' }, seg(FREQ, H.freq, k => { H.freq = k; H.rows = 40; render(); }), seg(RNG.map(r => [r[0]]), H.range, k => { H.range = k; H.rows = 40; render(); }));
    const out = h('div', null, loading());
    add(body, ctl, out);
    const d = await getBars(H.freq).catch(() => null); if (!alive()) return;
    out.replaceChildren();
    if (!d || !d.bars || !d.bars.length) { add(out, h('p', { class: 'muted' }, 'No price history available.')); return; }
    const all = d.bars, L = all[all.length - 1].t, r = RNG.find(x => x[0] === H.range);
    const from = H.range === 'YTD' ? Date.UTC(new Date(L).getUTCFullYear(), 0, 1) : L - r[1] * DAY;
    const startIdx = Math.max(0, all.findIndex(b => b.t >= from));
    const sel = all.slice(startIdx);
    const rows = sel.map((b, i) => { const prev = startIdx + i > 0 ? all[startIdx + i - 1].c : null; return { ...b, chg: prev ? b.c / prev - 1 : null }; }).reverse();
    add(out, demoNote(d));
    if (!sel.length) { add(out, h('p', { class: 'muted' }, 'No bars in this range.')); return; }
    const hiB = sel.reduce((a, b) => b.h > a.h ? b : a), loB = sel.reduce((a, b) => b.l < a.l ? b : a), first = sel[0], lastB = sel[sel.length - 1];
    const base = startIdx > 0 ? all[startIdx - 1].c : first.o, chg = lastB.c / base - 1, up = rows.filter(x => x.chg > 0).length;
    const avgV = sel.reduce((a, b) => a + b.v, 0) / sel.length, avgC = sel.reduce((a, b) => a + b.c, 0) / sel.length;
    const covered = H.range === 'Max' || from >= all[0].t - 7 * DAY;
    add(out, h('div', { class: 'kvs hist-sum' }, kv('Change', spct(chg)), kv('Highest', px(hiB.h) + ' · ' + fmt.date(hiB.t)), kv('Lowest', px(loB.l) + ' · ' + fmt.date(loB.t)), kv('Average close', px(avgC)), kv('Average volume', big(avgV)), kv('Up ' + { '1d': 'days', '1w': 'weeks', '1mo': 'months' }[H.freq], up + ' of ' + rows.filter(x => x.chg != null).length)));
    if (!covered) add(out, h('p', { class: 'muted small' }, `This source returns history from ${fmt.date(all[0].t)}; choose Weekly or Monthly for longer ranges.`));
    const intraday = d.intraday, dfmt = t => intraday ? new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : H.freq === '1mo' ? new Date(t).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const tb = h('tbody');
    const fill = () => { tb.replaceChildren(...rows.slice(0, H.rows).map(b => h('tr', null, h('td', null, dfmt(b.t)), h('td', { class: 'r' }, px(b.c)), h('td', { class: 'r' }, px(b.o)), h('td', { class: 'r' }, px(b.h)), h('td', { class: 'r' }, px(b.l)), h('td', { class: 'r' }, b.v ? big(b.v) : '–'), h('td', { class: 'r ' + (b.chg == null ? '' : G.U.tone(b.chg)) }, b.chg == null ? '–' : spct(b.chg, 2))))); more.hidden = H.rows >= rows.length; cnt.textContent = `Showing ${Math.min(H.rows, rows.length)} of ${rows.length} rows`; };
    const more = h('button', { class: 'btn small', onclick: () => { H.rows += 60; fill(); } }, 'Show more');
    const cnt = h('span', { class: 'muted small' });
    const csv = h('button', { class: 'btn small', onclick: () => download(rows) }, icon('volume', 14), ' Download CSV');
    add(out, h('div', { class: 'tbl hist' }, h('table', null, h('thead', null, h('tr', null, ['Date', 'Close', 'Open', 'High', 'Low', 'Volume', 'Change %'].map((x, i) => h('th', { class: i ? 'r' : null }, x)))), tb)),
      h('div', { class: 'hist-foot' }, cnt, h('span', { class: 'sp' }), more, csv));
    fill();
    add(out, note('Source: ', d.source, '. Times are in UTC. ', S.sym.type === 'crypto' ? 'Crypto trades around the clock; daily bars run from midnight to midnight UTC.' : 'Prices are not adjusted for dividends.'));
  }
  function download(rows) {
    const lines = ['Date,Open,High,Low,Close,Volume,Change %'].concat(rows.map(b => [new Date(b.t).toISOString().slice(0, 10), b.o, b.h, b.l, b.c, b.v, b.chg == null ? '' : (b.chg * 100).toFixed(3)].join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' }), a = h('a', { href: URL.createObjectURL(blob), download: `${S.sym.symbol}-${S.hist.freq}-${S.hist.range}.csv` });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  G.Insights = { mount, show, stop, get tab() { return S && S.tab; } };
})(window);
