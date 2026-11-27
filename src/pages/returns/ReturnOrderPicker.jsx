import { useEffect, useRef, useState } from "react";
import { Search, Loader2 } from "lucide-react";
import { returnService } from "@/services/returnService";

// Log return: the shop's delivered orders (newest first, 10 at a time with "Load more", search by
// order number), then the lens line of the chosen order. A line shows how many pieces can still
// come back (delivered less earlier returns).
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmy = (ms) => { if (!ms) return ""; const d = new Date(Number(ms)); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
const f2 = (v) => (v === null || v === undefined ? null : (Number(v) > 0 ? `+${Number(v).toFixed(2)}` : Number(v).toFixed(2)));
export const powerText = (l) => [l.sph !== null && l.sph !== undefined ? `SPH ${f2(l.sph)}` : null, l.cyl ? `CYL ${f2(l.cyl)}` : null, l.axis ? `AXIS ${l.axis}` : null, l.add ? `ADD ${f2(l.add)}` : null].filter(Boolean).join(" ");
const inr = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;

export function ReturnOrderPicker({ customerId, order, line, onOrder, onLine }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);

  const load = async (p, text, append) => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await returnService.getReturnableOrders({ customerId, search: text.trim() || undefined, page: p, limit: 10 });
      if (id !== reqId.current) return;
      const d = res?.data || {};
      setList((prev) => (append ? [...prev, ...(d.list || [])] : d.list || []));
      setPage(p);
      setHasMore(!!d.hasMore);
      setTotal(d.total || 0);
    } catch {
      if (id === reqId.current && !append) { setList([]); setHasMore(false); setTotal(0); }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!customerId || order) return undefined;
    const t = setTimeout(() => load(1, q, false), q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, q, !!order]);

  if (!customerId) return <div className="text-[12px] text-slate-400 py-2">Choose the shop first.</div>;

  if (order) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13px]">
          <span className="flex-1 min-w-0 truncate"><b className="font-mono text-slate-800">{order.order_number}</b><span className="text-slate-500"> · delivered order of {dmy(order.date)} · {inr(order.total_amount)}</span></span>
          <button type="button" onClick={() => { onLine(null); onOrder(null); }} className="text-[12px] font-semibold text-blue-600 hover:underline shrink-0">Change</button>
        </div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Lens from this order *</div>
        <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100 max-h-56 overflow-y-auto">
          {order.lines.map((l) => {
            const blocked = l.return_status === "Do Not Take";
            const none = l.returnable <= 0;
            const on = line && String(line.order_item_id) === String(l.order_item_id);
            return (
              <li key={l.order_item_id}>
                <button type="button" disabled={blocked || none} onClick={() => onLine(l)}
                  className={`w-full text-left px-3 py-2 text-[12px] ${on ? "bg-blue-50" : "hover:bg-slate-50"} disabled:opacity-50 disabled:cursor-not-allowed`}>
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-slate-800 text-[13px]">{l.product}{l.product_code ? <span className="font-normal text-slate-500"> · {l.product_code}</span> : null}</b>
                    {on && <span className="text-[11px] font-semibold text-blue-700">Chosen</span>}
                  </div>
                  <div className="text-slate-600 font-mono">{powerText(l)}</div>
                  <div className="text-slate-500">
                    {l.pieces} pcs delivered{l.unit === "pair" ? ` (${l.pieces / 2} pair)` : ""} · {inr(l.unit_price)} per piece
                    {l.returned ? ` · ${l.returned} already returned` : ""}
                    {blocked ? <span className="text-rose-600"> · "Do Not Take": no returns</span> : none ? <span className="text-rose-600"> · nothing left to return</span> : <span className="text-emerald-700"> · {l.returnable} can come back</span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 overflow-hidden">
      <label className="flex items-center gap-2 h-10 px-3 border-b border-slate-100 bg-white">
        <Search size={15} className="text-slate-400 shrink-0" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order number" className="flex-1 min-w-0 outline-none text-[13px]" aria-label="Search order number" />
        {loading && <Loader2 size={14} className="animate-spin text-slate-400" />}
      </label>
      <ul className="max-h-56 overflow-y-auto divide-y divide-slate-100">
        {list.map((o) => (
          <li key={o._id}>
            <button type="button" onClick={() => onOrder(o)} className="w-full text-left px-3 py-2 hover:bg-slate-50 text-[13px]">
              <b className="font-mono text-slate-800">{o.order_number}</b>
              <span className="text-slate-500"> · {dmy(o.date)} · {o.lines.length} lens line{o.lines.length === 1 ? "" : "s"} · {inr(o.total_amount)}</span>
            </button>
          </li>
        ))}
        {!loading && list.length === 0 && (
          <li className="px-3 py-3 text-[12px] text-slate-500">{q ? "No delivered order matches this number." : "This shop has no delivered orders. Only delivered lenses can be returned."}</li>
        )}
        {loading && list.length === 0 && <li className="px-3 py-3 text-[12px] text-slate-400">Loading…</li>}
      </ul>
      {list.length > 0 && (
        <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500">
          <span>Showing {list.length} of {total} delivered orders</span>
          {hasMore && (
            <button type="button" disabled={loading} onClick={() => load(page + 1, q, true)} className="font-semibold text-blue-600 hover:underline disabled:opacity-60">
              {loading ? "Loading…" : `Load ${Math.min(10, total - list.length)} more`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
