// Buying history, the tabs at the bottom of the customer page (manual 10.6): Monthly buying
// pattern, Past purchases, Repeat orders due, Rate history and Communication timeline.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, ClipboardList, Phone, StickyNote, Tag } from "lucide-react";
import { inr, num } from "@/lib/format";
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

// Pieces bought each month, product by product, last 6 months. Darker = more.
function Pattern({ data }) {
  const ms = lastMonths(keyOf(data.now), 6);
  const byP = new Map();
  data.productMonths.forEach((c) => {
    const i = ms.indexOf(c.m);
    if (i < 0) return;
    const row = byP.get(c.p) || ms.map(() => 0);
    row[i] += c.q;
    byP.set(c.p, row);
  });
  const rows = [...byP.entries()].sort((a, b) => b[1].reduce((s, v) => s + v, 0) - a[1].reduce((s, v) => s + v, 0));
  if (!rows.length) return <Empty title="No purchases in the last 6 months" />;
  return (
    <>
      <p className="text-[12px] text-slate-500 mb-2">Pieces bought each month, product by product. Darker = more. Avg / month is over the 5 complete months.</p>
      <div className="overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full min-w-[640px]" style={{ borderCollapse: "collapse" }}>
          <thead className="bg-slate-50"><tr><th className={`${th} text-left`}>Product</th>{ms.map((k, i) => <th key={k} className={`${th} text-right`}>{monthLabel(k)}{i === 5 ? "*" : ""}</th>)}<th className={`${th} text-right`}>Avg / month</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, 25).map(([p, v]) => {
              const mx = Math.max(...v);
              const pr = data.products[p];
              return (
                <tr key={p}>
                  <td className={td}><div className="font-semibold text-slate-800">{pr?.name || "Product"}</div><div className="text-[11px] text-slate-400">{[pr?.lens_type, pr?.coating].filter(Boolean).join(" · ")}</div></td>
                  {v.map((q, i) => (
                    <td key={i} className={`${td} text-right tabular-nums`} style={{ background: q && mx ? `color-mix(in srgb, var(--primary, #2563eb) ${Math.round((q / mx) * 22)}%, transparent)` : undefined }}>{q ? num(q) : "·"}</td>
                  ))}
                  <td className={`${td} text-right font-semibold`}>{num(Math.round(v.slice(0, 5).reduce((s, x) => s + x, 0) / 5))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > 25 && <p className="text-[11px] text-slate-400 mt-1">Top 25 of {rows.length} products.</p>}
    </>
  );
}

// What the shop bought, product / brand / rate wise, for 3, 6 or 12 months.
function Past({ data }) {
  const [by, setBy] = useState("product");
  const [per, setPer] = useState(12);
  const money = data.money;
  const map = productTotals(data.productMonths, lastMonths(keyOf(data.now), per));
  const g = new Map();
  map.forEach((x, p) => {
    if (!x.q) return;
    const pr = data.products[p];
    const k = by === "product" ? pr?.name || "Product" : by === "brand" ? pr?.brand || "Other" : rateBand(x.v / x.q);
    const o = g.get(k) || { q: 0, v: 0, n: 0 };
    o.q += x.q; o.v += x.v; o.n++;
    g.set(k, o);
  });
  const order = RATE_BANDS.map((b) => b[2]);
  const rows = [...g.entries()].sort((a, b) => (by === "rate" ? order.indexOf(a[0]) - order.indexOf(b[0]) : b[1].q - a[1].q));
  const tq = rows.reduce((s, r) => s + r[1].q, 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Seg options={[["product", "Product wise"], ["brand", "Brand wise"], ...(money ? [["rate", "Rate wise"]] : [])]} value={by} onChange={setBy} />
        <Seg options={[[3, "3 months"], [6, "6 months"], [12, "12 months"]]} value={per} onChange={setPer} />
      </div>
      {rows.length === 0 ? <Empty title="No purchases in this period" /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full min-w-[520px]" style={{ borderCollapse: "collapse" }}>
            <thead className="bg-slate-50"><tr>
              <th className={`${th} text-left`}>{by === "product" ? "Product" : by === "brand" ? "Brand" : "Rate per piece"}</th>
              <th className={`${th} text-right`}>Pieces</th><th className={`${th} text-right`}>Share</th>
              {money && <th className={`${th} text-right`}>Value</th>}{money && <th className={`${th} text-right`}>Avg rate / piece</th>}
              {by !== "product" && <th className={`${th} text-right`}>Products</th>}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(([k, o]) => (
                <tr key={k}>
                  <td className={`${td} font-semibold text-slate-800`}>{k}</td>
                  <td className={`${td} text-right tabular-nums`}>{num(o.q)}</td>
                  <td className={`${td} text-right`}>{tq ? Math.round((o.q / tq) * 100) : 0}%</td>
                  {money && <td className={`${td} text-right tabular-nums`}>{inr(o.v)}</td>}
                  {money && <td className={`${td} text-right tabular-nums`}>{inr(o.v / o.q)}</td>}
                  {by !== "product" && <td className={`${td} text-right`}>{o.n}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Stock orders only: products with 3 or more stock orders, and when the next one is expected.
function Repeat({ data }) {
  const rows = repeatDue(data.orders, data.now);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] text-slate-500">Stock orders only. From the gaps between this shop's stock orders of each product (3 or more orders needed), the next order is expected after the usual gap.</p>
      {rows.length === 0 ? <Empty title="Not enough stock orders yet" sub="A product needs 3 or more stock orders from this shop." /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full min-w-[640px]" style={{ borderCollapse: "collapse" }}>
            <thead className="bg-slate-50"><tr>
              <th className={`${th} text-left`}>Product</th><th className={`${th} text-right`}>Stock orders</th><th className={`${th} text-right`}>Usual gap</th>
              <th className={`${th} text-right`}>Usual pieces</th><th className={`${th} text-left`}>Last order</th><th className={`${th} text-left`}>Next expected</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.p}>
                  <td className={`${td} font-semibold text-slate-800`}>{data.products[r.p]?.name || "Product"}</td>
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

// Every special rate the shop has had, newest first, grouped by product.
function Rates({ data }) {
  const [open, setOpen] = useState(null);
  const by = new Map();
  data.rates.forEach((r) => { const k = String(r.product_id || r.product); if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
  const groups = [...by.entries()].sort((a, b) => b[1][0].at - a[1][0].at);
  if (!groups.length) return <Empty title="No special rates yet" sub="Special rates set for this shop show here, with who changed them and why." />;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] text-slate-500">Every special rate (sub price) this shop has had, newest first. Click a product to see each change with who made it, why, and the days between changes.</p>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
        {groups.map(([k, list]) => {
          const cur = list.find((r) => r.active);
          const isOpen = open === k;
          return (
            <li key={k}>
              <button type="button" onClick={() => setOpen(isOpen ? null : k)} aria-expanded={isOpen} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer">
                {isOpen ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
                <span className="flex-1 min-w-0"><span className="block text-[13px] font-semibold text-slate-800 truncate">{list[0].product}</span><span className="text-[12px] text-slate-500">{list.length} {list.length === 1 ? "rate" : "rates"} · last change {dmy(list[0].at)}</span></span>
                <span className="text-[13px] font-semibold text-slate-800">{cur ? `${inr(cur.rate)} now` : <span className="text-slate-400 font-normal">no special rate now</span>}</span>
              </button>
              {isOpen && (
                <div className="px-3 pb-3 overflow-x-auto">
                  <table className="w-full min-w-[560px]" style={{ borderCollapse: "collapse" }}>
                    <thead><tr><th className={`${th} text-left`}>From</th><th className={`${th} text-right`}>Rate / piece</th><th className={`${th} text-left`}>Set by</th><th className={`${th} text-left`}>Why</th><th className={`${th} text-right`}>Days to next change</th><th className={`${th} text-left`}>Ended</th></tr></thead>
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
              )}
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
  data.orders.forEach((o) => ev.push({ k: "order", at: o.at, by: "", text: `${o.number} · ${o.type === "parcel" ? "Parcel" : "Stock"} · ${num(o.pieces)} pcs${data.money ? ` · ${inr(o.value)}` : ""}${o.cancelled ? " · cancelled" : ""}`, id: o._id }));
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

export function BuyingHistory({ data, tab, setTab }) {
  const tabs = BH_TABS.filter(([k]) => k !== "rates" || data.money); // rates are money
  const Body = { pattern: Pattern, past: Past, repeat: Repeat, rates: Rates, timeline: Timeline }[tab] || Pattern;
  return (
    <div className="vw-card p-4 sm:p-5" id="buying-history">
      <div className="mb-4 overflow-x-auto"><Seg options={tabs.map(([k, l]) => [k, k === "rates" && data.rates.length ? `${l} (${new Set(data.rates.map((r) => String(r.product_id))).size})` : l])} value={tab} onChange={setTab} /></div>
      <Body data={data} />
    </div>
  );
}
