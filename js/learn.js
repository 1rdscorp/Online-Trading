/* Course: module list, module pages, lesson pages, quizzes and exercises, progress. */
(function (G) {
  'use strict';
  const { h, md, store, icon, toast } = G.U;
  const C = G.COURSE || { modules: [], stats: {} };
  const lessonIndex = new Map();
  C.modules.forEach(m => m.lessons.forEach((l, k) => lessonIndex.set(l.id, { m, l, k })));

  /* ---------- progress ---------- */
  const P = {
    get() { return store.get('progress', { lessons: {}, answers: {}, streak: { last: null, days: 0 }, xp: 0 }); },
    save(p) { store.set('progress', p); },
    lesson(id) { return this.get().lessons[id] || {}; },
    complete(id) { const p = this.get(); p.lessons[id] = Object.assign(p.lessons[id] || {}, { done: true, at: Date.now() }); this.touch(p); this.save(p); },
    answer(key, ok) { const p = this.get(); const first = !(key in p.answers); p.answers[key] = ok; if (ok && first) p.xp += 10; this.touch(p); this.save(p); return first; },
    touch(p) { const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; if (p.streak.last !== today) { const y = new Date(Date.now() - 864e5), yd = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`; p.streak.days = p.streak.last === yd ? p.streak.days + 1 : 1; p.streak.last = today; } },
    modulePct(m) { const p = this.get(); const n = m.lessons.filter(l => p.lessons[l.id] && p.lessons[l.id].done).length; return { n, of: m.lessons.length, pct: m.lessons.length ? n / m.lessons.length : 0 }; },
    totals() { const p = this.get(); const done = Object.values(p.lessons).filter(x => x.done).length; const ans = Object.values(p.answers); return { done, lessons: C.stats.lessons || 0, correct: ans.filter(Boolean).length, answered: ans.length, xp: p.xp, streak: p.streak.days }; },
    next() { for (const m of C.modules) for (const l of m.lessons) if (!this.lesson(l.id).done) return { m, l }; return null; }
  };

  const LETTERS = 'ABCDEFGH';
  /* Multiple-choice question; key identifies it in progress */
  function mcq(q, key, { onDone, shuffle = false } = {}) {
    const prev = P.get().answers[key];
    let order = q.options.map((_, i) => i); if (shuffle) order = G.U.shuffle(order);
    const ex = h('div', { class: 'explain', hidden: true });
    const box = h('div', { class: 'q' }, h('p', { class: 'qt', html: md(q.q) }));
    const opts = h('div', { class: 'opts', role: 'group', 'aria-label': 'Answers' });
    const reveal = (pick, record) => {
      [...opts.children].forEach((b, j) => { b.disabled = true; const i = order[j]; if (i === q.answer) b.classList.add('right'); else if (i === pick) b.classList.add('wrong'); });
      const ok = pick === q.answer;
      ex.hidden = false; ex.innerHTML = `<b>${ok ? 'Correct.' : 'Not quite.'}</b> ${md(q.explain || '')}`;
      if (record) { P.answer(key, ok); onDone && onDone(ok); }
    };
    order.forEach((i, j) => opts.append(h('button', { class: 'opt', onclick: () => reveal(i, true) }, h('span', { class: 'l' }, LETTERS[j]), h('span', { html: md(q.options[i]) }))));
    box.append(opts, ex);
    if (prev != null && !shuffle) { box.append(h('button', { class: 'btn small ghost', style: { marginTop: '8px' }, onclick: e => { e.currentTarget.remove(); [...opts.children].forEach(b => { b.disabled = false; b.classList.remove('right', 'wrong'); }); ex.hidden = true; } }, 'Try again')); reveal(-1, false); ex.innerHTML = `<b>${prev ? 'You answered this correctly.' : 'You missed this one last time.'}</b> ${md(q.explain || '')}`; }
    return box;
  }
  function calc(x, key, { onDone } = {}) {
    const inp = h('input', { type: 'number', step: 'any', inputmode: 'decimal', 'aria-label': 'Your answer', placeholder: 'Your answer' });
    const ex = h('div', { class: 'explain', hidden: true });
    const check = () => {
      const v = parseFloat(String(inp.value).replace(/[$,%\s]/g, '')); if (!isFinite(v)) { inp.focus(); return; }
      const tol = x.tolerance != null ? x.tolerance : Math.max(0.01, Math.abs(x.answer) * 0.01);
      const ok = Math.abs(v - x.answer) <= tol + 1e-9;
      ex.hidden = false; ex.innerHTML = `<b>${ok ? 'Correct' : 'Answer: ' + G.U.esc(fmtAns(x))}.</b> ${md(x.explain || '')}`;
      inp.style.borderColor = ok ? 'var(--up)' : 'var(--down)'; P.answer(key, ok); onDone && onDone(ok);
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
    return h('div', { class: 'q' }, h('p', { class: 'qt' }, h('span', { class: 'tag', style: { marginRight: '8px' } }, 'Calculate'), h('span', { html: md(x.q) })),
      h('div', { class: 'calc-row' }, x.unit === '$' ? h('span', null, '$') : null, inp, x.unit && x.unit !== '$' ? h('span', { class: 'muted' }, x.unit) : null, h('button', { class: 'btn primary small', onclick: check }, 'Check'), h('button', { class: 'btn ghost small', onclick: () => { ex.hidden = false; ex.innerHTML = `<b>Answer: ${G.U.esc(fmtAns(x))}.</b> ${md(x.explain || '')}`; } }, 'Show solution')), ex);
  }
  const fmtAns = x => (x.unit === '$' ? '$' : '') + (+x.answer.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 }) + (x.unit && x.unit !== '$' ? ' ' + x.unit : '');
  function chartEx(x, key, opts = {}) {
    const box = h('div', { class: 'ex-chart' });
    const id = x.task === 'spot-pattern' ? x.pattern : x.scenario;
    const bars = G.Synth.scenario(id, opts.seed || (key.length * 13 + 5));
    const wrap = h('div', null, box);
    const ch = G.Demos.mkChart(box, { fitBars: x.task === 'spot-pattern' && /doji|hammer|engulf|star|candle/.test(id) ? 36 : 150, rightPad: 3 });
    ch.setData(bars);
    if (/rsi|divergence/.test(id)) ch.setPanes(G.Studies.build(bars, [{ id: 'rsi' }]).panes);
    else if (/bollinger|squeeze/.test(id)) ch.setOverlays(G.Studies.build(bars, [{ id: 'bb' }]).overlays);
    else if (/cross/.test(id)) ch.setOverlays(G.Studies.build(bars, [{ id: 'cross', p: { f: 20, s: 50 } }]).overlays);
    else if (/elliott/.test(id)) ch.setOverlays(G.Studies.build(bars, [{ id: 'zigzag', p: { pct: 6 } }]).overlays);
    const q = { q: x.q, options: x.options || [], answer: x.answer, explain: x.explain };
    const qb = mcq(q, key, opts); qb.insertBefore(wrap, qb.children[1]);
    qb.querySelector('.qt').prepend(h('span', { class: 'tag', style: { marginRight: '8px' } }, x.task === 'spot-pattern' ? 'Spot the pattern' : 'What happens next?'));
    return qb;
  }
  function exercise(x, key, opts) { if (x.type === 'calc') return calc(x, key, opts); if (x.type === 'chart' && x.options) return chartEx(x, key, opts); return null; }

  /* ---------- body blocks ---------- */
  function block(b) {
    switch (b.type) {
      case 'p': return h('p', { html: md(b.text) });
      case 'h': return h('h2', { html: md(b.text) });
      case 'list': return h('ul', null, b.items.map(i => h('li', { html: md(i) })));
      case 'steps': return h('ol', null, b.items.map(i => h('li', { html: md(i) })));
      case 'callout': return h('div', { class: 'callout ' + (b.tone || 'tip') }, h('span', { class: 'ct' }, { tip: 'Tip', warn: 'Watch out', rule: 'Rule', example: 'Example', book: 'From the book' }[b.tone] || 'Note'), h('p', { html: md(b.text) }));
      case 'formula': return h('div', { class: 'formula' }, h('div', { class: 'f', html: md(b.text) }), b.note ? h('div', { class: 'n', html: md(b.note) }) : null);
      case 'table': return h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, b.head.map(c => h('th', { html: md(c) })))), h('tbody', null, b.rows.map(r => h('tr', null, r.map(c => h('td', { html: md(String(c)) })))))));
      case 'chart': return G.Demos.render(b.demo, b.caption);
      default: return null;
    }
  }

  /* ---------- views ---------- */
  function moduleCard(m) {
    const pr = P.modulePct(m), mins = m.lessons.reduce((a, l) => a + (l.minutes || 8), 0);
    return h('a', { class: 'mod', href: '#module-' + m.id },
      h('div', { class: 'hd' }, h('span', { class: 'ic' }, icon(m.icon, 20)), h('h3', null, m.title)),
      h('p', null, m.summary),
      h('div', { class: 'ft' }, h('span', { class: 'tag ' + m.level }, m.level), h('span', null, `${m.lessons.length} lessons · ${Math.round(mins / 5) * 5} min`), h('div', { class: 'bar', title: `${pr.n} of ${pr.of} done` }, h('i', { style: { width: pr.pct * 100 + '%' } }))));
  }
  function viewLearn(el) {
    const t = P.totals(), nx = P.next();
    el.append(h('div', { class: 'wrap' },
      h('div', { class: 'prac-head' }, h('h1', null, 'The course'), h('p', null, `${C.modules.length} modules and ${t.lessons} lessons distilled from ${new Set(C.modules.flatMap(m => (m.sources || []).map(s => s.book))).size} books, from first principles of investing to options and quantitative testing. Every lesson ends with a quiz; most include an interactive chart or calculator.`)),
      h('div', { class: 'stats-row' }, stat(t.done + ' / ' + t.lessons, 'Lessons completed'), stat(t.correct, 'Questions right'), stat(t.xp, 'Points'), stat(t.streak + (t.streak === 1 ? ' day' : ' days'), 'Study streak')),
      nx ? h('div', { class: 'banner info', style: { margin: '0 0 18px' } }, h('span', null, 'Next up: ', h('b', null, nx.l.title), ' · ', nx.m.title), h('span', { class: 'sp' }), h('a', { class: 'btn primary small', href: '#lesson-' + nx.l.id }, 'Continue')) : null,
      levelGroups()));
  }
  function levelGroups() {
    const out = [];
    for (const lv of ['Beginner', 'Intermediate', 'Advanced']) {
      const ms = C.modules.filter(m => m.level === lv); if (!ms.length) continue;
      out.push(h('div', { class: 'sec-h' }, h('h2', null, lv), h('p', null, { Beginner: 'Start here: how markets work and how to read a chart.', Intermediate: 'The core technical toolkit and options.', Advanced: 'Wave theory, volume analysis, testing and automation.' }[lv])), h('div', { class: 'mods' }, ms.map(moduleCard)));
    }
    return out;
  }
  const stat = (b, s) => h('div', { class: 'stat' }, h('b', { class: 'num' }, b), h('span', null, s));
  function viewModule(el, id) {
    const m = C.modules.find(x => x.id === id); if (!m) return notFound(el);
    const p = P.get(), pr = P.modulePct(m);
    const firstOpen = m.lessons.find(l => !(p.lessons[l.id] || {}).done) || m.lessons[0];
    el.append(h('div', { class: 'wrap' },
      h('div', { class: 'crumb' }, h('a', { href: '#learn' }, 'Course'), '›', h('span', null, m.title)),
      h('div', { class: 'mod-head' }, h('div', null, h('span', { class: 'tag ' + m.level }, m.level), h('h1', null, m.title), h('p', null, m.summary),
        h('div', { class: 'books' }, (m.sources || []).map(s => h('span', null, h('i', null, s.book), s.author ? ' — ' + s.author : '', s.year ? ` (${s.year})` : '')))),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' } }, h('span', { class: 'muted' }, `${pr.n} of ${pr.of} lessons done`), h('a', { class: 'btn primary', href: '#lesson-' + firstOpen.id }, pr.n ? 'Continue' : 'Start module'))),
      h('ol', { class: 'lessons' }, m.lessons.map((l, k) => { const d = (p.lessons[l.id] || {}).done; return h('li', { class: d ? 'done' : '' }, h('a', { href: '#lesson-' + l.id }, h('span', { class: 'k' }, d ? '✓' : k + 1), h('span', null, h('span', { class: 't' }, l.title), h('br'), h('span', { class: 'm' }, l.source || '')), h('span', { class: 'm' }, (l.minutes || 8) + ' min · ' + ((l.quiz || []).length + (l.exercises || []).length) + ' questions'))); }))));
  }
  function viewLesson(el, id) {
    const ix = lessonIndex.get(id); if (!ix) return notFound(el);
    const { m, l, k } = ix, prev = m.lessons[k - 1], next = m.lessons[k + 1];
    const nextMod = C.modules[C.modules.indexOf(m) + 1];
    const art = h('article');
    art.append(h('div', { class: 'crumb' }, h('a', { href: '#learn' }, 'Course'), '›', h('a', { href: '#module-' + m.id }, m.title), '›', h('span', null, 'Lesson ' + (k + 1))));
    art.append(h('h1', null, l.title));
    const bm = store.get('bookmarks', []), isBm = bm.includes(l.id);
    art.append(h('div', { class: 'meta' }, h('span', { class: 'tag ' + m.level }, m.level), h('span', null, (l.minutes || 8) + ' min read'), l.source ? h('span', null, 'Source: ' + l.source) : null,
      h('button', { class: 'btn small ghost', 'aria-pressed': String(isBm), onclick: e => { let b = store.get('bookmarks', []); const on = !b.includes(l.id); b = on ? b.concat(l.id) : b.filter(x => x !== l.id); store.set('bookmarks', b); e.currentTarget.setAttribute('aria-pressed', String(on)); e.currentTarget.lastChild.textContent = on ? ' Saved' : ' Save lesson'; } }, icon('star', 16), isBm ? ' Saved' : ' Save lesson')));
    l.body.forEach(b => { const n = block(b); if (n) art.append(n); });
    if (l.takeaways && l.takeaways.length) art.append(h('div', { class: 'takeaways' }, h('h2', null, 'Key takeaways'), h('ul', null, l.takeaways.map(t => h('li', { html: md(t) })))));
    // quiz + exercises
    const items = (l.quiz || []).map((q, i) => ({ kind: 'q', q, key: `${l.id}:q${i}` })).concat((l.exercises || []).map((x, i) => ({ kind: 'x', x, key: `${l.id}:x${i}` })));
    if (items.length) {
      const scoreBox = h('div', { class: 'score' });
      const upd = () => { const a = P.get().answers, done = items.filter(i => i.key in a), ok = done.filter(i => a[i.key]).length; scoreBox.replaceChildren(h('b', { class: 'num' }, `${ok} / ${items.length}`), h('span', null, done.length < items.length ? `${items.length - done.length} still to answer` : ok === items.length ? 'Perfect score. Lesson complete!' : 'Lesson complete. Review the ones you missed, or retry them later in Practice.')); if (done.length === items.length) { P.complete(l.id); markDone.hidden = true; } };
      const qs = h('section', { class: 'quiz', id: 'quiz' }, h('h2', null, icon('check', 22), 'Check your understanding'));
      items.forEach(it => { const n = it.kind === 'q' ? mcq(it.q, it.key, { onDone: upd }) : exercise(it.x, it.key, { onDone: upd }); if (n) qs.append(n); });
      qs.append(scoreBox); art.append(qs); setTimeout(upd);
    }
    const markDone = h('button', { class: 'btn', hidden: P.lesson(l.id).done, onclick: () => { P.complete(l.id); markDone.hidden = true; toast('Lesson marked complete', 'good'); } }, icon('check', 16), 'Mark lesson complete');
    art.append(h('div', { class: 'nextprev' }, prev ? h('a', { class: 'btn ghost', href: '#lesson-' + prev.id }, '‹ ' + prev.title) : h('a', { class: 'btn ghost', href: '#module-' + m.id }, '‹ Module overview'), markDone,
      next ? h('a', { class: 'btn primary', href: '#lesson-' + next.id }, 'Next: ' + next.title + ' ›') : nextMod ? h('a', { class: 'btn primary', href: '#module-' + nextMod.id }, 'Next module: ' + nextMod.title + ' ›') : h('a', { class: 'btn primary', href: '#practice' }, 'Go practise ›')));
    // sidebar
    const p = P.get();
    const toc = h('aside', { class: 'toc' },
      h('div', { class: 'box lessons-box' }, h('h4', null, m.title), h('ol', null, m.lessons.map(x => h('li', null, h('a', { href: '#lesson-' + x.id, class: x.id === l.id ? 'cur' : '' }, ((p.lessons[x.id] || {}).done ? '✓ ' : '') + x.title))))),
      h('div', { class: 'box' }, h('h4', null, 'Try it on a real chart'), h('p', { style: { margin: '0 0 10px', fontSize: '14px', color: 'var(--ink-2)' } }, 'Open the Markets terminal with the tools from this lesson on live prices.'), h('a', { class: 'btn small', href: '#markets', onclick: () => G.App && G.App.studiesFor(m.id) }, icon('chart', 16), 'Open Markets')),
      items.length ? h('a', { class: 'btn small ghost', href: '#quiz', onclick: e => { e.preventDefault(); document.getElementById('quiz').scrollIntoView({ behavior: 'smooth' }); } }, 'Jump to the quiz ↓') : null);
    el.append(h('div', { class: 'wrap' }, h('div', { class: 'lesson' }, art, toc)));
  }
  function notFound(el) { el.append(h('div', { class: 'wrap' }, h('div', { class: 'prac-head' }, h('h1', null, 'Page not found'), h('p', null, h('a', { href: '#learn' }, 'Back to the course'))))); }
  function viewGlossary(el) {
    const q = h('input', { type: 'search', placeholder: 'Filter terms…', 'aria-label': 'Filter glossary', style: { maxWidth: '360px', width: '100%' } });
    const list = h('dl', { class: 'gloss' });
    const draw = () => { const f = q.value.trim().toLowerCase(); list.replaceChildren(...(G.GLOSSARY || []).filter(([t, d]) => !f || t.toLowerCase().includes(f) || d.toLowerCase().includes(f)).map(([t, d]) => h('div', null, h('dt', null, t), h('dd', { html: md(d) })))); };
    q.addEventListener('input', draw); draw();
    el.append(h('div', { class: 'wrap' }, h('div', { class: 'prac-head' }, h('h1', null, 'Glossary'), h('p', null, 'Plain-language definitions of the terms used across the course.')), h('div', { style: { margin: '14px 0' } }, q), list));
  }
  G.Learn = { P, viewLearn, viewModule, viewLesson, viewGlossary, moduleCard, mcq, calc, chartEx, exercise, lessonIndex, C };
})(window);
