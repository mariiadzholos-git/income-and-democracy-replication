/* Shared helpers for every page. Edit SITE_CONFIG to personalise the site. */
window.SITE_CONFIG = {
  teamName: "Empirical Methods: Problem Set 4",   // shown in the header and footer
  codeUrl: "https://github.com/mariiadzholos-git/ajry2008-income-democracy-replication"
};

(function () {
  const cfg = window.SITE_CONFIG;

  // Team name and code links
  document.querySelectorAll("[data-team]").forEach((el) => {
    el.textContent = cfg.teamName;
    // in the header, "Course: Assignment" can break into two neat lines on phones
    const parts = cfg.teamName.split(": ");
    if (el.closest(".brand") && parts.length === 2) {
      el.textContent = "";
      const a = document.createElement("span"); a.className = "b1"; a.textContent = parts[0] + ":";
      const b = document.createElement("span"); b.className = "b2"; b.textContent = parts[1];
      el.append(a, " ", b);
    }
  });
  document.querySelectorAll("[data-code-link]").forEach((el) => { el.href = cfg.codeUrl; });
  document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });

  // Hand-drawn tick inside every ballot box
  const TICK = '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="tick" d="M10 20 L18 29 L37 3"/></svg>';
  document.querySelectorAll(".box").forEach((b) => { if (!b.innerHTML.trim()) b.innerHTML = TICK; });

  // One shared tooltip
  const tip = document.createElement("div");
  tip.className = "tooltip";
  tip.setAttribute("role", "status");
  document.body.appendChild(tip);
  window.Tooltip = {
    show(html, x, y) {
      tip.innerHTML = html;
      const pad = 12;
      const w = tip.offsetWidth || 200;
      const left = Math.min(Math.max(x, w / 2 + pad), window.innerWidth - w / 2 - pad);
      tip.style.left = left + "px";
      tip.style.top = Math.max(y, tip.offsetHeight + 24) + "px";
      tip.classList.add("is-visible");
    },
    hide() { tip.classList.remove("is-visible"); }
  };

  window.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Formatting helpers
  window.fmt = {
    dollars(logValue) {
      const v = Math.exp(logValue);
      const r = v >= 10000 ? Math.round(v / 1000) * 1000 : v >= 1000 ? Math.round(v / 100) * 100 : Math.round(v / 10) * 10;
      return "$" + r.toLocaleString("en-US");
    },
    score(v) { return Math.round(v * 100); },
    coef(v, d = 3) {
      const s = Math.abs(v).toFixed(d);
      return (v < 0 ? "−" : "") + s;
    },
    signed(v, d = 1) {
      const s = Math.abs(v).toFixed(d);
      return (v < 0 ? "−" : "+") + s;
    }
  };
})();
