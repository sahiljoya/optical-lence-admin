// Dashboard › Sales Intelligence (manual 6.3) and the salesperson's home (6.4).
// Period 1 / 3 / 6 months, 1 year or custom; Compare with the period just before, the same months
// last year, or custom dates. The sentence under the period names both date ranges and their months;
// every growth figure on the page uses that comparison.
// A salesperson (and an account manager) also gets "Open a customer dashboard" and "My target".
import { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { Loader2, X } from "lucide-react";
import { salesIntelService } from "@/services/salesIntelService";
import { customerService } from "@/services/customerService";
import { inr, inrShort, num } from "@/lib/format";
import { currentUser } from "@/lib/roles";
import { notify } from "@/lib/notify";
import { getItem, setItem } from "@/services/storage";
import { DateInput } from "@/components/common/DateInput";
import { ExportButton } from "@/components/common/ExportChooser";
import { useSort, SortTh } from "@/components/common/SortTh";
import { BarsChart, GroupBars, BarList } from "./components/Charts";

const TABS = [
  ["number", "1. Sales by Number"],
  ["customer", "2. Sales by Customer"],
  ["orders", "3. Sales by Orders"],
  ["product", "4. Sales by Product"],
  ["credit", "5. Credit & Receivables"],
];
const PERIODS = [["1", "1 Month"], ["3", "3 Months"], ["6", "6 Months"], ["12", "1 Year"], ["c", "Custom"]];
const CMPS = [["prev", "The period just before (same length)"], ["ly", "The same months last year"], ["c", "Custom dates"]];
const selectCls = "h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer";
const btn = (on) => `h-9 px-3 rounded-lg text-[13px] font-semibold border ${on ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`;
// L = lakh, C = crore (manual 5.7)
const lc = (v) => (v >= 1e7 ? `${(v / 1e7).toFixed(1)}C` : `${(v / 1e5).toFixed(1)}L`);
const STORE = "si_state";

// "↑ 3.2% vs 4 months before (May, Jun, Jul, Aug)"
function Delta({ cur, prev, txt }) {
  if (!prev) return <div className="text-[11px] text-slate-400">New / no comparison base</div>;
  const x = ((cur - prev) / prev) * 100;
  const up = x >= 0;
  return <div className="text-[12px] font-bold" style={{ color: up ? "var(--up)" : "var(--down)" }}>{up ? "↑" : "↓"} {Math.abs(x).toFixed(1)}% vs {txt}</div>;
}

function Kpi({ label, value, children, onClick, active }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} className={`vw-card p-4 text-left ${onClick ? "hover:shadow-md cursor-pointer" : ""}`} style={active ? { boxShadow: "0 0 0 2px var(--c-d1)" } : undefined}>
      <div className="text-[12px] text-slate-500 font-medium">{label}</div>
      <div className="text-[22px] font-bold text-slate-900 leading-tight">{value}</div>
      <div className="mt-1 space-y-0.5">{children}</div>
    </Tag>
  );
}

function Panel({ title, sub, right, children }) {
  return (
    <div className="vw-card p-4 flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-slate-800">{title}</div>
          {sub && <div className="text-[12px] text-slate-400">{sub}</div>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

// A plain list with sorting and Print / Excel / PDF.
function DetailTable({ title, head, rows, note, onClose, money = [] }) {
  const getters = useMemo(() => Object.fromEntries(head.map((h, i) => [h, (r) => r[i]])), [head]);
  const { sorted, sortProps } = useSort(rows, `si-${title}`, getters);
  return (
    <div className="vw-card p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <b className="text-[14px] text-slate-800 flex-1">{title}</b>
        <ExportButton title={title} build={() => ({ head, rows: rows.map((r) => r.map((v, i) => (money.includes(i) && typeof v === "number" ? inr(v) : v))) })} label="Excel · PDF · Print" />
        <button type="button" onClick={onClose} className="h-8 px-3 rounded-lg border border-slate-200 text-[12px] font-semibold text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1"><X size={13} /> Close</button>
      </div>
      <div className="overflow-auto max-h-[420px] border border-slate-100 rounded-lg">
        <table className="w-full text-[13px]">
          <thead className="bg-slate-50 sticky top-0">
            <tr>{head.map((h) => <SortTh key={h} {...sortProps(h)} className="text-left px-3 py-2 text-[12px] text-slate-500 font-semibold">{h}</SortTh>)}</tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr><td colSpan={head.length} className="text-center py-6 text-slate-400">Data not available. No source records for the selected dates.</td></tr>
            ) : sorted.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                {r.map((v, j) => <td key={j} className={`px-3 py-1.5 ${money.includes(j) ? "text-right tabular-nums" : ""}`}>{money.includes(j) && typeof v === "number" ? inr(v) : v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <div className="text-[11px] text-slate-400">{note}</div>}
    </div>
  );
}

// ---------- 6.4: Open a customer dashboard ----------
function CustomerSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState([]);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setHits([]); return; }
    let alive = true;
    const t = setTimeout(() => {
      customerService.pickShops({ search: text, limit: 8 })
        .then((r) => { if (alive) setHits(r.data?.list || []); })
        .catch(() => { if (alive) setHits([]); });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  return (
    <div className="vw-card p-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <b className="text-[14px] text-slate-800">Open a customer dashboard</b>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Shop name, city or code" className="h-9 w-full max-w-[320px] rounded-lg border border-slate-200 px-3 text-[13px]" aria-label="Open a customer dashboard" />
      </div>
      {hits.length > 0 && (
        <table className="w-full text-[13px]">
          <tbody>
            {hits.map((c) => (
              <tr key={c._id} className="border-t border-slate-100 cursor-pointer hover:bg-slate-50" onClick={() => navigate({ to: "/customer/$id", params: { id: String(c._id) } })}>
                <td className="px-2 py-1.5 font-semibold text-slate-800">{c.company_name || c.name}</td>
                <td className="px-2 py-1.5 text-slate-500">{c.city}</td>
                <td className="px-2 py-1.5 text-slate-400">{c.customer_code}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------- 6.4: My target ----------
function MyTarget() {
  const [t, setT] = useState(null);
  const [open, setOpen] = useState(false);
  const [amt, setAmt] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => salesIntelService.myTarget().then((r) => setT(r.data || null)).catch(() => setT(null));
  useEffect(() => { load(); }, []);
  const save = async () => {
    const a = Number(String(amt).replace(/[₹,\s]/g, ""));
    if (!(a > 0)) return notify.error("Type the target");
    setSaving(true);
    try {
      const r = await salesIntelService.setMyTarget(a);
      setT(r.data || null);
      setOpen(false);
      notify.success("Saved and logged");
    } catch (e) {
      notify.error(e.message || "Could not save your target.");
    } finally { setSaving(false); }
  };
  if (!t) return null;
  return (
    <>
      <div className="vw-card p-4 flex flex-wrap items-center gap-3">
        <b className="text-[14px] text-slate-800">My target · {t.monthLabel}</b>
        {t.target ? (
          <>
            <span className="text-[13px] text-slate-700">{inr(t.sales)} of {inr(t.target)} ({t.pct}%)</span>
            <div className="flex-1 min-w-[140px] h-[9px] rounded-full bg-slate-100 overflow-hidden"><div className="h-full" style={{ width: `${t.pct}%`, background: "var(--up)" }} /></div>
            {t.by === "system" && <span className="text-[12px] text-slate-400">Raised by the system from {inr(t.from)}</span>}
          </>
        ) : <span className="text-[12px] text-slate-400">Not set yet</span>}
        <button type="button" className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50" onClick={() => { setAmt(t.target ? String(t.target) : ""); setOpen(true); }}>
          {t.target ? "Change" : "Set my target"}
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
          <div className="vw-card w-full max-w-[420px] p-5 flex flex-col gap-3" role="dialog" aria-modal="true" aria-label={`My target for ${t.monthLabel}`}>
            <div>
              <h2 className="text-[17px] font-bold text-slate-900">My target for {t.monthLabel}</h2>
              <p className="text-[13px] text-slate-500">One figure for the month. When you reach it, the system sets a higher one (+{t.step}% for now) and logs it.</p>
            </div>
            <label className="flex flex-col gap-1 text-[12px] text-slate-500" data-kbnav>
              Sales target ₹ *
              <input autoFocus value={amt} onChange={(e) => setAmt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} inputMode="numeric" className="h-10 rounded-lg border border-slate-200 px-3 text-[14px] text-slate-800" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="h-9 px-4 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-600" onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className="vw-btn-primary h-9 px-4 text-[13px]" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// From month – to month (Custom on a graph, manual 6.7).
function MonthRange({ from, to, setFrom, setTo }) {
  const now = new Date().toISOString().slice(0, 7);
  const cls = "h-9 rounded-lg border border-slate-200 bg-white px-2 text-[13px] text-slate-700";
  return (
    <span className="inline-flex items-center gap-1 text-[12px] text-slate-500">
      From <input type="month" value={from} max={to || now} onChange={(e) => setFrom(e.target.value)} className={cls} aria-label="From month" />
      to <input type="month" value={to} min={from || undefined} max={now} onChange={(e) => setTo(e.target.value)} className={cls} aria-label="To month" />
    </span>
  );
}

// ---------- 1. Sales by Number ----------
function SalesByNumber({ q, onPeriod }) {
  const [d, setD] = useState(null);
  const [years, setYears] = useState("2");
  const [yf, setYf] = useState("");
  const [yt, setYt] = useState("");
  const [mt, setMt] = useState("12");
  const [mtf, setMtf] = useState("");
  const [mtt, setMtt] = useState("");
  const [aovType, setAovType] = useState("all");
  // Graph periods of their own (manual 6.7): asked only when complete.
  const extra = useMemo(() => ({
    years, ...(years === "c" ? { yf, yt } : {}),
    mt, ...(mt === "c" ? { mtf, mtt } : {}),
  }), [years, yf, yt, mt, mtf, mtt]);
  const [det, setDet] = useState("");
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    let alive = true;
    // The last figures stay on screen while new ones load, so the period chips and month boxes stay usable.
    if ((years === "c" && !(yf && yt)) || (mt === "c" && !(mtf && mtt))) return undefined;
    salesIntelService.number({ ...q, ...extra }).then((r) => { if (alive) { setD(r.data || null); onPeriod?.(r.data?.period?.sentence || ""); } }).catch((e) => notify.error(e.message || "Could not load Sales by Number."));
    return () => { alive = false; };
  }, [q, extra, onPeriod]);

  useEffect(() => {
    if (!det) { setDetail(null); return; }
    let alive = true;
    setDetail({ loading: true });
    const call = det === "bycust" ? salesIntelService.byCustomer(q) : salesIntelService.component(det, q);
    call.then((r) => { if (alive) setDetail(r.data || null); }).catch((e) => { if (alive) { setDetail(null); notify.error(e.message || "Could not load the detail."); } });
    return () => { alive = false; };
  }, [det, q]);
  const toggle = (k) => setDet((x) => (x === k ? "" : k));

  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const P = d.period;
  const aovTile = (x, word) => (
    <>
      <Delta cur={x.cur.aov} prev={x.prev.aov} txt={P.prevTxt} />
      <div className="text-[11px] text-slate-500">{num(x.cur.n)} {word} orders · previous {inr(Math.round(x.prev.aov))} ({num(x.prev.n)} orders)</div>
      <div className="text-[11px] text-slate-400">{P.monthsTxt}</div>
    </>
  );
  const g = d.orderGrowth.change;
  const curMonths = P.ks.length, prevMonths = P.pk.length;

  let detailBox = null;
  if (detail?.loading) detailBox = <div className="vw-card p-6 text-center text-[13px] text-slate-400"><Loader2 size={14} className="animate-spin inline" /> Loading…</div>;
  else if (det === "bycust" && detail?.rows) {
    detailBox = (
      <DetailTable
        title={`Sales by customer · ${detail.rows.length} customers`}
        head={["Customer", "City", "Sales", "Previous", "Change"]}
        rows={detail.rows.map((r) => [r.shop, r.city, r.sales, r.prev, r.change === null ? "New" : `${r.change >= 0 ? "+" : ""}${r.change.toFixed(1)}%`])}
        money={[2, 3]}
        onClose={() => setDet("")}
      />
    );
  } else if (det === "other") {
    detailBox = <DetailTable title="Others & packaging · detail" head={["Date", "Customer", "Invoice", "Description", "Amount"]} rows={[]} note="Data not available: the ERP does not record other charges or packaging on invoices yet. Nothing is shown rather than made up." onClose={() => setDet("")} />;
  } else if (det && detail?.head) {
    const t = { gst: "GST billing · detail", freight: "Freight · detail", disc: "Discount · credit notes in the period" }[det];
    detailBox = <DetailTable title={t} head={detail.head} rows={detail.rows} note={detail.note} money={[detail.head.indexOf("Amount")]} onClose={() => setDet("")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[18px] font-bold text-slate-900">Sales by Number</h2>
        <p className="text-[12px] text-slate-500">Financial sales, average order values, GST and billing adjustments</p>
      </div>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Total sales" value={inrShort(d.totalSales.value)} onClick={() => toggle("bycust")} active={det === "bycust"}>
          <Delta cur={d.totalSales.value} prev={d.totalSales.prev} txt={P.prevTxt} />
          <div className="text-[11px] text-slate-400">{P.monthsTxt}</div>
        </Kpi>
        <Kpi label="Bulk average order" value={inr(Math.round(d.bulkAov.cur.aov))}>{aovTile(d.bulkAov, "bulk")}</Kpi>
        <Kpi label="Courier average order" value={inr(Math.round(d.courierAov.cur.aov))}>{aovTile(d.courierAov, "courier")}</Kpi>
        <Kpi label="Order growth rate" value={g === null ? "—" : `${g >= 0 ? "+" : ""}${g.toFixed(1)}%`}>
          <div className="text-[11px] text-slate-500">{num(d.orderGrowth.cur)} orders vs {num(d.orderGrowth.prev)}{curMonths !== prevMonths ? ` (${curMonths} vs ${prevMonths} months)` : ""}</div>
        </Kpi>
      </div>

      {det === "bycust" && detailBox}

      {/* Full width with their own Print · PDF · Excel (manual 6.7, 6.8). */}
      <Panel
        title="Monthly sales trend"
        sub={`${d.monthly.length} month${d.monthly.length === 1 ? "" : "s"} · ${d.monthly[0]?.label || ""} – ${d.monthly[d.monthly.length - 1]?.label || ""}`}
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            {[["1", "1M"], ["3", "3M"], ["6", "6M"], ["7", "7M"], ["8", "8M"], ["12", "12M"], ["c", "Custom"]].map(([k, l]) => <button key={k} type="button" className={btn(mt === k)} onClick={() => setMt(k)}>{l}</button>)}
            {mt === "c" && <MonthRange from={mtf} to={mtt} setFrom={setMtf} setTo={setMtt} />}
            <ExportButton title="Monthly sales trend" build={() => ({ head: ["Month", "Sales"], rows: d.monthly.map((m) => [m.label, inr(m.value)]) })} label="Print · PDF · Excel" />
          </div>
        }
      >
        <div className="overflow-x-auto"><div style={{ minWidth: Math.max(600, d.monthly.length * 70) }}>
          <BarsChart data={d.monthly.map((m) => ({ label: m.label, value: m.value }))} fmt={(v) => inr(v)} short={(v) => inrShort(v)} height={260} strong />
        </div></div>
      </Panel>

      <Panel
        title="Average order value"
        sub={`Month by month: each month of this period beside the same month of the period compared with (${P.monthsTxt})`}
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            {[["all", "All orders"], ["bulk", "Bulk"], ["parcel", "Courier"]].map(([k, l]) => <button key={k} type="button" className={btn(aovType === k)} onClick={() => setAovType(k)}>{l}</button>)}
            <ExportButton title={`Average order value · ${{ all: "All orders", bulk: "Bulk", parcel: "Courier" }[aovType]}`} build={() => ({ head: ["Month", "Average order", "Compared month", "Average order (compared)"], rows: d.aovMonthly.map((m) => [m.label, inr(m.cur[aovType]), m.prevLabel, inr(m.prev[aovType])]) })} label="Print · PDF · Excel" />
          </div>
        }
      >
        <div className="overflow-x-auto"><div style={{ minWidth: Math.max(600, d.aovMonthly.length * 90) }}>
          <GroupBars
            data={d.aovMonthly.map((m) => ({ label: `${m.label} vs ${m.prevLabel}`, cur: m.cur[aovType], prev: m.prev[aovType] }))}
            series={[{ key: "prev", name: "Compared with", tone: "c-d5" }, { key: "cur", name: "This period", tone: "c-d1" }]}
            fmt={(v) => inr(v)}
            short={(v) => inrShort(v)}
            valueLabel={(v) => inrShort(v)}
            height={260}
            strong
          />
        </div></div>
      </Panel>

      <Panel
        title="Year-wise sales trend"
        sub={d.years.custom ? "Custom months, one series per year" : "Monthly columns, one series per year"}
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            {[["2", "Last 2 years"], ["3", "Last 3 years"], ["c", "Custom"]].map(([k, l]) => <button key={k} type="button" className={btn(years === k)} onClick={() => setYears(k)}>{l}</button>)}
            {years === "c" && <MonthRange from={yf} to={yt} setFrom={setYf} setTo={setYt} />}
            <ExportButton title="Year-wise sales trend" build={() => ({ head: ["Month", ...d.years.series.map((x) => String(x.year))], rows: d.years.labels.map((l, i) => [l, ...d.years.series.map((x) => (x.values[i] == null ? "" : inr(x.values[i])))]) })} label="Print · PDF · Excel" />
          </div>
        }
      >
        <div className="overflow-x-auto"><div style={{ minWidth: 760 }}>
          <GroupBars
            data={d.years.labels.map((l, i) => Object.fromEntries([["label", l], ...d.years.series.map((x) => [`y${x.year}`, x.values[i]])]))}
            series={d.years.series.map((x, i, A) => ({ key: `y${x.year}`, name: String(x.year), tone: i === A.length - 1 ? "c-d2" : i === A.length - 2 ? "c-d1" : "c-d5" }))}
            fmt={(v) => inr(v)}
            short={(v) => inrShort(v)}
            valueLabel={lc}
            height={280}
            strong
          />
        </div></div>
        <div className="text-[11px] text-slate-400">Labels: L = lakh, C = crore.</div>
      </Panel>

      <Panel
        title="GST billing · with total sales"
        sub={`GST ${inrShort(d.gstMonthly.reduce((a, m) => a + m.value, 0))} charged on total sales of ${inrShort(d.gstMonthly.reduce((a, m) => a + m.sales, 0))} (invoices of the last 12 months)`}
        right={<ExportButton title="GST billing with total sales" build={() => ({ head: ["Month", "Total sales (before GST)", "GST"], rows: d.gstMonthly.map((m) => [m.label, inr(m.sales), inr(m.value)]) })} label="Print · PDF · Excel" />}
      >
        <div className="overflow-x-auto"><div style={{ minWidth: 760 }}>
          <GroupBars
            data={d.gstMonthly.map((m) => ({ label: m.label, sales: m.sales, gst: m.value }))}
            series={[{ key: "sales", name: "Total sales", tone: "c-d1" }, { key: "gst", name: "GST", tone: "c-d2" }]}
            fmt={(v) => inr(v)}
            short={(v) => inrShort(v)}
            valueLabel={(v) => inrShort(v)}
            height={260}
            strong
          />
        </div></div>
      </Panel>

      <div className="grid gap-4 grid-cols-1">
        <Panel title="Billing components" sub="Click a component for the customer and invoice detail">
          <div className="grid grid-cols-2 gap-2">
            {[
              ["gst", "GST billing", inrShort(d.components.gst), null],
              ["freight", "Freight", inrShort(d.components.freight), null],
              ["disc", "Discount", inrShort(d.components.discount), "credit notes only"],
              ["other", "Others & packaging", "—", "Not recorded yet"],
            ].map(([k, l, v, s]) => (
              <button key={k} type="button" onClick={() => toggle(k)} className="text-left rounded-xl border border-slate-100 bg-slate-50 hover:bg-slate-100 p-3" style={det === k ? { boxShadow: "0 0 0 2px var(--c-d1)" } : undefined}>
                <div className="text-[12px] text-slate-500">{l}</div>
                <div className="text-[18px] font-bold text-slate-800">{v}</div>
                {s && <div className="text-[11px] text-slate-400">{s}</div>}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-400">GST invoiced to customers, GST recovered, input tax credit and GST actually paid to the government are separate figures and are reconciled separately. Customer GST billing is not money deposited with the government.</div>
        </Panel>
      </div>
      {det && det !== "bycust" && detailBox}
    </div>
  );
}

// ---------- 2. Sales by Customer (manual 6.3, 6.7, 6.8; laid out as the simulator) ----------
const pctTxt = (p) => (p === null || p === undefined ? "New" : `${p >= 0 ? "+" : ""}${p.toFixed(1)}%`);
function SiTable({ head, rows, maxH = 420 }) {
  return (
    <div className="overflow-auto rounded-lg border border-slate-100" style={{ maxHeight: maxH }}>
      <table className="w-full text-[12.5px]">
        <thead className="sticky top-0 bg-slate-50 z-10">
          <tr>{head.map((h, i) => <th key={i} className="px-2.5 py-2 text-left font-semibold text-slate-500 whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((r, i) => (
            <tr key={i} className="border-t border-slate-100" style={r._style}>{r.map((x, j) => <td key={j} className="px-2.5 py-1.5 whitespace-nowrap">{x}</td>)}</tr>
          )) : (
            <tr><td colSpan={head.length} className="px-3 py-6 text-center text-slate-400"><b className="block text-slate-500">Data not available</b>No source records for the selected dates.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
const ShopLink = ({ id, name }) => <Link to="/customer/$id" params={{ id: String(id) }} className="font-semibold text-blue-600 hover:underline">{name}</Link>;
const LedgerBtn = ({ id }) => (["admin", "accounts", "account_manager"].includes(currentUser()?.role?.name)
  ? <Link to="/customer/$id" params={{ id: String(id) }} search={{ panel: "ledger" }} className="h-7 px-2.5 inline-flex items-center rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50">Ledger</Link>
  : null);
// The 1 Month / 3 Months / 6 Months / 1 Year / Custom dates bar a list has of its own (manual 6.8).
function OwnPeriod({ v, set }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[12px] text-slate-400">Period</span>
      {[["1", "1 Month"], ["3", "3 Months"], ["6", "6 Months"], ["12", "1 Year"], ["c", "Custom dates"]].map(([k, l]) => (
        <button key={k} type="button" className={btn(v.k === k)} onClick={() => set({ ...v, k })}>{l}</button>
      ))}
      {v.k === "c" && (
        <>
          <span className="text-[12px] text-slate-500">From</span><DateInput value={v.f || ""} onChange={(f) => set({ ...v, f })} noFuture ariaLabel="From" />
          <span className="text-[12px] text-slate-500">To</span><DateInput value={v.t || ""} onChange={(t) => set({ ...v, t })} noFuture min={v.f || undefined} ariaLabel="To" />
        </>
      )}
    </div>
  );
}

function SalesByCustomer({ q, onPeriod }) {
  const [d, setD] = useState(null);
  const [gp, setGp] = useState({ k: "3" });
  const [dp, setDp] = useState({ k: "3" });
  const [det, setDet] = useState(""); // "actc" or a group: Growing / Stable / Declining
  const [rk, setRk] = useState("top");
  const [geo, setGeo] = useState("cities");
  const [geoSel, setGeoSel] = useState("");
  const [stable, setStable] = useState("");
  const [reload, setReload] = useState(0);

  const own = useMemo(() => {
    const o = { g: gp.k, dl: dp.k };
    if (gp.k === "c") { o.gf = gp.f; o.gt = gp.t; }
    if (dp.k === "c") { o.dlf = dp.f; o.dlt = dp.t; }
    return o;
  }, [gp, dp]);
  useEffect(() => {
    if ((gp.k === "c" && !(gp.f && gp.t)) || (dp.k === "c" && !(dp.f && dp.t))) return undefined;
    let alive = true;
    salesIntelService.customerTab({ ...q, ...own }).then((r) => {
      if (!alive) return;
      setD(r.data || null);
      setStable(String(r.data?.stable_pct ?? ""));
      onPeriod?.(r.data?.period?.sentence || "");
    }).catch((e) => notify.error(e.message || "Could not load Sales by Customer."));
    return () => { alive = false; };
  }, [q, own, onPeriod, reload]);

  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const R = d.rows;
  const grp = (g) => R.filter((x) => x.g === g);
  const ranked = R.filter((x) => x.a > 0).sort((a, b) => b.a - a.a);
  const rl = rk === "top" ? ranked.slice(0, 40) : ranked.slice(-40).reverse();
  const tot = R.reduce((s, x) => s + x.a, 0) || 1;
  const G = {};
  R.forEach((x) => { const k = geo === "cities" ? `${x.city}|${x.state}` : x.state; const g = (G[k] = G[k] || { s: 0, n: 0 }); g.s += x.a; g.n += 1; });
  const geoRows = Object.entries(G).sort((a, b) => b[1].s - a[1].s);
  const [selCity, selState] = geoSel.split("|");
  const parties = geoSel ? R.filter((x) => (geo === "cities" ? x.city === selCity && x.state === (selState || "") : x.state === selCity)).sort((a, b) => b.a - a.a) : [];
  const saveStable = async () => {
    try { await salesIntelService.setStable(stable); notify.success("Saved"); setReload((n) => n + 1); }
    catch (e) { notify.error(e.message || "Could not save."); }
  };
  const list = det && det !== "actc" ? grp(det).sort((a, b) => (b.p || 0) - (a.p || 0)) : [];
  const kpiCls = () => "vw-card p-4 text-left hover:shadow-md cursor-pointer";
  const toggle = (k) => setDet((x) => (x === k ? "" : k));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[18px] font-bold text-slate-900">Sales by Customer</h2>
        <p className="text-[12px] text-slate-500">Customer activity, sales-value ranking, percentage growth and account review</p>
      </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Active customers" value={num(d.active.length)} onClick={() => toggle("actc")} active={det === "actc"}>
          <div className="text-[11px] text-slate-400">At least one order this month + an outstanding balance · click for the list</div>
        </Kpi>
        {["Growing", "Stable", "Declining"].map((g) => (
          <button key={g} type="button" onClick={() => toggle(g)} className={kpiCls()} style={det === g ? { boxShadow: "0 0 0 2px var(--c-d1)" } : undefined}>
            <div className="text-[12px] text-slate-500 font-medium">{g} customers</div>
            <div className="text-[22px] font-bold leading-tight" style={{ color: g === "Growing" ? "var(--up)" : g === "Declining" ? "var(--down)" : undefined }}>{num(grp(g).length)}</div>
            <div className="text-[11px] text-slate-400">Click to view all {g.toLowerCase()} customers</div>
          </button>
        ))}
      </div>

      {det === "actc" && (
        <Panel title={`Active customers · ${d.active.length}`} sub={`Orders in ${d.month} and money still owed`}
          right={<div className="flex gap-1.5"><ExportButton title={`Active customers ${d.month}`} build={() => ({ head: ["Customer", "City", "Orders this month", "Outstanding", "Salesperson"], rows: d.active.map((c) => [c.name, c.city, c.orders, inr(c.out), c.sp]) })} label="Excel · PDF · Print" /><button type="button" className={btn(false)} onClick={() => setDet("")}>Close</button></div>}>
          <SiTable head={["Customer", "City", "Orders this month", "Outstanding", "Salesperson"]} rows={d.active.map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, c.city, c.orders, inr(c.out), c.sp])} />
        </Panel>
      )}

      <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-[12px] text-slate-600 flex flex-wrap items-center gap-1">
        Active = at least one order in the current month AND money still owed. Growing / Stable / Declining compare this period with the one before; stable = within ±{d.stable_pct}%
        {d.can_set_stable ? (
          <span className="inline-flex items-center gap-1">(change: <input value={stable} onChange={(e) => setStable(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveStable()} onBlur={() => String(d.stable_pct) !== stable && saveStable()} inputMode="decimal" className="w-14 h-7 rounded border border-slate-200 px-1.5 text-[12px]" aria-label="Stable band %" />%)</span>
        ) : " (owners can change it)"}. Shops that bought nothing in either period are not counted.
      </div>

      {det && det !== "actc" && (
        <Panel title={`${det} customers`} sub={`${list.length} customers · click a name to open it`}
          right={<ExportButton title={`${det} customers`} build={() => ({ head: ["Customer", "City", "Current sales", "Previous sales", "Change %", "Orders", "Grade"], rows: list.map((x) => [x.name, x.city, inr(x.a), inr(x.b), pctTxt(x.p), x.n, x.grade]) })} label="Download displayed list · Excel · PDF · Print" />}>
          <SiTable head={["Customer", "Current sales", "Previous sales", "Change", "Orders", "Grade"]} rows={list.map((x) => [<ShopLink key="n" id={x._id} name={x.name} />, inr(x.a), inr(x.b), pctTxt(x.p), x.n, x.grade])} />
        </Panel>
      )}

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Panel title="Customer sales value ranking" sub="Top 40 / Bottom 40 by sales amount">
          <div className="flex gap-1.5">{[["top", "Top 40"], ["bottom", "Bottom 40"]].map(([k, l]) => <button key={k} type="button" className={btn(rk === k)} onClick={() => setRk(k)}>{l}</button>)}</div>
          <SiTable head={["Rank", "Customer", "Sales", "Change"]} rows={rl.map((x, i) => [i + 1, <ShopLink key="n" id={x._id} name={x.name} />, inr(x.a), pctTxt(x.p)])} />
          <div><ExportButton title={`Customer sales value ranking · ${rk === "top" ? "Top 40" : "Bottom 40"}`} build={() => ({ head: ["Rank", "Customer", "City", "Sales", "Change"], rows: rl.map((x, i) => [i + 1, x.name, x.city, inr(x.a), pctTxt(x.p)]) })} label="Excel · PDF · Print" /></div>
        </Panel>
      </div>

      <Panel title="Customer growth percentage · Top 40" sub={`Ranked by % change, not by amount · ${d.growth.txt} compared with ${d.growth.ptxt} (the same number of months just before)`}>
        <OwnPeriod v={gp} set={setGp} />
        <div>
          <SiTable maxH={520} head={["Rank", "Customer", "Current", "Previous", "Growth", ...d.growth.months]} rows={d.growth.list.map((x, i) => [i + 1, <ShopLink key="n" id={x._id} name={x.name} />, inr(x.cur), inr(x.prev), pctTxt(x.p), ...x.months.map((v) => inrShort(v))])} />
        </div>
        <div><ExportButton title={`Customer growth % · Top 40 · ${d.growth.txt} vs ${d.growth.ptxt}`} build={() => ({ head: ["Rank", "Customer", "Current", "Previous", "Growth", ...d.growth.months], rows: d.growth.list.map((x, i) => [i + 1, x.name, inr(x.cur), inr(x.prev), pctTxt(x.p), ...x.months.map((v) => inr(v))]) })} label="Download Top 40 growth list · Excel · PDF · Print" /></div>
      </Panel>

      <Panel title="Customer geography · all cities and states" sub="Every distinct city and state in the customer master, with sales in the period">
        <div className="flex gap-1.5">{[["cities", "Cities"], ["states", "States"]].map(([k, l]) => <button key={k} type="button" className={btn(geo === k)} onClick={() => { setGeo(k); setGeoSel(""); }}>{l}</button>)}</div>
        <SiTable
          head={geo === "cities" ? ["#", "City", "State / UT", "Customers", "Sales", "Share"] : ["#", "State / UT", "Customers", "Sales", "Share"]}
          rows={geoRows.map(([k, g], i) => {
            const [a, b] = k.split("|");
            const pick = <button key="g" type="button" className="font-bold text-blue-600 hover:underline" onClick={() => setGeoSel((x) => (x === k ? "" : k))}>{a || "—"}</button>;
            const row = geo === "cities" ? [i + 1, pick, b || "—", g.n, inr(g.s), `${((g.s / tot) * 100).toFixed(1)}%`] : [i + 1, pick, g.n, inr(g.s), `${((g.s / tot) * 100).toFixed(1)}%`];
            if (geoSel === k) row._style = { background: "var(--soft-bg)" };
            return row;
          })}
        />
      </Panel>

      {geoSel && (
        <Panel title={`Parties in ${selCity || "—"}`} sub={`${parties.length} ${parties.length === 1 ? "party" : "parties"} · sales in the period · click a name for the dashboard`}>
          <SiTable head={["Customer", "City", "Salesperson", "Sales", "Outstanding", ""]} rows={parties.map((x) => [<ShopLink key="n" id={x._id} name={x.name} />, x.city, x.sp, inr(x.a), inr(x.out), <LedgerBtn key="l" id={x._id} />])} />
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-[13px] text-slate-800 flex-1">Total · {parties.length} {parties.length === 1 ? "party" : "parties"}: {inr(parties.reduce((s, x) => s + x.a, 0))} sales · {inr(parties.reduce((s, x) => s + x.out, 0))} outstanding</b>
            <ExportButton title={`Parties in ${selCity}`} build={() => { const rows = parties.map((x) => [x.name, x.city, x.state, x.sp, inr(x.a), inr(x.out)]); const t = ["Total", "", "", "", inr(parties.reduce((s, x) => s + x.a, 0)), inr(parties.reduce((s, x) => s + x.out, 0))]; t._tot = true; return { head: ["Customer", "City", "State", "Salesperson", "Sales", "Outstanding"], rows: [...rows, t] }; }} label="Print · PDF · Excel" />
            <button type="button" className={btn(false)} onClick={() => setGeoSel("")}>Close</button>
          </div>
        </Panel>
      )}

      <Panel title="Declining customers · monthly sales" sub={`Customers whose sales fell more than ${d.stable_pct}% · ${d.decline.txt} compared with ${d.decline.ptxt} · one column per month`}>
        <OwnPeriod v={dp} set={setDp} />
        <SiTable
          head={["Customer", "Previous", "Current", "Change", ...d.decline.prevMonths.map((m) => <span key={m} className="text-slate-400">{m}</span>), ...d.decline.months]}
          rows={d.decline.list.map((x) => [<ShopLink key="n" id={x._id} name={x.name} />, inr(x.prev), inr(x.cur), <b key="c" style={{ color: "var(--down)" }}>{pctTxt(x.p)}</b>, ...x.prevMonths.map((v, i) => <span key={`p${i}`} className="text-slate-400">{inrShort(v)}</span>), ...x.months.map((v) => inrShort(v))])}
        />
        <div><ExportButton title={`Declining customers · ${d.decline.txt} vs ${d.decline.ptxt}`} build={() => ({ head: ["Customer", "Previous", "Current", "Change", ...d.decline.prevMonths, ...d.decline.months], rows: d.decline.list.map((x) => [x.name, inr(x.prev), inr(x.cur), pctTxt(x.p), ...x.prevMonths.map((v) => inr(v)), ...x.months.map((v) => inr(v))]) })} label="Download declining customers · Excel · PDF · Print" /></div>
      </Panel>

      <Panel title="Under Review · dispatch blocked" sub="Customers whose orders wait for the Sales or Accounts team. There is no separate On Hold list here.">
        <SiTable head={["Customer", "Reason", "Orders waiting", "Pending with"]} rows={d.review.map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, c.reason, c.waiting, "Sales / Accounts team"])} />
      </Panel>
    </div>
  );
}

// ---------- 3. Sales by Orders (manual 6.3, 6.8; laid out as the simulator) ----------
const OrderLink = ({ id, n }) => <Link to="/orders/$id" params={{ id: String(id) }} className="font-semibold text-blue-600 hover:underline">{n}</Link>;
const dmyT = (t) => new Date(t).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const pairsTxt = (n) => num(n);

function SalesByOrders({ q, onPeriod }) {
  const [d, setD] = useState(null);
  const [det, setDet] = useState("");
  const [bty, setBty] = useState("all");
  const [ork, setOrk] = useState("y");
  const [orp, setOrp] = useState({ k: "c" });

  const extra = useMemo(() => ({ ork, ...(ork === "c" ? { orf: orp.f, ort: orp.t } : {}) }), [ork, orp]);
  useEffect(() => {
    if (ork === "c" && !(orp.f && orp.t)) return undefined;
    let alive = true;
    salesIntelService.ordersTab({ ...q, ...extra }).then((r) => {
      if (!alive) return;
      setD(r.data || null);
      onPeriod?.(r.data?.period?.sentence || "");
    }).catch((e) => notify.error(e.message || "Could not load Sales by Orders."));
    return () => { alive = false; };
  }, [q, extra, onPeriod]);

  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const m = (v) => (d.money ? inr(v) : "—");
  const bulk = d.orders.filter((o) => o.type === "Bulk");
  const bl = d.orders.filter((o) => bty === "all" || (bty === "bulk" ? o.type === "Bulk" : o.type === "Courier"));
  const toggle = (k) => setDet((x) => (x === k ? "" : k));
  const OM = d.order_modes || { auto: [], not_auto: [], recommend: [] };
  const LISTS = {
    uniq: ["All unique ordering customers", () => <SiTable head={["Customer", "Orders in period", "Sales", "Mostly via"]} rows={d.uniq.map((u) => [<ShopLink key="n" id={u._id} name={u.name} />, u.orders, m(u.sales), u.via])} />],
    bulk: ["Bulk and courier orders · one list", () => <SiTable head={["Order", "Type", "Customer", "Date", "Pairs", "Amount", "Status"]} rows={bl.slice(0, 120).map((o) => [<OrderLink key="o" id={o._id} n={o.number} />, o.type, o.shop, dmyT(o.at), pairsTxt(o.pairs), m(o.amount), o.status])} />],
    pre: ["Saved for later", () => <div className="rounded-lg bg-sky-50 text-sky-900 text-[13px] p-3">No pre-orders (answer of 1 December): the ERP never holds an order for stock. What a shop could not order goes to its Saved for later list. Now {d.saved?.shops || 0} shop{d.saved?.shops === 1 ? "" : "s"} have {d.saved?.lines || 0} saved line{d.saved?.lines === 1 ? "" : "s"} ({d.saved?.pairs || 0} pairs); {d.saved?.available_now || 0} are back in stock. Saved lines are not orders and are not counted in sales.</div>],
    cancel: ["Cancelled orders", () => <SiTable head={["Order", "Customer", "Date", "Pairs", "Amount", "Source"]} rows={d.cancelled.map((o) => [<OrderLink key="o" id={o._id} n={o.number} />, o.shop, dmyT(o.at), pairsTxt(o.pairs), m(o.amount), o.via])} />],
    dispute: ["Disputed orders", () => <SiTable head={["Order", "Customer", "Stage", "Kind", "Reason", "Moved by", "Days"]} rows={(d.disputed || []).map((o) => [<OrderLink key="o" id={o._id} n={o.order_number} />, o.shop, o.stage, o.kind, o.reason, o.by || "—", o.days])} />],
    auto: ["All auto-accept customers", () => <SiTable head={["Customer", "Last order", "Account manager / salesperson", "Order mode", "Recommendation"]} rows={OM.auto.map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, c.last_order ? dmyT(c.last_order) : "—", c.salesperson || "—", "Auto Accept", c.review_removal ? <span key="r" className="vw-pill" style={{ background: "var(--p-pending-bg)", color: "var(--p-pending)" }}>Review removal</span> : "Keep"])} />],
    notauto: [`Customers not on Auto Accept · ${OM.not_auto.length}`, () => <SiTable head={["Customer", "Order mode", "Last order", "Salesperson", "Orders waiting"]} rows={OM.not_auto.map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, c.mode === "Hold" ? `Hold${c.reason ? ` · ${c.reason}` : ""}` : `Review${c.reason ? ` · ${c.reason}` : ""}`, c.last_order ? dmyT(c.last_order) : "—", c.salesperson || "—", c.waiting])} />],
  };
  const sKpi = (label, value, sub, key, tone) => (
    <button key={label} type="button" onClick={key ? () => toggle(key) : undefined} className={`vw-card p-4 text-left ${key ? "hover:shadow-md cursor-pointer" : "cursor-default"}`} style={det === key && key ? { boxShadow: "0 0 0 2px var(--c-d1)" } : undefined}>
      <div className="text-[12px] text-slate-500 font-medium">{label}</div>
      <div className="text-[22px] font-bold leading-tight" style={{ color: tone === "warn" ? "var(--down)" : undefined }}>{value}</div>
      <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
    </button>
  );
  const ORC = [["3", "Last 3 months vs current 3 months"], ["6", "Last 6 months vs current 6 months"], ["y", "Last year vs this year"], ["c", "Custom dates"]];
  const C = d.compare;
  const total = d.received.n || 0;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[18px] font-bold text-slate-900">Sales by Orders</h2>
        <p className="text-[12px] text-slate-500">Order volume, statuses, auto-accept and source analysis</p>
      </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vw-card p-4">
          <div className="text-[12px] text-slate-500 font-medium">Orders received</div>
          <div className="text-[22px] font-bold leading-tight">{num(total)}</div>
          <Delta cur={d.received.cur} prev={d.received.prev} txt={d.period.prevTxt} />
          <div className="text-[11px] text-slate-400">{num(d.received.pairs)} pairs</div>
        </div>
        {sKpi("Unique ordering customers", num(d.uniq.length), "Click to view all", "uniq")}
        {sKpi("Bulk orders", num(bulk.length), "Click for list", "bulk")}
        {sKpi("Saved for later", String(d.saved?.lines || 0), `${d.saved?.available_now || 0} available now`, "pre")}
        {sKpi("Cancelled orders", num(d.cancelled.length), "Click for list", "cancel", "warn")}
        {sKpi("Disputed orders", num((d.disputed || []).length), "Disputed now, whatever the period · click for list", "dispute", "warn")}
        {sKpi("Auto-accept customers", `${num(OM.auto.length)} of ${num(OM.auto.length + OM.not_auto.length)}`, "Order mode Auto Accept · click to view", "auto")}
        {sKpi("Not on Auto Accept", num(OM.not_auto.length), "Review or Hold · click to view", "notauto")}
      </div>

      {det && LISTS[det] && (
        <Panel title={LISTS[det][0]} right={
          <div className="flex flex-wrap gap-1.5">
            {det === "bulk" && [["all", "All"], ["bulk", "Bulk"], ["courier", "Courier"]].map(([k, l]) => <button key={k} type="button" className={btn(bty === k)} onClick={() => setBty(k)}>{l}</button>)}
            {det === "uniq" && <ExportButton title="Unique ordering customers" build={() => ({ head: ["Customer", "Orders in period", "Sales", "Mostly via"], rows: d.uniq.map((u) => [u.name, u.orders, m(u.sales), u.via]) })} label="Excel · PDF · Print" />}
            {det === "bulk" && <ExportButton title="Bulk and courier orders" build={() => ({ head: ["Order", "Type", "Customer", "Date", "Pairs", "Amount", "Status"], rows: bl.map((o) => [o.number, o.type, o.shop, dmyT(o.at), pairsTxt(o.pairs), m(o.amount), o.status]) })} label="Excel · PDF · Print" />}
            {det === "cancel" && <ExportButton title="Cancelled orders" build={() => ({ head: ["Order", "Customer", "Date", "Pairs", "Amount", "Source"], rows: d.cancelled.map((o) => [o.number, o.shop, dmyT(o.at), pairsTxt(o.pairs), m(o.amount), o.via]) })} label="Excel · PDF · Print" />}
            {det === "dispute" && <ExportButton title="Disputed orders" build={() => ({ head: ["Order", "Customer", "Stage", "Kind", "Reason", "Moved by", "Days"], rows: (d.disputed || []).map((o) => [o.order_number, o.shop, o.stage, o.kind, o.reason, o.by, o.days]) })} label="Excel · PDF · Print" />}
            <button type="button" className={btn(false)} onClick={() => setDet("")}>Close</button>
          </div>
        }>
          {LISTS[det][1]()}
        </Panel>
      )}

      <Panel title="Order receipt comparison" sub={`Orders received per month · ${C.prevName} vs ${C.curName}`}
        right={<ExportButton title="Order receipt comparison" build={() => ({ head: ["Month", C.prevName, C.curName], rows: C.labels.map((l, i) => [l, C.prev[i], C.cur[i]]) })} label="Print · PDF · Excel" />}>
        <div className="flex flex-wrap gap-1.5">{ORC.map(([k, l]) => <button key={k} type="button" className={btn(ork === k)} onClick={() => setOrk(k)}>{l}</button>)}</div>
        {ork === "c" && (
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500">
            Current period (compared with the same number of months just before)
            <span>From</span><DateInput value={orp.f || ""} onChange={(f) => setOrp({ ...orp, f })} noFuture ariaLabel="From" />
            <span>To</span><DateInput value={orp.t || ""} onChange={(t) => setOrp({ ...orp, t })} noFuture min={orp.f || undefined} ariaLabel="To" />
          </div>
        )}
        <div className="overflow-x-auto"><div style={{ minWidth: Math.max(600, C.labels.length * 80) }}>
          <GroupBars
            data={C.labels.map((l, i) => ({ label: l, prev: C.prev[i], cur: C.cur[i] }))}
            series={[{ key: "prev", name: C.prevName, tone: "c-d5" }, { key: "cur", name: C.curName, tone: "c-d1" }]}
            fmt={(v) => num(v)}
            short={(v) => num(v)}
            valueLabel={(v) => num(v)}
            height={280}
            strong
          />
        </div></div>
      </Panel>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Panel title="Order source" sub="App vs manual / hand entry">
          <BarList rows={[{ name: "Application", value: d.source.app }, { name: "Manual / hand (phone, WhatsApp, salesperson)", value: d.source.manual }]} fmt={(v) => `${num(v)} · ${total ? Math.round((v / total) * 100) : 0}%`} />
        </Panel>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Panel title="Orders by time of day" sub="Peak order hours">
          <BarList rows={d.hours.map((h) => ({ name: h.label, value: h.n }))} fmt={(v) => num(v)} />
        </Panel>
        <Panel title="Orders by weekday" sub="Order volume">
          <BarList rows={d.weekdays.map((h) => ({ name: h.label, value: h.n }))} fmt={(v) => num(v)} />
        </Panel>
      </div>

      <Panel title="Auto-accept review recommendation" sub="Auto-accept customers with no order in the last completed calendar month. Review them; the ERP never switches auto-accept off by itself.">
        {OM.recommend.length
          ? <SiTable head={["Customer", "Last order", "Account manager / salesperson", "Recommendation"]} rows={OM.recommend.slice(0, 60).map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, c.last_order ? dmyT(c.last_order) : "—", c.salesperson || "—", <span key="r" className="vw-pill" style={{ background: "var(--p-pending-bg)", color: "var(--p-pending)" }}>Review removal</span>])} />
          : <div className="text-[13px] text-slate-500 p-2">No auto-accept customer to review: every one ordered last month (or no shop is on Auto Accept yet).</div>}
      </Panel>

      <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-[12px] text-slate-600">Bulk order = order type Stock (a bulk order for stock; medium grade and above). Courier order = Parcel.</div>
    </div>
  );
}

// ---------- 5. Credit & Receivables (manual 6.3, 6.7, 6.8; laid out as the simulator) ----------
const STATUS_TONE_SI = { Credit: "#047857", Cash: "#1d4ed8", Short: "#b45309", Review: "#b45309", Hold: "#be123c" };
const StatusTxt = ({ s }) => <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border border-slate-200" style={{ color: STATUS_TONE_SI[s] || "#475569" }}>{s}</span>;
const ActiveTxt = ({ on }) => <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${on ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{on ? "Active" : "Inactive"}</span>;

function CreditReceivables({ q, onPeriod }) {
  const [d, setD] = useState(null);
  const [det, setDet] = useState("");
  const [pd, setPd] = useState("90");
  const [sv, setSv] = useState({ k: "6" });
  const extra = useMemo(() => ({ pd, sv: sv.k, ...(sv.k === "c" ? { svf: sv.f, svt: sv.t } : {}) }), [pd, sv]);
  useEffect(() => {
    if (sv.k === "c" && !(sv.f && sv.t)) return undefined;
    let alive = true;
    salesIntelService.creditTab({ ...q, ...extra }).then((r) => {
      if (!alive) return;
      setD(r.data || null);
      onPeriod?.(r.data?.period?.sentence || "");
    }).catch((e) => notify.error(e.message || "Could not load Credit & Receivables."));
    return () => { alive = false; };
  }, [q, extra, onPeriod]);

  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const toggle = (k) => setDet((x) => (x === k ? "" : k));
  const kpi = (label, value, sub, key, tone) => (
    <button key={label} type="button" onClick={key ? () => toggle(key) : undefined} className={`vw-card p-4 text-left ${key ? "hover:shadow-md cursor-pointer" : "cursor-default"}`} style={det === key && key ? { boxShadow: "0 0 0 2px var(--c-d1)" } : undefined}>
      <div className="text-[12px] text-slate-500 font-medium">{label}</div>
      <div className="text-[22px] font-bold leading-tight" style={{ color: tone === "bad" ? "var(--down)" : tone === "warn" ? "#b45309" : undefined }}>{value}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>}
    </button>
  );
  const act = d.owing.filter((x) => x.active).length;
  // Lists: [title, head, rows (screen), rows (file)]
  const DET = {
    tout: ["Every customer with an outstanding", ["Customer", "City", "Status", "Outstanding", "Credit limit", "Overdue", ""],
      d.owing.map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, c.city, <StatusTxt key="s" s={c.status} />, inr(c.out), c.limit ? inr(c.limit) : "—", inr(c.overdue), <LedgerBtn key="l" id={c._id} />]),
      d.owing.map((c) => [c.name, c.city, c.status, inr(c.out), c.limit ? inr(c.limit) : "—", inr(c.overdue)])],
    apd: [`Average payment days per customer · last ${d.days} days`, ["Customer", "Terms", "Payment days", "Outstanding", "Payment record", ""],
      [...d.owing].sort((a, b) => (b.pay_days || 0) - (a.pay_days || 0)).map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, c.terms, c.pay_days == null ? "—" : `${c.pay_days} days`, inr(c.out), c.grade, <LedgerBtn key="l" id={c._id} />]),
      [...d.owing].sort((a, b) => (b.pay_days || 0) - (a.pay_days || 0)).map((c) => [c.name, c.terms, c.pay_days == null ? "—" : `${c.pay_days} days`, inr(c.out), c.grade])],
    cout: ["Customers with an outstanding balance · active and inactive", ["Customer", "Active / inactive", "Status", "Outstanding", "Last order", ""],
      d.owing.map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, <ActiveTxt key="a" on={c.active} />, <StatusTxt key="s" s={c.status} />, inr(c.out), c.last_order ? dmyT(c.last_order) : "—", <LedgerBtn key="l" id={c._id} />]),
      d.owing.map((c) => [c.name, c.active ? "Active" : "Inactive", c.status, inr(c.out), c.last_order ? dmyT(c.last_order) : "—"])],
    past: ["Customers past agreed credit time", ["Customer", "Account status", "Agreed terms", "Oldest bill age", "Outstanding", "Credit limit"],
      d.past.map((x) => [<ShopLink key="n" id={x._id} name={x.name} />, <StatusTxt key="s" s={x.status} />, x.terms, x.oldest == null ? "Older than the bills on record" : `${x.oldest} days`, inr(x.out), x.limit && x.out > x.limit ? <b key="o" style={{ color: "var(--down)" }}>Over limit</b> : "Within limit"]),
      d.past.map((x) => [x.name, x.status, x.terms, x.oldest == null ? "Older than the bills on record" : `${x.oldest} days`, inr(x.out), x.limit && x.out > x.limit ? "Over limit" : "Within limit"])],
    o90: ["Bills overdue more than 90 days", ["Invoice", "Customer", "Invoice date", "Days", "Total", "Still due"],
      d.over90.bills.map((b) => [b.ref || "—", <ShopLink key="n" id={b._id} name={b.shop} />, dmyT(b.at), b.days, inr(b.total), inr(b.due)]),
      d.over90.bills.map((b) => [b.ref || "—", b.shop, dmyT(b.at), b.days, inr(b.total), inr(b.due)])],
    chq: ["Cheque register · received / held", null, null, null],
    over: ["Customers above approved credit limit (active and inactive)", ["Customer", "Account status", "Approved limit", "Outstanding", "Excess"],
      d.over_limit.map((c) => [<ShopLink key="n" id={c._id} name={c.name} />, <StatusTxt key="s" s={c.status} />, inr(c.limit), inr(c.out), inr(c.excess)]),
      d.over_limit.map((c) => [c.name, c.status, inr(c.limit), inr(c.out), inr(c.excess)])],
    apr: ["Credit limit approval requests · Accounts", ["Customer", "Current limit", "Requested limit", "Outstanding", "Requested by", "Reason"],
      d.approvals.map((a) => [a.shop, inr(a.from), inr(a.to), inr(a.out), a.by, a.reason]),
      d.approvals.map((a) => [a.shop, inr(a.from), inr(a.to), inr(a.out), a.by, a.reason])],
  };
  const card = det && DET[det] ? (
    <Panel title={DET[det][0]} right={
      <div className="flex flex-wrap items-center gap-1.5">
        {det === "apd" && (
          <select value={pd} onChange={(e) => setPd(e.target.value)} className={selectCls} aria-label="Payment days period">
            {[30, 60, 90, 180, 365].map((x) => <option key={x} value={String(x)}>Last {x} days</option>)}
          </select>
        )}
        {DET[det][1] && <ExportButton title={DET[det][0]} build={() => ({ head: DET[det][1].filter(Boolean), rows: DET[det][3] })} label="Excel · PDF · Print" />}
        <button type="button" className={btn(false)} onClick={() => setDet("")}>Close</button>
      </div>
    }>
      {DET[det][1] ? <SiTable head={DET[det][1]} rows={DET[det][2]} /> : (
        <div className="rounded-lg bg-sky-50 text-sky-900 text-[13px] p-3">Cheques <b>Not recorded yet</b> — the cheque register comes with Billing (section 29); then every cheque received or held shows here.</div>
      )}
    </Panel>
  ) : null;
  const firstCard = ["tout", "apd", "cout"].includes(det);
  const SVC = d.sales_vs_collections;
  const ageLabels = ["0–30 days", "31–60 days", "61–90 days", "Over 90 days"];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[18px] font-bold text-slate-900">Credit &amp; Receivables</h2>
        <p className="text-[12px] text-slate-500">Credit period compliance, outstanding ageing, cheque tracking, limit use and approvals</p>
      </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {kpi("Total outstanding", lc(d.total_out), "Click for every customer", "tout")}
        {kpi("Customers past agreed credit time", num(d.past.length), "Oldest unpaid bill older than the terms", "past", "bad")}
        {kpi("Bills overdue over 90 days", lc(d.over90.amount), "Click to inspect", "o90", "bad")}
        {kpi("Cheques held / received", "—", "Not recorded yet · click", "chq")}
        {kpi("Customers above credit limit", num(d.over_limit.length), "Active and inactive with a balance", "over", "warn")}
        {kpi("Credit limit approvals pending", num(d.approvals.length), "Sent to Accounts", "apr")}
        {kpi("Average payment days", d.pay_days == null ? "—" : `${d.pay_days} days`, `over the last ${d.days} days of sales · click for each customer`, "apd")}
        {kpi("Customers with an outstanding balance", num(d.owing.length), `${act} active · ${d.owing.length - act} inactive · click`, "cout")}
      </div>

      {firstCard && card}
      <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-[12px] text-slate-600"><b>Credit-period rule:</b> each customer has payment terms (for example one month). Bill age counts from the invoice date. Customers past their terms, bills of 61–90 days and bills over 90 days are shown separately; customers also over their credit limit are marked.</div>
      {!firstCard && card}

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Panel title="Outstanding ageing" sub="Unpaid invoice balances">
          <BarList rows={d.ageing.map((b, i) => ({ name: ageLabels[i] || b.label, value: b.amount }))} fmt={(v) => lc(v)} />
        </Panel>
        <Panel title="Customer payment grades" sub="Good / Slow / Risky / Defaulter">
          <BarList rows={d.grades.map((g) => ({ name: g.label, value: g.n }))} fmt={(v) => `${num(v)} · ${d.shops_total ? Math.round((v / d.shops_total) * 100) : 0}%`} />
        </Panel>
      </div>

      <Panel title="Credit limit approval workflow" sub="Sales sends a new limit to Accounts; Accounts approves or rejects it. The new limit applies only after approval; every request is kept.">
        <SiTable head={["Customer", "Current limit", "Requested limit", "Outstanding", "Approval status"]} rows={d.approvals.map((a) => [a.shop, inr(a.from), inr(a.to), inr(a.out), <span key="p" className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">Pending Accounts</span>])} />
        <div><Link to="/approvals" className={btn(false) + " inline-flex items-center"}>Open Approvals</Link></div>
      </Panel>

      <Panel title="Monthly sales vs collections" sub={`Invoices billed vs payments received · ${SVC.txt}`}
        right={<ExportButton title={`Monthly sales vs collections · ${SVC.txt}`} build={() => ({ head: ["Month", "Sales billing", "Collections"], rows: SVC.months.map((mo, i) => [mo, inr(SVC.sales[i]), inr(SVC.collections[i])]) })} label="Print · PDF · Excel" />}>
        <OwnPeriod v={sv} set={setSv} />
        <div className="overflow-x-auto"><div style={{ minWidth: Math.max(600, SVC.months.length * 90) }}>
          <GroupBars
            data={SVC.months.map((mo, i) => ({ label: mo, sales: SVC.sales[i], col: SVC.collections[i] }))}
            series={[{ key: "sales", name: "Sales billing", tone: "c-d1" }, { key: "col", name: "Collections", tone: "c-d2" }]}
            fmt={(v) => inr(v)}
            short={(v) => inrShort(v)}
            valueLabel={(v) => lc(v)}
            height={280}
            strong
          />
        </div></div>
      </Panel>

      <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-[12px] text-slate-600"><b>Two separate tests:</b> credit period exceeded and credit limit exceeded. A customer can breach one, both or neither; the lists mark customers who breach both.</div>
    </div>
  );
}

// 4. Sales by Product (manual 6.7, 6.8; simulator siProduct and its later changes).
const PST = [["brk", "Break items"], ["conf", "Conflict products"], ["nor", "No Return"], ["short", "Short items"], ["late", "Late items"]];
function SalesByProduct({ q, onPeriod }) {
  const [d, setD] = useState(null);
  const [f, setF] = useState({ ix: "", it: "", lt: "", bs: "", co: "", glt: "", th: "25", det: "" });
  const [nd, setNd] = useState("");
  const [tick, setTick] = useState(0);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  useEffect(() => {
    let alive = true;
    salesIntelService.productTab({ ...q, ...f }).then((r) => {
      if (!alive) return;
      setD(r.data || null);
      setNd(String(r.data?.status?.new_days || 30));
      onPeriod?.(r.data?.period?.sentence || "");
    }).catch((e) => notify.error(e.message || "Could not load Sales by Product."));
    return () => { alive = false; };
  }, [q, f, tick, onPeriod]);

  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const money = d.money;
  const val = (v) => (money ? lc(v || 0) : "—");
  const O = d.options, S = d.status, PO = d.supplier_orders;
  const sel = (k, first, opts, label) => (
    <select value={f[k]} onChange={set(k)} className={selectCls} style={{ width: "auto" }} aria-label={label}>
      <option value="">{first}</option>
      {opts.map((x) => <option key={x} value={x}>{x}</option>)}
    </select>
  );
  const chg = (p) => (p == null ? "New" : <b style={{ color: p >= 0 ? "var(--up)" : "var(--down)" }}>{p >= 0 ? "↑" : "↓"} {Math.abs(p).toFixed(1)}%</b>);
  const gRows = (L, up) => L.map((x) => [x.k, num(Math.round(x.q)), num(Math.round(x.pq)), <b key="c" style={{ color: up ? "var(--up)" : "var(--down)" }}>{up ? "+" : ""}{x.p.toFixed(1)}%</b>, val(x.v)]);
  const IL = {
    brk: "Break items · purchasing stopped, sell the remaining stock",
    conf: "Conflict products · slowing or risky, may be stopped later",
    nor: "No Return · shops cannot return these (list kept by Purchase)",
    short: `Short items · more than ${f.th}% of powers have no stock now`,
    late: "Late items · supplier delivery delayed (purchase order sent more than 45 days ago, not received)",
  };
  const saveDays = () => {
    const v = Math.round(Number(nd) || 0);
    if (!(v >= 1 && v <= 365)) return notify.error("1 to 365 days");
    if (v === S.new_days) return undefined;
    return salesIntelService.setPstDays(v).then(() => { notify.success("Saved."); setTick((t) => t + 1); }).catch((e) => notify.error(e.message || "Could not save."));
  };
  const head = ["Item", "Code", "Brand", "Base", "Coating", "Pairs sold in period", "Status / reason"];
  const items = S.items || [];
  const itemRows = items.map((x) => {
    const r = [
      <span key="i">{x.item}{x.fresh && <> <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">New</span> <small className="block">added {dmyT(x.added)}</small></>}</span>,
      x.code, x.brand, x.base, x.coating, num(x.sold), x.reason,
    ];
    if (x.fresh) r._style = { color: "var(--down)", fontWeight: 700 };
    return r;
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[18px] font-bold text-slate-900">Sales by Product</h2>
        <p className="text-[12px] text-slate-500">Lens type, base, coating, brand growth and product stock alerts</p>
      </div>

      <div className="vw-card p-4 flex flex-col gap-2">
        <b className="text-[14px] text-slate-800">Supplier orders · sent and shipped</b>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
          <Kpi label="Orders sent to suppliers" value={num(PO.all)}><div className="text-[11px] text-slate-400">sent, not yet received</div></Kpi>
          <Kpi label="Awaiting shipment" value={<span style={{ color: "#b45309" }}>{num(PO.wait)}</span>}><div className="text-[11px] text-slate-400">Sent {PO.sent} · PI confirmed {PO.pi} · Dispatch list sent {PO.dlist}</div></Kpi>
          <Kpi label="Shipped" value={<span style={{ color: "var(--up)" }}>{num(PO.shipped)}</span>}><div className="text-[11px] text-slate-400">in transit</div></Kpi>
          <Kpi label="PI confirmed" value={num(PO.pi)} />
          <Kpi label="Dispatch list sent" value={num(PO.dlist)} />
        </div>
      </div>

      <Panel title="Lens type share" sub="Sales contribution in the period">
        <BarList rows={d.lens_share.map((x) => ({ name: x.k, value: money ? x.v : x.pairs }))} fmt={(v) => (money ? `${lc(v)} · ${Math.round((v / (d.lens_share.reduce((a, x) => a + x.v, 0) || 1)) * 100)}%` : `${num(Math.round(v))} pairs`)} />
      </Panel>

      <Panel title="Brand-wise analysis" sub="Choose index, index type, lens type, base and coating"
        right={<ExportButton title="Brand-wise analysis" build={() => ({ head: ["Brand", "Share", "Pairs", "Sales value", "Growth / decline"], rows: d.brands.map((x) => [x.k, `${x.share.toFixed(1)}%`, num(Math.round(x.pairs)), val(x.v), pctTxt(x.change)]) })} label="Print · PDF · Excel" />}>
        <div className="flex flex-wrap gap-2">
          {sel("ix", "All indexes", O.indexes, "Index")}
          {sel("it", "All index types", O.index_types, "Index type")}
          {sel("lt", "All lens types", O.lens_types, "Lens type")}
          {sel("bs", "All bases", O.bases, "Base")}
          {sel("co", "All coatings", O.coatings, "Coating")}
        </div>
        <SiTable head={["Brand", "Share", "Pairs", "Sales value", "Growth / decline"]} rows={d.brands.map((x) => [x.k, `${x.share.toFixed(1)}%`, num(Math.round(x.pairs)), val(x.v), chg(x.change)])} />
      </Panel>

      <div className="flex items-center gap-2">
        <span className="text-[12px] text-slate-500">Growing / Declining Brands, lens type:</span>
        {sel("glt", "All lens types", O.lens_types, "Lens type for growing and declining brands")}
      </div>
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Panel title="Growing Brands" sub="Ranked by % increase in pairs">
          <SiTable head={["Brand", "Pairs", "Previous", "Change", "Sales value"]} rows={gRows(d.growing, true)} />
        </Panel>
        <Panel title="Declining Brands" sub="Ranked by % decrease in pairs">
          <SiTable head={["Brand", "Pairs", "Previous", "Change", "Sales value"]} rows={gRows(d.declining, false)} />
        </Panel>
      </div>

      <Panel title="Product status types" sub="Break, conflict, no-return, short and late items · click a status for the item list">
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
          {PST.map(([k, l]) => (
            <Kpi key={k} label={l} value={num(S.counts[k].n)} active={f.det === k} onClick={() => setF((x) => ({ ...x, det: x.det === k ? "" : k }))}>
              {S.counts[k].fresh > 0 && <small style={{ color: "var(--down)", fontWeight: 700 }}>{S.counts[k].fresh} new in {S.new_days} days</small>}
            </Kpi>
          ))}
        </div>
        {f.det && S.items ? (
          <div className="flex flex-col gap-2">
            <div className="text-[12px] text-slate-600">
              Items that joined this list in the last <b>{S.new_days} days</b> come first, in <b style={{ color: "var(--down)" }}>red</b>, with the date they joined.
              {S.can_set_new_days && (
                <label className="ml-2 inline-flex items-center gap-1">Days counted as new
                  <input type="number" min={1} max={365} value={nd} onChange={(e) => setNd(e.target.value)} onBlur={saveDays} onKeyDown={(e) => e.key === "Enter" && saveDays()} className="h-7 w-[60px] rounded-md border border-slate-200 px-1.5 text-[12px]" />
                </label>
              )}
            </div>
            <div className="flex items-center gap-2">
              <b className="text-[13px] text-slate-800 flex-1">{IL[f.det]}</b>
              <ExportButton title={IL[f.det]} build={() => ({ head, rows: items.map((x) => [x.item + (x.fresh ? ` (New, added ${dmyT(x.added)})` : ""), x.code, x.brand, x.base, x.coating, num(x.sold), x.reason]) })} label="Excel · PDF · Print" />
              <button type="button" className={btn(false)} onClick={() => setF((x) => ({ ...x, det: "" }))}>Close</button>
            </div>
            {f.det === "short" && (
              <div className="flex items-center gap-2">
                <label className="text-[12px] text-slate-500">Short-item threshold (share of powers with no stock)</label>
                <select value={f.th} onChange={set("th")} className={selectCls} style={{ width: "auto" }}>
                  {[10, 25, 30, 40, 50].map((x) => <option key={x} value={String(x)}>{x}%</option>)}
                </select>
              </div>
            )}
            <SiTable head={head} rows={itemRows} />
          </div>
        ) : (
          <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-[12px] text-slate-600">Break = purchasing stopped (product status Stopped). Conflict = slowing or risky (status Risky). No Return = returns not taken (set by Purchase). Short = share of powers with no stock above the threshold. Late = purchase order sent long ago and not received; Purchase gives the expected date.</div>
        )}
      </Panel>
    </div>
  );
}

export function SalesIntel() {
  const user = currentUser();
  const role = user?.role?.name;
  const saved = getItem(STORE) || {};
  const [tab, setTab] = useState(saved.tab || "number");
  const [p, setP] = useState(saved.p || "3");
  const [from, setFrom] = useState(saved.from || "");
  const [to, setTo] = useState(saved.to || "");
  const [cmp, setCmp] = useState(saved.cmp || "prev");
  const [cf, setCf] = useState(saved.cf || "");
  const [ct, setCt] = useState(saved.ct || "");
  const [sentence, setSentence] = useState("");

  // Pages remember how you left them (manual 5.2).
  useEffect(() => { setItem(STORE, { tab, p, from, to, cmp, cf, ct }); }, [tab, p, from, to, cmp, cf, ct]);

  const q = useMemo(() => {
    const o = { p, cmp };
    if (p === "c") { o.from = from; o.to = to; }
    if (cmp === "c") { o.cf = cf; o.ct = ct; }
    return o;
  }, [p, from, to, cmp, cf, ct]);

  // The sentence comes with each tab's data. Tabs not built yet still ask Sales by Number for it.
  useEffect(() => {
    if (tab === "number" || tab === "customer" || tab === "orders" || tab === "credit" || tab === "product") return;
    let alive = true;
    salesIntelService.number({ ...q, years: "2" }).then((r) => { if (alive) setSentence(r.data?.period?.sentence || ""); }).catch(() => {});
    return () => { alive = false; };
  }, [q, tab]);

  const showExtras = role === "sales" || role === "account_manager";

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h1 className="text-[20px] lg:text-[24px] font-bold text-slate-900 tracking-tight">Sales Intelligence</h1>
        <p className="text-[13px] text-slate-500">Consolidated business performance · all customers{user?.entity && user.entity !== "Shared" ? " of your business" : ""}</p>
      </div>

      {showExtras && <CustomerSearch />}
      {showExtras && <MyTarget />}

      {/* Tabs and period: the bar stays at the top while you scroll (manual 5.3). */}
      <div className="vw-card p-3 flex flex-wrap items-center gap-2 sticky top-0 z-20">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map(([k, l]) => <button key={k} type="button" className={btn(tab === k)} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        <span className="flex-1" />
        <label className="text-[12px] text-slate-400">Period</label>
        <select value={p} onChange={(e) => setP(e.target.value)} className={selectCls} aria-label="Period">
          {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {p === "c" && (
          <>
            <DateInput value={from} onChange={setFrom} noFuture ariaLabel="Period from" />
            <DateInput value={to} onChange={setTo} noFuture min={from || undefined} ariaLabel="Period to" />
          </>
        )}
        <label className="text-[12px] text-slate-400">Compare with</label>
        <select value={cmp} onChange={(e) => setCmp(e.target.value)} className={selectCls} aria-label="Compare with">
          {CMPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {cmp === "c" && (
          <>
            <DateInput value={cf} onChange={setCf} noFuture ariaLabel="Compare from" />
            <DateInput value={ct} onChange={setCt} noFuture min={cf || undefined} ariaLabel="Compare to" />
          </>
        )}
      </div>
      {sentence && <div className="text-[12px] text-slate-500 -mt-1">{sentence}</div>}

      {tab === "number" ? (
        <SalesByNumber q={q} onPeriod={setSentence} />
      ) : tab === "customer" ? (
        <SalesByCustomer q={q} onPeriod={setSentence} />
      ) : tab === "orders" ? (
        <SalesByOrders q={q} onPeriod={setSentence} />
      ) : tab === "credit" ? (
        <CreditReceivables q={q} onPeriod={setSentence} />
      ) : tab === "product" ? (
        <SalesByProduct q={q} onPeriod={setSentence} />
      ) : (
        <div className="vw-card p-8 text-center">
          <div className="text-[15px] font-semibold text-slate-700">{TABS.find((t) => t[0] === tab)[1]}</div>
          <div className="text-[12px] text-slate-400">This tab is being built. It comes in the next update.</div>
        </div>
      )}
    </div>
  );
}
