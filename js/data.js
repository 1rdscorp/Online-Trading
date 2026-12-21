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
  async function profile(sym) {
    const k = settings(); if (sym.type !== 'stock' || !k.finnhubKey) return null;
    try { const r = await getJSON(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(sym.symbol)}&token=${k.finnhubKey}`); return r && r.name ? { name: r.name, industry: r.finnhubIndustry, mcap: r.marketCapitalization * 1e6, exchange: r.exchange, web: r.weburl, ipo: r.ipo } : null; } catch (e) { return null; }
  }
  async function news(sym) {
    const k = settings(); if (!k.finnhubKey) return null;
    const f = d => d.toISOString().slice(0, 10), to = new Date(), from = new Date(Date.now() - 10 * 864e5);
    const url = sym && sym.type === 'stock' ? `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(sym.symbol)}&from=${f(from)}&to=${f(to)}&token=${k.finnhubKey}` : `https://finnhub.io/api/v1/news?category=${sym && sym.type === 'crypto' ? 'crypto' : 'general'}&token=${k.finnhubKey}`;
    try { const r = await getJSON(url); return (r || []).slice(0, 25).map(n => ({ title: n.headline, url: n.url, source: n.source, t: n.datetime * 1000, summary: n.summary })); } catch (e) { return []; }
  }
  G.Data = { TF, candles, quotes, search, cryptoMovers, profile, news, settings, saveSettings, COINS, STOCKS, coinName, get netBlocked() { return netBlocked; } };
})(window);
