/* Market data: real prices from public APIs.
   Crypto needs no key (Binance public market data, Coinbase Exchange, CoinGecko search).
   US stocks & ETFs use free API keys you add in Settings (Twelve Data for charts,
   Finnhub for quotes and search, Alpha Vantage as fallback). Without a key, the
   Twelve Data "demo" key still serves AAPL and QQQ; other stocks fall back to
   clearly labelled simulated data. */
(function (G) {
  'use strict';
  const { store } = G.U;
  /* Timeframes. binance/td/av = native interval at each provider; agg = combine smaller bars into this size;
     cb = Coinbase granularity (seconds) + number of 300-candle requests to make. */
  const MO = 2629746e3; // average month in ms
  const TF = {
    '5m':  { label: '5m',  name: '5 minutes',  group: 'Minutes', binance: '5m',  cb: { g: 300, n: 2 },  td: '5min',   ms: 3e5,   intraday: true },
    '15m': { label: '15m', name: '15 minutes', group: 'Minutes', binance: '15m', cb: { g: 900, n: 2 },  td: '15min',  ms: 9e5,   intraday: true },
    '30m': { label: '30m', name: '30 minutes', group: 'Minutes', binance: '30m', cb: { g: 900, n: 3, agg: true }, td: '30min', ms: 18e5, intraday: true },
    '1h':  { label: '1H',  name: '1 hour',     group: 'Hours',   binance: '1h',  cb: { g: 3600, n: 2 }, td: '1h',     ms: 36e5,  intraday: true },
    '2h':  { label: '2H',  name: '2 hours',    group: 'Hours',   binance: '2h',  cb: { g: 3600, n: 4, agg: true }, td: '2h', ms: 72e5, intraday: true },
    '4h':  { label: '4H',  name: '4 hours',    group: 'Hours',   binance: '4h',  cb: { g: 3600, n: 6, agg: true }, td: '4h', ms: 144e5, intraday: true },
    '1d':  { label: '1D',  name: '1 day',      group: 'Days and weeks', binance: '1d', cb: { g: 86400, n: 2 }, td: '1day', av: 'd', ms: 864e5 },
    '1w':  { label: '1W',  name: '1 week',     group: 'Days and weeks', binance: '1w', cb: { g: 86400, n: 5, agg: true }, td: '1week', av: 'w', ms: 6048e5 },
    '1mo': { label: '1M',  name: '1 month',    group: 'Months',  binance: '1M',  cb: { g: 86400, n: 12, agg: true }, td: '1month', av: 'm', ms: MO },
    '3mo': { label: '3M',  name: '3 months',   group: 'Months',  binance: '1M', agg: true, cb: { g: 86400, n: 12, agg: true }, td: '1month', tdAgg: true, av: 'm', ms: 3 * MO },
    '6mo': { label: '6M',  name: '6 months',   group: 'Months',  binance: '1M', agg: true, cb: { g: 86400, n: 12, agg: true }, td: '1month', tdAgg: true, av: 'm', ms: 6 * MO }
  };
  /* Combine bars into the buckets of timeframe tf (calendar weeks/months/quarters/half-years in UTC). */
  function bucketOf(t, tf) {
    const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth();
    if (tf === '1w') return Math.floor((t / 864e5 + 3) / 7);
    if (tf === '1mo') return y * 12 + m;
    if (tf === '3mo') return y * 4 + Math.floor(m / 3);
    if (tf === '6mo') return y * 2 + Math.floor(m / 6);
    return Math.floor(t / TF[tf].ms);
  }
  function aggregate(bars, tf) {
    const out = []; let cur = null;
    for (const b of bars) {
      const k = bucketOf(b.t, tf);
      if (!cur || cur.k !== k) { cur = { k, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }; out.push(cur); }
      else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; }
    }
    return out.map(({ k, ...b }) => b);
  }
  const settings = () => store.get('settings', {});
  const saveSettings = s => store.set('settings', s);
  const cache = new Map();
  let netBlocked = false; // set when the page cannot reach any host (e.g. a sandboxed artifact)

  async function getJSON(url, { timeout = 10000 } = {}) {
    const run = async u => {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
      try { const r = await fetch(u, { signal: ctl.signal }); if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return await r.json(); }
      finally { clearTimeout(t); }
    };
    try { const j = await run(url); netBlocked = false; return j; }
    catch (e) {
      const px = settings().proxy;
      if (px && !e.status) { const u = px.includes('{url}') ? px.replace('{url}', encodeURIComponent(url)) : px + encodeURIComponent(url); return run(u); }
      if (!e.status && (e.name === 'TypeError' || /fetch|network|Failed/i.test(e.message))) netBlocked = true;
      throw e;
    }
  }

  /* ---------- crypto ---------- */
  const COINS = [['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['BNB', 'BNB'], ['ADA', 'Cardano'], ['DOGE', 'Dogecoin'], ['AVAX', 'Avalanche'], ['LINK', 'Chainlink'], ['DOT', 'Polkadot'], ['LTC', 'Litecoin'], ['TRX', 'TRON'], ['MATIC', 'Polygon'], ['SHIB', 'Shiba Inu'], ['BCH', 'Bitcoin Cash'], ['ATOM', 'Cosmos'], ['UNI', 'Uniswap'], ['XLM', 'Stellar'], ['NEAR', 'NEAR Protocol'], ['APT', 'Aptos'], ['ARB', 'Arbitrum'], ['OP', 'Optimism'], ['FIL', 'Filecoin'], ['ICP', 'Internet Computer'], ['AAVE', 'Aave'], ['SUI', 'Sui'], ['PEPE', 'Pepe'], ['INJ', 'Injective'], ['RNDR', 'Render'], ['ETC', 'Ethereum Classic'], ['HBAR', 'Hedera'], ['TON', 'Toncoin'], ['ALGO', 'Algorand'], ['MKR', 'Maker'], ['SAND', 'The Sandbox'], ['GRT', 'The Graph'], ['TIA', 'Celestia'], ['SEI', 'Sei']];
  const STOCKS = [['AAPL', 'Apple Inc.'], ['MSFT', 'Microsoft Corp.'], ['NVDA', 'NVIDIA Corp.'], ['AMZN', 'Amazon.com Inc.'], ['GOOGL', 'Alphabet Inc. Class A'], ['META', 'Meta Platforms Inc.'], ['TSLA', 'Tesla Inc.'], ['BRK.B', 'Berkshire Hathaway B'], ['JPM', 'JPMorgan Chase & Co.'], ['V', 'Visa Inc.'], ['UNH', 'UnitedHealth Group'], ['XOM', 'Exxon Mobil Corp.'], ['JNJ', 'Johnson & Johnson'], ['WMT', 'Walmart Inc.'], ['MA', 'Mastercard Inc.'], ['PG', 'Procter & Gamble'], ['HD', 'Home Depot'], ['COST', 'Costco Wholesale'], ['KO', 'Coca-Cola Co.'], ['PEP', 'PepsiCo Inc.'], ['AMD', 'Advanced Micro Devices'], ['NFLX', 'Netflix Inc.'], ['DIS', 'Walt Disney Co.'], ['INTC', 'Intel Corp.'], ['BA', 'Boeing Co.'], ['NKE', 'Nike Inc.'], ['MCD', "McDonald's Corp."], ['CRM', 'Salesforce Inc.'], ['ORCL', 'Oracle Corp.'], ['ADBE', 'Adobe Inc.'], ['PYPL', 'PayPal Holdings'], ['UBER', 'Uber Technologies'], ['SBUX', 'Starbucks Corp.'], ['GS', 'Goldman Sachs'], ['BAC', 'Bank of America'], ['T', 'AT&T Inc.'], ['VZ', 'Verizon Communications'], ['CVX', 'Chevron Corp.'], ['PFE', 'Pfizer Inc.'], ['LLY', 'Eli Lilly & Co.'], ['AVGO', 'Broadcom Inc.'], ['PLTR', 'Palantir Technologies'], ['COIN', 'Coinbase Global'], ['SPY', 'SPDR S&P 500 ETF'], ['QQQ', 'Invesco QQQ (Nasdaq-100)'], ['DIA', 'SPDR Dow Jones ETF'], ['IWM', 'iShares Russell 2000 ETF'], ['VTI', 'Vanguard Total Stock Market ETF'], ['VOO', 'Vanguard S&P 500 ETF'], ['VEA', 'Vanguard Developed Markets ETF'], ['VWO', 'Vanguard Emerging Markets ETF'], ['BND', 'Vanguard Total Bond Market ETF'], ['TLT', 'iShares 20+ Year Treasury ETF'], ['GLD', 'SPDR Gold Shares'], ['SLV', 'iShares Silver Trust'], ['XLK', 'Technology Select Sector SPDR'], ['XLF', 'Financial Select Sector SPDR'], ['XLE', 'Energy Select Sector SPDR'], ['XLV', 'Health Care Select Sector SPDR'], ['XLY', 'Consumer Discretionary SPDR'], ['XLP', 'Consumer Staples SPDR'], ['XLI', 'Industrial Select Sector SPDR'], ['XLU', 'Utilities Select Sector SPDR'], ['XLB', 'Materials Select Sector SPDR'], ['XLRE', 'Real Estate Select Sector SPDR'], ['SMH', 'VanEck Semiconductor ETF'], ['ARKK', 'ARK Innovation ETF'], ['SH', 'ProShares Short S&P 500']];
  const coinName = s => (COINS.find(c => c[0] === s) || [])[1];
  /* CoinGecko ids for the built-in coins (saves a search request; others are looked up) */
  const CG_IDS = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', XRP: 'ripple', BNB: 'binancecoin', ADA: 'cardano', DOGE: 'dogecoin', AVAX: 'avalanche-2', LINK: 'chainlink', DOT: 'polkadot', LTC: 'litecoin', TRX: 'tron', SHIB: 'shiba-inu', BCH: 'bitcoin-cash', ATOM: 'cosmos', UNI: 'uniswap', XLM: 'stellar', NEAR: 'near', APT: 'aptos', ARB: 'arbitrum', OP: 'optimism', FIL: 'filecoin', ICP: 'internet-computer', AAVE: 'aave', SUI: 'sui', PEPE: 'pepe', INJ: 'injective-protocol', ETC: 'ethereum-classic', HBAR: 'hedera-hashgraph', TON: 'the-open-network', ALGO: 'algorand', SAND: 'the-sandbox', GRT: 'the-graph', TIA: 'celestia', SEI: 'sei-network' };

  async function binanceCandles(base, tf, limit = 1000) {
    const r = await getJSON(`https://data-api.binance.vision/api/v3/klines?symbol=${base}USDT&interval=${TF[tf].binance}&limit=${limit}`);
    if (!Array.isArray(r) || !r.length) throw new Error('no data');
    let bars = r.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
    if (TF[tf].agg) bars = aggregate(bars, tf);
    return { bars, source: 'Binance public market data (' + base + '/USDT)' };
  }
  async function coinbaseCandles(base, tf) {
    const { g, n, agg } = TF[tf].cb, now = Date.now(), jobs = [];
    for (let k = 0; k < n; k++) { const e = now - k * 300 * g * 1000, s = e - 300 * g * 1000; jobs.push(getJSON(`https://api.exchange.coinbase.com/products/${base}-USD/candles?granularity=${g}&start=${new Date(s).toISOString()}&end=${new Date(e).toISOString()}`).catch(() => [])); }
    const all = (await Promise.all(jobs)).flat();
    if (!all.length) throw new Error('no data');
    const m = new Map(); all.forEach(k => m.set(k[0], { t: k[0] * 1000, l: +k[1], h: +k[2], o: +k[3], c: +k[4], v: +k[5] }));
    let bars = [...m.values()].sort((a, b) => a.t - b.t);
    if (agg) bars = aggregate(bars, tf);
    return { bars, source: 'Coinbase Exchange (' + base + '-USD)' };
  }

  /* ---------- stocks ---------- */
  async function twelveCandles(symbol, tf, key) {
    const r = await getJSON(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${TF[tf].td}&outputsize=${TF[tf].intraday ? 800 : 1500}&order=asc&apikey=${key}`);
    if (r.status === 'error' || !r.values) { const e = new Error(r.message || 'Twelve Data error'); e.code = r.code; throw e; }
    let bars = r.values.map(v => ({ t: parseT(v.datetime), o: +v.open, h: +v.high, l: +v.low, c: +v.close, v: +(v.volume || 0) }));
    if (TF[tf].tdAgg) bars = aggregate(bars, tf);
    return { bars, source: 'Twelve Data' + (key === 'demo' ? ' (demo key)' : ''), name: r.meta && r.meta.symbol, exchange: r.meta && r.meta.exchange, currency: r.meta && r.meta.currency };
  }
  function parseT(s) { return s.length <= 10 ? Date.parse(s + 'T00:00:00Z') : Date.parse(s.replace(' ', 'T') + 'Z'); }
  async function alphaCandles(symbol, tf, key) {
    if (TF[tf].intraday) throw new Error('Alpha Vantage free plan: daily, weekly and monthly only');
    const fn = { d: 'TIME_SERIES_DAILY', w: 'TIME_SERIES_WEEKLY', m: 'TIME_SERIES_MONTHLY' }[TF[tf].av];
    const r = await getJSON(`https://www.alphavantage.co/query?function=${fn}&symbol=${encodeURIComponent(symbol)}&outputsize=compact&apikey=${key}`);
    const ser = r['Time Series (Daily)'] || r['Weekly Time Series'] || r['Monthly Time Series'];
    if (!ser) throw new Error(r.Note || r.Information || r['Error Message'] || 'Alpha Vantage error');
    let bars = Object.entries(ser).map(([d, v]) => ({ t: Date.parse(d + 'T00:00:00Z'), o: +v['1. open'], h: +v['2. high'], l: +v['3. low'], c: +v['4. close'], v: +v['5. volume'] })).sort((a, b) => a.t - b.t);
    if (tf === '3mo' || tf === '6mo') bars = aggregate(bars, tf);
    return { bars, source: 'Alpha Vantage' };
  }
  const DEMO_OK = ['AAPL', 'QQQ'];

  /* Simulated series keyed by symbol so the same symbol always looks the same */
  function demoCandles(sym, tf) {
    let seed = 0; for (const ch of sym.symbol) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const start = sym.type === 'crypto' ? 500 + seed % 40000 : 20 + seed % 400;
    const bars = G.Synth.walk(600, { seed: seed + (tf.length * 7), start, sigma: sym.type === 'crypto' ? 0.03 : 0.016 });
    const months = { '1mo': 1, '3mo': 3, '6mo': 6 }[tf];
    if (months) { const now = new Date(), y = now.getUTCFullYear(), m = now.getUTCMonth() - (now.getUTCMonth() % months); const n = Math.min(bars.length, Math.round(360 / months)); bars.splice(0, bars.length - n); bars.forEach((b, i) => b.t = Date.UTC(y, m - (n - 1 - i) * months, 1)); }
    else { const ms = TF[tf].ms, end = Date.now() - (Date.now() % ms); bars.forEach((b, i) => b.t = end - (bars.length - 1 - i) * ms); }
    return { bars, source: 'Simulated data (not real prices)', demo: true };
  }

  /* sym: { type: 'crypto'|'stock', symbol, name } */
  async function candles(sym, tf, { force } = {}) {
    if (!TF[tf]) tf = '1d';
    const key = sym.type + ':' + sym.symbol + ':' + tf, hit = cache.get(key);
    if (hit && !force && Date.now() - hit.at < Math.min(TF[tf].ms, 5 * 6e4)) return hit.data;
    let data, errs = [];
    if (sym.type === 'crypto') {
      const pref = settings().cryptoSource || 'auto';
      const order = pref === 'coinbase' ? [coinbaseCandles, binanceCandles] : [binanceCandles, coinbaseCandles];
      for (const f of order) { try { data = await f(sym.symbol, tf); break; } catch (e) { errs.push(e.message); } }
    } else {
      const s = settings(), td = s.twelveKey || (DEMO_OK.includes(sym.symbol) ? 'demo' : null);
      if (td) { try { data = await twelveCandles(sym.symbol, tf, td); } catch (e) { errs.push('Twelve Data: ' + e.message); } }
      if (!data && s.avKey) { try { data = await alphaCandles(sym.symbol, tf, s.avKey); } catch (e) { errs.push('Alpha Vantage: ' + e.message); } }
      if (!data && !td && !s.avKey) errs.push('nokey');
    }
    if (!data) { data = demoCandles(sym, tf); data.errors = errs; data.reason = errs.includes('nokey') ? 'nokey' : netBlocked ? 'offline' : 'failed'; }
    data.tf = tf; data.intraday = !!TF[tf].intraday;
    cache.set(key, { at: Date.now(), data });
    return data;
  }

  /* Quotes for many symbols at once: [{symbol,type}] → Map(symbol → {price, changePct}) */
  async function quotes(list) {
    const out = new Map(); if (!list.length) return out;
    const cr = list.filter(s => s.type === 'crypto'), st = list.filter(s => s.type === 'stock');
    if (cr.length) {
      try {
        const syms = JSON.stringify(cr.map(s => s.symbol + 'USDT'));
        const r = await getJSON(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(syms)}`);
        r.forEach(x => out.set(x.symbol.replace(/USDT$/, ''), { price: +x.lastPrice, changePct: +x.priceChangePercent, high: +x.highPrice, low: +x.lowPrice, volume: +x.quoteVolume }));
      } catch (e) {
        await Promise.all(cr.map(async s => { try { const x = await getJSON(`https://api.exchange.coinbase.com/products/${s.symbol}-USD/stats`); out.set(s.symbol, { price: +x.last, changePct: +x.open ? (x.last / x.open - 1) * 100 : null }); } catch (e2) { } }));
      }
    }
    const k = settings();
    for (const s of st) {
      try {
        if (k.finnhubKey) { const r = await getJSON(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(s.symbol)}&token=${k.finnhubKey}`); if (r && r.c) { out.set(s.symbol, { price: r.c, changePct: r.dp, high: r.h, low: r.l, prev: r.pc }); continue; } }
      } catch (e) { }
      // otherwise use the daily candles (cached) for last close / change
      try { const c = await candles(s, '1d'); if (!c.demo) { const b = c.bars, n = b.length - 1; out.set(s.symbol, { price: b[n].c, changePct: (b[n].c / b[n - 1].c - 1) * 100, fromBars: true }); } } catch (e) { }
    }
    return out;
  }

  /* Search: local lists first, then CoinGecko and Twelve Data / Finnhub */
  async function search(q) {
    q = q.trim(); if (!q) return [];
    const Q = q.toUpperCase(), res = [], seen = new Set();
    const push = r => { const k = r.type + ':' + r.symbol; if (seen.has(k)) return; seen.add(k); res.push(r); };
    const loc = (arr, type) => arr.filter(([s, n]) => s.startsWith(Q) || n.toUpperCase().includes(Q)).sort((a, b) => (b[0] === Q) - (a[0] === Q) || a[0].length - b[0].length).forEach(([s, n]) => push({ type, symbol: s, name: n }));
    loc(STOCKS, 'stock'); loc(COINS, 'crypto');
    const k = settings(), jobs = [];
    jobs.push(getJSON(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`, { timeout: 6000 }).then(r => (r.coins || []).slice(0, 6).forEach(c => push({ type: 'crypto', symbol: c.symbol.toUpperCase(), name: c.name, rank: c.market_cap_rank }))).catch(() => { }));
    jobs.push(getJSON(`https://api.twelvedata.com/symbol_search?symbol=${encodeURIComponent(q)}&outputsize=15${k.twelveKey ? '&apikey=' + k.twelveKey : ''}`, { timeout: 6000 }).then(r => (r.data || []).filter(x => x.country === 'United States' && /Stock|ETF|Fund|Depositary/i.test(x.instrument_type || '')).slice(0, 10).forEach(x => push({ type: 'stock', symbol: x.symbol, name: x.instrument_name, exch: x.exchange, kind: x.instrument_type }))).catch(() => { }));
    if (k.finnhubKey) jobs.push(getJSON(`https://finnhub.io/api/v1/search?q=${encodeURIComponent(q)}&token=${k.finnhubKey}`, { timeout: 6000 }).then(r => (r.result || []).filter(x => !x.symbol.includes('.') || /\.B$/.test(x.symbol)).slice(0, 8).forEach(x => push({ type: 'stock', symbol: x.symbol, name: x.description, kind: x.type }))).catch(() => { }));
    await Promise.all(jobs);
    return res.slice(0, 24);
  }
  /* Top movers among popular coins (one request) */
  async function cryptoMovers() {
    const syms = COINS.slice(0, 30).map(c => c[0]).filter(s => !['MATIC', 'RNDR', 'TON', 'MKR'].includes(s));
    const q = await quotes(syms.map(s => ({ type: 'crypto', symbol: s })));
    return [...q.entries()].map(([symbol, v]) => ({ symbol, name: coinName(symbol), type: 'crypto', ...v }));
  }
  /* ---------- fundamentals, coin info, news (for the panel under the chart) ---------- */
  /* Results are cached in this browser (Alpha Vantage allows only 25 calls a day). */
  async function cached(key, ttl, fn) {
    const all = store.get('fx', {}), hit = all[key];
    if (hit && Date.now() - hit.at < ttl) return hit.v;
    const v = await fn();
    if (v != null) {
      const now = Date.now(), next = { ...store.get('fx', {}), [key]: { at: now, v } };
      // keep the cache small: drop the oldest entries beyond 40
      const ks = Object.keys(next).sort((a, b) => next[b].at - next[a].at); ks.slice(40).forEach(k => delete next[k]);
      store.set('fx', next);
    }
    return v;
  }
  const num = v => { if (v == null || v === '' || v === 'None' || v === '-') return null; const n = +v; return isFinite(n) ? n : null; };
  const pick = (...v) => { for (const x of v) if (x != null) return x; return null; };
  async function tdGet(path, symbol, key) {
    const r = await getJSON(`https://api.twelvedata.com/${path}?symbol=${encodeURIComponent(symbol)}&apikey=${key}`);
    if (!r || r.status === 'error') { const e = new Error((r && r.message) || 'Twelve Data error'); e.code = r && r.code; throw e; }
    return r;
  }
  const tdKey = sym => settings().twelveKey || (DEMO_OK.includes(sym.symbol) ? 'demo' : null);

  /* Company profile + key statistics. Returns null when no source can answer. */
  async function fundamentals(sym) {
    if (sym.type !== 'stock') return null;
    const k = settings(), errors = [];
    const td = tdKey(sym);
    if (td) {
      try {
        const v = await cached('td.fund.' + sym.symbol, 864e5, async () => {
          const [pr, stt, er] = await Promise.all([tdGet('profile', sym.symbol, td).catch(e => (errors.push('profile: ' + e.message), null)), tdGet('statistics', sym.symbol, td).catch(e => (errors.push('statistics: ' + e.message), null)), tdGet('earnings', sym.symbol, td).catch(() => null)]);
          if (!pr && !stt) return null;
          const S = (stt && stt.statistics) || {}, V = S.valuations_metrics || {}, F = S.financials || {}, SS = S.stock_statistics || {}, P = S.stock_price_summary || {}, DV = S.dividends_and_splits || {};
          // funds report 0 for company-only figures: treat those as missing
          const fund = !num((F.income_statement || {}).revenue_ttm), z = o => fund ? Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, num(v) ? v : null])) : (o || {});
          const I = z(F.income_statement), B = z(F.balance_sheet), C = z(F.cash_flow);
          if (fund) V.enterprise_value = num(V.enterprise_value) || null;
          return {
            source: 'Twelve Data' + (td === 'demo' ? ' (demo key)' : ''), fund: fund || /ETF|Fund|Trust/i.test((pr && pr.type) || ''),
            profile: pr ? { name: pr.name, exchange: pr.exchange, sector: pr.sector, industry: pr.industry, employees: num(pr.employees), website: pr.website, description: pr.description, ceo: pr.CEO, type: pr.type, hq: [pr.city, pr.state, pr.country].filter(Boolean).join(', ') } : null,
            stats: stt ? {
              currency: stt.meta && stt.meta.currency, mcap: num(V.market_capitalization), ev: num(V.enterprise_value), pe: num(V.trailing_pe), fpe: num(V.forward_pe), peg: num(V.peg_ratio), ps: num(V.price_to_sales_ttm), pb: num(V.price_to_book_mrq), evEbitda: num(V.enterprise_to_ebitda),
              grossM: num(F.gross_margin), netM: num(F.profit_margin), opM: num(F.operating_margin), roa: num(F.return_on_assets_ttm), roe: num(F.return_on_equity_ttm), fyEnd: F.fiscal_year_ends, mrq: F.most_recent_quarter,
              revenue: num(I.revenue_ttm), revGrowthQ: num(I.quarterly_revenue_growth), ebitda: num(I.ebitda), netIncome: num(I.net_income_to_common_ttm), eps: num(I.diluted_eps_ttm), epsGrowthQ: num(I.quarterly_earnings_growth_yoy),
              cash: num(B.total_cash_mrq), debt: num(B.total_debt_mrq), de: num(B.total_debt_to_equity_mrq) == null ? null : num(B.total_debt_to_equity_mrq) / 100, current: num(B.current_ratio_mrq), bvps: num(B.book_value_per_share_mrq),
              ocf: num(C.operating_cash_flow_ttm), fcf: num(C.levered_free_cash_flow_ttm),
              shares: num(SS.shares_outstanding), float: num(SS.float_shares), avgVol10: num(SS.avg_10_volume), avgVol90: num(SS.avg_90_volume), shortPct: num(SS.short_percent_of_shares_outstanding), insiders: num(SS.percent_held_by_insiders), institutions: num(SS.percent_held_by_institutions),
              high52: num(P.fifty_two_week_high), low52: num(P.fifty_two_week_low), beta: num(P.beta), ma50: num(P.day_50_ma), ma200: num(P.day_200_ma),
              divRate: num(DV.forward_annual_dividend_rate), divYield: num(DV.forward_annual_dividend_yield), divYield5y: num(DV['5_year_average_dividend_yield']) == null ? null : num(DV['5_year_average_dividend_yield']) / 100, payout: num(DV.payout_ratio), divFreq: DV.dividend_frequency, exDiv: DV.ex_dividend_date, divDate: DV.dividend_date, split: DV.last_split_factor, splitDate: DV.last_split_date
            } : null,
            earnings: er && Array.isArray(er.earnings) ? er.earnings.slice(0, 8).map(e => ({ date: e.date, time: e.time, est: num(e.eps_estimate), act: num(e.eps_actual), surprise: num(e.surprise_prc) })) : []
          };
        });
        if (v) return v;
      } catch (e) { errors.push(e.message); }
    }
    if (k.finnhubKey) {
      try {
        const v = await cached('fh.fund.' + sym.symbol, 864e5, async () => {
          const t = k.finnhubKey, q = encodeURIComponent(sym.symbol);
          const [pr, m, er] = await Promise.all([getJSON(`https://finnhub.io/api/v1/stock/profile2?symbol=${q}&token=${t}`).catch(() => null), getJSON(`https://finnhub.io/api/v1/stock/metric?symbol=${q}&metric=all&token=${t}`).catch(() => null), getJSON(`https://finnhub.io/api/v1/stock/earnings?symbol=${q}&token=${t}`).catch(() => null)]);
          const M = (m && m.metric) || {};
          if (!(pr && pr.name) && !Object.keys(M).length) return null;
          const pc = v => num(v) == null ? null : num(v) / 100, mil = v => num(v) == null ? null : num(v) * 1e6;
          return {
            source: 'Finnhub',
            profile: pr && pr.name ? { name: pr.name, exchange: pr.exchange, industry: pr.finnhubIndustry, website: pr.weburl, hq: pr.country, ipo: pr.ipo, logo: pr.logo } : null,
            stats: {
              currency: pr && pr.currency, mcap: pick(mil(M.marketCapitalization), pr && mil(pr.marketCapitalization)), pe: num(M.peTTM), ps: num(M.psTTM), pb: num(M.pbQuarterly), peg: null,
              grossM: pc(M.grossMarginTTM), netM: pc(M.netProfitMarginTTM), opM: pc(M.operatingMarginTTM), roa: pc(M.roaTTM), roe: pc(M.roeTTM),
              revGrowthQ: pc(M.revenueGrowthQuarterlyYoy), epsGrowthQ: pc(M.epsGrowthQuarterlyYoy), revGrowth5y: pc(M.revenueGrowth5Y), epsGrowth5y: pc(M.epsGrowth5Y), eps: num(M.epsTTM),
              current: num(M.currentRatioQuarterly), de: num(M['totalDebt/totalEquityQuarterly']), bvps: num(M.bookValuePerShareQuarterly),
              shares: pr && mil(pr.shareOutstanding), avgVol10: mil(M['10DayAverageTradingVolume']), avgVol90: mil(M['3MonthAverageTradingVolume']),
              high52: num(M['52WeekHigh']), low52: num(M['52WeekLow']), beta: num(M.beta), divYield: pc(M.dividendYieldIndicatedAnnual), divRate: num(M.dividendPerShareAnnual), payout: pc(M.payoutRatioTTM)
            },
            earnings: Array.isArray(er) ? er.slice(0, 8).map(e => ({ date: e.period, est: num(e.estimate), act: num(e.actual), surprise: num(e.surprisePercent) })) : []
          };
        });
        if (v) return v;
      } catch (e) { errors.push(e.message); }
    }
    if (k.avKey) {
      try {
        const v = await cached('av.fund.' + sym.symbol, 864e5, async () => {
          const o = await getJSON(`https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(sym.symbol)}&apikey=${k.avKey}`);
          if (!o || !o.Symbol) { if (o && (o.Note || o.Information)) throw new Error(o.Note || o.Information); return null; }
          return {
            source: 'Alpha Vantage', fund: /ETF|Fund/i.test(o.AssetType || ''),
            profile: { name: o.Name, exchange: o.Exchange, sector: o.Sector, industry: o.Industry, website: o.OfficialSite, description: o.Description, hq: o.Address, type: o.AssetType },
            stats: {
              currency: o.Currency, mcap: num(o.MarketCapitalization), pe: num(o.TrailingPE) || num(o.PERatio), fpe: num(o.ForwardPE), peg: num(o.PEGRatio), ps: num(o.PriceToSalesRatioTTM), pb: num(o.PriceToBookRatio), evEbitda: num(o.EVToEBITDA),
              netM: num(o.ProfitMargin), opM: num(o.OperatingMarginTTM), roa: num(o.ReturnOnAssetsTTM), roe: num(o.ReturnOnEquityTTM), revenue: num(o.RevenueTTM), ebitda: num(o.EBITDA), eps: num(o.DilutedEPSTTM) || num(o.EPS),
              revGrowthQ: num(o.QuarterlyRevenueGrowthYOY), epsGrowthQ: num(o.QuarterlyEarningsGrowthYOY), bvps: num(o.BookValue), shares: num(o.SharesOutstanding), float: num(o.SharesFloat),
              insiders: num(o.PercentInsiders) == null ? null : num(o.PercentInsiders) / 100, institutions: num(o.PercentInstitutions) == null ? null : num(o.PercentInstitutions) / 100,
              high52: num(o['52WeekHigh']), low52: num(o['52WeekLow']), beta: num(o.Beta), ma50: num(o['50DayMovingAverage']), ma200: num(o['200DayMovingAverage']),
              divRate: num(o.DividendPerShare), divYield: num(o.DividendYield), exDiv: o.ExDividendDate !== 'None' ? o.ExDividendDate : null, divDate: o.DividendDate !== 'None' ? o.DividendDate : null,
              target: num(o.AnalystTargetPrice), ratings: ['StrongBuy', 'Buy', 'Hold', 'Sell', 'StrongSell'].map(x => num(o['AnalystRating' + x]) || 0)
            },
            earnings: []
          };
        });
        if (v) return v;
      } catch (e) { errors.push(e.message); }
    }
    return { none: true, errors, hasKey: !!(td || k.finnhubKey || k.avKey) };
  }

  /* Annual financial statements, newest first: [{year, date, revenue, grossProfit, opIncome, netIncome, ...}] */
  async function statements(sym) {
    if (sym.type !== 'stock') return null;
    const k = settings(), td = tdKey(sym);
    if (td) {
      try {
        const v = await cached('td.fin.' + sym.symbol, 864e5, async () => {
          const [is, bs, cf] = await Promise.all(['income_statement', 'balance_sheet', 'cash_flow'].map(p => tdGet(p, sym.symbol, td).catch(() => null)));
          if (!is || !Array.isArray(is.income_statement)) return null;
          const B = new Map(((bs && bs.balance_sheet) || []).map(x => [x.fiscal_date, x])), C = new Map(((cf && cf.cash_flow) || []).map(x => [x.fiscal_date, x]));
          return is.income_statement.map(i => {
            const b = B.get(i.fiscal_date) || {}, c = C.get(i.fiscal_date) || {}, A = b.assets || {}, L = b.liabilities || {}, E = b.shareholders_equity || {}, CA = A.current_assets || {}, CL = L.current_liabilities || {}, NL = L.non_current_liabilities || {}, OA = c.operating_activities || {}, IA = c.investing_activities || {}, FA = c.financing_activities || {}, NI = i.non_operating_interest || {};
            const cur = o => { const t = num(o && o.total_current_assets) ?? num(o && o.total_current_liabilities); return t; };
            return {
              date: i.fiscal_date, year: +String(i.fiscal_date).slice(0, 4), revenue: num(i.sales), grossProfit: num(i.gross_profit), opIncome: num(i.operating_income), netIncome: num(i.net_income), ebit: num(i.ebit), eps: num(i.eps_diluted), shares: num(i.diluted_shares_outstanding), interest: num(NI.expense),
              totalAssets: num(A.total_assets), currentAssets: cur(CA), currentLiab: cur(CL), totalLiab: num(L.total_liabilities), ltDebt: num(NL.long_term_debt), equity: num(E.total_shareholders_equity), retained: num(E.retained_earnings), cash: pick(num(CA.cash_and_cash_equivalents), num(CA.cash)),
              ocf: num(OA.operating_cash_flow), capex: num(IA.capital_expenditures), fcf: num(c.free_cash_flow), dividends: num(FA.common_dividends), buybacks: num(FA.common_stock_repurchase)
            };
          });
        });
        if (v && v.length) return { source: 'Twelve Data' + (td === 'demo' ? ' (demo key)' : ''), years: v };
      } catch (e) { }
    }
    if (k.avKey) {
      try {
        const v = await cached('av.fin.' + sym.symbol, 864e5, async () => {
          const q = f => getJSON(`https://www.alphavantage.co/query?function=${f}&symbol=${encodeURIComponent(sym.symbol)}&apikey=${k.avKey}`);
          const is = await q('INCOME_STATEMENT'); if (!is || !is.annualReports) return null;
          const [bs, cf] = await Promise.all([q('BALANCE_SHEET').catch(() => null), q('CASH_FLOW').catch(() => null)]);
          const B = new Map(((bs && bs.annualReports) || []).map(x => [x.fiscalDateEnding, x])), C = new Map(((cf && cf.annualReports) || []).map(x => [x.fiscalDateEnding, x]));
          return is.annualReports.slice(0, 6).map(i => {
            const b = B.get(i.fiscalDateEnding) || {}, c = C.get(i.fiscalDateEnding) || {}, ocf = num(c.operatingCashflow), capex = num(c.capitalExpenditures), sh = num(b.commonStockSharesOutstanding);
            return {
              date: i.fiscalDateEnding, year: +i.fiscalDateEnding.slice(0, 4), revenue: num(i.totalRevenue), grossProfit: num(i.grossProfit), opIncome: num(i.operatingIncome), netIncome: num(i.netIncome), ebit: num(i.ebit), shares: sh, eps: sh && num(i.netIncome) != null ? num(i.netIncome) / sh : null, interest: num(i.interestExpense),
              totalAssets: num(b.totalAssets), currentAssets: num(b.totalCurrentAssets), currentLiab: num(b.totalCurrentLiabilities), totalLiab: num(b.totalLiabilities), ltDebt: num(b.longTermDebt), equity: num(b.totalShareholderEquity), retained: num(b.retainedEarnings), cash: num(b.cashAndCashEquivalentsAtCarryingValue),
              ocf, capex: capex == null ? null : -Math.abs(capex), fcf: ocf != null && capex != null ? ocf - Math.abs(capex) : null, dividends: num(c.dividendPayoutCommonStock) == null ? num(c.dividendPayout) : -Math.abs(num(c.dividendPayoutCommonStock)), buybacks: num(c.paymentsForRepurchaseOfCommonStock) == null ? null : -Math.abs(num(c.paymentsForRepurchaseOfCommonStock))
            };
          });
        });
        if (v && v.length) return { source: 'Alpha Vantage', years: v };
      } catch (e) { }
    }
    return null;
  }

  /* Coin details from CoinGecko (no key). */
  async function coinInfo(sym) {
    if (sym.type !== 'crypto') return null;
    try {
      return await cached('cg.' + sym.symbol, 36e5, async () => {
        const ids = store.get('cgIds', {});
        let id = CG_IDS[sym.symbol] || ids[sym.symbol];
        if (!id) {
          const r = await getJSON(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(sym.symbol)}`, { timeout: 8000 });
          const m = (r.coins || []).filter(c => c.symbol.toUpperCase() === sym.symbol).sort((a, b) => (a.market_cap_rank || 1e9) - (b.market_cap_rank || 1e9))[0];
          if (!m) return null;
          id = m.id; store.set('cgIds', { ...ids, [sym.symbol]: id });
        }
        const c = await getJSON(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`, { timeout: 10000 });
        const M = c.market_data || {}, u = o => o && num(o.usd), L = c.links || {};
        return {
          id, name: c.name, rank: c.market_cap_rank, description: ((c.description && c.description.en) || '').replace(/<[^>]+>/g, ''), categories: (c.categories || []).filter(Boolean).slice(0, 6), genesis: c.genesis_date, algo: c.hashing_algorithm,
          homepage: (L.homepage || []).find(Boolean), whitepaper: L.whitepaper || null, explorer: (L.blockchain_site || []).find(Boolean), subreddit: L.subreddit_url || null,
          mcap: u(M.market_cap), fdv: u(M.fully_diluted_valuation), volume: u(M.total_volume), circ: num(M.circulating_supply), total: num(M.total_supply), max: num(M.max_supply), maxInfinite: !!M.max_supply_infinite,
          ath: u(M.ath), athDate: M.ath_date && M.ath_date.usd, athChg: M.ath_change_percentage && num(M.ath_change_percentage.usd), atl: u(M.atl), atlDate: M.atl_date && M.atl_date.usd,
          chg: { '24h': num(M.price_change_percentage_24h), '7d': num(M.price_change_percentage_7d), '30d': num(M.price_change_percentage_30d), '1y': num(M.price_change_percentage_1y) },
          sentimentUp: num(c.sentiment_votes_up_percentage), source: 'CoinGecko'
        };
      });
    } catch (e) { return { none: true, error: e.message }; }
  }

  /* News: Finnhub (key) → Alpha Vantage news & sentiment (key; the demo key serves AAPL) →
     keyless fallback: Hacker News stories that mention the name. Returns {items, source, kind}. */
  async function news(sym) {
    const k = settings(), out = { items: [], source: '', kind: 'news' };
    const name = ((sym.type === 'crypto' ? coinName(sym.symbol) : (STOCKS.find(x => x[0] === sym.symbol) || [])[1]) || sym.name || sym.symbol).replace(/,? (Inc\.?|Corp\.?|Corporation|Co\.|Ltd\.?|Holdings|Group|plc|Class [AB])\b.*$/i, '').trim();
    if (k.finnhubKey) {
      try {
        const f = d => d.toISOString().slice(0, 10), to = new Date(), from = new Date(Date.now() - 14 * 864e5);
        const url = sym.type === 'stock' ? `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(sym.symbol)}&from=${f(from)}&to=${f(to)}&token=${k.finnhubKey}` : `https://finnhub.io/api/v1/news?category=crypto&token=${k.finnhubKey}`;
        let r = (await getJSON(url)) || [];
        if (sym.type === 'crypto') { const re = new RegExp('\\b(' + sym.symbol + '|' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')\\b', 'i'), m = r.filter(n => re.test(n.headline + ' ' + n.summary)); if (m.length >= 3) r = m; else out.note = 'Few stories mention ' + sym.symbol + ' directly, so these are general crypto headlines.'; }
        out.items = r.slice(0, 30).map(n => ({ title: n.headline, url: n.url, source: n.source, t: n.datetime * 1000, summary: n.summary }));
        out.source = 'Finnhub';
        if (out.items.length) return out;
      } catch (e) { }
    }
    const av = k.avKey || (sym.type === 'stock' && sym.symbol === 'AAPL' ? 'demo' : null);
    if (av) {
      try {
        const tick = sym.type === 'crypto' ? 'CRYPTO:' + sym.symbol : sym.symbol;
        const r = await cached('av.news.' + tick, 30 * 6e4, async () => { const j = await getJSON(`https://www.alphavantage.co/query?function=NEWS_SENTIMENT&tickers=${encodeURIComponent(tick)}&sort=LATEST&limit=50&apikey=${av}`); return j && j.feed ? j.feed.slice(0, 30) : null; });
        if (r && r.length) {
          const pt = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13));
          out.items = r.map(n => { const ts = (n.ticker_sentiment || []).find(x => x.ticker === tick); return { title: n.title, url: n.url, source: n.source, t: pt(n.time_published), summary: n.summary, sentiment: ts ? num(ts.ticker_sentiment_score) : num(n.overall_sentiment_score), sentimentLabel: ts ? ts.ticker_sentiment_label : n.overall_sentiment_label, relevance: ts ? num(ts.relevance_score) : null }; });
          out.source = 'Alpha Vantage news & sentiment' + (av === 'demo' ? ' (demo key)' : '');
          return out;
        }
      } catch (e) { }
    }
    try {
      const hn = q => getJSON(`https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=30&typoTolerance=false&restrictSearchableAttributes=title`, { timeout: 8000 });
      let query = name.replace(/\s*\(.*\)/, '').trim(), r = await hn(query);
      if (!(r.hits || []).length && query !== sym.symbol) { query = sym.symbol; r = await hn(query); }
      out.items = (r.hits || []).filter(x => x.title).map(x => ({ title: x.title, url: x.url || 'https://news.ycombinator.com/item?id=' + x.objectID, source: x.url ? new URL(x.url).hostname.replace(/^www\./, '') : 'news.ycombinator.com', t: x.created_at_i * 1000, discuss: 'https://news.ycombinator.com/item?id=' + x.objectID, points: x.points, comments: x.num_comments }));
      out.source = 'Hacker News (Algolia search)'; out.kind = 'discussion'; out.query = query;
    } catch (e) { out.error = true; }
    return out;
  }
  G.Data = { TF, aggregate, candles, quotes, search, cryptoMovers, fundamentals, statements, coinInfo, news, settings, saveSettings, COINS, STOCKS, coinName, get netBlocked() { return netBlocked; } };
})(window);
