# Course content schema

Each course module is one JSON file in `content/modules/<module-id>.json`.
`node tools/build-content.js` bundles them into `js/course-data.js`.

```jsonc
{
  "id": "bollinger",                 // kebab-case, unique, matches file name
  "order": 9,                        // position in the curriculum (see table below)
  "title": "Bollinger Bands",
  "level": "Intermediate",           // Beginner | Intermediate | Advanced
  "icon": "bands",                   // one word, see icon list below
  "summary": "One or two sentences shown on the module card.",
  "sources": [ { "book": "Bollinger on Bollinger Bands", "author": "John Bollinger", "year": 2002 } ],
  "lessons": [
    {
      "id": "bollinger-construction",  // unique across the whole course
      "title": "How the bands are built",
      "minutes": 8,
      "source": "Bollinger on Bollinger Bands, ch. 7-8",   // where the ideas come from
      "body": [                         // ordered blocks
        { "type": "p", "text": "Paragraph. Inline **bold** and *italic* allowed." },
        { "type": "h", "text": "Sub heading" },
        { "type": "list", "items": ["point", "point"] },
        { "type": "steps", "items": ["step 1", "step 2"] },
        { "type": "callout", "tone": "tip",  "text": "..." },   // tone: tip | warn | rule | example | book
        { "type": "formula", "text": "Upper band = SMA(20) + 2 × σ(20)", "note": "optional explanation" },
        { "type": "table", "head": ["Col", "Col"], "rows": [["a","b"],["c","d"]] },
        { "type": "chart", "demo": "bollinger", "caption": "What to look at in the interactive chart" }
      ],
      "takeaways": ["3-5 short key points"],
      "quiz": [
        { "q": "Question?", "options": ["A","B","C","D"], "answer": 1, "explain": "Why B is right (and why the common wrong pick is wrong)." }
      ],
      "exercises": [   // optional, 0-2 per lesson
        { "type": "calc", "q": "A stock trades at $50 ... what is ...?", "answer": 12.5, "tolerance": 0.1, "unit": "$", "explain": "Worked solution." },
        { "type": "chart", "task": "spot-pattern", "pattern": "double-top", "q": "Which pattern is forming?", "options": ["Double top","Head and shoulders","Flag","Triangle"], "answer": 0, "explain": "..." },
        { "type": "chart", "task": "predict", "scenario": "bollinger-squeeze", "q": "The bands just squeezed to a 6-month low and price closed above the upper band. What does the book suggest?", "options": ["...","...","..."], "answer": 0, "explain": "..." }
      ]
    }
  ]
}
```

## Rules for writers

* Paraphrase. Do not copy sentences from the books; short quoted phrases (under ~15 words) only when the exact wording matters, with attribution.
* Be concrete and correct: real formulas, real default parameters, real rules of thumb, real statistics from the book (say they are the book's figures, and from what era/market).
* Each lesson body: roughly 350-800 words across its blocks. Each lesson: 3-5 quiz questions, 3-5 takeaways.
* Quiz distractors must be plausible. `answer` is the 0-based index of the correct option. Vary the position of the right answer.
* Use `calc` exercises wherever a number can be computed (position size, risk/reward, band width, %b, Fibonacci levels, option payoff, P/E, margin of safety, expense drag, compounding...). Give the worked solution in `explain`.
* Every lesson that teaches an indicator or pattern should include a `chart` block pointing to one of the demo ids below, so the reader can play with it.
* Keep JSON valid: run `node -e "JSON.parse(require('fs').readFileSync('FILE','utf8'))"` after writing.
* Educational content only; no "buy X now" advice.

## Chart demo ids (interactive widgets the site provides)

Price & trend: `candles`, `line-vs-candle`, `trendline`, `support-resistance`, `channels`, `dow-trend` (higher highs / higher lows), `volume`
Moving averages: `sma`, `ema`, `ma-crossover` (golden/death cross), `ma-ribbon`
Bands & volatility: `bollinger`, `bollinger-squeeze`, `percent-b`, `bandwidth`, `keltner`, `atr`
Oscillators: `rsi`, `macd`, `stochastic`, `roc`, `cci`, `williams-r`, `divergence`
Volume: `obv`, `vwap`, `midas` (anchored VWAP), `mfi`
Other: `ichimoku`, `parabolic-sar`, `adx`, `pivot-points`, `fibonacci`, `elliott` (impulse 1-5 + ABC), `value-chart` (Helweg's Value Charts)
Patterns: `pattern-double-top`, `pattern-double-bottom`, `pattern-head-shoulders`, `pattern-inverse-head-shoulders`, `pattern-triangle`, `pattern-flag`, `pattern-wedge`, `pattern-rectangle`, `pattern-cup-handle`, `gaps`
Candles: `candle-doji`, `candle-hammer`, `candle-engulfing`, `candle-star`
Investing / options calculators: `compounding`, `dca`, `expense-drag`, `diversification`, `margin-of-safety`, `payoff-call`, `payoff-put`, `payoff-covered-call`, `payoff-spread`, `payoff-straddle`, `payoff-iron-condor`, `position-size`, `backtest-ma`

Exercise `chart` tasks: `spot-pattern` (field `pattern` = one of the pattern ids without the `pattern-` prefix, or a candle id without `candle-`), `predict` (field `scenario` = free text id; the site draws a generic chart for the indicator named in it, e.g. `bollinger-squeeze`, `rsi-divergence`, `golden-cross`, `elliott-wave3`, `gap-breakaway`).

## Icons
`book, chart, candle, trend, pattern, gap, average, bands, oscillator, wave, volume, lab, robot, option, shield, coin, etf, brain`

## Curriculum (order → id)
1 `foundations` · 2 `value-investing` · 3 `passive-etf` · 4 `dow-trends` · 5 `candlesticks` · 6 `chart-patterns` · 7 `gaps` · 8 `moving-averages` · 9 `bollinger` · 10 `oscillators` · 11 `elliott-fibonacci` · 12 `volume-midas` · 13 `evidence-backtesting` · 14 `algorithmic` · 15 `options-basics` · 16 `options-strategies` · 17 `risk-psychology` · 18 `etf-trading` · 19 `intermarket-cycles`
