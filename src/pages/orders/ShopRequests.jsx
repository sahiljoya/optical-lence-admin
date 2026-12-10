import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Info, Loader2, RefreshCw, Search, X } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { timeAgo } from "@/pages/dashboard/parts";
import "@/styles/veriwide.css";

// Orders › Shop Requests (manual 19): carts that arrive as requests instead of orders.
// - "Send to Vishal": a login with Place order off sent its cart. Turn into order opens New Order
//   filled in (short lines and prices checked there, as for any order); Decline needs a reason
//   the shop sees.
// - Retailer requests (read-only): what sub-customers ask their distributors for. Vishal only
//   watches these; the distributor serves its retailers and orders the shortfall from Vishal.
const SEND_STATUS = [["", "All"], ["new", "New"], ["ordered", "Ordered"], ["declined", "Declined"]];
const RET_STATUS = [["", "All"], ["new", "With the distributor"], ["opened", "Distributor opened it"], ["done", "Done"]];
const TONE = {
  new: "bg-blue-50 text-blue-700",
  opened: "bg-teal-50 text-teal-700",
  ordered: "bg-emerald-50 text-emerald-700",
  done: "bg-emerald-50 text-emerald-700",
  declined: "bg-rose-50 text-rose-700",
};
const pairsText = (n) => `${Number(n || 0).toLocaleString("en-IN")} ${n === 1 ? "pair" : "pairs"}`;
const Pill = ({ s, children }) => <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${TONE[s] || "bg-slate-100 text-slate-600"}`}>{children}</span>;

function Lines({ lines }) {
  return (
    <div className="text-[12px] text-slate-700 mt-1 space-y-0.5">
      {lines.map((l, i) => <div key={i}><b className="font-semibold">{l.name}</b> <span className="font-mono">{l.power}</span> × {l.qty}</div>)}
    </div>
  );
}

export function ShopRequests() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("send");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [declining, setDeclining] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const pager = useShowMore([tab, status, q]);
  const canAct = hasPermission("PLACE_ORDER");

  const load = async () => {
    setLoading(true);
    try {
      const r = await orderApi.getShopRequests({ tab, status: status || undefined, q: q.trim() || undefined, limit: pager.limit });
      setData(r.data);
    } catch (e) { notify.error(e.message || "Could not load the requests."); }
    finally { setLoading(false); pager.done(); }
  };
  useEffect(() => { const t = setTimeout(load, q ? 350 : 0); return () => clearTimeout(t); }, [tab, status, q, pager.limit]); // eslint-disable-line react-hooks/exhaustive-deps

  const decline = async () => {
    if (reason.trim().length < 3) return notify.warning("Write why it is declined: the shop sees it.");
    setBusy(true);
    try {
      await orderApi.declineShopRequest(declining._id, reason.trim());
      notify.success(`${declining.request_number} declined`);
      setDeclining(null);
      load();
    } catch (e) { notify.error(e.message || "Could not decline the request."); }
    finally { setBusy(false); }
  };

  const list = data?.list || [];
  const STATUS = tab === "send" ? SEND_STATUS : RET_STATUS;

  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Shop Requests</h1>
          <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Carts that arrive as requests instead of orders. Staff turn them into orders, or see what retailers ask their distributors for.</p>
          <BusinessScopeNote subject="requests" />
        </div>
        <button type="button" onClick={load} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shrink-0" aria-label="Refresh"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</button>
      </div>

      <details className="vw-card mb-4 px-4 py-3 text-[13px] text-slate-600">
        <summary className="cursor-pointer font-semibold text-slate-700 flex items-center gap-2"><Info size={15} className="text-blue-600" />Where requests come from</summary>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>A login whose <b>place order</b> switch is off sends its cart as “Send to Vishal” (direct customers) or “Send to my distributor” (sub-customers).</li>
          <li>Distributors check their own stock outside the system and use their normal cart to order the shortfall from Vishal. Vishal staff see retailer requests read-only.</li>
          <li>Vishal never invoices or gives credit to a sub-customer.</li>
        </ul>
      </details>

      <div className="flex flex-col gap-2.5 mb-3">
        <div className="inline-flex self-start rounded-xl border border-slate-200 bg-white p-1 overflow-x-auto max-w-full">
          {[["send", "“Send to Vishal”", data?.tabs?.send], ["retailer", "Retailer requests (read-only)", data?.tabs?.retailer]].map(([k, l, n]) => (
            <button key={k} type="button" onClick={() => { if (k !== tab) { setTab(k); setStatus(""); setData(null); } }}
              className={`h-8 px-3 rounded-lg text-[13px] font-semibold whitespace-nowrap ${tab === k ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}>
              {l}{n ? <span className={`ml-1.5 text-[11px] px-1.5 rounded-full ${tab === k ? "bg-white/25" : "bg-rose-500 text-white"}`}>{n}</span> : null}
            </button>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {STATUS.map(([k, l]) => (
              <button key={k || "all"} type="button" onClick={() => setStatus(k)} className={`h-8 px-3 rounded-full text-[12px] font-semibold border whitespace-nowrap ${status === k ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>
                {l}{k && data?.counts?.[k] !== undefined && <span className={`ml-1.5 ${status === k ? "text-slate-300" : "text-slate-400"}`}>{data.counts[k]}</span>}
              </button>
            ))}
          </div>
          <div className="relative sm:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Shop, login or request no." className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" />
          </div>
        </div>
      </div>

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        {!data && loading ? <div className="py-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : tab === "send" ? (
          <ul className="divide-y divide-slate-100">
            {list.map((r) => (
              <li key={r._id} className="p-4 text-[13px] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div><Link to={`/customer/${r.customer?._id}`} className="font-bold text-slate-900 hover:text-blue-600">{r.customer?.name}</Link> <span className="text-slate-700">· {r.login_name}</span></div>
                  <div className="text-[12px] text-slate-500">{timeAgo(new Date(r.created_at).getTime())} · {r.lines.length} {r.lines.length === 1 ? "line" : "lines"} · {pairsText(r.pairs)} · <span className="font-mono">{r.request_number}</span>{r.order_type === "bulk" ? " · Stock" : ""}</div>
                  <Lines lines={r.lines} />
                  {r.note && <div className="text-[12px] text-slate-500 mt-1">Note: “{r.note}”</div>}
                  {r.status === "declined" && <div className="text-[12px] text-rose-600 mt-1">Declined: {r.decline_reason}{r.decided_by_name ? ` (${r.decided_by_name})` : ""}</div>}
                </div>
                <div className="flex gap-1.5 shrink-0 sm:justify-end">
                  {r.status === "new" && canAct && (
                    <>
                      <button type="button" className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50" onClick={() => { setDeclining(r); setReason(""); }}>Decline</button>
                      <button type="button" className="vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg" onClick={() => navigate({ to: "/orders/new", search: { request: String(r._id) } })}>Turn into order</button>
                    </>
                  )}
                  {r.status === "new" && !canAct && <Pill s="new">New</Pill>}
                  {r.status === "ordered" && (
                    <Link to="/orders" search={{ tab: "all", open: String(r.order_id) }}><Pill s="ordered">{r.status_label}</Pill></Link>
                  )}
                  {r.status === "declined" && <Pill s="declined">Declined</Pill>}
                </div>
              </li>
            ))}
            {!list.length && <li className="py-10 text-center text-slate-500">No requests</li>}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <th className="px-4 py-2.5 font-bold">Retailer</th><th className="px-4 py-2.5 font-bold">Distributor</th><th className="px-4 py-2.5 font-bold">Asked for</th><th className="px-4 py-2.5 font-bold">When</th><th className="px-4 py-2.5 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((r) => (
                  <tr key={r._id} className="align-top">
                    <td className="px-4 py-3"><Link to={`/customer/${r.customer?._id}`} className="font-semibold text-slate-900 hover:text-blue-600">{r.customer?.name}</Link><div className="text-[12px] text-slate-500">{[r.customer?.city, r.login_name].filter(Boolean).join(" · ")}</div></td>
                    <td className="px-4 py-3">{r.distributor ? <Link to={`/customer/${r.distributor._id}`} className="font-semibold text-slate-900 hover:text-blue-600">{r.distributor.name}</Link> : "—"}</td>
                    <td className="px-4 py-3"><Lines lines={r.lines} />{r.note && <div className="text-[12px] text-slate-500 mt-1">Note: “{r.note}”</div>}</td>
                    <td className="px-4 py-3 text-[12px] text-slate-500 whitespace-nowrap">{timeAgo(new Date(r.created_at).getTime())}</td>
                    <td className="px-4 py-3"><Pill s={r.status}>{r.status_label}</Pill></td>
                  </tr>
                ))}
                {!list.length && <tr><td colSpan={5} className="py-10 text-center text-slate-500">No retailer requests</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {data && <ShowMore shown={list.length} total={data.total || 0} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(data.total)} noun="requests" />}
      </div>

      {declining && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4" onKeyDown={(e) => { if (e.key === "Escape") setDeclining(null); }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <div><h3 className="font-bold text-slate-900">Decline {declining.request_number}</h3><p className="text-[12px] text-slate-500 mt-0.5">{declining.customer?.name} · {declining.login_name}. The shop sees “Declined: your reason” in the app.</p></div>
              <button type="button" onClick={() => setDeclining(null)} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
            </div>
            <div className="px-5 py-4">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Reason</label>
              <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} rows={3} placeholder="e.g. These powers are not kept; we called the shop" className="w-full px-3 py-2 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500" />
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70 rounded-b-2xl">
              <button type="button" onClick={() => setDeclining(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700">Cancel</button>
              <button type="button" disabled={busy} onClick={decline} className="h-9 px-4 rounded-lg bg-rose-600 text-white text-[13px] font-semibold disabled:opacity-60">{busy ? "Declining…" : "Decline request"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
