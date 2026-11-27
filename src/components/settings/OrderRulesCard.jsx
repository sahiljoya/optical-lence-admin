import { useEffect, useState } from "react";
import { ClipboardList, Loader2 } from "lucide-react";
import { notify } from "@/lib/notify";
import { settingsService } from "@/services/settingsService";

// Settings › Orders (manual 16): auto-confirm (off until the stock count can be trusted) and how
// long the shop may change or cancel an order in the app (also only until it is packed).
export function OrderRulesCard() {
  const [auto, setAuto] = useState(false);
  const [mins, setMins] = useState(60);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    settingsService.getPlatformSettings()
      .then((res) => { if (res.error === false) { setAuto(!!res.data?.orders?.auto_confirm); setMins(res.data?.orders?.change_minutes ?? 60); } })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const save = async (patch, ok) => {
    setSaving(true);
    try {
      const res = await settingsService.updatePlatformSettings(patch);
      if (res.error === false) notify.success(ok);
      else notify.error(res.message || "Could not save.");
      return res.error === false;
    } catch (err) { notify.error(err.message || "Could not save."); return false; }
    finally { setSaving(false); }
  };

  return (
    <div className="vw-card overflow-hidden h-fit">
      <div className="p-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="font-black text-[15px] text-slate-800 flex items-center gap-2"><ClipboardList size={18} className="text-sky-600" /> Orders</h3>
        <p className="text-[12px] text-slate-500 mt-1">How an order moves: Received, Confirmed, Picked, Packed, Handed to courier.</p>
      </div>
      <div className="p-5 space-y-5">
        {loading ? <div className="text-[13px] text-slate-500 flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Loading...</div> : (
          <>
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <span>
                <span className="block text-[13px] font-semibold text-slate-800">Auto-confirm orders</span>
                <span className="block text-[12px] text-slate-500 mt-0.5">When on, an order that is fully in stock, within credit, from a shop on normal (Credit) status and with no RX line is confirmed by the system with no staff step. Keep off until the stock count can be trusted.</span>
              </span>
              <input type="checkbox" className="mt-1 w-5 h-5" disabled={saving} checked={auto} onChange={async (e) => { const v = e.target.checked; if (await save({ order_auto_confirm: v }, v ? "Auto-confirm is on." : "Auto-confirm is off: staff confirm every order.")) setAuto(v); }} />
            </label>
            <div>
              <span className="block text-[13px] font-semibold text-slate-800">Shop may change or cancel for</span>
              <span className="block text-[12px] text-slate-500 mt-0.5">Minutes after placing the order, and only until it is packed. After that the app says "call the order desk".</span>
              <div className="flex items-center gap-2 mt-2">
                <input inputMode="numeric" value={mins} onChange={(e) => setMins(e.target.value)} className="w-24 h-9 px-3 rounded-lg border border-slate-200 text-[13px]" />
                <span className="text-[13px] text-slate-600">minutes</span>
                <button type="button" disabled={saving} onClick={() => { const n = Math.round(Number(mins)); if (!(n >= 0 && n <= 1440)) return notify.warning("Type minutes from 0 to 1440."); save({ order_change_minutes: n }, `The shop may change or cancel for ${n} minutes.`); }} className="vw-btn-primary h-9 px-4 text-[13px] font-semibold rounded-lg disabled:opacity-60">Save</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
