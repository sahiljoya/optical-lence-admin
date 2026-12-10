// Dashboard › Sales Intelligence (manual 6.3) and the salesperson's home (6.4).
// Period 1 / 3 / 6 months, 1 year or custom; Compare with the period just before, the same months
// last year, or custom dates. The sentence under the period names both date ranges and their months;
// every growth figure on the page uses that comparison.
// A salesperson (and an account manager) also gets "Open a customer dashboard" and "My target".
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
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
import { BarsChart, GroupBars } from "./components/Charts";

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

// ---------- 1. Sales by Number ----------
function SalesByNumber({ q, onPeriod }) {
  const [d, setD] = useState(null);
  const [years, setYears] = useState("2");
  const [det, setDet] = useState("");
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    let alive = true;
    setD(null);
    salesIntelService.number({ ...q, years }).then((r) => { if (alive) { setD(r.data || null); onPeriod?.(r.data?.period?.sentence || ""); } }).catch((e) => notify.error(e.message || "Could not load Sales by Number."));
    return () => { alive = false; };
  }, [q, years, onPeriod]);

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

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Panel title="Monthly sales trend" sub="Standing columns · last 12 months">
          <BarsChart data={d.monthly.map((m) => ({ label: m.label, value: m.value }))} fmt={(v) => inr(v)} short={(v) => inrShort(v)} />
        </Panel>
        <Panel title="Average order value" sub={`Current (${P.monthsTxt.split(" vs ")[0]}) vs previous (${P.monthsTxt.split(" vs ")[1]})`}>
          <GroupBars
            data={[{ label: "Bulk AOV", cur: Math.round(d.bulkAov.cur.aov), prev: Math.round(d.bulkAov.prev.aov) }, { label: "Courier AOV", cur: Math.round(d.courierAov.cur.aov), prev: Math.round(d.courierAov.prev.aov) }]}
            series={[{ key: "cur", name: "Current", tone: "c-d1" }, { key: "prev", name: "Previous", tone: "c-d5" }]}
            fmt={(v) => inr(v)}
            short={(v) => inrShort(v)}
            height={220}
          />
        </Panel>
      </div>

      <Panel
        title="Year-wise sales trend"
        sub="Monthly columns, one series per year"
        right={
          <div className="flex gap-1.5">
            {[["2", "Last 2 years"], ["3", "Last 3 years"]].map(([k, l]) => <button key={k} type="button" className={btn(years === k)} onClick={() => setYears(k)}>{l}</button>)}
          </div>
        }
      >
        <GroupBars
          data={d.years.labels.map((l, i) => Object.fromEntries([["label", l], ...d.years.series.map((s) => [`y${s.year}`, s.values[i]])]))}
          series={d.years.series.map((s, i, A) => ({ key: `y${s.year}`, name: String(s.year), tone: i === A.length - 1 ? "c-d2" : i === A.length - 2 ? "c-d1" : "c-d5" }))}
          fmt={(v) => inr(v)}
          short={(v) => inrShort(v)}
          valueLabel={lc}
          height={260}
        />
        <div className="text-[11px] text-slate-400">Labels: L = lakh, C = crore.</div>
      </Panel>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        <Panel title="GST billing" sub="GST charged on customer invoices by month (from the ERP’s invoices)">
          <BarsChart data={d.gstMonthly.map((m) => ({ label: m.label, value: m.value }))} fmt={(v) => inr(v)} short={(v) => inrShort(v)} height={200} />
        </Panel>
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
    if (tab === "number") return;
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
      ) : (
        <div className="vw-card p-8 text-center">
          <div className="text-[15px] font-semibold text-slate-700">{TABS.find((t) => t[0] === tab)[1]}</div>
          <div className="text-[12px] text-slate-400">This tab is being built. It comes in the next update.</div>
        </div>
      )}
    </div>
  );
}
