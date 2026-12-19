// Numbers for the customer page (manual section 10), worked out from GET /customer/:id/overview.
// All dates are IST. Months are "YYYY-MM" keys. The financial year starts on 1 April.
// Quantities: the page has turned pieces into pairs before these run (manual 2.1, Q2.1 A).
export const DAY = 86400000;
const IST = 330 * 60000;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// IST calendar parts of a moment.
export const ist = (ts) => {
  const d = new Date(Number(ts) + IST);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay() };
};
// The moment an IST day / month starts.
export const dayStart = (ts) => Math.floor((Number(ts) + IST) / DAY) * DAY - IST;
export const monthStartOf = (y, m) => Date.UTC(y, m, 1) - IST;
export const keyOf = (ts) => { const p = ist(ts); return `${p.y}-${String(p.m + 1).padStart(2, "0")}`; };
export const keyParts = (k) => { const [y, m] = k.split("-").map(Number); return { y, m: m - 1 }; };
export const keyStart = (k) => { const { y, m } = keyParts(k); return monthStartOf(y, m); };
export const keyEnd = (k) => { const { y, m } = keyParts(k); return monthStartOf(y, m + 1); };
export const addMonths = (k, n) => { const { y, m } = keyParts(k); const d = new Date(Date.UTC(y, m + n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
// n month keys ending with `last` (oldest first).
export const lastMonths = (last, n) => Array.from({ length: n }, (_, i) => addMonths(last, i - n + 1));
export const monthLabel = (k, withYear = false) => { const { y, m } = keyParts(k); return withYear ? `${MON[m]} ${String(y).slice(2)}` : MON[m]; };
export const monthsBetween = (a, b) => { const out = []; for (let k = keyOf(a); keyStart(k) < b; k = addMonths(k, 1)) out.push(k); return out; };

export const dmy = (ts) => { if (!ts) return "—"; const p = ist(ts); return `${p.d} ${MON[p.m]} ${p.y}`; };
export const dm = (ts) => { const p = ist(ts); return `${p.d} ${MON[p.m]}`; };
export const daysAgo = (ts, now) => Math.max(0, Math.round((dayStart(now) - dayStart(ts)) / DAY));
export const agoText = (ts, now) => {
  const d = daysAgo(ts, now);
  if (d === 0) { const mins = Math.max(1, Math.round((now - ts) / 60000)); return mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`; }
  return d === 1 ? "yesterday" : `${d} days ago`;
};

// Financial year (1 April) that `ts` falls in: { start, label "FY 2026–27" }.
export const fyOf = (ts) => {
  const p = ist(ts);
  const y = p.m >= 3 ? p.y : p.y - 1;
  return { y, start: monthStartOf(y, 3), end: monthStartOf(y + 1, 3), label: `FY ${y}–${String(y + 1).slice(2)}` };
};

// The period buttons of the detailed views (manual 10.2). Each gives [from, to).
export const PERIODS = [
  ["3m", "Last 3 months"], ["6m", "Last 6 months"], ["12m", "Last 12 months"],
  ["fy", "This financial year"], ["lfy", "Last financial year"],
  ["cy", "This calendar year"], ["lcy", "Last calendar year"], ["custom", "Custom dates"],
];
// "Last N months" = this month so far and the N-1 before it.
export const periodRange = (key, now, custom) => {
  const p = ist(now);
  const end = dayStart(now) + DAY;
  const back = (n) => [monthStartOf(p.y, p.m - (n - 1)), end];
  switch (key) {
    case "3m": return back(3);
    case "6m": return back(6);
    case "12m": return back(12);
    case "fy": { const f = fyOf(now); return [f.start, end]; }
    case "lfy": { const f = fyOf(now); return [monthStartOf(f.y - 1, 3), f.start]; }
    case "cy": return [monthStartOf(p.y, 0), end];
    case "lcy": return [monthStartOf(p.y - 1, 0), monthStartOf(p.y, 0)];
    case "custom": {
      if (!custom?.from || !custom?.to) return back(6);
      const a = dateInputToTs(custom.from), b = dateInputToTs(custom.to) + DAY; // both days included
      return a < b ? [a, b] : [b - DAY, a + DAY];
    }
    default: return back(6);
  }
};
export const periodLabel = (key, range) => {
  const name = (PERIODS.find((x) => x[0] === key) || [])[1] || "";
  return key === "custom" ? `${dmy(range[0])} – ${dmy(range[1] - DAY)}` : name;
};
export const dateInputToTs = (s) => { const [y, m, d] = String(s).split("-").map(Number); return Date.UTC(y, m - 1, d) - IST; };
export const tsToDateInput = (ts) => { const p = ist(ts); return `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; };

// Orders that count for sales: not cancelled.
export const live = (orders) => orders.filter((o) => !o.cancelled);
export const inRange = (orders, a, b) => orders.filter((o) => o.at >= a && o.at < b);

// Sales, orders, pieces and average order of a list of orders.
export const totals = (orders) => {
  const n = orders.length;
  const value = orders.reduce((s, o) => s + (o.value || 0), 0);
  const pieces = orders.reduce((s, o) => s + (o.pieces || 0), 0);
  return { n, value, pieces, aov: n ? value / n : 0, ppo: n ? pieces / n : 0 };
};

// Change in % (null when there is nothing to compare with).
export const change = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

// Orders grouped by month key: { key: totals }.
export const byMonth = (orders, keys) => {
  const map = Object.fromEntries(keys.map((k) => [k, []]));
  orders.forEach((o) => { const k = keyOf(o.at); if (map[k]) map[k].push(o); });
  return keys.map((k) => ({ key: k, ...totals(map[k]) }));
};

// Weeks starting Monday covering [a, b).
export const byWeek = (orders, a, b) => {
  const first = dayStart(a) - ((ist(a).wd + 6) % 7) * DAY;
  const out = [];
  for (let s = first; s < b; s += 7 * DAY) out.push({ start: s, end: s + 7 * DAY, ...totals(orders.filter((o) => o.at >= s && o.at < s + 7 * DAY && o.at >= a && o.at < b)) });
  return out;
};

// Sum of the product-month cells in the given months: Map product -> { q, v }.
export const productTotals = (cells, keys) => {
  const set = new Set(keys);
  const map = new Map();
  cells.forEach((c) => {
    if (!set.has(c.m)) return;
    const x = map.get(c.p) || { q: 0, v: 0 };
    x.q += c.q || 0; x.v += c.v || 0;
    map.set(c.p, x);
  });
  return map;
};

// Repeat orders due (manual 10.6): stock orders only; a product needs 3 or more stock orders.
// Next expected = last order + the average gap between them.
export const repeatDue = (orders, now) => {
  const by = new Map();
  live(orders).filter((o) => o.type === "stock").forEach((o) => {
    const seen = new Set();
    (o.lines || []).forEach(([p, q]) => {
      const x = by.get(p) || { orders: [] };
      if (!seen.has(p)) { x.orders.push({ at: o.at, q: 0 }); seen.add(p); }
      x.orders[x.orders.length - 1].q += q;
      by.set(p, x);
    });
  });
  const rows = [];
  by.forEach((x, p) => {
    const list = x.orders.slice().sort((a, b) => a.at - b.at);
    if (list.length < 3) return;
    const gaps = list.slice(1).map((o, i) => (o.at - list[i].at) / DAY);
    const gap = Math.max(1, Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length));
    const last = list[list.length - 1].at;
    const next = last + gap * DAY;
    rows.push({ p, n: list.length, gap, pieces: Math.round((list.reduce((s, o) => s + o.q, 0) / list.length) * 2) / 2, last, next, dueIn: Math.round((dayStart(next) - dayStart(now)) / DAY) });
  });
  return rows.sort((a, b) => a.next - b.next);
};

// Rate per piece bands for "Rate wise" (the simulator's per-pair bands, halved).
// Rate per pair, before GST (simulator N30_RB).
export const RATE_BANDS = [[0, 50, "₹0–50"], [50, 100, "₹50–100"], [100, 150, "₹100–150"], [150, 200, "₹150–200"], [200, 250, "₹200–250"], [250, 300, "₹250–300"], [300, 350, "₹300–350"], [350, 400, "₹350–400"], [400, 500, "₹400–500"], [500, 600, "₹500–600"], [600, 700, "₹600–700"], [700, Infinity, "Above ₹700"]];
export const rateBand = (r) => (RATE_BANDS.find((b) => r >= b[0] && r < b[1]) || RATE_BANDS[0])[2];
