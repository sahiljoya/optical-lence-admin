import { useState } from "react";
import { inr } from "@/lib/format";

// "Price" on a cart line (manual 18.5): a price for this order only. The next order goes back to the
// normal price. The server checks the lowest price this login may give.
export function PriceModal({ line, li, onSave, onClose }) {
  const [v, setV] = useState(li.price_pair < li.normal_pair ? String(li.price_pair) : "");
  const [err, setErr] = useState("");
  const save = () => {
    const n = Number(String(v).replace(/[^\d.]/g, ""));
    if (!(n > 0)) return setErr("Type a price above ₹0.");
    if (n > li.normal_pair) return setErr(`The price cannot be above the shop's price (${inr(li.normal_pair)} a pair).`);
    if (li.floor != null && n < li.floor - 0.005) return setErr(`Below your limit of ${inr(li.floor)} a pair. Anything lower: ask Accounts, who set it on the order.`);
    onSave(n);
  };
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-bold text-[15px] text-slate-800">Price for this order</h3>
          <p className="text-[12px] text-slate-500 mt-1">{line.name} · normal price {inr(li.normal_pair)} a pair. Applies to this order only; the next order goes back to the normal price.</p>
        </div>
        <div className="p-5 flex flex-col gap-3">
          <label className="block">
            <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">New price per pair (₹)</span>
            <input autoFocus value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} onKeyDown={(e) => { if (e.key === "Enter") save(); }} inputMode="decimal" className="w-full h-10 px-3 border border-slate-200 rounded-lg text-[14px] outline-none focus:border-blue-500" />
          </label>
          <div className="rounded-lg p-2.5 bg-sky-50 text-sky-900 text-[12px]">{li.floor_why}{li.floor != null && li.floor < li.normal_pair ? <> Your lowest: <b>{inr(li.floor)}</b>.</> : null} Anything lower: ask Accounts, who set it on the order.</div>
          {err && <div className="rounded-lg p-2.5 bg-rose-50 text-rose-800 text-[12px]">{err}</div>}
        </div>
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-200 rounded-lg">Cancel</button>
          {li.price_pair < li.normal_pair && <button type="button" onClick={() => onSave(null)} className="px-4 py-2 text-[13px] font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-100 rounded-lg">Back to normal price</button>}
          <button type="button" onClick={save} className="px-4 py-2 text-[13px] font-medium text-white rounded-lg bg-blue-600 hover:bg-blue-700">Save</button>
        </div>
      </div>
    </div>
  );
}
