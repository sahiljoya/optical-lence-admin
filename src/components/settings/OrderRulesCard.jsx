import { useEffect, useState } from "react";
import { ClipboardList, Loader2 } from "lucide-react";
import { notify } from "@/lib/notify";
import { currentUser } from "@/lib/roles";
import { settingsService } from "@/services/settingsService";

// Settings › Orders (manual 16): the shop may change or cancel an order in the app until 5:00 PM on
// the day of the order and before it is packed (decision Q16.1 A, 17 Dec 2026; fixed, not a setting). Auto-confirm is now per shop: Customer Details › Order settings › Auto
// Accept (manual 10.7, decision Q10.1 A, 16 Dec 2026); the switch that was here is gone.
// Unusual parcel quantity (manual 18.6): the checkout window compares each parcel line with the
// shop's own history of the same product and range. Owners change the limits.
const DEF = { warn: 3, crit: 6, min: 6 };

export function OrderRulesCard() {
  const owner = currentUser()?.role?.name === "admin";
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(DEF);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await settingsService.getPlatformSettings();
      if (res.error === false) setQ({ ...DEF, ...(res.data?.orders?.qty_check || {}) });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    const warn = Number(edit.warn);
    const crit = Number(edit.crit);
    const min = Math.round(Number(edit.min));
    if (!(warn > 1) || !(crit > warn)) return notify.warning("Critical must be more than Warning, both above 1.");
    if (!(min >= 1)) return notify.warning("Check from at least 1 pair.");
    setSaving(true);
    try {
      const res = await settingsService.saveQtyCheck({ warn, crit, min });
      if (res.error === false) {
        notify.success(res.message || "Saved.");
        setEdit(null);
        await load();
      } else {
        notify.error(res.message || "Could not save.");
      }
    } catch (err) {
      notify.error(err.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500";

  return (
    <div className="vw-card overflow-hidden h-fit">
      <div className="p-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="font-black text-[15px] text-slate-800 flex items-center gap-2"><ClipboardList size={18} className="text-sky-600" /> Orders</h3>
        <p className="text-[12px] text-slate-500 mt-1">How an order moves: Received (Waiting for Sales), Accepted, Picking, Packed, Dispatched.</p>
      </div>
      <div className="p-5 space-y-5">
        <p className="text-[12px] text-slate-500">Which shops are confirmed by the system without a staff step is set on each shop: <b>Customer Details › Order settings › Auto Accept</b>. Every shop starts on Review.</p>
        <div>
          <span className="block text-[13px] font-semibold text-slate-800">Shop may change or cancel in the app</span>
          <span className="block text-[12px] text-slate-500 mt-0.5">Until <b>5:00 PM</b> on the day of the order, and only before it is packed. An order placed after 5:00 PM cannot be changed in the app. After that the app says "call the order desk", and only staff change it, after a phone call (manual 16).</span>
        </div>
        <div className="pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-[13px] font-semibold text-slate-800">Unusual parcel quantity</span>
            {owner && !edit && !loading && (
              <button type="button" onClick={() => setEdit({ ...q })} className="h-8 px-3 text-[12px] font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-lg hover:bg-blue-100">Change</button>
            )}
          </div>
          <span className="block text-[12px] text-slate-500 mt-0.5">Compared with the shop’s own history of the same product and range (6 months, 1 year, 5 years) when an order is placed.</span>
          {loading ? (
            <div className="mt-2 text-[13px] text-slate-500 flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Loading...</div>
          ) : edit ? (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <label className="block"><span className="block text-[11px] font-bold text-slate-500 mb-1">Warning at × usual</span><input value={edit.warn} onChange={(e) => setEdit({ ...edit, warn: e.target.value })} inputMode="decimal" className={inputCls} /></label>
                <label className="block"><span className="block text-[11px] font-bold text-slate-500 mb-1">Critical at × usual</span><input value={edit.crit} onChange={(e) => setEdit({ ...edit, crit: e.target.value })} inputMode="decimal" className={inputCls} /></label>
                <label className="block"><span className="block text-[11px] font-bold text-slate-500 mb-1">Only from … pairs</span><input value={edit.min} onChange={(e) => setEdit({ ...edit, min: e.target.value })} inputMode="numeric" className={inputCls} /></label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEdit(null)} className="px-3 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="button" onClick={save} disabled={saving} className="px-3 py-1.5 text-[12px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
              </div>
            </div>
          ) : (
            <ul className="mt-2 space-y-1 text-[12px] text-slate-600">
              <li><b>Warning:</b> {q.warn}× the shop’s usual pairs for that product and range (or 1.5× its most). A reason is asked and logged.</li>
              <li><b>Critical · Auto Hold:</b> {q.crit}× the usual and more than its most. The order waits for approval; no picking or dispatch until accepted.</li>
              <li><b>Checked from:</b> {q.min} pairs on a line.</li>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
