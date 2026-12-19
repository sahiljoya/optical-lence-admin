// Helpers for New Order (manual 18): the staff cart lines, grouping by range, and Print cart.
// A cart line: { key, kind: "parcel"|"bulk", product_id, sph, cyl, axis, add, eye: null|"R"|"L",
// qty (pairs; whole lenses for one eye), matrix, price_pair, different_power, name, range_label, lens_type }.
import { printTable, whoPrinted } from "@/lib/exporter";
import { formatPower, signedPower } from "@/lib/power";

export const KIND_LABEL = { parcel: "Parcel", bulk: "Bulk (stock order)" };
export const isEye = (l) => l.eye === "R" || l.eye === "L";
export const pairsOf = (l) => (isEye(l) ? Number(l.qty) / 2 : Number(l.qty)) || 0;
export const sumPairs = (lines) => Math.round(lines.reduce((a, l) => a + pairsOf(l), 0) * 2) / 2;
export const powerText = (l) => formatPower(l);
export const pw = (v) => signedPower(Number(v) || 0) || "0.00";
// Server labels use "-"; the admin writes "−".
export const niceLabel = (s) => String(s || "").replace(/(^|[\s(]|\.\d\d)-(?=\d)/g, "$1−");
export const newKey = (p = "l") =>
  `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
// Same power (and eye) of the same lens range.
export const samePower = (a, b) =>
  String(a.product_id) === String(b.product_id) &&
  Number(a.sph) === Number(b.sph) &&
  (num(a.cyl) || 0) === (num(b.cyl) || 0) &&
  (num(a.axis) ?? null) === (num(b.axis) ?? null) &&
  (num(a.add) ?? null) === (num(b.add) ?? null) &&
  (a.eye || null) === (b.eye || null);
// Rounds what staff type to pairs in 0.5 steps (0.5 = one lens).
export const toPairs = (raw) => {
  const v = parseFloat(String(raw).replace(",", "."));
  if (!(v > 0)) return 0;
  return Math.round(v * 2) / 2;
};

// Matrix lines grouped one row per range (manual 18.5); single lines stay on their own.
export function splitGroup(lines) {
  const ranges = new Map();
  const singles = [];
  lines.forEach((l) => {
    if (l.matrix && !isEye(l)) {
      const k = String(l.product_id);
      if (!ranges.has(k))
        ranges.set(k, {
          product_id: l.product_id,
          name: l.name,
          range_label: l.range_label,
          lens_type: l.lens_type,
          lines: [],
        });
      ranges.get(k).lines.push(l);
    } else singles.push(l);
  });
  return { ranges: [...ranges.values()], singles };
}

// A small grid of only the powers entered (Smart Cart › Matrix view, and Print cart).
export function miniGrid(lines) {
  const byAdd = lines.some((l) => num(l.add) > 0);
  const rowKey = (l) =>
    byAdd
      ? `${l.sph}/${num(l.cyl) || 0}${l.axis && num(l.cyl) ? "@" + l.axis : ""}`
      : String(l.sph);
  const rowLabel = (l) =>
    byAdd
      ? `${pw(l.sph)}${num(l.cyl) ? " " + pw(l.cyl) + (l.axis ? " ×" + l.axis : "") : ""}`
      : pw(l.sph);
  const colVal = (l) => (byAdd ? num(l.add) || 0 : num(l.cyl) || 0);
  const rows = new Map(),
    cols = new Map(),
    q = new Map();
  lines.forEach((l) => {
    const rk = rowKey(l),
      cv = colVal(l);
    if (!rows.has(rk))
      rows.set(rk, { key: rk, label: rowLabel(l), s: Number(l.sph), c: num(l.cyl) || 0 });
    cols.set(String(cv), cv);
    const k = `${rk}|${cv}`;
    q.set(k, (q.get(k) || 0) + pairsOf(l));
  });
  const R = [...rows.values()].sort(
    (a, b) => Math.abs(a.c) - Math.abs(b.c) || Math.abs(a.s) - Math.abs(b.s) || a.s - b.s,
  );
  const C = [...cols.values()].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  return { byAdd, rows: R, cols: C, qty: (rk, c) => q.get(`${rk}|${c}`) || 0 };
}

// ---- Search and Shop by brand (manual 18.7, release 1.27) ----
// Short forms staff type (manual 18): BC blue cut, PC poly, PG photo grey, HC hard coat,
// V2 progressive, LRB, DC double coat.
const SHORT_FORMS = {
  bc: "blue cut",
  brc: "blue cut",
  pc: "poly",
  pg: "photo",
  hc: "hard coat",
  v2: "progressive",
  prog: "progressive",
  lrb: "low reflection blue",
  o2: "double",
  dc: "double",
  bbc: "blue cut blue",
  sv: "single vision",
  kt: "kt",
};
const TYPE_WORDS = {
  "Single Vision": "single vision sv",
  KT: "kt kryptok bifocal",
  Progressive: "progressive pg v2",
  RX: "rx made at the lab",
};
const TYPE_NAME = {
  "Single Vision": "Single vision",
  KT: "KT",
  Progressive: "Progressive",
  RX: "RX",
};

// "65–70 mm"
export const mmText = (diameters = []) => {
  const d = [...diameters].filter(Boolean).sort((a, b) => a - b);
  if (!d.length) return "";
  return `${d.length > 1 ? `${d[0]}–${d[d.length - 1]}` : d[0]} mm`;
};

// The breakdown under a lens name: lens type, base, coating, index, mm.
export const lensBreakdown = (g) => {
  const coating = g.coating ? g.coating.charAt(0) + g.coating.slice(1).toLowerCase() : "Clear";
  return [
    TYPE_NAME[g.lens_type] || g.lens_type,
    g.base ? `Base: ${g.base}` : "",
    `Coating: ${coating}`,
    g.index !== "" && g.index != null ? `Index ${g.index}` : "",
    mmText(g.diameters),
  ]
    .filter(Boolean)
    .join(" · ");
};

const lensText = (g) =>
  [
    g.name,
    g.brand,
    g.coating,
    g.base,
    `index ${g.index}`,
    g.index,
    TYPE_WORDS[g.lens_type] || g.lens_type,
    mmText(g.diameters),
    ...(g.diameters || []).map((d) => `${d}mm`),
    ...(g.ranges || []).map((r) => `${r.range_label} ${niceLabel(r.range_label)}`),
  ]
    .join(" ")
    .toLowerCase();

// Every word must match, in any order; names that start with what was typed come first.
export function searchLenses(list, q) {
  const words = String(q || "")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [];
  const typed = words.join(" ");
  const rank = (g) => {
    const n = g.name.toLowerCase();
    if (n.startsWith(typed)) return 0;
    if (n.split(/\s+/).some((w) => w.startsWith(words[0]))) return 1;
    return 2;
  };
  return (list || [])
    .filter((g) => {
      const t = lensText(g);
      return words.every((w) => t.includes(w) || (SHORT_FORMS[w] && t.includes(SHORT_FORMS[w])));
    })
    .map((g) => [rank(g), g])
    .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name))
    .map((x) => x[1]);
}

const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const eyeText = (l) => (l.eye === "R" ? "Right" : l.eye === "L" ? "Left" : "Pair");

/** Print cart (manual 18.5): a table of lines, or one small matrix per range, with the order note. */
export function printCart({ shop, lines, view, note, cameBy, priceOf, seesMoney }) {
  const title = `Smart Cart · ${shop?.name || ""}`;
  const sub = [
    shop?.city,
    cameBy,
    `${lines.length} line${lines.length === 1 ? "" : "s"}`,
    `${sumPairs(lines)} pairs`,
  ]
    .filter(Boolean)
    .join(" · ");
  if (view !== "matrix") {
    const head = [
      "Type",
      "Product",
      "Range",
      "Power",
      "Eye",
      "Pairs",
      ...(seesMoney ? ["Price", "Amount"] : []),
    ];
    const rows = lines.map((l) => {
      const p = seesMoney && priceOf ? priceOf(l) : null;
      return [
        l.kind === "bulk" ? "Stock" : "Parcel",
        l.name,
        l.range_label || "",
        powerText(l),
        eyeText(l),
        isEye(l) ? `${l.qty} lens` : l.qty,
        ...(seesMoney ? [p?.rate != null ? p.rate : "", p?.amount != null ? p.amount : ""] : []),
      ];
    });
    printTable(title, sub, head, rows, {
      notes: note ? `Note for this order\n${note}` : "",
      landscape: true,
    });
    return;
  }
  const groups = new Map();
  lines.forEach((l) => {
    const k = `${l.kind}|${l.product_id}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  });
  const parts = [...groups.values()]
    .map((A) => {
      const g = miniGrid(A);
      const head = `<tr><th>${g.byAdd ? "SPH \\ ADD" : "SPH \\ CYL"}</th>${g.cols.map((c) => `<th>${esc(pw(c))}</th>`).join("")}<th>Total</th></tr>`;
      const body = g.rows
        .map((r) => {
          let t = 0;
          const tds = g.cols
            .map((c) => {
              const v = g.qty(r.key, c);
              t += v;
              return `<td class="${v ? "has" : ""}">${v || ""}</td>`;
            })
            .join("");
          return `<tr><th>${esc(r.label)}</th>${tds}<td class="t">${t || ""}</td></tr>`;
        })
        .join("");
      const l0 = A[0];
      return `<h2>${esc(l0.name)} · range ${esc(l0.range_label || "")} · ${l0.kind === "bulk" ? "Stock order" : "Parcel order"} · ${sumPairs(A)} pairs</h2><table>${head}${body}</table>`;
    })
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial,sans-serif;color:#000}h1{font-size:15px;margin:0}h2{font-size:12px;margin:12px 0 4px}.meta{font-size:9px;color:#444;border-bottom:1px solid #999;margin:4px 0 8px;padding-bottom:4px}table{border-collapse:collapse}th,td{border:1px solid #999;padding:2px 5px;text-align:right}th{background:#e8edf6}td.has{background:#dbeafe;font-weight:700}td.t{font-weight:700}.notes{white-space:pre-wrap;border:1px solid #999;padding:6px;margin-top:10px}</style></head><body><h1>${esc(title)}</h1><div class="meta">${esc(sub)} · ${esc(whoPrinted())}</div>${parts}${note ? `<div class="notes"><b>Note for this order</b>\n${esc(note)}</div>` : ""}</body></html>`;
  let f = document.getElementById("voc-print-frame");
  if (f) f.remove();
  f = document.createElement("iframe");
  f.id = "voc-print-frame";
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => {
    try {
      f.contentWindow.focus();
      f.contentWindow.print();
    } catch {
      /* the browser blocked printing */
    }
  };
}
