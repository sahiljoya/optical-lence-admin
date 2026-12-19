import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Download, Loader2, RefreshCw, Search } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { num } from "@/lib/format";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { useExport } from "@/components/common/ExportChooser";
import "@/styles/veriwide.css";

// Orders › Disputed Orders (manual 17.13): orders picked and held in the warehouse, and those
// moved out. An order is moved in and out on its own page.
const STEP = 50;
const day = (v) => (v ? new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const HOW = { Dispatch: "bg-emerald-50 text-emerald-700 border-emerald-200", "Return to stock": "bg-slate-100 text-slate-700 border-slate-200" };

export function DisputedOrders() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("open");
  const [q, setQ] = useState("");
  const pager = useShowMore([tab, q], STEP);
  const exp = useExport();
  const load = () => {
    setLoading(true);
    return orderApi.getDisputedOrders().then((r) => setData(r.data)).catch((e) => notify.error(e.message || "Could not load the disputed orders.")).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const past = tab === "past";
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.[tab] || []).filter((r) => !t || [r.order_number, r.shop, r.city, r.kind, r.reason, r.by, r.out_by].join(" ").toLowerCase().includes(t));
  }, [data, tab, q]);
  const shown = rows.slice(0, pager.limit);
  const n = { open: data?.open.length || 0, past: data?.past.length || 0 };

  const toFile = () => exp.start(past ? "Disputed orders · moved out" : "Disputed orders", async () => {
    if (!rows.length) { notify.warning("Nothing to print."); return null; }
    return {
      head: ["Order", "Customer", "City", "Co.", "Stage", "Kind", "Reason", "Moved by", "Since", "Days", ...(past ? ["Moved out", "By", "On"] : [])],
      rows: rows.map((r) => [r.order_number, r.shop, r.city, r.co, r.stage, r.kind, r.reason, r.by, day(r.at), r.days, ...(past ? [r.how, r.out_by, day(r.out_at)] : [])]),
      landscape: true, sub: `${rows.length} orders`,
    };
  });

  const th = "py-2 px-3 text-[11px] uppercase tracking-wider text-slate-500 font-semibold whitespace-nowrap";
  const td = "py-2.5 px-3 align-top";
  const box = (k, title, value, sub, tone) => (
    <button type="button" onClick={() => setTab(k)} aria-pressed={tab === k} className={`vw-card p-4 text-left hover:shadow-md ${tab === k ? "ring-2 ring-blue-500" : ""}`}>
      <div className="text-[12px] text-slate-500 font-medium">{title}</div>
      <div className={`text-2xl font-bold ${tone}`}>{data ? num(value) : "—"}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
    </button>
  );
  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Disputed Orders</h1>
          <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Orders already picked whose goods stay in the warehouse, for example because the shop has not paid. The owners and the Sales Reviewer are reminded every day until the order is moved out.</p>
          <BusinessScopeNote subject="disputed orders" />
        </div>
        <button type="button" onClick={load} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shrink-0"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</button>
      </div>
      <div className="grid grid-cols-2 gap-3 mb-4 max-w-2xl">
        {box("open", "Disputed now", n.open, "Goods held in the warehouse", n.open ? "text-rose-600" : "text-slate-900")}
        {box("past", "Resolved", n.past, "Dispatched or returned to stock", "text-slate-900")}
      </div>
      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 border-b border-slate-100">
          <div className="flex gap-1.5">
            {[["open", "Disputed now"], ["past", "Moved out"]].map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={`h-8 px-3 rounded-lg text-[12px] font-semibold border ${tab === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>{l} <b>{num(n[k])}</b></button>)}
          </div>
          <span className="flex-1" />
          <div className="relative sm:w-72"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order, shop or reason" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" /></div>
          <button type="button" disabled={exp.busy} onClick={toFile} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 self-start disabled:opacity-50"><Download size={14} /> Excel · PDF · Print</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-[13px]">
            <thead><tr className="border-b border-slate-100 text-left"><th className={th}>Order</th><th className={th}>Customer</th><th className={th}>Stage</th><th className={th}>Kind</th><th className={th}>Reason</th><th className={th}>Moved by</th><th className={`${th} text-right`}>Days</th><th className={th}>{past ? "Moved out" : ""}</th></tr></thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={`${r._id}-${i}`} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => navigate({ to: "/orders/$id", params: { id: r._id } })}>
                  <td className={td}><Link to="/orders/$id" params={{ id: r._id }} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-blue-600 hover:underline">{r.order_number}</Link><div className="text-[11px] text-slate-500">{[r.type, r.co].filter(Boolean).join(" · ")}</div></td>
                  <td className={td}>{r.shop}<div className="text-[11px] text-slate-500">{r.city}</div></td>
                  <td className={td}>{r.stage}</td>
                  <td className={td}>{r.kind}</td>
                  <td className={`${td} max-w-[300px]`}>{r.reason}</td>
                  <td className={td}>{r.by || "—"}<div className="text-[11px] text-slate-500">{day(r.at)}</div></td>
                  <td className={`${td} text-right font-semibold`}>{num(r.days)}</td>
                  <td className={`${td} whitespace-nowrap`}>{past ? <><span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${HOW[r.how] || ""}`}>{r.how}</span><div className="text-[11px] text-slate-500 mt-0.5">{[r.out_by, day(r.out_at)].filter(Boolean).join(" · ")}</div></> : <span className="text-blue-600 font-semibold">Open</span>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={8} className="py-10 text-center text-slate-400">{loading && !data ? <Loader2 className="inline animate-spin" size={16} /> : q.trim() ? "Nothing matches" : past ? "No order was moved out yet" : "No disputed orders"}</td></tr>}
            </tbody>
          </table>
        </div>
        <ShowMore shown={shown.length} total={rows.length} noun="orders" step={STEP} onMore={pager.more} onAll={() => pager.all(rows.length)} />
      </div>
      {exp.dialog}
    </>
  );
}
