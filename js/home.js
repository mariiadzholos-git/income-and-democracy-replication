/* Home page: interactive globe and the 1990s scatter (the 1959 "yes"). */
(function () {
  const data = window.WORLD_DATA;
  const NO_DATA = "#d8d9ec";
  // One hue per measure, light to dark (sequential)
  const DEM_RAMP = ["#eceeff", "#c5cbff", "#9aa3ff", "#6f7bfa", "#4b57e8", "#2f37bd", "#1b1f7d"];
  const INC_RAMP = ["#e5f8ec", "#b6edcb", "#80dca6", "#4dc584", "#27a564", "#137f49", "#095a32"];
  const LN500 = Math.log(500), LN35K = Math.log(35000);
  const demScale = d3.scaleSequential(d3.interpolateRgbBasis(DEM_RAMP)).domain([0, 1]);
  const incScale = d3.scaleSequential(d3.interpolateRgbBasis(INC_RAMP)).domain([LN500, LN35K]).clamp(true);

  const byIso = new Map();
  data.countries.forEach((d) => { if (d.iso) byIso.set(String(d.iso).padStart(3, "0"), d); });

  function tipHtml(name, d) {
    if (!d) return `<strong>${name}</strong><span class="muted">No data for the 1990s</span>`;
    return `<strong>${d.name}</strong>Democracy score: ${fmt.score(d.dem)} out of 100<br>Income per person: ${fmt.dollars(d.inc)}`;
  }

  /* ------------------------------------------------------------------ globe */
  (function globe() {
    const svg = d3.select("#globe");
    if (svg.empty()) return;
    const size = 520, R = 248;
    const proj = d3.geoOrthographic().scale(R).translate([size / 2, size / 2]).rotate([-10, -18]).precision(0.4);
    const path = d3.geoPath(proj);
    const land = topojson.feature(window.WORLD_MAP, window.WORLD_MAP.objects.countries).features;
    let metric = "dem";

    const defs = svg.append("defs");
    const pat = defs.append("pattern")
      .attr("id", "ocean-hatch").attr("width", 7).attr("height", 7)
      .attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(40)");
    pat.append("rect").attr("width", 7).attr("height", 7).attr("fill", "#f4f5ff");
    pat.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 7)
      .attr("stroke", "#3b4bf5").attr("stroke-opacity", 0.16).attr("stroke-width", 2.4);

    const sphere = svg.append("path").datum({ type: "Sphere" }).attr("class", "sphere").attr("fill", "url(#ocean-hatch)");
    const grat = svg.append("path").datum(d3.geoGraticule10()).attr("class", "graticule");
    const colour = (f) => {
      const d = byIso.get(f.id);
      if (!d) return NO_DATA;
      return metric === "dem" ? demScale(d.dem) : incScale(d.inc);
    };
    const countries = svg.append("g").selectAll("path").data(land).join("path")
      .attr("class", "land").attr("fill", colour);
    const outline = svg.append("path").datum({ type: "Sphere" }).attr("fill", "none").attr("class", "sphere");

    function redraw() {
      sphere.attr("d", path);
      grat.attr("d", path);
      countries.attr("d", path);
      outline.attr("d", path);
    }
    redraw();

    let hovering = false, dragging = false;
    countries
      .on("pointerenter", function () { hovering = true; d3.select(this).classed("is-hover", true).raise(); })
      .on("pointermove", function (ev, f) {
        Tooltip.show(tipHtml(f.properties.name, byIso.get(f.id)), ev.clientX, ev.clientY);
      })
      .on("pointerleave", function () { hovering = false; d3.select(this).classed("is-hover", false); Tooltip.hide(); });

    const rot = proj.rotate();
    svg.call(d3.drag()
      .on("start", () => { dragging = true; Tooltip.hide(); })
      .on("drag", (ev) => {
        rot[0] += ev.dx * 0.4;
        rot[1] = Math.max(-60, Math.min(60, rot[1] - ev.dy * 0.4));
        proj.rotate(rot);
        redraw();
      })
      .on("end", () => { dragging = false; }));

    if (!window.reducedMotion) {
      let last = null;
      d3.timer((t) => {
        const dt = last === null ? 0 : t - last;
        last = t;
        if (hovering || dragging || document.hidden) return;
        rot[0] += dt * 0.006;
        proj.rotate(rot);
        redraw();
      });
    }

    // legend
    const legend = document.getElementById("globe-legend");
    function updateLegend() {
      const ramp = metric === "dem" ? DEM_RAMP : INC_RAMP;
      legend.querySelector(".ramp").style.background = `linear-gradient(to right, ${ramp.join(",")})`;
      legend.querySelector(".lo").textContent = metric === "dem" ? "0, least democratic" : "$500 or less";
      legend.querySelector(".hi").textContent = metric === "dem" ? "100, most democratic" : "$35,000 or more";
    }
    updateLegend();

    document.querySelectorAll("[data-metric]").forEach((btn) => {
      btn.addEventListener("click", () => {
        metric = btn.dataset.metric;
        document.querySelectorAll("[data-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        countries.transition().duration(window.reducedMotion ? 0 : 600).attr("fill", colour);
        updateLegend();
      });
    });
  })();

  /* ---------------------------------------------------------------- scatter */
  (function scatter() {
    const host = document.getElementById("scatter");
    if (!host) return;
    const pts = data.countries;
    const LABELS = { USA: "United States", IND: "India", CHN: "China", SGP: "Singapore", KWT: "Kuwait", BWA: "Botswana" };
    const note = document.getElementById("scatter-note");
    const doubling = data.slope * Math.log(2) * 100;
    note.textContent = `The line shows the average pattern: a country with twice the income scores about ${doubling.toFixed(0)} points higher on democracy. Fitted slope ${data.slope.toFixed(3)} on the 0 to 1 scale, ${data.n} countries.`;

    function draw() {
      host.innerHTML = "";
      const W = host.clientWidth;
      const H = Math.round(Math.max(300, Math.min(440, W * 0.72)));
      const m = { t: 26, r: 14, b: 46, l: 40 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const x = d3.scaleLinear().domain([Math.log(400), Math.log(45000)]).range([0, iw]);
      const y = d3.scaleLinear().domain([0, 1]).range([ih, 0]);
      const svg = d3.select(host).append("svg").attr("width", W).attr("height", H)
        .attr("role", "img").attr("aria-label", "Scatter plot: democracy rises with income across countries");
      const g = svg.append("g").attr("transform", `translate(${m.l},${m.t})`);

      g.append("g").attr("class", "axis")
        .call(d3.axisLeft(y).tickValues([0, 0.25, 0.5, 0.75, 1]).tickSize(-iw).tickFormat((v) => Math.round(v * 100)))
        .call((a) => a.selectAll("text").attr("dx", -4));
      const ticks = W < 420 ? [500, 2000, 10000, 40000] : [500, 1000, 2000, 5000, 10000, 20000, 40000];
      g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`)
        .call(d3.axisBottom(x).tickValues(ticks.map(Math.log)).tickSize(4)
          .tickFormat((v) => "$" + Math.round(Math.exp(v)).toLocaleString("en-US")));
      g.append("text").attr("class", "axis-title").attr("x", -m.l).attr("y", -12).text("Democracy score");
      g.append("text").attr("class", "axis-title").attr("x", iw).attr("y", ih + 38).attr("text-anchor", "end")
        .text(W < 480 ? "Income per person (log scale)" : "Income per person (log scale, adjusted for prices)");

      const x0 = x.domain()[0], x1 = x.domain()[1];
      const clip = "scatter-clip";
      svg.append("clipPath").attr("id", clip).append("rect").attr("x", m.l).attr("y", m.t).attr("width", iw).attr("height", ih);
      svg.append("line").attr("class", "fit").attr("clip-path", `url(#${clip})`)
        .attr("x1", m.l + x(x0)).attr("y1", m.t + y(data.intercept + data.slope * x0))
        .attr("x2", m.l + x(x1)).attr("y2", m.t + y(data.intercept + data.slope * x1));

      const dots = g.append("g").selectAll("circle").data(pts).join("circle")
        .attr("class", "dot pink").attr("r", W < 420 ? 4.5 : 5.5)
        .attr("cx", (d) => x(d.inc)).attr("cy", (d) => y(d.dem)).attr("fill-opacity", 0.85);

      const lab = g.append("g");
      pts.filter((d) => LABELS[d.code]).forEach((d) => {
        const px = x(d.inc), py = y(d.dem);
        const left = px > iw - 90;
        const t = lab.append("text").attr("class", "label")
          .attr("x", px + (left ? -9 : 9)).attr("y", py + 4)
          .attr("text-anchor", left ? "end" : "start").text(LABELS[d.code]);
        t.clone(true).lower().attr("class", "label label-halo");
      });

      const delaunay = d3.Delaunay.from(pts, (d) => x(d.inc), (d) => y(d.dem));
      svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", iw).attr("height", ih)
        .attr("fill", "transparent")
        .on("pointermove", (ev) => {
          const [mx, my] = d3.pointer(ev, g.node());
          const i = delaunay.find(mx, my);
          const d = pts[i];
          const dist = Math.hypot(x(d.inc) - mx, y(d.dem) - my);
          dots.classed("is-hover", (_, j) => j === i && dist < 28);
          if (dist < 28) Tooltip.show(tipHtml(d.name, d), ev.clientX, ev.clientY);
          else Tooltip.hide();
        })
        .on("pointerleave", () => { dots.classed("is-hover", false); Tooltip.hide(); });
    }
    draw();
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 150); });
  })();

  /* ------------------------------------------------- tick the ballot boxes */
  const ticks = document.querySelectorAll(".tick-on-view");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("is-ticked"); io.unobserve(e.target); }
      });
    }, { threshold: 0.9, rootMargin: "0px 0px -15% 0px" });
    ticks.forEach((el) => io.observe(el));
  } else {
    ticks.forEach((el) => el.classList.add("is-ticked"));
  }
})();
