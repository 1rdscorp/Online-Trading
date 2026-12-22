# TradeLearn: learn investing and trading

A static website for learning investing and trading. It combines a course written from 20 classic books, practice drills, interactive indicator charts and a live markets terminal with real stock and crypto prices.

No build step and no server code: open `index.html`, or host the folder on GitHub Pages.

## What's inside

**Learn**: 21 modules, 254 lessons, 1,046 quiz questions and 485 exercises, a search box over every lesson, and a glossary of 456 terms. Every lesson has at least one exercise, and most contain an interactive widget: move a slider to change a moving-average length, Bollinger width, option price or risk per trade and watch the result redraw.

| # | Module | Lessons | Main sources |
|---|--------|---------|--------------|
| 1 | Investing Foundations | 11 | Graham, Ferri |
| 2 | Value Investing the Graham Way | 16 | Graham, *The Intelligent Investor* |
| 3 | Passive Investing, Index Funds and ETFs | 13 | Ferri, *The Power of Passive Investing* |
| 4 | Dow Theory, Trends & Support/Resistance | 15 | Edwards & Magee; Kirkpatrick & Dahlquist; Lim |
| 5 | Japanese Candlesticks | 10 | Candlestick guide; Lim; Kirkpatrick & Dahlquist |
| 6 | Chart Patterns | 20 | Bulkowski, *Encyclopedia of Chart Patterns*; Edwards & Magee |
| 7 | Price Gaps | 9 | Dahlquist & Bauer, *Technical Analysis of Gaps* |
| 8 | Moving Averages & Trend-Strength Tools | 12 | Lim; Kirkpatrick & Dahlquist; Murphy |
| 9 | Bollinger Bands | 13 | Bollinger, *Bollinger on Bollinger Bands* |
| 10 | Momentum Oscillators & Volatility | 14 | Lim; Helweg & Stendahl, *Dynamic Trading Indicators* |
| 11 | Elliott Waves and Fibonacci | 11 | Brown, *Mastering Elliott Wave Principle* |
| 12 | Volume, VWAP and MIDAS | 11 | Coles & Hawkins, *MIDAS Technical Analysis* |
| 13 | Evidence-Based TA & Backtesting | 15 | Aronson, *Evidence-Based Technical Analysis* |
| 14 | Algorithmic Trading: Mean Reversion, Momentum & Risk | 14 | Chan, *Algorithmic Trading* |
| 15 | Options Basics | 12 | Fontanills, *The Options Course* and workbook |
| 16 | Options Strategies | 12 | Fontanills; Jabbour & Budwick |
| 17 | Advanced Options: Adjustment, Repair and Portfolios | 9 | Jabbour & Budwick; Izraylevich & Tsudikman |
| 18 | Risk Management & Trading Psychology | 10 | Several |
| 19 | Trading ETFs with Technical Analysis | 8 | Wagner, *Trading ETFs* |
| 20 | Murphy's toolkit: long-term charts, point & figure, intermarket and cycles | 10 | Murphy, *Technical Analysis of the Financial Markets* |
| 21 | Market breadth, sentiment and seasonality | 9 | Murphy; Kirkpatrick & Dahlquist; Lim |

The lessons paraphrase and summarise the books; they do not reproduce them. A few topics come from widely used practice rather than these books, and the lessons label them that way (for example the TRIX and KST formulas, and rules that changed after the books were printed).

**Practice**
- *Trade the chart*: replay simulated or real BTC/ETH/SOL history bar by bar and go long, short or flat. Keys: B, S, C, →. Your result is compared with buy-and-hold.
- *Spot the pattern* (26 formations) and *Spot the candlestick* (15 signals): freshly generated charts every round, with streak tracking.
- *Label Elliott waves*: click 0-5, then get your count checked against Elliott's hard rules and compared with the automatic count.
- *Number drills*: position sizing, Fibonacci levels, option break-evens, Kelly, Sharpe, z-scores, pivots, margin of safety and more.
- *Quiz review*: rounds of 10 questions, with the ones you missed earlier asked first.

**Markets**: a charting terminal.
- Charts: candles, hollow candles, Heikin-Ashi, OHLC bars, line or area; a time-interval dropdown from 5 minutes to 6 months (5m, 15m, 30m, 1H, 2H, 4H, 1D, 1W, 1M, 3M, 6M); zoom and pan by wheel, drag or pinch; log scale.
- Indicators (40): SMA, EMA, WMA, volume-weighted and Kaufman adaptive averages, MA ribbon, golden/death cross, Bollinger Bands with %b and BandWidth, Keltner, Donchian, linear regression channel, Ichimoku, Parabolic SAR, VWAP, MIDAS (anchored VWAP) with optional deviation bands, automatic Elliott wave count, Fibonacci retracements, auto support/resistance, ZigZag, pivots, RSI, MACD, Stochastic, Williams %R, CCI, ROC, TRIX, detrended price oscillator, Ultimate Oscillator, ADX/DMI, ATR, OBV, MFI, A/D line, Chaikin money flow, Intraday Intensity and Value Charts. Click a chip to change its parameters.
- Drawing tools (rail on the left of the chart, 30 tools in six groups):
  - *Lines*: trend line, ray, extended line, arrow, horizontal line and ray, vertical line, parallel channel.
  - *Fibonacci & Gann*: retracement, trend-based extension, time zones, speed fan, Andrews pitchfork, Gann fan.
  - *Patterns*: Elliott impulse 0-5 (+ABC), Elliott ABC correction, head and shoulders with neckline and measured target.
  - *Shapes*: rectangle, ellipse, triangle, brush, highlighter.
  - *Text & marks*: text, callout, price label, up/down arrow marks.
  - *Measure*: price & date range, and long/short position tools that show the risk:reward ratio and whether the target or the stop was hit first.
  - Click a drawing to select it, drag it to move it, or drag its handles to reshape it. The bar above the chart changes colour, width and line style, and can lock, duplicate or delete the drawing.
  - Magnet snapping to OHLC, keep-drawing mode, hide all, undo/redo (Ctrl+Z / Ctrl+Shift+Z) and Delete. Shortcuts: Alt+T trend, Alt+H horizontal, Alt+V vertical, Alt+F Fibonacci, Alt+R rectangle, Alt+M measure.
  - Drawings are saved per symbol and appear on every interval.
- An analysis panel scores trend, momentum, volatility and volume readings, and links each one to the lesson that explains it.
- Details under the chart, in five tabs:
  - *Overview*: performance (1D to 5Y), key statistics, 52-week range, earnings per share (estimate vs actual), analyst ratings where available, and a company or coin profile. Coins show market cap, rank, supply, all-time high and links.
  - *News*: headlines from Finnhub, or from Alpha Vantage with a bullish/bearish sentiment score per story. With no key, it shows Hacker News stories that mention the name, labelled as such.
  - *Health*: a 0-100 score built from pass/borderline/miss checks on profitability, growth, financial strength, cash flow, valuation, dividends, and price risk. Stocks also get Graham's defensive-investor test with the Graham number, the Piotroski F-score, the Altman Z-score and an annual figures table. Coins are checked on size, liquidity, supply and price risk. Funds get fund-specific checks.
  - *Technical*: Buy/Sell/Neutral gauges for 12 moving averages and 10 oscillators, a summary across intervals, and classic, Fibonacci, Camarilla, Woodie and DeMark pivot points.
  - *Historical data*: daily, weekly or monthly OHLCV with change %, range filters from 1M to Max, a summary row, and CSV download.

**Saved**: several watchlists, notes per symbol, price alerts, saved lessons, recently viewed symbols, and copy/restore backup.

Everything you do is stored in your browser's `localStorage`. There are no accounts and no tracking.

## Live data

| Market | Source | Key needed? |
|--------|--------|-------------|
| Crypto | Binance public market data (`data-api.binance.vision`), with Coinbase Exchange as fallback | No |
| US stocks & ETFs | Twelve Data | Free key (AAPL and QQQ work without one via the demo key) |
| Stock quotes, search, news | Finnhub | Optional free key |
| Daily/weekly fallback | Alpha Vantage | Optional free key |
| Company profile, statistics, statements, earnings | Twelve Data, then Finnhub, then Alpha Vantage | A key with fundamentals access (AAPL and QQQ work without one). Free Twelve Data plans may not include them; a free Finnhub or Alpha Vantage key does. |
| News with sentiment | Finnhub or Alpha Vantage (AAPL works without a key) | Optional free key; otherwise Hacker News search (no key) |
| Coin details | CoinGecko public API | No |
| Symbol search | Twelve Data and CoinGecko public search | No |

Add keys with the ⚙ button. They are stored only in your browser and sent only to their own provider. Company figures are cached in the browser for a day and coin details for an hour, which keeps you inside the free plans' daily limits. When live data isn't available, the chart falls back to clearly labelled **simulated** prices, so the indicators and lessons still work.

## Running it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly from disk also works.

### GitHub Pages

Settings → Pages → *Deploy from a branch* → choose the branch and `/ (root)`.

## Editing the course

Lessons live in `content/modules/*.json` (the format is described in `content/SCHEMA.md`). After editing, rebuild the bundle the site loads:

```bash
node tools/build-content.js
```

This validates the files (duplicate ids, unknown widget or picture ids, answer indexes, missing exercises or sources) and writes `js/course-data.js`.

## Code layout

```
index.html            app shell
css/style.css         all styles
js/util.js            DOM helpers, storage, formatting, modal, toasts
js/indicators.js      indicator maths (TA.*), Elliott wave counter, Fibonacci
js/chart.js           canvas chart engine: panes, overlays, pan/zoom
js/drawings.js        drawing tools: registry, rendering, selection and editing
js/studies.js         indicator catalogue → chart overlays + analysis panel
js/synth.js           simulated price paths and chart patterns for drills
js/data.js            market data, fundamentals, coin info and news providers, caching, search
js/demos.js           interactive lesson demos and calculators
js/labs.js            lesson widgets with their own maths: point and figure, breadth, option pricer, Kelly, pairs, simulators
js/learn.js           course, lesson, quiz and progress
js/insights.js        Overview, News, Health, Technical and Historical tabs under the chart
js/markets.js         markets terminal
js/practice.js        practice drills
js/saved.js           watchlists, alerts, notes
js/app.js             router, home page, search, settings
```

## Disclaimer

Educational material only, not investment advice. Prices may be delayed. Statistics quoted in lessons are the authors' findings for the markets and periods they studied.
