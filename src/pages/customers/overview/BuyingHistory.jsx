// Buying history, the tabs at the bottom of the customer page (manual 10.6): Monthly buying
// pattern, Past purchases, Repeat orders due, Rate history and Communication timeline.
import { Fragment, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, ClipboardList, Phone, StickyNote, Tag } from "lucide-react";
import { inr, num } from "@/lib/format";
import { DateInput } from "@/components/common/DateInput";
import { ExportButton } from "@/components/common/ExportChooser";
import { Seg } from "./PerfViews";
import { DAY, lastMonths, keyOf, monthLabel, productTotals, repeatDue, rateBand, RATE_BANDS, dmy, dm, dayStart } from "./calc";

const Empty = ({ title, sub }) => (
  <div className="py-8 text-center">
    <div className="text-[14px] font-semibold text-slate-700">{title}</div>
    {sub && <div className="text-[12px] text-slate-400">{sub}</div>}
  </div>
);
// Time of day in IST, like 14:05.
const hhmm = (ts) => { const d = new Date(Number(ts) + 330 * 60000); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
const th = "py-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const td = "py-2 px-3 text-[13px] text-slate-700";

// The product (item code) of a range, and its label (release 1.27: one heading per product).
const groupOf = (data, p) => data.products[p]?.group || data.products[p]?.name || p;
const rangeName = (data, p) => { const x = data.products[p] || {}; return [x.range || "All powers", x.range_id].filter(Boolean).join(" · "); };
const matches = (data, p, q) => !q || `${data.products[p]?.name || ""} ${data.products[p]?.code || ""}`.toLowerCase().includes(q);
const toggle = (set, k) => { const n = new Set(set); n.has(k) ? n.delete(k) : n.add(k); return n; };

// Pairs bought each month, product by product, last 6 months. Darker = more. Click ▸ for its ranges.
function Pattern({ data, q, exp }) {
  const [open, setOpen] = useState(new Set());
  const ms = lastMonths(keyOf(data.now), 6);
  const byR = new Map();
  data.productMonths.forEach((c) => {
    const i = ms.indexOf(c.m);
    if (i < 0 || !matches(data, c.p, q)) return;
    const row = byR.get(c.p) || { v: ms.map(() => 0), val: 0 };
    row.v[i] += c.q; row.val += c.v || 0;
    byR.set(c.p, row);
  });
  const G = new Map();
  byR.forEach((r, p) => { const g = groupOf(data, p); const x = G.get(g) || { v: ms.map(() => 0), val: 0, ranges: [], p }; r.v.forEach((n, i) => (x.v[i] += n)); x.val += r.val; x.ranges.push([p, r]); G.set(g, x); });
  const sum = (v) => v.reduce((s, x) => s + x, 0);
  const rows = [...G.entries()].sort((a, b) => sum(b[1].v) - sum(a[1].v));
  exp.current = () => ({ head: ["Product", ...ms.map((k) => monthLabel(k, true)), "Avg / month"], rows: rows.map(([, x]) => [data.products[x.p]?.name || "Product", ...x.v, Math.round((sum(x.v.slice(0, 5)) / 5) * 2) / 2]) });
  if (!rows.length) return <Empty title={q ? "No product matches the search" : "No purchases in the last 6 months"} />;
  return (
    <>
      <p className="text-[12px] text-slate-500 mb-2">Pairs bought each month, product by product. Darker = more. Avg / month is over the 5 complete months. Click a product (▸) to see each range.</p>
      <div className="overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full min-w-[640px]" style={{ borderCollapse: "collapse" }}>
          <thead className="bg-slate-50"><tr><th className={`${th} text-left`}>Product</th>{ms.map((k, i) => <th key={k} className={`${th} text-right`}>{monthLabel(k)}{i === 5 ? "*" : ""}</th>)}<th className={`${th} text-right`}>Avg / month</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, 25).map(([g, x]) => {
              const mx = Math.max(...x.v);
              const pr = data.products[x.p];
              const isOpen = open.has(g);
              return (
                <Fragment key={g}>
                  <tr>
                    <td className={td}>
                      <button type="button" onClick={() => setOpen((s) => toggle(s, g))} aria-expanded={isOpen} className="flex items-start gap-1 text-left cursor-pointer">
                        {isOpen ? <ChevronDown size={14} className="mt-0.5 text-slate-400" /> : <ChevronRight size={14} className="mt-0.5 text-slate-400" />}
                        <span><span className="block font-semibold text-slate-800">{pr?.name || "Product"}</span><span className="text-[11px] text-slate-400">{[pr?.lens_type, pr?.coating].filter(Boolean).join(" · ")}</span></span>
                      </button>
                    </td>
                    {x.v.map((n, i) => (
                      <td key={i} className={`${td} text-right tabular-nums`} style={{ background: n && mx ? `color-mix(in srgb, var(--primary, #2563eb) ${Math.round((n / mx) * 22)}%, transparent)` : undefined }}>{n ? num(n) : "·"}</td>
                    ))}
                    <td className={`${td} text-right font-semibold`}>{num(Math.round((sum(x.v.slice(0, 5)) / 5) * 2) / 2)}</td>
                  </tr>
                  {isOpen && (
                    <tr><td colSpan={ms.length + 2} className="bg-slate-50 px-3 py-2">
                      <RangeTable data={data} head={[...ms.map((k) => monthLabel(k)), "Total pairs", ...(data.money ? ["Value"] : [])]}
                        rows={x.ranges.map(([p, r]) => [rangeName(data, p), ...r.v.map((n) => (n ? num(n) : "·")), num(sum(r.v)), ...(data.money ? [inr(r.val)] : [])])} />
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > 25 && <p className="text-[11px] text-slate-400 mt-1">Top 25 of {rows.length} products.</p>}
    </>
  );
}

function RangeTable({ head, rows }) {
  return (
    <table className="w-full" style={{ borderCollapse: "collapse" }}>
      <thead><tr><th className={`${th} text-left`}>Range</th>{head.map((h) => <th key={h} className={`${th} text-right`}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={`${td} ${j ? "text-right tabular-nums" : ""}`}>{v}</td>)}</tr>)}
      </tbody>
    </table>
  );
}

// Pairs and value of each range in a set of months, or between two dates (4 Dec).
const rangeTotals = (data, per, range) => {
  const map = new Map();
  if (range) {
    data.orders.filter((o) => !o.cancelled && o.at >= range.a && o.at <= range.b).forEach((o) => (o.lines || []).forEach(([p, q, v]) => {
      const x = map.get(p) || { q: 0, v: 0, last: 0 }; x.q += q; x.v += v || 0; x.last = Math.max(x.last, o.at); map.set(p, x);
    }));
    return map;
  }
  const keys = new Set(lastMonths(keyOf(data.now), per));
  productTotals(data.productMonths, [...keys]).forEach((x, p) => map.set(p, { ...x, last: 0 }));
  data.orders.filter((o) => !o.cancelled && keys.has(keyOf(o.at))).forEach((o) => (o.lines || []).forEach(([p]) => { const x = map.get(p); if (x) x.last = Math.max(x.last, o.at); }));
  return map;
};

// What the shop bought, product / brand / rate wise, for 3, 6 or 12 months or the chosen dates.
// Product wise: each product once, every range bought under it (release 1.27).
function Past({ data, q, range, exp }) {
  const [by, setBy] = useState("product");
  const [per, setPer] = useState(12);
  const [closed, setClosed] = useState(new Set());
  const money = data.money;
  const map = rangeTotals(data, per, range);
  const g = new Map();
  map.forEach((x, p) => {
    if (!x.q || !matches(data, p, q)) return;
    const pr = data.products[p];
    const k = by === "product" ? groupOf(data, p) : by === "brand" ? pr?.brand || "Other" : rateBand(x.v / x.q);
    const o = g.get(k) || { q: 0, v: 0, n: 0, p, ranges: [] };
    o.q += x.q; o.v += x.v; o.n++; o.ranges.push([p, x]);
    g.set(k, o);
  });
  const order = RATE_BANDS.map((b) => b[2]);
  const rows = [...g.entries()].sort((a, b) => (by === "rate" ? order.indexOf(a[0]) - order.indexOf(b[0]) : b[1].q - a[1].q));
  const tq = rows.reduce((s, r) => s + r[1].q, 0);
  const label = (k, o) => (by === "product" ? data.products[o.p]?.name || "Product" : k);
  exp.current = () => ({
    head: [by === "product" ? "Product / range" : by === "brand" ? "Brand" : "Rate per pair", "Pairs", "Share", ...(money ? ["Value", "Avg rate / pair"] : []), ...(by === "product" ? ["Last bought"] : ["Products"])],
    rows: rows.flatMap(([k, o]) => [
      [by === "product" ? `${label(k, o)} · ${data.products[o.p]?.lens_type || ""}` : k, o.q, `${tq ? Math.round((o.q / tq) * 100) : 0}%`, ...(money ? [inr(o.v), inr(o.v / o.q)] : []), by === "product" ? "" : o.n],
      ...(by === "product" ? o.ranges.map(([p, x]) => [`   ${rangeName(data, p)}`, x.q, "", ...(money ? [inr(x.v), x.q ? inr(x.v / x.q) : ""] : []), x.last ? dmy(x.last) : ""]) : []),
    ]),
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Seg options={[["product", "Product wise"], ["brand", "Brand wise"], ...(money ? [["rate", "Rate wise"]] : [])]} value={by} onChange={setBy} />
        {range ? <span className="text-[12px] text-slate-500">Between the chosen dates</span> : <Seg options={[[3, "3 months"], [6, "6 months"], [12, "12 months"]]} value={per} onChange={setPer} />}
        {by === "product" && rows.length > 0 && (
          <span className="ml-auto flex gap-1.5">
            <button type="button" onClick={() => setClosed(new Set(rows.map(([k]) => k)))} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Collapse all</button>
            <button type="button" onClick={() => setClosed(new Set())} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Expand all</button>
          </span>
        )}
      </div>
      {rows.length === 0 ? <Empty title={q ? "No product matches the search" : "No purchases in this period"} /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full min-w-[560px]" style={{ borderCollapse: "collapse" }}>
            <thead className="bg-slate-50"><tr>
              <th className={`${th} text-left`}>{by === "product" ? "Product" : by === "brand" ? "Brand" : "Rate per pair"}</th>
              <th className={`${th} text-right`}>Pairs</th><th className={`${th} text-right`}>Share</th>
              {money && <th className={`${th} text-right`}>Value</th>}{money && <th className={`${th} text-right`}>Avg rate / pair</th>}
              <th className={`${th} text-right`}>{by === "product" ? "Last bought" : "Products"}</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(([k, o]) => {
                const isOpen = by === "product" && !closed.has(k);
                const pr = data.products[o.p];
                return (
                  <Fragment key={k}>
                    <tr className={by === "product" ? "bg-slate-50" : undefined}>
                      <td className={`${td} font-semibold text-slate-800`}>
                        {by === "product" ? (
                          <button type="button" onClick={() => setClosed((s) => toggle(s, k))} aria-expanded={isOpen} className="flex items-start gap-1 text-left cursor-pointer">
                            {isOpen ? <ChevronDown size={14} className="mt-0.5 text-slate-400" /> : <ChevronRight size={14} className="mt-0.5 text-slate-400" />}
                            <span>{pr?.name || "Product"}<span className="font-normal text-slate-500"> · {pr?.lens_type}</span></span>
                          </button>
                        ) : k}
                      </td>
                      <td className={`${td} text-right tabular-nums`}>{num(o.q)}</td>
                      <td className={`${td} text-right`}>{tq ? Math.round((o.q / tq) * 100) : 0}%</td>
                      {money && <td className={`${td} text-right tabular-nums`}>{inr(o.v)}</td>}
                      {money && <td className={`${td} text-right tabular-nums`}>{inr(o.v / o.q)}</td>}
                      <td className={`${td} text-right`}>{by === "product" ? `${o.ranges.length} ${o.ranges.length === 1 ? "range" : "ranges"}` : o.n}</td>
                    </tr>
                    {isOpen && o.ranges.sort((a, b) => b[1].q - a[1].q).map(([p, x]) => (
                      <tr key={p}>
                        <td className={`${td} pl-9 text-slate-600`}>{rangeName(data, p)}</td>
                        <td className={`${td} text-right tabular-nums`}>{num(x.q)}</td>
                        <td className={td} />
                        {money && <td className={`${td} text-right tabular-nums`}>{inr(x.v)}</td>}
                        {money && <td className={`${td} text-right tabular-nums`}>{x.q ? inr(x.v / x.q) : "—"}</td>}
                        <td className={`${td} text-right`}>{x.last ? dmy(x.last) : "—"}</td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Stock orders only: products with 3 or more stock orders, and when the next one is expected.
function Repeat({ data, q, exp }) {
  const rows = repeatDue(data.orders, data.now).filter((r) => matches(data, r.p, q));
  exp.current = () => ({ head: ["Product", "Range", "Stock orders", "Usual gap (days)", "Usual pairs", "Last order", "Next expected"], rows: rows.map((r) => [data.products[r.p]?.name || "Product", rangeName(data, r.p), r.n, r.gap, r.pieces, dmy(r.last), dmy(r.next)]) });
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] text-slate-500">Stock orders only. From the gaps between this shop's stock orders of each product (3 or more orders needed), the next order is expected after the usual gap.</p>
      {rows.length === 0 ? <Empty title={q ? "No product matches the search" : "Not enough stock orders yet"} sub={q ? "" : "A product needs 3 or more stock orders from this shop."} /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full min-w-[640px]" style={{ borderCollapse: "collapse" }}>
            <thead className="bg-slate-50"><tr>
              <th className={`${th} text-left`}>Product</th><th className={`${th} text-right`}>Stock orders</th><th className={`${th} text-right`}>Usual gap</th>
              <th className={`${th} text-right`}>Usual pairs</th><th className={`${th} text-left`}>Last order</th><th className={`${th} text-left`}>Next expected</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.p}>
                  <td className={td}><div className="font-semibold text-slate-800">{data.products[r.p]?.name || "Product"}</div><div className="text-[11px] text-slate-400">{rangeName(data, r.p)}</div></td>
                  <td className={`${td} text-right`}>{r.n}</td><td className={`${td} text-right`}>{r.gap} days</td><td className={`${td} text-right`}>{num(r.pieces)}</td>
                  <td className={td}>{dmy(r.last)}</td>
                  <td className={td}>
                    <span className="font-semibold">{dmy(r.next)}</span>{" "}
                    <span className="vw-pill" style={r.dueIn < 0 ? { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" } : r.dueIn <= 7 ? { background: "var(--p-pending-bg)", color: "var(--p-pending)" } : { background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>
                      {r.dueIn < 0 ? `Overdue ${-r.dueIn} days` : r.dueIn === 0 ? "Due today" : `Due in ${r.dueIn} days`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Every special rate the shop has had, newest first: the product name once, its ranges underneath,
// each with its changes (release 1.27).
function Rates({ data, q, exp }) {
  const [open, setOpen] = useState(null);
  const byG = new Map();
  data.rates.forEach((r) => {
    const p = String(r.product_id || r.product);
    if (!matches(data, p, q) && !(q && String(r.product).toLowerCase().includes(q))) return;
    const g = groupOf(data, p);
    if (!byG.has(g)) byG.set(g, { name: data.products[p]?.name || r.product, ranges: new Map() });
    const R = byG.get(g).ranges;
    if (!R.has(p)) R.set(p, []);
    R.get(p).push(r);
  });
  const groups = [...byG.entries()].map(([g, x]) => [g, x, [...x.ranges.values()].flat()]).sort((a, b) => Math.max(...b[2].map((r) => r.at)) - Math.max(...a[2].map((r) => r.at)));
  exp.current = () => ({ head: ["Product", "Range", "From", "Rate / pair", "Set by", "Why", "Now"], rows: groups.flatMap(([, x]) => [...x.ranges.entries()].flatMap(([p, list]) => list.map((r) => [x.name, rangeName(data, p), dmy(r.at), inr(r.rate), r.by || "", r.reason || "", r.active ? "Current" : "Ended"]))) });
  if (!groups.length) return <Empty title={q ? "No product matches the search" : "No special rates yet"} sub={q ? "" : "Special rates set for this shop show here, with who changed them and why."} />;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] text-slate-500">Every special rate (sub price) this shop has had, newest first. Click a product to see each range and every change: who made it, why, and the days between changes.</p>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
        {groups.map(([g, x, all]) => {
          const isOpen = open === g;
          const cur = all.filter((r) => r.active);
          return (
            <li key={g}>
              <button type="button" onClick={() => setOpen(isOpen ? null : g)} aria-expanded={isOpen} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer">
                {isOpen ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
                <span className="flex-1 min-w-0"><span className="block text-[13px] font-semibold text-slate-800 truncate">{x.name}</span><span className="text-[12px] text-slate-500">{x.ranges.size} {x.ranges.size === 1 ? "range" : "ranges"} · {all.length} {all.length === 1 ? "rate" : "rates"} · last change {dmy(Math.max(...all.map((r) => r.at)))}</span></span>
                <span className="text-[13px] font-semibold text-slate-800">{cur.length ? `${cur.length} special now` : <span className="text-slate-400 font-normal">no special rate now</span>}</span>
              </button>
              {isOpen && [...x.ranges.entries()].map(([p, list]) => (
                <div key={p} className="px-3 pb-3 overflow-x-auto">
                  <div className="text-[12px] font-semibold text-slate-700 py-1">{rangeName(data, p)} {list.find((r) => r.active) ? <span className="text-emerald-700">· {inr(list.find((r) => r.active).rate)} now</span> : null}</div>
                  <table className="w-full min-w-[560px]" style={{ borderCollapse: "collapse" }}>
                    <thead><tr><th className={`${th} text-left`}>From</th><th className={`${th} text-right`}>Rate / pair</th><th className={`${th} text-left`}>Set by</th><th className={`${th} text-left`}>Why</th><th className={`${th} text-right`}>Days to next change</th><th className={`${th} text-left`}>Ended</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {list.map((r, i) => {
                        const newer = list[i - 1];
                        const endAt = r.ended_at || (newer ? newer.at : null);
                        return (
                          <tr key={r._id}>
                            <td className={td}>{dmy(r.at)}</td>
                            <td className={`${td} text-right font-semibold`}>{inr(r.rate)}</td>
                            <td className={td}>{r.by || "—"}</td>
                            <td className={td}>{r.reason || <span className="text-slate-400">—</span>}</td>
                            <td className={`${td} text-right`}>{endAt ? Math.round((endAt - r.at) / DAY) : r.active ? "still on" : "—"}</td>
                            <td className={td}>{r.active ? <span className="text-emerald-700 font-semibold">Current</span> : r.end_reason === "removed" ? `Removed ${dmy(r.ended_at)}${r.ended_by ? ` by ${r.ended_by}` : ""}` : endAt ? `Replaced ${dmy(endAt)}` : "Ended (date not recorded)"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Orders, calls and notes, and rate changes, newest first (also used by Recent interactions).
export const TL_KIND = {
  order: ["Order", ClipboardList],
  call: ["Call", Phone],
  note: ["Note", StickyNote],
  rate: ["Rate change", Tag],
};
export const timelineOf = (data) => {
  const ev = [];
  data.orders.forEach((o) => ev.push({ k: "order", at: o.at, by: "", text: `${o.number} · ${o.type === "parcel" ? "Parcel" : "Stock"} · ${num(o.pieces)} pairs${data.money ? ` · ${inr(o.value)}` : ""}${o.cancelled ? " · cancelled" : ""}`, id: o._id }));
  data.notes.forEach((n) => ev.push({ k: n.type === "Call" ? "call" : "note", at: n.at, by: n.by, text: `${n.type === "Visit" ? "Visit: " : ""}${n.note}${n.next_call_date ? ` · next call ${dm(new Date(n.next_call_date).getTime())}` : ""}` }));
  data.rates.forEach((r) => {
    ev.push({ k: "rate", at: r.at, by: r.by, text: `${r.product}: special rate ${inr(r.rate)}${r.reason ? ` (${r.reason})` : ""}` });
    if (r.end_reason === "removed" && r.ended_at) ev.push({ k: "rate", at: r.ended_at, by: r.ended_by, text: `${r.product}: special rate removed` });
  });
  return ev.sort((a, b) => b.at - a.at);
};

function Timeline({ data }) {
  const [f, setF] = useState("all");
  const [open, setOpen] = useState(null);
  const all = timelineOf(data);
  const cnt = (k) => all.filter((e) => e.k === k).length;
  const list = all.filter((e) => f === "all" || e.k === f);
  const days = [];
  list.forEach((e) => { const k = dayStart(e.at); if (!days.length || days[days.length - 1].k !== k) days.push({ k, e: [] }); days[days.length - 1].e.push(e); });
  const opts = [["all", `Everything (${all.length})`], ...Object.keys(TL_KIND).filter((k) => cnt(k)).map((k) => [k, `${TL_KIND[k][0]}s (${cnt(k)})`])];
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12px] text-slate-500">Everything with this shop in one place. Click a date to see what happened that day.</p>
      <Seg options={opts} value={f} onChange={setF} />
      {days.length === 0 ? <Empty title="Nothing yet" /> : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {days.slice(0, 60).map((d) => {
            const isOpen = open === d.k;
            return (
              <li key={d.k}>
                <button type="button" onClick={() => setOpen(isOpen ? null : d.k)} aria-expanded={isOpen} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer">
                  {isOpen ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
                  <span className="flex-1"><span className="block text-[13px] font-semibold text-slate-800">{dmy(d.k + 60000)}</span><span className="text-[12px] text-slate-500">{[...new Set(d.e.map((e) => TL_KIND[e.k][0]))].join(" · ")}</span></span>
                  <span className="vw-pill" style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>{d.e.length}</span>
                </button>
                {isOpen && (
                  <ul className="px-4 pb-3 space-y-2">
                    {d.e.map((e, i) => {
                      const [label, Icon] = TL_KIND[e.k];
                      return (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="grid place-items-center w-7 h-7 rounded-lg shrink-0" style={{ background: "var(--t-blue-bg)", color: "var(--t-blue-ic)" }}><Icon size={14} /></span>
                          <div className="min-w-0 text-[13px]">
                            <b className="text-slate-800">{label}</b> <span className="text-[12px] text-slate-400">{hhmm(e.at)}{e.by ? ` · ${e.by}` : ""}</span>
                            <div className="text-slate-600 break-words">{e.k === "order" && e.id ? <Link to="/orders/$id" params={{ id: String(e.id) }} className="text-blue-600 hover:underline">{e.text}</Link> : e.text}</div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {days.length > 60 && <p className="text-[11px] text-slate-400">Latest 60 days with activity.</p>}
    </div>
  );
}

export const BH_TABS = [
  ["pattern", "Monthly buying pattern"],
  ["past", "Past purchases"],
  ["repeat", "Repeat orders due"],
  ["rates", "Rate history"],
  ["timeline", "Communication timeline"],
];

// "2026-12-05" (IST) -> ms; end=true -> the end of that day.
const istDay = (v, end = false) => (v ? new Date(`${v}T00:00:00+05:30`).getTime() + (end ? DAY - 1 : 0) : null);

export function BuyingHistory({ data, tab, setTab }) {
  const tabs = BH_TABS.filter(([k]) => k !== "rates" || data.money); // rates are money
  const Body = { pattern: Pattern, past: Past, repeat: Repeat, rates: Rates, timeline: Timeline }[tab] || Pattern;
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const exp = useRef(null);
  const q = search.trim().toLowerCase();
  const range = from && to ? { a: Math.min(istDay(from), istDay(to)), b: Math.max(istDay(from, true), istDay(to, true)) } : null;
  const live = data.orders.filter((o) => !o.cancelled);
  const last = live.slice().sort((a, b) => b.at - a.at)[0];
  const inRange = range ? live.filter((o) => o.at >= range.a && o.at <= range.b) : [];
  const searchable = tab !== "timeline";
  const tabName = (BH_TABS.find(([k]) => k === tab) || BH_TABS[0])[1];
  exp.current = null;
  return (
    <div className="vw-card p-4 sm:p-5" id="buying-history">
      {/* Last purchase and two dates (4 December), the product search and Download · Print (release 1.18). */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-700 mb-3">
        <span><b>Last purchase:</b> {last ? <>{data.money ? `${inr(last.value)} · ` : ""}{dmy(last.at)} · <Link to="/orders/$id" params={{ id: String(last._id) }} className="text-blue-600 hover:underline">{last.number}</Link></> : "none yet"}</span>
        {range && <span className="text-slate-500">Between the dates: <b className="text-slate-800">{inRange.length} orders</b>{data.money ? <> · <b className="text-slate-800">{inr(inRange.reduce((s, o) => s + (o.value || 0), 0))}</b></> : null} · <b className="text-slate-800">{num(inRange.reduce((s, o) => s + (o.pieces || 0), 0))} pairs</b></span>}
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className="text-[12px] text-slate-500">Dates</span>
        <span className="w-36"><DateInput value={from} onChange={setFrom} ariaLabel="From date" noFuture /></span>
        <span className="text-[12px] text-slate-500">to</span>
        <span className="w-36"><DateInput value={to} onChange={setTo} ariaLabel="To date" noFuture /></span>
        {searchable && <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Product name search" aria-label="Product name search" className="h-9 w-52 rounded-lg border border-slate-200 bg-white px-3 text-[13px]" />}
        {(search || from || to) && <button type="button" onClick={() => { setSearch(""); setFrom(""); setTo(""); }} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Clear</button>}
        <span className="flex-1" />
        {searchable && <ExportButton label="Download · Print" title={`${data.customer?.name || "Customer"} · ${tabName}`}
          build={() => ({ ...(exp.current ? exp.current() : { head: [], rows: [] }), sub: [range ? `${from} to ${to}` : "", search ? `Search: ${search}` : ""].filter(Boolean).join(" · ") })} />}
      </div>
      <div className="mb-4 overflow-x-auto"><Seg options={tabs.map(([k, l]) => [k, k === "rates" && data.rates.length ? `${l} (${new Set(data.rates.map((r) => groupOf(data, String(r.product_id)))).size})` : l])} value={tab} onChange={setTab} /></div>
      <Body data={data} q={q} range={range} exp={exp} />
    </div>
  );
}
