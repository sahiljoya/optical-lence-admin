import { useEffect, useState } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { Download, Loader2, Lock, RefreshCw, Search, Star } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { COMPANY_CODE } from "@/lib/roles";
import { inr, num } from "@/lib/format";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { useExport } from "@/components/common/ExportChooser";
import { PriceStatePill } from "@/components/orders/PriceConfirmation";
import "@/styles/veriwide.css";

// Orders › Stock Price Confirmations (manual 17.6, 17.12): the Stock orders still waiting for their
// prices, and the permanent record of every price, one row per line. Nobody can edit or delete it.
const STEP = 100;
const when = (v) => new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const day = (v) => new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const statusOf = (r) => (r.status === "confirmed" ? "Confirmed" : "Confirmation skipped");
// The price the order goes out at: confirmed, or the sales price when the confirmation was skipped.
const saleOf = (r) => r.confirmed_rate ?? r.entered_rate;
const code = (entity) => COMPANY_CODE?.[entity] || entity || "";

export function PriceConfirmations() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [special, setSpecial] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const pager = useShowMore([q, special], STEP);
  const exp = useExport();

  const load = async () => {
    setLoading(true);
    try { setData((await orderApi.getPriceConfirmations({ q: q.trim(), special, limit: pager.limit })).data); }
    catch (e) { notify.error(e.message || "Could not load the price confirmations."); }
    finally { setLoading(false); pager.done(); }
  };
  useEffect(() => { const t = setTimeout(load, q ? 350 : 0); return () => clearTimeout(t); }, [q, special, pager.limit]); // eslint-disable-line react-hooks/exhaustive-deps

  const rowsToFile = () => exp.start(special ? "Stock price confirmations · special prices only" : "Stock price confirmations", async () => {
    const d = (await orderApi.getPriceConfirmations({ q: q.trim(), special, limit: 5000 })).data;
    if (!d.list.length) { notify.warning("Nothing to print."); return null; }
    if (d.total > d.list.length) notify.warning(`Only the newest ${num(d.list.length)} of ${num(d.total)} lines are in the file. Search to make it smaller.`);
    const head = ["★", "Order", "Proforma", "Customer", "Product", "Power", "Pairs", "Price list", "Sales price", "Confirmed price", "Difference", "Salesperson", "Date and time", "Status", "Co."];
    const rows = d.list.map((r) => [r.special ? "★" : "", r.order_number, r.pi || "—", r.customer_name, [r.product, r.range].filter(Boolean).join(" · "), r.power, r.pairs, r.list_rate ?? "", r.entered_rate, r.confirmed_rate ?? "—", r.list_rate ? Math.round((saleOf(r) - r.list_rate) * 100) / 100 : "", r.by_name, when(r.at), statusOf(r), code(r.entity)]);
    return { head, rows, landscape: true, sub: [special ? "★ Only special prices" : "All prices", q.trim() ? `search: ${q.trim()}` : "", `${rows.length} lines`].filter(Boolean).join(" · ") };
  });

  const th = "py-2 px-3 text-[11px] uppercase tracking-wider text-slate-500 font-semibold whitespace-nowrap";
  const td = "py-2 px-3 align-top";
  const openOrder = (id) => navigate({ to: "/orders/$id", params: { id } });
  const waiting = data?.waiting || [];
  const list = data?.list || [];
  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Stock Price Confirmations</h1>
          <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Stock orders waiting for price confirmation, and the permanent record of every price, for any later price dispute.</p>
          <BusinessScopeNote subject="price confirmations" />
        </div>
        <button type="button" onClick={load} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shrink-0"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</button>
      </div>

      <div className="vw-card overflow-hidden mb-4" style={{ padding: 0 }}>
        <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100"><h3 className="font-bold text-[15px] text-slate-800">Waiting for prices or for the shop</h3><span className="text-[12px] text-slate-500">{num(waiting.length)} stock order{waiting.length === 1 ? "" : "s"}</span></div>
        <div className="overflow-x-auto max-h-[340px]">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead><tr className="border-b border-slate-100 text-left"><th className={th}>Order</th><th className={th}>Shop</th><th className={`${th} text-right`}>Pairs</th><th className={th}>Proforma</th><th className={th}>State</th><th className={th}>Salesperson</th></tr></thead>
            <tbody>
              {waiting.map((o) => (
                <tr key={o._id} onClick={() => openOrder(o._id)} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer">
                  <td className={td}><Link to="/orders/$id" params={{ id: o._id }} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-blue-600 hover:underline">{o.order_number}</Link><div className="text-[11px] text-slate-500">{day(o.createdAt)}</div></td>
                  <td className={td}>{o.shop}<div className="text-[11px] text-slate-500">{[o.city, code(o.entity)].filter(Boolean).join(" · ")}</div></td>
                  <td className={`${td} text-right`}>{num(o.pairs)}</td>
                  <td className={`${td} font-mono`}>{o.pi || "—"}</td>
                  <td className={td}><PriceStatePill state={o.state} text={o.label} /></td>
                  <td className={td}>{o.by_name || "—"}</td>
                </tr>
              ))}
              {!waiting.length && <tr><td colSpan={6} className="py-8 text-center text-slate-400">{data ? "Nothing waiting" : <Loader2 className="inline animate-spin" size={16} />}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center gap-2.5 border-b border-slate-100">
          <h3 className="font-bold text-[15px] text-slate-800">Price confirmation record</h3>
          <button type="button" aria-pressed={special} onClick={() => setSpecial(!special)} title="Only the lines whose sale price is not the price-list rate"
            className={`h-8 px-3 rounded-lg text-[12px] font-semibold border inline-flex items-center gap-1.5 self-start ${special ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}><Star size={12} fill="currentColor" /> Only special prices <b>{num(data?.specials || 0)}</b></button>
          <span className="flex-1" />
          <div className="relative lg:w-72"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order, shop, product or PI" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" /></div>
          <button type="button" disabled={exp.busy} onClick={rowsToFile} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 self-start disabled:opacity-50">{exp.busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Excel · PDF · Print</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-[13px]">
            <thead><tr className="border-b border-slate-100 text-left"><th className={th}>Order</th><th className={th}>Customer</th><th className={th}>Product</th><th className={`${th} text-right`}>Pairs</th><th className={`${th} text-right`}>Price list</th><th className={`${th} text-right`}>Sales price</th><th className={`${th} text-right`}>Confirmed price</th><th className={th}>Salesperson</th><th className={th}>Date and time</th><th className={th}>Status</th><th className={th}>Co.</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r._id} className={`border-b border-slate-50 ${r.special ? "bg-amber-50/60" : ""}`}>
                  <td className={td}><Link to="/orders/$id" params={{ id: r.order_id }} className="font-mono font-semibold text-blue-600 hover:underline">{r.order_number}</Link><div className="text-[11px] text-slate-500 font-mono">{r.pi}</div></td>
                  <td className={td}>{r.customer_name}</td>
                  <td className={td}>{r.product}<div className="text-[11px] text-slate-500">{[r.range, r.power].filter(Boolean).join(" · ")}</div></td>
                  <td className={`${td} text-right`}>{num(r.pairs)}</td>
                  <td className={`${td} text-right`}>{r.list_rate ? inr(r.list_rate) : "—"}</td>
                  <td className={`${td} text-right`}>{r.special && r.status !== "confirmed" ? "★ " : ""}{inr(r.entered_rate)}</td>
                  <td className={`${td} text-right font-semibold`}>{r.confirmed_rate != null ? <>{r.special ? "★ " : ""}{inr(r.confirmed_rate)}</> : "—"}</td>
                  <td className={td}>{r.by_name || "—"}</td>
                  <td className={`${td} whitespace-nowrap`}>{when(r.at)}</td>
                  <td className={td}><PriceStatePill state={r.status} text={statusOf(r)} />{r.note && <div className="text-[11px] text-slate-500 mt-0.5">{r.note}</div>}</td>
                  <td className={td}>{code(r.entity)}</td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={11} className="py-10 text-center text-slate-400">{loading ? <Loader2 className="inline animate-spin" size={16} /> : q || special ? "Nothing matches" : "No prices confirmed yet"}</td></tr>}
            </tbody>
          </table>
        </div>
        <ShowMore shown={list.length} total={data?.total || 0} noun="lines" step={STEP} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(Math.min(data?.total || 0, 5000))} />
        <div className="px-4 py-3 border-t border-slate-100 text-[12px] text-slate-500 flex items-start gap-1.5"><Lock size={13} className="mt-0.5 shrink-0" /><span>This record cannot be edited or deleted. ★ = sale price different from the price-list rate.{special ? " Showing only these lines; Excel · PDF · Print prints only these." : ""}</span></div>
      </div>
      {exp.dialog}
    </>
  );
}
