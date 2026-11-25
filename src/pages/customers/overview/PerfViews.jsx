// The detailed views under the six Performance cards of the customer page (manual 10.2).
// Each view gets the overview data (orders of 24 months, product-month cells) and works out its
// numbers in the browser. Staff who never see money get pieces instead of amounts.
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { TrendChart, BarsChart, ComboChart } from "@/pages/dashboard/components/Charts";
import { Delta, OrderBadge } from "@/pages/dashboard/parts";
import { inr, inrShort, num } from "@/lib/format";
import {
  DAY, PERIODS, periodRange, periodLabel, live, inRange, totals, change, byMonth, byWeek, monthsBetween, lastMonths, keyOf,
  monthLabel, addMonths, dmy, ist, WEEKDAY, fyOf, productTotals, tsToDateInput, keyStart, keyEnd,
} from "./calc";

export function Seg({ options, value, onChange, small = false }) {
  return (
    <div className="inline-flex flex-wrap gap-1.5" role="group">
      {options.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`${small ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[12px] sm:text-[13px]"} rounded-full font-semibold border cursor-pointer ${value === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

// Period buttons with From / To for Custom dates (both days included).
function PeriodPicker({ value, onChange, custom, setCustom, now }) {
  const [draft, setDraft] = useState(custom || { from: tsToDateInput(now - 30 * DAY), to: tsToDateInput(now) });
  return (
    <div className="flex flex-col gap-2">
      <Seg options={PERIODS} value={value} onChange={onChange} />
      {value === "custom" && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[12px] text-slate-500">From<input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className="block h-9 px-2 rounded-lg border border-slate-200 text-[13px]" /></label>
          <label className="text-[12px] text-slate-500">To<input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className="block h-9 px-2 rounded-lg border border-slate-200 text-[13px]" /></label>
          <button type="button" onClick={() => setCustom(draft)} className="vw-btn-primary h-9 px-4 text-[13px]">Show</button>
        </div>
      )}
    </div>
  );
}

const usePeriod = (now, initial = "6m") => {
  const [period, setPeriod] = useState(initial);
  const [custom, setCustom] = useState(null);
  const range = useMemo(() => periodRange(period, now, custom), [period, now, custom]);
  return { period, setPeriod, custom, setCustom, range, label: periodLabel(period, range) };
};

function Kpi({ label, value, delta, note, tone }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3 bg-white" style={{ borderLeft: `3px solid var(--t-${tone}-ic)` }}>
      <div className="text-[12px] text-slate-500">{label}</div>
      <div className="text-[20px] sm:text-[22px] font-bold text-slate-900 leading-tight">{value}</div>
      {delta !== undefined && <div className="text-[11px] text-slate-500 flex items-center gap-1"><Delta value={delta} /> {note}</div>}
    </div>
  );
}

const Th = ({ children, right }) => <th className={`py-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 ${right ? "text-right" : "text-left"}`}>{children}</th>;
const Td = ({ children, right, bold }) => <td className={`py-2 px-3 text-[13px] ${right ? "text-right tabular-nums" : ""} ${bold ? "font-semibold text-slate-800" : "text-slate-700"}`}>{children}</td>;
function Table({ head, children, foot }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-100">
      <table className="w-full min-w-[480px]" style={{ borderCollapse: "collapse" }}>
        <thead className="bg-slate-50">{head}</thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
        {foot && <tfoot className="bg-slate-50 border-t border-slate-200">{foot}</tfoot>}
      </table>
    </div>
  );
}

// "Nov 26*" when the month is not complete yet.
const mLabel = (k, now, withYear = true) => `${monthLabel(k, withYear)}${k === keyOf(now) ? "*" : ""}`;

// ---------------- Total sales ----------------
export function SalesView({ data, metric }) {
  const { now, money } = data;
  const P = usePeriod(now, "6m");
  const [mode, setMode] = useState("month");
  const orders = live(data.orders);
  const [a, b] = P.range;
  const cur = totals(inRange(orders, a, b));
  const prev = totals(inRange(orders, a - (b - a), a));
  const days = Math.round((b - a) / DAY);
  const useValue = metric === "v" && money;
  const f = useValue ? inr : (v) => num(Math.round(v));
  const s = useValue ? inrShort : (v) => num(Math.round(v));
  const months = byMonth(inRange(orders, a, b), monthsBetween(a, b));
  const weeks = mode === "week" ? byWeek(inRange(orders, a, b), a, b) : [];
  const sum = totals(inRange(orders, a, b));
  return (
    <div className="flex flex-col gap-4">
      <PeriodPicker value={P.period} onChange={P.setPeriod} custom={P.custom} setCustom={P.setCustom} now={now} />
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {money && <Kpi tone="blue" label="Sales" value={inr(cur.value)} delta={change(cur.value, prev.value)} note={`vs the ${days} days before`} />}
        <Kpi tone="green" label="Orders" value={num(cur.n)} delta={change(cur.n, prev.n)} note="" />
        <Kpi tone="purple" label="Pieces" value={num(cur.pieces)} delta={change(cur.pieces, prev.pieces)} note="" />
        <Kpi tone="orange" label={money ? "Avg. order value" : "Pieces per order"} value={money ? inr(cur.aov) : num(Math.round(cur.ppo))} />
      </div>
      <Seg options={[["month", "Month-wise"], ["week", "Week-wise"]]} value={mode} onChange={setMode} />
      {mode === "month" ? (
        <>
          <BarsChart data={months.map((m) => ({ label: mLabel(m.key, now, months.length > 12), value: Math.round(useValue ? m.value : m.pieces), dim: m.key === keyOf(now) }))} fmt={f} short={s} />
          <Table
            head={<tr><Th>Month</Th><Th right>Orders</Th><Th right>Pieces</Th>{money && <Th right>Sales</Th>}{money && <Th right>Avg. order</Th>}</tr>}
            foot={<tr><Td bold>Total</Td><Td right bold>{num(sum.n)}</Td><Td right bold>{num(sum.pieces)}</Td>{money && <Td right bold>{inr(sum.value)}</Td>}{money && <Td right bold>{inr(sum.aov)}</Td>}</tr>}>
            {months.slice().reverse().map((m) => (
              <tr key={m.key}><Td>{monthLabel(m.key, true)}{m.key === keyOf(now) && <span className="block text-[11px] text-slate-400">part of the month</span>}</Td><Td right>{num(m.n)}</Td><Td right>{num(m.pieces)}</Td>{money && <Td right>{inr(m.value)}</Td>}{money && <Td right>{inr(m.aov)}</Td>}</tr>
            ))}
          </Table>
        </>
      ) : (
        <>
          <TrendChart data={weeks.map((w) => ({ label: `${ist(w.start).d}/${ist(w.start).m + 1}`, value: Math.round(useValue ? w.value : w.pieces) }))} fmt={f} short={s} />
          <Table head={<tr><Th>Week starting</Th><Th right>Orders</Th><Th right>Pieces</Th>{money && <Th right>Sales</Th>}</tr>}>
            {weeks.slice().reverse().map((w) => (
              <tr key={w.start}><Td>{dmy(w.start)}</Td><Td right>{num(w.n)}</Td><Td right>{num(w.pieces)}</Td>{money && <Td right>{inr(w.value)}</Td>}</tr>
            ))}
          </Table>
        </>
      )}
    </div>
  );
}

// ---------------- Total orders ----------------
export function OrdersView({ data }) {
  const { now } = data;
  const P = usePeriod(now, "12m");
  const orders = live(data.orders);
  const [a, b] = P.range;
  const months = byMonth(inRange(orders, a, b), monthsBetween(a, b));
  // Financial years in the 24 months of history.
  const fys = [];
  for (let f = fyOf(now); f.end > now - 730 * DAY; f = fyOf(f.start - DAY)) {
    const list = inRange(orders, f.start, Math.min(f.end, now + DAY));
    const nMonths = Math.max(1, monthsBetween(f.start, Math.min(f.end, now + DAY)).length);
    fys.push({ label: f.label, n: list.length, avg: list.length / nMonths, pieces: totals(list).pieces, partial: f.end > now });
    if (fys.length >= 3) break;
  }
  return (
    <div className="flex flex-col gap-4">
      <PeriodPicker value={P.period} onChange={P.setPeriod} custom={P.custom} setCustom={P.setCustom} now={now} />
      <BarsChart data={months.map((m) => ({ label: mLabel(m.key, now, months.length > 12), value: m.n, dim: m.key === keyOf(now) }))} fmt={(v) => `${num(v)} orders`} short={num} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Table head={<tr><Th>Financial year</Th><Th right>Orders</Th><Th right>A month (avg.)</Th><Th right>Pieces</Th></tr>}>
          {fys.map((y) => <tr key={y.label}><Td>{y.label}{y.partial && <span className="text-slate-400"> (so far)</span>}</Td><Td right>{num(y.n)}</Td><Td right>{y.avg.toFixed(1)}</Td><Td right>{num(y.pieces)}</Td></tr>)}
        </Table>
        <Table head={<tr><Th>Month</Th><Th right>Orders</Th><Th right>Pieces</Th>{data.money && <Th right>Avg. order</Th>}</tr>}>
          {months.slice().reverse().map((m) => <tr key={m.key}><Td>{mLabel(m.key, now)}</Td><Td right>{num(m.n)}</Td><Td right>{num(m.pieces)}</Td>{data.money && <Td right>{inr(m.aov)}</Td>}</tr>)}
        </Table>
      </div>
    </div>
  );
}

// ---------------- Average order value ----------------
export function AovView({ data }) {
  const { now, money } = data;
  const P = usePeriod(now, "12m");
  const orders = live(data.orders);
  const [a, b] = P.range;
  const list = inRange(orders, a, b);
  const months = byMonth(list, monthsBetween(a, b));
  const big = list.reduce((m, o) => (!m || (money ? o.value > m.value : o.pieces > m.pieces) ? o : m), null);
  const metric = (m) => (money ? m.aov : m.ppo);
  return (
    <div className="flex flex-col gap-4">
      <PeriodPicker value={P.period} onChange={P.setPeriod} custom={P.custom} setCustom={P.setCustom} now={now} />
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
        <Kpi tone="purple" label={money ? "Avg. order value" : "Pieces per order"} value={money ? inr(totals(list).aov) : num(Math.round(totals(list).ppo))} />
        <Kpi tone="orange" label="Biggest order" value={big ? (money ? inr(big.value) : `${num(big.pieces)} pcs`) : "—"} />
        {big && (
          <div className="rounded-xl border border-slate-200 p-3 bg-white text-[13px] flex flex-col justify-center">
            <Link to="/orders/$id" params={{ id: String(big._id) }} className="font-semibold text-blue-600 hover:underline">{big.number}</Link>
            <span className="text-slate-500">{dmy(big.at)} · {big.type === "parcel" ? "Parcel" : "Stock"} · {num(big.pieces)} pcs</span>
          </div>
        )}
      </div>
      <TrendChart data={months.map((m) => ({ label: mLabel(m.key, now, months.length > 12), value: Math.round(metric(m)) }))} fmt={money ? inr : (v) => `${num(v)} pcs`} short={money ? inrShort : num} />
      <Table head={<tr><Th>Month</Th><Th right>Orders</Th>{money && <Th right>Sales</Th>}<Th right>{money ? "Avg. order" : "Pieces per order"}</Th></tr>}>
        {months.slice().reverse().map((m) => <tr key={m.key}><Td>{mLabel(m.key, now)}</Td><Td right>{num(m.n)}</Td>{money && <Td right>{inr(m.value)}</Td>}<Td right>{money ? inr(m.aov) : num(Math.round(m.ppo))}</Td></tr>)}
      </Table>
    </div>
  );
}

// ---------------- Last order date: the last 20 orders ----------------
export function LastView({ data }) {
  const { money } = data;
  const list = live(data.orders).slice(0, 21); // newest first; one extra for the gap of the 20th
  const rows = list.slice(0, 20).map((o, i) => ({ ...o, gap: list[i + 1] ? Math.round((o.at - list[i + 1].at) / DAY) : null }));
  const gaps = rows.map((r) => r.gap).filter((g) => g !== null);
  const avg = gaps.length ? Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length) : null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-slate-600">{avg === null ? "Not enough orders yet to say how often this shop orders." : <>This shop orders about every <b>{avg} days</b> (last {rows.length} orders).</>}</p>
      <Table head={<tr><Th>#</Th><Th>Date</Th><Th>Day</Th><Th>Order</Th><Th right>Pieces</Th>{money && <Th right>Value</Th>}<Th right>Days since the order before</Th></tr>}>
        {rows.length === 0 && <tr><Td>No orders yet.</Td></tr>}
        {rows.map((o, i) => (
          <tr key={o._id} className="hover:bg-slate-50">
            <Td>{i + 1}</Td><Td>{dmy(o.at)}</Td><Td>{WEEKDAY[ist(o.at).wd]}</Td>
            <Td><Link to="/orders/$id" params={{ id: String(o._id) }} className="font-semibold text-blue-600 hover:underline">{o.number}</Link> <span className="text-slate-400">· {o.type === "parcel" ? "Parcel" : "Stock"}</span></Td>
            <Td right>{num(o.pieces)}</Td>{money && <Td right>{inr(o.value)}</Td>}<Td right>{o.gap === null ? "—" : o.gap}</Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

// ---------------- Top selling products ----------------
export function TopView({ data, metric }) {
  const { now, money, products } = data;
  const P = usePeriod(now, "fy");
  const [n, setN] = useState(10);
  const [by, setBy] = useState(metric === "v" && money ? "v" : "q");
  const keys = monthsBetween(P.range[0], P.range[1]);
  const map = productTotals(data.productMonths, keys);
  const rows = [...map.entries()].map(([p, x]) => ({ p, ...x })).sort((a, b) => (by === "v" ? b.v - a.v : b.q - a.q));
  const total = rows.reduce((s, r) => s + (by === "v" ? r.v : r.q), 0);
  return (
    <div className="flex flex-col gap-4">
      <PeriodPicker value={P.period} onChange={P.setPeriod} custom={P.custom} setCustom={P.setCustom} now={now} />
      <div className="flex flex-wrap gap-2">
        <Seg options={[[10, "Top 10"], [15, "Top 15"], [20, "Top 20"]]} value={n} onChange={setN} />
        {money && <Seg options={[["v", "By amount"], ["q", "By pieces"]]} value={by} onChange={setBy} />}
      </div>
      <p className="text-[12px] text-slate-400">Counted by whole months ({monthLabel(keys[0] || keyOf(now), true)} to {monthLabel(keys[keys.length - 1] || keyOf(now), true)}).</p>
      <Table head={<tr><Th>#</Th><Th>Product</Th><Th right>Pieces</Th>{money && <Th right>Sales</Th>}<Th>Share</Th></tr>}>
        {rows.length === 0 && <tr><Td>No sales in this period.</Td></tr>}
        {rows.slice(0, n).map((r, i) => {
          const share = total ? ((by === "v" ? r.v : r.q) / total) * 100 : 0;
          return (
            <tr key={r.p} className="hover:bg-slate-50">
              <Td>{i + 1}</Td>
              <Td><Link to="/products/$id" params={{ id: r.p }} className="font-semibold text-slate-800 hover:text-blue-600">{products[r.p]?.name || "Product"}</Link></Td>
              <Td right>{num(r.q)}</Td>{money && <Td right>{inr(r.v)}</Td>}
              <Td><div className="flex items-center gap-2 min-w-[120px]"><div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${share}%`, background: "var(--primary-gradient)" }} /></div><span className="text-[12px] text-slate-600 w-10 text-right">{Math.round(share)}%</span></div></Td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}

// ---------------- Sales growth ----------------
// Month on month, quarter on quarter (financial-year quarters, Q1 = Apr–Jun) or year on year.
// No season adjustment (decision 3C).
export function GrowthView({ data, metric }) {
  const { now, money } = data;
  const [mode, setMode] = useState("mom");
  const useValue = metric === "v" && money;
  const orders = live(data.orders);
  const sumIn = (a, b) => { const t = totals(inRange(orders, a, b)); return useValue ? t.value : t.pieces; };
  const thisMonth = keyOf(now);
  let rows = [];
  if (mode === "mom" || mode === "yoy") {
    const keys = lastMonths(thisMonth, 12);
    rows = keys.map((k) => {
      const before = mode === "mom" ? addMonths(k, -1) : addMonths(k, -12);
      return { label: monthLabel(k, true), value: sumIn(keyStart(k), keyEnd(k)), before: sumIn(keyStart(before), keyEnd(before)), beforeLabel: monthLabel(before, true), partial: k === thisMonth };
    });
  } else {
    const f = fyOf(now);
    const qStart = (fy, q) => keyStart(`${fy + (q >= 3 ? 1 : 0)}-${String(((3 + q * 3) % 12) + 1).padStart(2, "0")}`);
    const list = [];
    for (let fy = f.y - 1; fy <= f.y; fy++) for (let q = 0; q < 4; q++) list.push({ fy, q, a: qStart(fy, q), b: qStart(fy + (q === 3 ? 1 : 0), (q + 1) % 4) });
    const upTo = list.filter((x) => x.a <= now).slice(-6);
    rows = upTo.map((x) => {
      const i = list.indexOf(x);
      const prev = list[i - 1];
      return { label: `Q${x.q + 1} ${String(x.fy).slice(2)}–${String(x.fy + 1).slice(2)}`, value: sumIn(x.a, x.b), before: prev ? sumIn(prev.a, prev.b) : 0, beforeLabel: prev ? `Q${prev.q + 1}` : "—", partial: x.b > now };
    });
  }
  const f = useValue ? inr : (v) => `${num(Math.round(v))} pcs`;
  return (
    <div className="flex flex-col gap-4">
      <Seg options={[["mom", "Month on month"], ["qoq", "Quarter on quarter"], ["yoy", "Year on year"]]} value={mode} onChange={setMode} />
      <ComboChart data={rows.map((r) => ({ label: r.label + (r.partial ? "*" : ""), value: Math.round(r.value), before: Math.round(r.before), dim: r.partial }))} fmt={f} short={useValue ? inrShort : num}
        barName="This period" lineName={mode === "yoy" ? "Same month a year before" : mode === "qoq" ? "Quarter before" : "Month before"} />
      <p className="text-[12px] text-slate-400">* not complete yet: its change will look low until it ends. History goes back 24 months, so year on year works for the last 12 months.</p>
      <Table head={<tr><Th>{mode === "qoq" ? "Quarter" : "Month"}</Th><Th right>{useValue ? "Sales" : "Pieces"}</Th><Th right>Compared with</Th><Th right>Change</Th></tr>}>
        {rows.slice().reverse().map((r) => (
          <tr key={r.label}><Td>{r.label}{r.partial && <span className="text-slate-400"> (not complete)</span>}</Td><Td right>{f(r.value)}</Td><Td right>{f(r.before)} <span className="text-slate-400">· {r.beforeLabel}</span></Td><Td right><Delta value={change(r.value, r.before)} /></Td></tr>
        ))}
      </Table>
    </div>
  );
}

const VIEWS = {
  sales: ["Total sales", SalesView],
  orders: ["Total orders", OrdersView],
  aov: ["Avg. order value", AovView],
  last: ["Last 20 orders", LastView],
  top: ["Top selling products", TopView],
  growth: ["Sales growth", GrowthView],
};

// The view opened under the cards, with Amount (₹) / Pieces where money can be shown.
export function PerfPanel({ view, data, name, onClose }) {
  const [metric, setMetric] = useState(data.money ? "v" : "q");
  const [title, View] = VIEWS[view] || [];
  if (!View) return null;
  const hasMetric = data.money && ["sales", "top", "growth"].includes(view);
  return (
    <section className="vw-card p-4 sm:p-5 border-t-2" style={{ borderTopColor: "var(--primary, #2563eb)" }} aria-label={title}>
      <div className="flex items-start gap-3 mb-4">
        <div className="flex-1 min-w-0">
          <h3 className="text-[18px] sm:text-[20px] font-bold text-slate-900">{title}</h3>
          <p className="text-[12px] text-slate-500">{name}</p>
        </div>
        {hasMetric && (
          <select value={metric} onChange={(e) => setMetric(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-200 bg-white text-[13px]" aria-label="Amount or pieces">
            <option value="v">Amount (₹)</option>
            <option value="q">Pieces</option>
          </select>
        )}
        <button type="button" onClick={onClose} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"><X size={15} /> Close</button>
      </div>
      <View data={data} metric={metric} />
    </section>
  );
}

export { OrderBadge };
