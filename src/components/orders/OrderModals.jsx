import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";

// Manual 17.1: cancel with a reason (the shop sees it), and a discount on this order only.
export const CANCEL_REASONS = ["Customer asked by phone", "Customer asked on WhatsApp", "Not available", "Duplicate order", "Account on hold", "Other"];
const btn = "h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50";
const input = "w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500";
const label = "block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1";

function Shell({ title, sub, children, footer, onClose, wide }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className={`bg-white rounded-2xl shadow-2xl w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[92vh] flex flex-col`}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div><h3 className="font-bold text-slate-900">{title}</h3>{sub && <p className="text-[12px] text-slate-500 mt-0.5">{sub}</p>}</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-4 space-y-3 overflow-y-auto">{children}</div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">{footer}</div>
      </div>
    </div>
  );
}

export function CancelOrderModal({ order, onClose, onDone }) {
  const [reason, setReason] = useState(CANCEL_REASONS[0]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (reason === "Other" && !note.trim()) return notify.warning("Write the reason.");
    setBusy(true);
    try { const r = await orderApi.cancelOrder(order.dbId || order._id, reason, note.trim()); notify.success(r?.message || "Order cancelled"); onDone && onDone(); onClose(); }
    catch (e) { notify.error(e.message || "Could not cancel"); }
    finally { setBusy(false); }
  };
  return (
    <Shell title={`Cancel ${order.order_number || order.id}?`} sub="Reserved stock is released and the shop is told the reason." onClose={onClose}
      footer={<><button className={btn} onClick={onClose}>Keep order</button><button disabled={busy} onClick={go} className="h-9 px-4 rounded-lg bg-rose-600 text-white text-[13px] font-semibold hover:bg-rose-700 disabled:opacity-60 inline-flex items-center gap-1.5">{busy && <Loader2 size={13} className="animate-spin" />}Cancel order</button></>}>
      <span className={label}>Reason *</span>
      <select value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} bg-white`}>{CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
      {(reason === "Other" || note) && <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reason === "Other" ? "Write the reason *" : "More detail (optional)"} />}
      <p className="text-[11px] text-slate-500">The shop sees {reason === "Account on hold" ? "“Cancelled: please call Accounts”" : `“Cancelled by Vishal: ${reason === "Other" ? note || "…" : reason}”`}.</p>
    </Shell>
  );
}

const money = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;

// One price per pair or % per line, and/or % or a new total on the whole order; a reason.
export function DiscountModal({ order, canAny, onClose, onDone }) {
  const [vals, setVals] = useState({});
  const [wk, setWk] = useState(order.order_discount?.kind || "");
  const [wv, setWv] = useState(order.order_discount?.value ?? "");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const parse = (t) => {
    const s = String(t || "").trim();
    if (!s) return null;
    if (s.endsWith("%")) return { kind: "pct", value: Number(s.slice(0, -1)) };
    return { kind: "price", value: Number(s) };
  };
  const go = async () => {
    if (!why.trim()) return notify.warning("Write why the discount is given.");
    const lines = Object.entries(vals).map(([item_id, t]) => ({ item_id, ...parse(t) })).filter((l) => l.kind && Number.isFinite(l.value));
    setBusy(true);
    try {
      const r = await orderApi.giveDiscount(order._id, { lines, whole: wk && wv !== "" ? { kind: wk, value: Number(wv) } : null, reason: why.trim() });
      notify.success(r?.message || "Saved");
      onDone && onDone(); onClose();
    } catch (e) { notify.error(e.message || "Could not save the discount"); }
    finally { setBusy(false); }
  };
  return (
    <Shell wide title={`Discount on ${order.order_number}`} sub={`For this order only: the shop's price list does not change. Type a price per pair or a % (for example 240 or 5%). ${canAny ? "You can give any discount." : "Down to the next grade's price is given at once; lower goes to Accounts."}`} onClose={onClose}
      footer={<><button className={btn} onClick={onClose}>Cancel</button><button disabled={busy} onClick={go} className="vw-btn-primary h-9 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60">{busy && <Loader2 size={13} className="animate-spin" />}Save discount</button></>}>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead><tr className="text-[11px] uppercase tracking-wider text-slate-500"><th className="text-left py-1">Lens</th><th className="text-right py-1">Normal / pair</th><th className="text-right py-1">Now</th><th className="text-right py-1">New price or %</th></tr></thead>
          <tbody>
            {order.items.map((it) => (
              <tr key={it._id} className="border-t border-slate-100">
                <td className="py-1.5">{it.product_name_text}<div className="text-[11px] text-slate-500 font-mono">SPH {it.sph}{it.cyl ? ` CYL ${it.cyl}` : ""} · {it.unit_quantity} {it.unit === "pair" ? "pairs" : "pcs"}</div></td>
                <td className="py-1.5 text-right">{money(it.normal_pair_price)}</td>
                <td className="py-1.5 text-right">{money(it.pair_price)}</td>
                <td className="py-1.5 text-right"><input value={vals[it._id] || ""} onChange={(e) => setVals({ ...vals, [it._id]: e.target.value })} className="w-24 h-8 px-2 rounded border border-slate-200 text-right text-[13px]" placeholder="—" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><span className={label}>On the whole order</span>
          <select value={wk} onChange={(e) => setWk(e.target.value)} className={`${input} bg-white`}><option value="">No whole-order discount</option><option value="pct">% off the total</option><option value="total">New total (₹, before GST)</option></select></div>
        <div><span className={label}>Value</span><input className={input} inputMode="decimal" value={wv} disabled={!wk} onChange={(e) => setWv(e.target.value)} placeholder={wk === "pct" ? "e.g. 5" : "e.g. 4500"} /></div>
      </div>
      <div><span className={label}>Why *</span><input className={input} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. 300 pairs, agreed on the phone with the salesperson" /></div>
      <p className="text-[11px] text-slate-500">The invoice shows the normal price, the discount and the final price. The order value (credit in use) goes down at once.</p>
    </Shell>
  );
}
