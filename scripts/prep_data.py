"""Build the website's data files from the authors' replication data.

Reads the Excel file from the replication repository and writes JavaScript
data files (so the site also works when opened straight from disk):
  data/world.js     - 1990s country averages (home page globe + scatter)
  data/panel.js     - five-year panel, all 8 checkbox combinations
  data/history.js   - 500-year changes, all 8 history-checkbox combinations
  data/worldmap.js  - world country shapes (world-atlas, 110m)

Every combination stores the added-variable ("partialled out") coordinates,
so the slope of the plotted line equals the regression coefficient exactly
(Frisch-Waugh-Lovell). Standard errors are clustered as in the authors' code.
"""
import json
import sys
from itertools import product

import numpy as np
import pandas as pd
import pycountry

XLSX = sys.argv[1]
OUT = sys.argv[2]
WORLD_ATLAS = sys.argv[3]


def cluster_se(rx, u, groups, n, k):
    """Clustered standard error for one coefficient, given its partialled-out
    regressor rx and the full-model residuals u. Uses Stata's small-sample factor."""
    sxx = rx @ rx
    meat = 0.0
    for g in np.unique(groups):
        m = groups == g
        meat += (rx[m] @ u[m]) ** 2
    G = len(np.unique(groups))
    factor = G / (G - 1) * (n - 1) / (n - k)
    return float(np.sqrt(factor * meat) / sxx)


def residualize(v, W):
    beta, *_ = np.linalg.lstsq(W, v, rcond=None)
    return v - W @ beta


def fit(y, x, W, groups):
    """Regress y on x and the controls W (W includes a constant)."""
    rx = residualize(x, W)
    ry = residualize(y, W)
    b = float((rx @ ry) / (rx @ rx))
    u = ry - b * rx
    n = len(y)
    k = np.linalg.matrix_rank(np.column_stack([x, W]))
    se = cluster_se(rx, u, groups, n, k)
    r2 = 1 - (u @ u) / ((y - y.mean()) @ (y - y.mean()))
    return b, se, rx, ry, float(r2)


def full_coefs(y, X):
    beta, *_ = np.linalg.lstsq(X, y, rcond=None)
    return beta


# ---------------------------------------------------------------------------
# Country codes -> ISO numeric (world-atlas ids)
# ---------------------------------------------------------------------------
FIX = {"ROM": "642", "ZAR": "180", "TMP": "626", "ADO": "020", "YUG": "688",
       "SER": "688", "ANT": "530", "WBG": "275"}


def iso_numeric(code):
    if code in FIX:
        return FIX[code]
    c = pycountry.countries.get(alpha_3=code)
    return c.numeric if c else None


# ---------------------------------------------------------------------------
# 1) 1990s cross-section (sheet F1)
# ---------------------------------------------------------------------------
f1 = pd.read_excel(XLSX, sheet_name="F1").dropna(subset=["fhpolrigaug", "lrgdpch"])
X = np.column_stack([np.ones(len(f1)), f1.lrgdpch.values])
b = full_coefs(f1.fhpolrigaug.values, X)
u = f1.fhpolrigaug.values - X @ b
# robust (HC1) standard error, as in the authors' figure code
XtXi = np.linalg.inv(X.T @ X)
meat = (X * u[:, None]).T @ (X * u[:, None])
V = XtXi @ meat @ XtXi * len(u) / (len(u) - 2)
f1_slope, f1_se = float(b[1]), float(np.sqrt(V[1, 1]))
f1_r2 = 1 - (u @ u) / np.sum((f1.fhpolrigaug - f1.fhpolrigaug.mean()) ** 2)
missing = []
world = []
for r in f1.itertuples():
    iso = iso_numeric(r.code)
    if iso is None:
        missing.append(r.code)
    world.append({"code": r.code, "name": r.country, "iso": iso,
                  "dem": round(float(r.fhpolrigaug), 3),
                  "inc": round(float(r.lrgdpch), 3)})
print(f"Figure 1: slope {f1_slope:.3f} (robust se {f1_se:.3f}), N {len(f1)}, R2 {f1_r2:.2f}")
print("  codes without ISO number:", missing)
world_out = {"slope": round(f1_slope, 3), "se": round(f1_se, 3), "n": len(f1),
             "r2": round(float(f1_r2), 2), "intercept": round(float(b[0]), 4),
             "countries": world}

# ---------------------------------------------------------------------------
# 2) Five-year panel, 1960-2000 (sheet "5 Year Panel")
# ---------------------------------------------------------------------------
p = pd.read_excel(XLSX, sheet_name="5 Year Panel").sort_values(["code_numeric", "year_numeric"])
lag = p[["code_numeric", "year_numeric", "fhpolrigaug", "lrgdpch"]].copy()
lag["year_numeric"] += 1
lag = lag.rename(columns={"fhpolrigaug": "L_dem", "lrgdpch": "L_inc"})
p = p.merge(lag, on=["code_numeric", "year_numeric"], how="left")
s = p[(p["sample"] == 1)].dropna(subset=["fhpolrigaug", "L_dem", "L_inc"]).reset_index(drop=True)
print(f"Panel sample: {len(s)} observations, {s.code.nunique()} countries")

y = s.fhpolrigaug.values.astype(float)
x = s.L_inc.values.astype(float)
groups = s.code_numeric.values
const = np.ones((len(s), 1))
yeard = pd.get_dummies(s.year, drop_first=True).values.astype(float)
ctryd = pd.get_dummies(s.code, drop_first=True).values.astype(float)
lagdem = s.L_dem.values[:, None].astype(float)

panel_combos = {}
for d, yr, c in product([0, 1], repeat=3):
    parts = [const]
    if d:
        parts.append(lagdem)
    if yr:
        parts.append(yeard)
    if c:
        parts.append(ctryd)
    W = np.column_stack(parts)
    bb, se, rx, ry, r2 = fit(y, x, W, groups)
    alpha = alpha_se = None
    if d:
        # coefficient on lagged democracy: partial out income + other controls
        others = [const, x[:, None]] + ([yeard] if yr else []) + ([ctryd] if c else [])
        a, ase, *_ = fit(y, lagdem[:, 0], np.column_stack(others), groups)
        alpha, alpha_se = round(a, 4), round(ase, 4)
    key = f"d{d}y{yr}c{c}"
    panel_combos[key] = {
        "b": round(bb, 4), "se": round(se, 4), "r2": round(r2, 3),
        "alpha": alpha, "alpha_se": alpha_se,
        "x": [round(v, 3) for v in (rx + x.mean())],
        "y": [round(v, 3) for v in (ry + y.mean())],
    }
    print(f"  {key}: income {bb:.3f} ({se:.3f})  lagged democracy {alpha}  R2 {r2:.2f}")

names = dict(zip(s.code, s.country))
panel_out = {
    "n": len(s), "countries": int(s.code.nunique()),
    "obs": [{"c": cc, "t": int(t)} for cc, t in zip(s.code, s.year)],
    "names": names,
    "combos": panel_combos,
}

# ---------------------------------------------------------------------------
# 3) 500-year changes (sheet "500 Year Panel"), world sample
# ---------------------------------------------------------------------------
h = pd.read_excel(XLSX, sheet_name="500 Year Panel")
hist_all = ["consfirstaug", "indcent", "rel_muslim80", "rel_protmg80", "rel_catho80"]
h = h[h.world == 1].dropna(subset=["democ", "growth"] + hist_all).reset_index(drop=True)
print(f"500-year sample: {len(h)} countries")
yh = h.democ.values.astype(float)
xh = h.growth.values.astype(float)
gh = h.madid.values
consth = np.ones((len(h), 1))
groups_hist = {
    "e": ["consfirstaug"],
    "i": ["indcent"],
    "r": ["rel_muslim80", "rel_protmg80", "rel_catho80"],
}
hist_combos = {}
for e, i, r in product([0, 1], repeat=3):
    parts = [consth]
    for flag, g in ((e, "e"), (i, "i"), (r, "r")):
        if flag:
            parts.append(h[groups_hist[g]].values.astype(float))
    W = np.column_stack(parts)
    bb, se, rx, ry, r2 = fit(yh, xh, W, gh)
    key = f"e{e}i{i}r{r}"
    hist_combos[key] = {
        "b": round(bb, 4), "se": round(se, 4), "r2": round(r2, 3),
        "x": [round(v, 3) for v in (rx + xh.mean())],
        "y": [round(v, 3) for v in (ry + yh.mean())],
    }
    print(f"  {key}: income change {bb:.3f} ({se:.3f})  R2 {r2:.2f}")

hist_out = {
    "n": len(h), "clusters": int(len(np.unique(gh))),
    "obs": [{"c": cc, "n": nm} for cc, nm in zip(h.code, h.country)],
    "combos": hist_combos,
}

# ---------------------------------------------------------------------------
# Write JavaScript data files
# ---------------------------------------------------------------------------
def write_js(name, var, obj):
    with open(f"{OUT}/{name}", "w") as fh:
        fh.write(f"window.{var} = ")
        json.dump(obj, fh, separators=(",", ":"))
        fh.write(";\n")


write_js("world.js", "WORLD_DATA", world_out)
write_js("panel.js", "PANEL_DATA", panel_out)
write_js("history.js", "HISTORY_DATA", hist_out)
with open(WORLD_ATLAS) as fh:
    topo = json.load(fh)
write_js("worldmap.js", "WORLD_MAP", topo)
print("done")
