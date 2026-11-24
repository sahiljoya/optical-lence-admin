import { useEffect, useState } from "react";
import { Users, Loader2 } from "lucide-react";
import { notify } from "@/lib/notify";
import { settingsService } from "@/services/settingsService";

// Settings › People (manual sections 4 and 35): whether salespeople see every customer of their
// business or only the shops assigned to them.
export function PeopleRulesCard() {
  const [seeAll, setSeeAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    settingsService
      .getPlatformSettings()
      .then((res) => {
        if (res.error === false) setSeeAll(!!res.data?.sales_see_all_customers);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggle = async () => {
    const next = !seeAll;
    setSaving(true);
    try {
      const res = await settingsService.updatePlatformSettings({ sales_see_all_customers: next });
      if (res.error === false) {
        setSeeAll(next);
        notify.success(next ? "Salespeople now see every customer." : "Salespeople now see only their own shops.");
      } else {
        notify.error(res.message || "Could not save.");
      }
    } catch (err) {
      notify.error(err.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="vw-card overflow-hidden h-fit">
      <div className="p-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="font-black text-[15px] text-slate-800 flex items-center gap-2">
          <Users size={18} className="text-sky-600" /> People
        </h3>
        <p className="text-[12px] text-slate-500 mt-1">Who sees which customers.</p>
      </div>
      <div className="p-5">
        {loading ? (
          <div className="text-[13px] text-slate-500 flex items-center gap-2">
            <Loader2 size={15} className="animate-spin" /> Loading...
          </div>
        ) : (
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <span>
              <span className="block text-[13px] font-semibold text-slate-800">Salespeople see every customer</span>
              <span className="block text-[12px] text-slate-500 mt-0.5">
                Off: each salesperson sees only the shops assigned to them (their customers, orders and requests).
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={seeAll}
              aria-label="Switch: Salespeople see every customer"
              title="Switch: Salespeople see every customer"
              disabled={saving}
              onClick={toggle}
              className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-60 ${seeAll ? "bg-emerald-500" : "bg-slate-300"}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${seeAll ? "translate-x-5" : ""}`} />
            </button>
          </label>
        )}
      </div>
    </div>
  );
}
