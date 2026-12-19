import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";

// Manual 17.1: cancel with a reason (the shop sees it). Shell and the field styles are shared with
// PriceConfirmation.jsx.
export const CANCEL_REASONS = ["Customer asked by phone", "Customer asked on WhatsApp", "Not available", "Duplicate order", "Account on hold", "Other"];
export const btn = "h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50";
export const input = "w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500";
export const label = "block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1";

export function Shell({ title, sub, children, footer, onClose, wide }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className={`bg-white rounded-2xl shadow-2xl w-full ${wide === "xl" ? "max-w-4xl" : wide ? "max-w-2xl" : "max-w-md"} max-h-[92vh] flex flex-col`}>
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
