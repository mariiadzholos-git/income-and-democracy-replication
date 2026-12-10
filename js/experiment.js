/* Experiment page: checkboxes drive the chart, the readout and the regression table.
   All estimates come from data/panel.js and data/history.js (built by scripts/prep_data.py).
   Each dot position is the "partialled-out" value, so the slope of the line equals
   the regression coefficient exactly. */
(function () {
  const P = window.PANEL_DATA;
  const H = window.HISTORY_DATA;
  const LN2 = Math.log(2);

  const MODES = {
    panel: {
      data: P, flags: ["d", "y", "c"], simple: "d0y0c0",
      key: (s) => `d${s.d}y${s.y}c${s.c}`,
      presets: { d1y1c0: { d: 1, y: 1, c: 0 }, d1y1c1: { d: 1, y: 1, c: 1 } }
    },
    history: {
      data: H, flags: ["e", "i", "r"], simple: "e0i0r0",
      key: (s) => `e${s.e}i${s.i}r${s.r}`,
      presets: { e0i0r0: { e: 0, i: 0, r: 0 }, e1i1r1: { e: 1, i: 1, r: 1 } }
    }
  };

  const state = {
    mode: "panel",
    panel: { d: 1, y: 1, c: 0 },
    history: { e: 0, i: 0, r: 0 },
    tab: "model"
  };

  const mode = () => MODES[state.mode];
  const currentKey = () => mode().key(state[state.mode]);
  const tval = (c) => c.b / c.se;

  /* ------------------------------------------------------------ verdicts */
  const ICONS = {
    clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#f2479a" stroke="#15123a" stroke-width="1.5"/><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    weak: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffd23f" stroke="#15123a" stroke-width="1.5"/><path d="M7.5 12.5l3 3L16.5 9" stroke="#15123a" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    none: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#3b4bf5" stroke="#15123a" stroke-width="1.5"/><path d="M7.5 12h9" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>'
  };
  function verdict(c) {
    const t = tval(c);
    if (t >= 2.58) return { icon: ICONS.clear, text: "Clear positive link", cls: "is-pos" };
    if (t >= 1.96) return { icon: ICONS.weak, text: "Positive, but only just clear", cls: "is-weak" };
    if (t <= -1.96) return { icon: ICONS.clear, text: "Clear negative link", cls: "is-pos" };
    return { icon: ICONS.none, text: "No clear link: it could easily be zero", cls: "is-none" };
  }

  /* --------------------------------------------------------- chart setup */
  const host = document.getElementById("lab-chart");
  const info = {};
  Object.keys(MODES).forEach((m) => {
    const d = MODES[m].data;
    const combos = Object.values(d.combos);
    const xs = combos.flatMap((c) => c.x), ys = combos.flatMap((c) => c.y);
    const [x0, x1] = d3.extent(xs), [y0, y1] = d3.extent(ys);
    const px = (x1 - x0) * 0.03, py = (y1 - y0) * 0.04;
    const base = d.combos[MODES[m].simple];
    info[m] = {
      xDom: [x0 - px, x1 + px], yDom: [y0 - py, y1 + py],
      xMean: d3.mean(base.x), yMean: d3.mean(base.y)
    };
  });

  let ctx = null; // chart elements for the current mode

  function axisSpec(adjusted) {
    const inf = info[state.mode];
    const within = (dom) => (t) => t.v >= dom[0] && t.v <= dom[1];
    let xt, yt, xTitle, yTitle;
    if (adjusted) {
      xt = [[0.25, "¼×"], [0.5, "½×"], [1, "As expected"], [2, "2×"], [4, "4×"]]
        .map(([k, l]) => ({ v: inf.xMean + Math.log(k), l }));
      yt = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]
        .map((k) => ({ v: inf.yMean + k, l: k === 0 ? "As expected" : fmt.signed(k * 100, 0) }));
      const what = state.mode === "panel" ? "the ticked factors" : "the ticked history";
      xTitle = state.mode === "panel" ? `Income five years earlier, compared with what ${what} predict` : `Income growth, compared with what ${what} predicts`;
      yTitle = state.mode === "panel" ? "Democracy compared with prediction (points)" : "Democracy change compared with prediction (points)";
    } else if (state.mode === "panel") {
      xt = [500, 1000, 2000, 5000, 10000, 20000, 40000].map((v) => ({ v: Math.log(v), l: "$" + v.toLocaleString("en-US") }));
      yt = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, l: String(Math.round(v * 100)) }));
      xTitle = "Income per person five years earlier (log scale)";
      yTitle = "Democracy score";
    } else {
      xt = [[1, "Same"], [2, "2×"], [5, "5×"], [10, "10×"], [20, "20×"], [50, "50×"]].map(([k, l]) => ({ v: Math.log(k), l }));
      yt = [-0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, l: v === 0 ? "0" : fmt.signed(v * 100, 0) }));
      xTitle = "How many times richer, 1500 to 2000 (log scale)";
      yTitle = "Change in democracy, 1500 to 2000 (points)";
    }
    const narrow = ctx && ctx.iw < 380;
    if (ctx && ctx.iw < 460) {
      const SHORT = {
        "panel-adj": ["Income vs prediction", "Democracy vs prediction (points)"],
        "panel-raw": ["Income five years earlier (log scale)", "Democracy score"],
        "history-adj": ["Income growth vs prediction", "Democracy change vs prediction"],
        "history-raw": ["Times richer, 1500 to 2000 (log scale)", "Change in democracy (points)"]
      }[`${state.mode}-${adjusted ? "adj" : "raw"}`];
      [xTitle, yTitle] = SHORT;
    }
    xt = xt.filter(within(inf.xDom));
    if (narrow && xt.length > 4) xt = xt.filter((_, i) => i % 2 === 0);
    return { xt, yt: yt.filter(within(inf.yDom)), xTitle, yTitle };
  }

  function build() {
    host.innerHTML = "";
    const W = host.clientWidth;
    const Ht = Math.round(Math.max(330, Math.min(500, W * 0.7)));
    const m = { t: 30, r: 16, b: 54, l: 78 };
    const iw = W - m.l - m.r, ih = Ht - m.t - m.b;
    const inf = info[state.mode];
    const svg = d3.select(host).append("svg").attr("width", W).attr("height", Ht)
      .attr("role", "img").attr("aria-label", "Scatter plot with fitted line; the slope is the effect of income on democracy");
    const clipId = "lab-clip-" + state.mode;
    svg.append("clipPath").attr("id", clipId).append("rect").attr("width", iw).attr("height", ih);
    const g = svg.append("g").attr("transform", `translate(${m.l},${m.t})`);
    ctx = {
      svg, g, iw, ih,
      x: d3.scaleLinear().domain(inf.xDom).range([0, iw]),
      y: d3.scaleLinear().domain(inf.yDom).range([ih, 0])
    };
    ctx.yAxis = g.append("g").attr("class", "axis");
    ctx.xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`);
    ctx.yTitle = g.append("text").attr("class", "axis-title").attr("x", -m.l).attr("y", -14);
    ctx.xTitle = g.append("text").attr("class", "axis-title").attr("x", iw).attr("y", ih + 42).attr("text-anchor", "end");

    const plot = g.append("g").attr("clip-path", `url(#${clipId})`);
    const n = mode().data.obs.length;
    const isPanel = state.mode === "panel";
    ctx.r = isPanel ? (W < 480 ? 2.4 : 3.2) : (W < 480 ? 4 : 5.5);
    ctx.dots = plot.append("g").selectAll("circle").data(d3.range(n)).join("circle")
      .attr("class", "dot").attr("r", ctx.r)
      .attr("fill-opacity", isPanel ? 0.42 : 0.75)
      .attr("stroke-width", isPanel ? 0.6 : 1.5);
    ctx.trail = plot.append("path").attr("fill", "none").attr("stroke", "#17201b").attr("stroke-width", 1.5).attr("opacity", 0);
    ctx.ghost = plot.append("line").attr("class", "ghost");
    ctx.fit = plot.append("line").attr("class", "fit");
    ctx.ghostLabel = g.append("g");
    ctx.fitLabel = g.append("g");
    [ctx.ghostLabel, ctx.fitLabel].forEach((lg) => {
      lg.append("text").attr("class", "label label-halo").attr("text-anchor", "end");
      lg.append("text").attr("class", "label").attr("text-anchor", "end");
    });
    ctx.ghostLabel.selectAll("text.label:not(.label-halo)").classed("ghost-label", true);

    ctx.overlay = g.append("rect").attr("width", iw).attr("height", ih).attr("fill", "transparent")
      .on("pointermove", onHover).on("pointerleave", endHover);
    render(false);
  }

  function lineEnds(b) {
    const inf = info[state.mode];
    const [x0, x1] = inf.xDom;
    return { x1: ctx.x(x0), y1: ctx.y(inf.yMean + b * (x0 - inf.xMean)), x2: ctx.x(x1), y2: ctx.y(inf.yMean + b * (x1 - inf.xMean)) };
  }

  function setLabel(lg, text, y) {
    lg.selectAll("text").attr("x", ctx.iw - 6).text(text);
    return lg.transition().duration(ctx.dur).attr("transform", `translate(0,${y})`);
  }

  function render(animate) {
    const key = currentKey();
    const c = mode().data.combos[key];
    const simpleKey = mode().simple;
    const simple = mode().data.combos[simpleKey];
    const adjusted = key !== simpleKey;
    ctx.dur = animate && !window.reducedMotion ? 900 : 0;
    ctx.c = c;
    endHover();

    // axes
    const spec = axisSpec(adjusted);
    ctx.yAxis.transition().duration(ctx.dur)
      .call(d3.axisLeft(ctx.y).tickValues(spec.yt.map((t) => t.v)).tickSize(-ctx.iw)
        .tickFormat((v) => (spec.yt.find((t) => t.v === v) || {}).l));
    ctx.xAxis.transition().duration(ctx.dur)
      .call(d3.axisBottom(ctx.x).tickValues(spec.xt.map((t) => t.v)).tickSize(4)
        .tickFormat((v) => (spec.xt.find((t) => t.v === v) || {}).l));
    ctx.xTitle.text(spec.xTitle);
    ctx.yTitle.text(spec.yTitle);

    // dots
    ctx.dots.transition().duration(ctx.dur).ease(d3.easeCubicInOut)
      .attr("cx", (i) => ctx.x(c.x[i])).attr("cy", (i) => ctx.y(c.y[i]));
    ctx.delaunay = d3.Delaunay.from(d3.range(c.x.length), (i) => ctx.x(c.x[i]), (i) => ctx.y(c.y[i]));

    // lines
    const fe = lineEnds(c.b), ge = lineEnds(simple.b);
    ctx.fit.transition().duration(ctx.dur).attr("x1", fe.x1).attr("y1", fe.y1).attr("x2", fe.x2).attr("y2", fe.y2);
    ctx.ghost.attr("x1", ge.x1).attr("y1", ge.y1).attr("x2", ge.x2).attr("y2", ge.y2)
      .transition().duration(ctx.dur).attr("opacity", adjusted ? 1 : 0);

    const clampY = (v) => Math.max(14, Math.min(ctx.ih - 8, v));
    const fitAbove = !adjusted || fe.y2 <= ge.y2;
    setLabel(ctx.fitLabel, adjusted ? `Your model: ${fmt.coef(c.b)}` : `Simple comparison: ${fmt.coef(c.b)}`,
      clampY(fe.y2 + (fitAbove ? -10 : 18)));
    setLabel(ctx.ghostLabel, `Simple comparison: ${fmt.coef(simple.b)}`, clampY(ge.y2 + (fitAbove ? 18 : -10)))
      .attr("opacity", adjusted ? 1 : 0);

    renderReadout(c);
    renderTable();
  }

  /* ---------------------------------------------------------------- hover */
  function onHover(ev) {
    const [mx, my] = d3.pointer(ev);
    const i = ctx.delaunay.find(mx, my);
    const c = ctx.c;
    const px = ctx.x(c.x[i]), py = ctx.y(c.y[i]);
    if (Math.hypot(px - mx, py - my) > 22) { endHover(); return; }
    const adjusted = currentKey() !== mode().simple;
    const inf = info[state.mode];
    let html;
    if (state.mode === "panel") {
      const o = P.obs[i];
      const same = [];
      P.obs.forEach((p, j) => { if (p.c === o.c) same.push(j); });
      ctx.dots.classed("is-hover", (j) => P.obs[j].c === o.c).attr("fill-opacity", (j) => (P.obs[j].c === o.c ? 1 : 0.18));
      same.sort((a, b) => P.obs[a].t - P.obs[b].t);
      ctx.trail.attr("d", d3.line()(same.map((j) => [ctx.x(c.x[j]), ctx.y(c.y[j])]))).attr("opacity", 0.7);
      html = `<strong>${P.names[o.c]}, ${o.t}</strong>`;
      html += adjusted
        ? `Income: ${Math.exp(c.x[i] - inf.xMean).toFixed(2)}× what was expected<br>Democracy: ${fmt.signed((c.y[i] - inf.yMean) * 100, 0)} points vs expected`
        : `Democracy score: ${fmt.score(c.y[i])} out of 100<br>Income five years earlier: ${fmt.dollars(c.x[i])}`;
      html += `<br><span class="muted">Line connects this country over time</span>`;
    } else {
      const o = H.obs[i];
      ctx.dots.classed("is-hover", (j) => j === i);
      html = `<strong>${o.n}</strong>`;
      html += adjusted
        ? `Income growth: ${Math.exp(c.x[i] - inf.xMean).toFixed(2)}× what history predicts<br>Democracy change: ${fmt.signed((c.y[i] - inf.yMean) * 100, 0)} points vs predicted`
        : `Became ${Math.exp(c.x[i]).toFixed(1)}× richer, 1500 to 2000<br>Democracy changed by ${fmt.signed(c.y[i] * 100, 0)} points`;
    }
    Tooltip.show(html, ev.clientX, ev.clientY);
  }
  function endHover() {
    if (!ctx) return;
    ctx.dots.classed("is-hover", false).attr("fill-opacity", state.mode === "panel" ? 0.42 : 0.75);
    ctx.trail.attr("opacity", 0);
    Tooltip.hide();
  }

  /* -------------------------------------------------------------- readout */
  function renderReadout(c) {
    document.getElementById("coef").textContent = fmt.coef(c.b);
    const v = verdict(c);
    document.getElementById("badge").innerHTML = v.icon + `<span>${v.text}</span>`;
    document.getElementById("num-pill").className = "num-pill " + v.cls;
    const pts = fmt.signed(c.b * LN2 * 100, 1);
    document.getElementById("coef-label").textContent = state.mode === "panel"
      ? "Effect of income on democracy" : "Effect of income growth on democracy change";
    document.getElementById("plain").textContent = state.mode === "panel"
      ? `In plain words: if a country’s income doubled, its democracy score would change by about ${pts} points out of 100 five years later.`
      : `In plain words: a country whose income grew twice as much over these five centuries saw its democracy change by about ${pts} points more, out of 100.`;
    document.getElementById("chart-note").textContent = state.mode === "panel"
      ? `${P.n} observations from ${P.countries} countries, one dot per country every five years. Hover over a dot to follow that country over time.`
      : `${H.n} countries. Hover over a dot to see the country.`;
  }

  /* ---------------------------------------------------------------- table */
  const table = document.getElementById("reg-table");
  const intro = document.getElementById("table-intro");
  const yesNo = (v) => (v ? '<span class="yes">Yes</span>' : '<span class="no">No</span>');

  function tableHtml(cols, rows, caption) {
    let h = "<thead><tr><th scope=\"col\"></th>";
    cols.forEach((c) => {
      const cls = [c.live ? "is-live" : "", c.tone ? "col-" + c.tone : ""].join(" ").trim();
      h += `<th scope="col"${cls ? ` class="${cls}"` : ""}>${c.h}<span class="sub">${c.sub || ""}</span></th>`;
    });
    h += "</tr></thead><tbody>";
    rows.forEach((r) => {
      if (r.group) { h += `<tr class="group"><th colspan="${cols.length + 1}" scope="rowgroup">${r.group}</th></tr>`; return; }
      h += `<tr${r.cls ? ` class="${r.cls}"` : ""}><th scope="row">${r.label}</th>`;
      r.cells.forEach((v, i) => { h += `<td${cols[i].live ? ' class="is-live"' : ""}>${v}</td>`; });
      h += "</tr>";
    });
    h += "</tbody>";
    if (caption) h += `<caption>${caption}</caption>`;
    return h;
  }

  function modelTable() {
    const key = currentKey();
    if (state.mode === "panel") {
      const keys = ["d1y1c0", key, "d1y1c1"];
      const cols = [
        { h: "Compare countries", sub: "Lipset-style, paper column 1", tone: "pink" },
        { h: "Your model", sub: "Updates with the boxes", live: true },
        { h: "Each country with itself", sub: "Acemoglu-style, paper column 2", tone: "blue" }
      ];
      const cs = keys.map((k) => P.combos[k]);
      const flag = (k, f) => k[k.indexOf(f) + 1] === "1";
      return {
        intro: "Dependent variable: democracy score on a 0 to 1 scale (the chart shows it as 0 to 100), 1960 to 2000. The first and last columns reproduce Table 2 of the paper.",
        html: tableHtml(cols, [
          { label: "Effect of income (five years earlier)", cells: cs.map((c) => fmt.coef(c.b)), cls: "key" },
          { label: "", cells: cs.map((c) => `(${c.se.toFixed(3)})`), cls: "se" },
          { label: "Clear evidence of an effect?", cells: cs.map((c) => yesNo(Math.abs(tval(c)) >= 1.96)) },
          { label: "If income doubles: change in democracy, points out of 100", cells: cs.map((c) => fmt.signed(c.b * LN2 * 100, 1)) },
          { group: "Also taken into account" },
          { label: "Democracy five years earlier", cells: cs.map((c) => (c.alpha === null ? yesNo(false) : `${fmt.coef(c.alpha)} <span class="small">(${c.alpha_se.toFixed(3)})</span>`)) },
          { label: "World-wide trends (year effects)", cells: keys.map((k) => yesNo(flag(k, "y"))) },
          { label: "Each country’s own history (country fixed effects)", cells: keys.map((k) => yesNo(flag(k, "c"))) },
          { group: "Sample" },
          { label: "Observations", cells: cs.map(() => P.n) },
          { label: "Countries", cells: cs.map(() => P.countries) },
          { label: "R-squared", cells: cs.map((c) => c.r2.toFixed(2)) }
        ], "Standard errors in parentheses, clustered by country. Computed from the authors’ replication data.")
      };
    }
    const keys = ["e0i0r0", key, "e1i1r1"];
    const cols = [
      { h: "No history", sub: "Simple comparison", tone: "pink" },
      { h: "Your model", sub: "Updates with the boxes", live: true },
      { h: "All history", sub: "As in the paper, Table 8", tone: "blue" }
    ];
    const cs = keys.map((k) => H.combos[k]);
    const flag = (k, f) => k[k.indexOf(f) + 1] === "1";
    return {
      intro: "Dependent variable: change in democracy between 1500 and 2000, on a 0 to 1 scale. Each observation is one country.",
      html: tableHtml(cols, [
        { label: "Effect of income growth, 1500 to 2000", cells: cs.map((c) => fmt.coef(c.b)), cls: "key" },
        { label: "", cells: cs.map((c) => `(${c.se.toFixed(3)})`), cls: "se" },
        { label: "Clear evidence of an effect?", cells: cs.map((c) => yesNo(Math.abs(tval(c)) >= 1.96)) },
        { label: "Twice as much income growth: change in democracy, points out of 100", cells: cs.map((c) => fmt.signed(c.b * LN2 * 100, 1)) },
        { group: "History taken into account" },
        { label: "Limits on rulers at independence", cells: keys.map((k) => yesNo(flag(k, "e"))) },
        { label: "Year of independence", cells: keys.map((k) => yesNo(flag(k, "i"))) },
        { label: "Religion (Catholic, Muslim, Protestant shares)", cells: keys.map((k) => yesNo(flag(k, "r"))) },
        { group: "Sample" },
        { label: "Countries", cells: cs.map(() => H.n) },
        { label: "R-squared", cells: cs.map((c) => c.r2.toFixed(2)) }
      ], "Standard errors in parentheses, clustered by groups of countries that share historical income estimates, as in the authors’ code.")
    };
  }

  // From the team's replication (report Table 1, columns 3 to 7)
  const IV = [
    { h: "Savings rate", sub: "ten years earlier", b: -0.020, se: 0.081, lag: [0.363, 0.056], extra: null, f: 24.68, n: 891, k: 134 },
    { h: "Savings rate", sub: "plus labour share", b: -0.036, se: 0.191, lag: null, extra: ["labour", 0.250, 0.199], f: 14.54, n: 471, k: 98 },
    { h: "Savings rate", sub: "ten and fifteen years earlier", b: 0.016, se: 0.095, lag: null, extra: null, f: 12.10, n: 796, k: 125 },
    { h: "Trading partners’ income", sub: "five years earlier", b: -0.120, se: 0.105, lag: [0.393, 0.057], extra: null, f: 26.53, n: 895, k: 124 },
    { h: "Trading partners’ income", sub: "plus partners’ democracy", b: -0.202, se: 0.130, lag: null, extra: ["partners", -0.137, 0.635], f: 39.51, n: 906, k: 124 }
  ];
  function ivTable() {
    const dash = '<span class="no">–</span>';
    const extra = (c, which) => (c.extra && c.extra[0] === which ? `${fmt.coef(c.extra[1])} <span class="small">(${c.extra[2].toFixed(3)})</span>` : dash);
    return {
      intro: "These methods use only the part of income changes that comes from outside politics: how much a country saved ten or fifteen years earlier, or how fast its trading partners grew. All compare each country with itself and include world-wide trends (1960 to 2000). None finds a clear positive effect.",
      html: tableHtml(IV.map((c) => ({ h: c.h, sub: c.sub })), [
        { label: "Effect of income (five years earlier)", cells: IV.map((c) => fmt.coef(c.b)), cls: "key" },
        { label: "", cells: IV.map((c) => `(${c.se.toFixed(3)})`), cls: "se" },
        { label: "Clear evidence of an effect?", cells: IV.map((c) => yesNo(Math.abs(c.b / c.se) >= 1.96)) },
        { group: "Other variables" },
        { label: "Democracy five years earlier", cells: IV.map((c) => (c.lag ? `${fmt.coef(c.lag[0])} <span class="small">(${c.lag[1].toFixed(3)})</span>` : dash)) },
        { label: "Labour share of income", cells: IV.map((c) => extra(c, "labour")) },
        { label: "Trading partners’ democracy", cells: IV.map((c) => extra(c, "partners")) },
        { group: "Strength of the instrument and sample" },
        { label: "Instrument strength (first-stage F, above 10 is strong enough)", cells: IV.map((c) => c.f.toFixed(2)) },
        { label: "Observations", cells: IV.map((c) => c.n) },
        { label: "Countries", cells: IV.map((c) => c.k) }
      ], "Two-stage least squares with country and year effects. Standard errors in parentheses, clustered by country. Source: our replication of Tables 5 and 6 of the paper.")
    };
  }

  // From the team's extension (report Table 2)
  const UPDATE = [
    { label: "Compare countries, 1960 to 2000", sub: "Paper", b: 0.072, se: 0.010, p: null, n: 945, k: 150 },
    { label: "Each country with itself, 1960 to 2000", sub: "Paper", b: 0.010, se: 0.035, p: null, n: 945, k: 150 },
    { label: "Compare countries, 1960 to 2000", sub: "Our update", b: 0.0148, se: 0.0058, p: 0.0115, n: 1080, k: 162 },
    { label: "Each country with itself, 1960 to 2000", sub: "Our update", b: 0.0118, se: 0.0150, p: 0.4334, n: 1080, k: 162 },
    { label: "Each country with itself, 1960 to 2025", sub: "Our update", b: 0.0060, se: 0.0088, p: 0.4979, n: 1895, k: 164 }
  ];
  function updateTable() {
    let h = '<thead><tr><th scope="col">Comparison</th><th scope="col">Effect of income</th><th scope="col">Standard error</th><th scope="col">p\u2011value</th><th scope="col">Clear evidence?</th><th scope="col">Observations</th><th scope="col">Countries</th></tr></thead><tbody>';
    UPDATE.forEach((r) => {
      const live = r.sub === "Our update" && r.label.includes("2025");
      h += `<tr${live ? ' class="is-live"' : ""}><th scope="row">${r.label}<span class="row-sub">${r.sub === "Paper" ? "Original paper" : "Our update with newer data"}</span></th><td>${fmt.coef(r.b, r.sub === "Paper" ? 3 : 4)}</td><td>${r.se.toFixed(r.sub === "Paper" ? 3 : 4)}</td><td>${r.p === null ? '<span class="no">–</span>' : r.p.toFixed(3)}</td><td>${yesNo(r.b / r.se >= 1.96)}</td><td>${r.n.toLocaleString("en-US")}</td><td>${r.k}</td></tr>`;
    });
    h += "</tbody><caption>Paper: Freedom House democracy index, Penn World Table 6.1. Our update: V-Dem Electoral Democracy Index (version 16) and Penn World Table 11.0. All models include democracy five years earlier and world-wide trends; standard errors clustered by country.</caption>";
    return {
      intro: "Our extension re-estimates the model with newer data, up to 2025. The democracy measures differ, so compare the pattern rather than the exact size: a positive link when comparing countries, no clear effect when comparing each country with itself.",
      html: h
    };
  }

  function renderTable() {
    const t = state.tab === "model" ? modelTable() : state.tab === "iv" ? ivTable() : updateTable();
    intro.textContent = t.intro;
    table.innerHTML = t.html;
  }

  /* ------------------------------------------------------------- controls */
  function syncChecks() {
    document.querySelectorAll(`[data-for="${state.mode}"] input[data-var]`).forEach((inp) => {
      inp.checked = !!state[state.mode][inp.dataset.var];
    });
  }
  document.querySelectorAll("input[data-var]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const m = inp.closest("[data-for]").dataset.for;
      state[m][inp.dataset.var] = inp.checked ? 1 : 0;
      render(true);
    });
  });
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = MODES[state.mode].presets[btn.dataset.preset];
      state[state.mode] = Object.assign({}, p);
      syncChecks();
      render(true);
    });
  });
  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.mode === btn.dataset.mode) return;
      state.mode = btn.dataset.mode;
      document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      document.querySelectorAll("[data-for]").forEach((el) => { el.hidden = el.dataset.for !== state.mode; });
      syncChecks();
      build();
    });
  });
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.tab;
      document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      renderTable();
    });
  });

  build();

  /* ------------------------------------------- buttons in the exam questions */
  const labEl = document.querySelector(".lab");
  const tableSection = document.querySelector(".table-section");
  function setMode(m) { if (state.mode !== m) document.querySelector(`[data-mode="${m}"]`).click(); }
  function setTab(t) { const b = document.querySelector(`[data-tab="${t}"]`); if (b) b.click(); }
  function flash(el) { el.classList.remove("is-flash"); void el.offsetWidth; el.classList.add("is-flash"); }
  function goTo(el) { el.scrollIntoView({ behavior: window.reducedMotion ? "auto" : "smooth", block: "start" }); }
  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const g = btn.dataset.goto;
      if (g === "iv") {
        setTab("iv"); goTo(tableSection); flash(document.querySelector(".table-card"));
        return;
      }
      if (g === "flip") {
        // start from Lipset's comparison, then tick "each country's own history"
        setMode("panel");
        state.panel = { d: 1, y: 1, c: 0 }; syncChecks(); render(false);
        goTo(labEl);
        setTimeout(() => { state.panel = { d: 1, y: 1, c: 1 }; syncChecks(); render(true); flash(document.querySelector(".history-box")); }, 900);
        return;
      }
      if (MODES.panel.presets[g]) { setMode("panel"); state.panel = Object.assign({}, MODES.panel.presets[g]); }
      else if (MODES.history.presets[g]) { setMode("history"); state.history = Object.assign({}, MODES.history.presets[g]); }
      syncChecks(); render(true); goTo(labEl);
    });
  });
  // link from the home page summary: experiment.html#newer-data opens the update tab
  function openFromHash() {
    if (location.hash !== "#newer-data") return;
    setTab("update");
    setTimeout(() => goTo(tableSection), 60);
  }
  openFromHash();
  window.addEventListener("hashchange", openFromHash);

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 150); });

  /* =========================================================== MONEY TEST */
  (function money() {
    const START = 0.30, BASE = 2000;
    const pooled = P.combos.d1y1c0, fixed = P.combos.d1y1c1;
    const lrPooled = pooled.b / (1 - pooled.alpha);
    const lrFixed = fixed.b / (1 - fixed.alpha);
    const slider = document.getElementById("money");
    const out = document.getElementById("money-out");
    const pileOut = document.getElementById("pile-out");
    const meters = [
      { el: document.getElementById("meter-pooled"), lr: lrPooled },
      { el: document.getElementById("meter-fe"), lr: lrFixed }
    ];
    document.getElementById("formula").innerHTML =
      `Long-run prediction = <code>γ</code> ÷ (1 − <code>α</code>) × change in log income, where <code>γ</code> is the effect of income and <code>α</code> the effect of last period&#8217;s democracy. ` +
      `Comparing countries: ${pooled.b.toFixed(3)} ÷ (1 − ${pooled.alpha.toFixed(3)}) \u2248 ${lrPooled.toFixed(3)}. ` +
      `Each country with itself: ${fixed.b.toFixed(3)} ÷ (1 − ${fixed.alpha.toFixed(3)}) \u2248 ${lrFixed.toFixed(3)}.`;

    const round100 = (v) => Math.round(v / 100) * 100;
    const verdict = document.getElementById("money-verdict");
    const timesText = (m) => (Math.abs(m - Math.round(m)) < 0.05 ? String(Math.round(m)) : m.toFixed(1)) + " times richer";
    const pointsText = (p) => (p < 0.5 ? "less than 1 point" : p < 1.5 ? "about 1 point" : `about ${Math.round(p)} points`);
    let first = true;
    function update() {
      const v = +slider.value;
      const mult = Math.pow(2, v);
      const income = round100(BASE * mult);
      out.textContent = "$" + income.toLocaleString("en-US");
      pileOut.textContent = "$" + round100(BASE * mult - BASE).toLocaleString("en-US");
      slider.style.setProperty("--fill", (v / 3) * 100 + "%");
      slider.setAttribute("aria-valuetext", `${mult.toFixed(1)} times richer, $${income.toLocaleString("en-US")} per person`);
      const gains = meters.map((m) => {
        const pred = Math.min(1, START + m.lr * v * LN2);
        m.el.querySelector(".start").style.width = START * 100 + "%";
        m.el.querySelector(".start-mark").style.left = `calc(${START * 100}% - 1px)`;
        const gain = m.el.querySelector(".gain");
        gain.style.left = START * 100 + "%";
        gain.style.width = (pred - START) * 100 + "%";
        const pts = (pred - START) * 100;
        m.el.querySelector("output").innerHTML = `${Math.round(pred * 100)}<small>${pts >= 0.5 ? "+" + Math.round(pts) : "+0"}</small>`;
        return pts;
      });
      verdict.innerHTML = v < 0.02
        ? "Drag the slider. At today&#8217;s income, both views predict the same score: 30."
        : `<strong>${timesText(mult)}:</strong> Lipset&#8217;s view predicts <span class="pink">${pointsText(gains[0])}</span> more democracy. Comparing each country with itself, it is <span class="blue">${pointsText(gains[1])}</span>. The money piles up, but democracy barely moves.`;
      pile.setTarget(Math.round((v / 3) * pile.max), first);
      first = false;
    }

    /* ------------------------------------------------ falling money pile */
    // Each bill gets a slot in a mound. Slots fill from the bottom centre outwards,
    // so at every slider position the money forms a pile, never a tower.
    const pile = (function () {
      const frame = document.getElementById("pile");
      const canvas = frame.querySelector("canvas");
      const g2 = canvas.getContext("2d");
      let W = 0, Hc = 0, dpr = 1, bw = 44, bh = 20;
      let slots = [], bills = [], raf = null, lastT = null;
      const api = { max: 0 };

      function floorY() { return Hc - 8; }
      function layout() {
        slots = [];
        const rowH = bh * 0.5;
        const rows = Math.max(6, Math.min(20, Math.floor((Hc * 0.62) / rowH)));
        const cx = W / 2;
        const baseHalf = Math.min(W * 0.46, rows * rowH * 1.9);
        const topHalf = bw * 0.45;
        for (let r = 0; r < rows; r++) {
          const half = baseHalf - (baseHalf - topHalf) * (r / (rows - 1));
          const n = Math.max(1, Math.floor((2 * half) / (bw * 0.62)));
          for (let k = 0; k < n; k++) {
            const x = n === 1 ? cx : cx - half + bw * 0.35 + (k * (2 * half - bw * 0.7)) / (n - 1);
            const jx = (Math.random() - 0.5) * bw * 0.22;
            slots.push({
              x: x + jx,
              y: floorY() - bh / 2 - r * rowH + (Math.random() - 0.5) * 3,
              rot: (Math.random() - 0.5) * 0.28,
              row: r,
              d: Math.abs(x - cx) / baseHalf + r / rows + Math.random() * 0.04
            });
          }
        }
        slots.sort((p, q) => p.d - q.d);
        api.max = slots.length;
      }
      function drawBill(b) {
        g2.save();
        g2.translate(b.x, b.y);
        g2.rotate(b.rot);
        g2.fillStyle = `hsl(138, 45%, ${69 - b.tint * 35}%)`;
        g2.strokeStyle = "#15123a";
        g2.lineWidth = 1.6;
        g2.fillRect(-bw / 2, -bh / 2, bw, bh);
        g2.strokeRect(-bw / 2, -bh / 2, bw, bh);
        g2.strokeStyle = "rgba(47,122,70,0.7)";
        g2.strokeRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6);
        g2.fillStyle = "#e6f7ea";
        g2.beginPath(); g2.ellipse(0, 0, bh * 0.36, bh * 0.36, 0, 0, Math.PI * 2); g2.fill();
        g2.fillStyle = "#15123a";
        g2.font = `900 ${Math.round(bh * 0.5)}px Archivo, system-ui, sans-serif`;
        g2.textAlign = "center"; g2.textBaseline = "middle";
        g2.fillText("$", 0, 1);
        g2.restore();
      }
      function draw() {
        g2.setTransform(dpr, 0, 0, dpr, 0, 0);
        g2.clearRect(0, 0, W, Hc);
        g2.fillStyle = "rgba(21,18,58,0.15)";
        g2.fillRect(0, floorY(), W, 2);
        const landed = bills.filter((b) => b.landed).sort((p, q) => slots[p.slot].row - slots[q.slot].row || p.slot - q.slot);
        landed.forEach(drawBill);
        bills.filter((b) => !b.landed).forEach(drawBill);
        if (!bills.length) {
          g2.fillStyle = "#4b4870";
          g2.font = "500 14px Archivo, system-ui, sans-serif";
          g2.textAlign = "center";
          g2.fillText("Drag the slider to add money", W / 2, Hc / 2);
        }
      }
      function snap(b) {
        const s = slots[b.slot];
        b.x = s.x; b.y = s.y; b.rot = s.rot; b.landed = true;
      }
      function tick(t) {
        const dt = lastT === null ? 16 : Math.min(40, t - lastT);
        lastT = t;
        let moving = 0;
        bills.forEach((b) => {
          if (b.landed) return;
          const s = slots[b.slot];
          b.vy += 0.0018 * dt;
          b.y += b.vy * dt;
          b.x += (s.x - b.x) * 0.05 + Math.sin(b.y / 35 + b.slot) * 0.3;
          b.rot += b.vr * dt;
          if (b.y >= s.y) snap(b); else moving++;
        });
        draw();
        if (moving) raf = requestAnimationFrame(tick);
        else { raf = null; lastT = null; }
      }

      api.setTarget = function (n, instant) {
        n = Math.min(n, slots.length);
        let spawned = 0;
        while (bills.length < n) {
          const slot = bills.length;
          const s = slots[slot];
          const b = { slot, x: s.x + (Math.random() - 0.5) * 60, y: -bh - Math.random() * 50 - spawned * 9,
            vy: 0, rot: (Math.random() - 0.5) * 1.4, vr: (Math.random() - 0.5) * 0.008, tint: Math.random() * 0.12, landed: false };
          if (window.reducedMotion || instant) snap(b);
          bills.push(b);
          spawned++;
        }
        if (bills.length > n) bills.length = n;
        if (bills.some((b) => !b.landed)) { if (!raf) raf = requestAnimationFrame(tick); }
        else draw();
      };
      api.resize = function () {
        const r = frame.getBoundingClientRect();
        dpr = window.devicePixelRatio || 1;
        W = r.width; Hc = r.height;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hc * dpr);
        bw = Math.max(34, Math.min(50, W / 10)); bh = bw * 0.45;
        layout();
        if (bills.length > slots.length) bills.length = slots.length;
        bills.forEach(snap);
        draw();
      };
      return api;
    })();

    pile.resize();
    slider.addEventListener("input", update);
    let pr;
    window.addEventListener("resize", () => { clearTimeout(pr); pr = setTimeout(() => { pile.resize(); update(); }, 150); });
    update();
  })();
})();

/* Render the equations in the exam questions */
if (window.renderMathInElement) {
  renderMathInElement(document.getElementById("questions"), {
    delimiters: [{ left: "\\[", right: "\\]", display: true }, { left: "\\(", right: "\\)", display: false }],
    throwOnError: false
  });
}
