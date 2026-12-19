// Power charts: the ONE rule set (manual 21.6, the Power Chart Generator). Every power chart the
// admin builds, shows or exports uses this file. The server has the same rules in
// backend/utils/powerChart.js.
//
// - Single vision: SPH down the side, CYL across (or SPH alone). No axis, no ADD.
// - KT / Progressive: ADD always across and positive; SPH / CYL down the side, CYL first, then every
//   SPH of that CYL, written "+1.00-1.25*90".
// - Two decimals; plano is 0.00 with no sign; every other value has + or -.
// - Cross (SPH and CYL of opposite signs) is found from the numbers: only |SPH| < |CYL| is real.

export const STEPS = [0.1, 0.25, 0.5, 0.75];
export const TYPES = {
  A: "A — SPH × ADD",
  B: "B — SPH × CYL",
  C: "C — CYL × ADD (no SPH)",
  E: "E — Compound (same sign) × ADD",
  F: "F — Compound (cross) × ADD",
  G: "G — SPH × CYL (staircase)",
  S: "SPH list only",
  Y: "CYL list only",
};
export const CROSS_NOTE = "Cross combination detected (SPH and CYL have opposite signs) — cells where |SPH| ≥ |CYL| will be automatically excluded.";
export const BOTH_SIGNS_NOTE = "This range has both signs. Where SPH and CYL have opposite signs, cells where |SPH| ≥ |CYL| will be automatically excluded.";

const EPS = 1e-9;
const r2 = (v) => Math.round(v * 100) / 100 || 0;
const sign = (v) => (v > EPS ? 1 : v < -EPS ? -1 : 0);

// Two decimals; plano 0.00 has no sign.
export const fmtPower = (v) => {
  const n = r2(v);
  return n === 0 ? "0.00" : (n > 0 ? "+" : "-") + Math.abs(n).toFixed(2);
};
// "+1.00-1.25*90" (the axis only where there is a cylinder; "+1.00 0.00" when CYL is 0).
const rowLabel = (sph, cyl, axis) =>
  `${sph === null ? "" : fmtPower(sph)}${sph !== null && r2(cyl) === 0 ? " " : ""}${fmtPower(cyl)}${axis && r2(cyl) ? `*${axis}` : ""}`;
// On screen the minus is the real minus sign; files keep "-".
export const onScreen = (text) => String(text).replace(/-/g, "−");

// One range with one fixed interval, in the direction typed. past10: another step past ±10.00.
export const powerValues = (min, max, step, past10 = null) => {
  if (!Number.isFinite(min) || !Number.isFinite(max) || !(step > 0)) return null;
  const dir = max >= min ? 1 : -1;
  const out = [];
  let v = min;
  while ((dir > 0 ? v <= max + 1e-6 : v >= max - 1e-6) && out.length < 600) {
    out.push(r2(v));
    v += dir * (past10 > 0 && Math.abs(v) >= 10 - EPS ? past10 : step);
  }
  return out.length ? out : null;
};

const bothSigns = (from, to) => sign(from) * sign(to) < 0;
// Cross = SPH and CYL of opposite signs (a 0 end takes the sign of the other end).
export const isCross = (sMin, sMax, cMin, cMax) => {
  if (bothSigns(sMin, sMax) || bothSigns(cMin, cMax)) return false;
  const s = sign(sMin) || sign(sMax), c = sign(cMin) || sign(cMax);
  return !!(s && c && s !== c);
};
export const included = (sph, cyl, cross) => (!cross && !(sign(sph) * sign(cyl) < 0)) || Math.abs(sph) < Math.abs(cyl) - EPS;

// The rows of a Super Master's grid. A row is a SPH (a number) or, for KT / Progressive with cylinder,
// SPH, CYL and axis written "sph/cyl@axis" ("1/-1.25@90"). A row with CYL 0 is a number.
export const parseRow = (row) => {
  const m = /^(-?[\d.]+)\/(-?[\d.]+)(?:@(\d+))?$/.exec(String(row));
  if (!m) return { sph: r2(Number(row)), cyl: 0, axis: null };
  return { sph: r2(Number(m[1])), cyl: r2(Number(m[2])), axis: m[3] ? Number(m[3]) : null };
};
// How the rows of a grid are written: the corner of the chart and the label of each row.
export const gridRows = (rows = [], colAxis = "cyl") => {
  const list = rows.map(parseRow);
  const compound = list.some((r) => r.cyl !== 0);
  const noSph = compound && list.every((r) => r.sph === 0);
  const axes = [...new Set(list.map((r) => r.axis).filter(Boolean))];
  let corner = colAxis === "add" ? "SPH" : "SPH \\ CYL";
  if (compound) corner = axes.length === 1 ? `AXIS ${axes[0]}` : noSph ? "CYL" : "SPH+CYL";
  return {
    compound,
    corner,
    label: (row) => {
      const r = parseRow(row);
      return onScreen(compound ? rowLabel(noSph ? null : r.sph, r.cyl, r.axis) : fmtPower(r.sph));
    },
  };
};
// The powers of a Single vision grid that do not exist (beige). KT / Progressive grids have none:
// those rows are left out when the master is made.
export const gridExcluded = (rows = [], cols = [], colAxis = "cyl") => {
  if (colAxis === "add" || !rows.length || !cols.length) return () => false;
  const sphs = rows.map((r) => parseRow(r).sph);
  const cross = isCross(Math.min(...sphs), Math.max(...sphs), Math.min(...cols), Math.max(...cols));
  return (row, col) => !included(parseRow(row).sph, Number(col), cross);
};
// Subtotals under a printed master (manual 22.3): by CYL, else by plus and minus powers.
export const subtotalGroups = (rows = []) => {
  const list = rows.map(parseRow);
  const compound = list.some((r) => r.cyl !== 0);
  const groups = new Map();
  list.forEach((r, i) => {
    const label = compound ? `CYL ${onScreen(fmtPower(r.cyl))}` : r.sph < 0 ? "Minus powers" : r.sph > 0 ? "Plus powers" : "Plano (0.00)";
    groups.set(label, [...(groups.get(label) || []), i]);
  });
  return groups.size < 2 ? [] : [...groups].map(([label, at]) => ({ label: `Subtotal · ${label}`, at }));
};

const trim0 = (v) => r2(v).toFixed(2).replace(".00", "");
export const suggestTitle = (R) => [
  R.family === "prog" ? "PROGRESSIVE" : "SINGLE VISION",
  R.sph && trim0(R.sph[R.sph.length - 1]),
  R.cyl && `/ ${trim0(Math.abs(R.cyl[R.cyl.length - 1]))}`,
  R.axis && `${R.axis}°`,
  R.add && `ADD ${R.add[R.add.length - 1].toFixed(2)}`,
].filter(Boolean).join(" ");

// spec: { family: "sv" | "prog", sph: { min, max, step, past10? } | null, cyl | null, axis, add | null, title }
// → { err } or { family, cross, type, typeLabel, corner, cols: [{ key, label }], rows: [{ key, label, cells: [bool] }], cells, title }
export function buildPowerChart(spec) {
  const R = { family: spec.family === "prog" ? "prog" : "sv" };
  const read = (k) => {
    const name = k.toUpperCase(), x = spec[k];
    if (!Number.isFinite(x?.min) || !Number.isFinite(x?.max)) return `Enter a valid ${name} min and max.`;
    if (!(x.step > 0)) return `Enter a valid ${name} interval.`;
    R[k] = k === "add" ? powerValues(Math.abs(x.min), Math.abs(x.max), x.step) : powerValues(x.min, x.max, x.step, x.past10);
    return R[k] ? "" : `Could not build the ${name} range — check min/max/interval.`;
  };
  if (!spec.sph && !spec.cyl) return { err: "Enable at least SPH or CYL to build a chart." };
  let err = (spec.sph && read("sph")) || (spec.cyl && read("cyl")) || "";
  if (!err && spec.cyl && R.family === "prog") {
    const axis = Number(spec.axis);
    if (spec.axis === "" || spec.axis === null || spec.axis === undefined) err = "Axis is required for a Progressive-family chart with CYL — enter a value from 1 to 180.";
    else if (!(axis >= 1 && axis <= 180)) err = "Axis must be between 1 and 180 degrees.";
    else R.axis = Math.round(axis);
  }
  if (!err && R.family === "prog") err = read("add");
  if (err) return { err };

  const { sph, cyl, add } = R;
  const row = (label, cells) => ({ key: label, label, cells });
  R.cross = !!(sph && cyl && isCross(spec.sph.min, spec.sph.max, spec.cyl.min, spec.cyl.max));
  R.bothSigns = !!(sph && cyl && !R.cross && sph.some((s) => cyl.some((c) => !included(s, c, false))));
  const cut = R.cross || R.bothSigns;
  if (add) {
    R.cols = add.map((v) => `+${v.toFixed(2)}`);
    const all = R.cols.map(() => true);
    if (sph && cyl) {
      R.rows = cyl.flatMap((c) => sph.filter((s) => included(s, c, R.cross)).map((s) => row(rowLabel(s, c, R.axis), all)));
      R.corner = `AXIS ${R.axis}`;
      R.type = cut ? "F" : "E";
    } else if (cyl) {
      R.rows = cyl.map((c) => row(rowLabel(null, c, R.axis), all));
      R.corner = `AXIS ${R.axis}`;
      R.type = "C";
    } else {
      R.rows = sph.map((s) => row(fmtPower(s), all));
      R.corner = "SPH";
      R.type = "A";
    }
  } else if (sph && cyl) {
    R.cols = cyl.map(fmtPower);
    R.rows = sph.map((s) => row(fmtPower(s), cyl.map((c) => included(s, c, R.cross))));
    R.corner = "SPH \\ CYL";
    R.type = cut ? "G" : "B";
  } else {
    R.cols = ["QTY"];
    R.rows = (sph || cyl).map((v) => row(fmtPower(v), [true]));
    R.corner = sph ? "SPH" : "CYL";
    R.type = sph ? "S" : "Y";
  }
  R.cols = R.cols.map((label) => ({ key: label, label }));
  R.typeLabel = TYPES[R.type];
  R.cells = R.rows.reduce((a, r) => a + r.cells.filter(Boolean).length, 0);
  R.title = (spec.title || "").trim() || suggestTitle(R);
  return R;
}

export const cellKey = (row, col) => `${row.key}|${col.key}`;

// Rows for Excel / print: a number, "" to fill, or null for an excluded power. q: { "row|col": typed }.
export const chartRows = (R, q = {}) => ({
  head: [R.corner, ...R.cols.map((c) => c.label)],
  rows: R.rows.map((r) => [r.label, ...R.cols.map((c, j) => {
    if (!r.cells[j]) return null;
    const v = q[cellKey(r, c)];
    return v === undefined || v === "" ? "" : Number(v) || 0;
  })]),
});
// The same rows with the TOTAL column and row worked out, "×" for excluded (Print · PDF).
export const chartPrintRows = ({ head, rows }) => {
  const num = (v) => (typeof v === "number" ? v : 0);
  const any = rows.some((r) => r.slice(1).some((v) => typeof v === "number"));
  const show = (v) => (any ? v : "");
  const colTot = head.slice(1).map((_, j) => rows.reduce((a, r) => a + num(r[j + 1]), 0));
  const body = rows.map((r) => [...r.map((v) => (v === null ? "×" : v)), show(r.slice(1).reduce((a, v) => a + num(v), 0))]);
  const last = ["TOTAL", ...colTot.map(show), show(colTot.reduce((a, v) => a + v, 0))];
  last._tot = true;
  return { head: [...head, "TOTAL"], rows: [...body, last] };
};

// The − / + switch beside an SPH / CYL box: sign -1 or 1, text = the number typed. 0 has no sign.
export const signedValue = (sgn, text) => {
  const m = String(text).trim().replace(/^[+\-−]\s*/, "").replace(/^0+(?=\d)/, "");
  const n = parseFloat(m);
  if (!Number.isFinite(n)) return "";
  if (n === 0) return m === "0" || m === "" ? "0" : m; // "0." while typing 0.75
  return (sgn < 0 ? "-" : "+") + m;
};
