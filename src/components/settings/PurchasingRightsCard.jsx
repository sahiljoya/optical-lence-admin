import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { superMasterApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { roleLabel } from "@/lib/terms";

// Access (owners): rights given to named people, not to a whole role (decisions 1 Dec 2026).
// - Super Masters & N/A: ONE person edits Super Masters and marks powers N/A (Rajat FU-1). No password.
// - Purchase reviewers: create and change power ranges; approve "Update them now" (Aasma, Manoj).
// - Looks after purchasing: gets Super Master suggestions as Tasks and is told of every change.
export function PurchasingRightsCard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const load = () => superMasterApi.people().then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (err) return null;
  if (!d) return <div className="vw-card p-4 mb-4 text-[13px] text-slate-500">Loading purchasing rights…</div>;

  const staff = d.staff.filter((u) => !u.owner);
  const owners = d.staff.filter((u) => u.owner);
  const reviewerIds = new Set(d.reviewers.map((u) => String(u._id)));
  const run = async (fn) => { try { await fn(); notify.success("Saved"); load(); } catch (e) { notify.error(e.message); } };

  return (
    <div className="vw-card p-4 sm:p-5 mb-4">
      <h3 className="font-black text-[15px] text-slate-800 flex items-center gap-2"><Lock size={16} className="text-blue-600" /> Purchasing rights</h3>
      <p className="text-[12px] text-slate-500 mt-0.5 mb-4">Given to named people. Each change is in Activity Logs.</p>
      <div className="grid md:grid-cols-3 gap-4">
        <label className="block">
          <span className="block text-[12px] font-bold text-slate-700 mb-1">Super Masters &amp; N/A</span>
          <select className="h-9 w-full px-2 rounded-lg border border-slate-200 bg-white text-[13px]" value={d.na_person?._id || ""}
            onChange={(e) => run(() => superMasterApi.setNaPerson(e.target.value || null))}>
            <option value="">Nobody yet</option>
            {d.staff.map((u) => <option key={u._id} value={u._id}>{u.name} · {roleLabel(u.role)}</option>)}
          </select>
          <span className="block text-[11.5px] text-slate-500 mt-1">One person. Adds, edits, removes and stops using Super Masters, and marks powers N/A (products too). No password.</span>
        </label>
        <div>
          <span className="block text-[12px] font-bold text-slate-700 mb-1">Purchase reviewers</span>
          <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
            {staff.map((u) => (
              <label key={u._id} className="flex items-center gap-2 px-2.5 py-1.5 text-[13px] cursor-pointer hover:bg-slate-50">
                <input type="checkbox" checked={reviewerIds.has(String(u._id))} onChange={(e) => run(() => superMasterApi.setReviewer(u._id, e.target.checked))} />
                <span className="flex-1">{u.name}</span><span className="text-[11px] text-slate-400">{roleLabel(u.role)}</span>
              </label>
            ))}
          </div>
          <span className="block text-[11.5px] text-slate-500 mt-1">Owners are always reviewers. Reviewers create and change power ranges and approve “Update them now”.</span>
        </div>
        <label className="block">
          <span className="block text-[12px] font-bold text-slate-700 mb-1">Looks after purchasing</span>
          <select className="h-9 w-full px-2 rounded-lg border border-slate-200 bg-white text-[13px]" value={d.purchase_owner?._id || ""}
            onChange={(e) => e.target.value && run(() => superMasterApi.setPurchaseOwner(e.target.value))}>
            {!d.purchase_owner && <option value="">Choose an owner</option>}
            {owners.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
          <span className="block text-[11.5px] text-slate-500 mt-1">Gets the purchase team’s Super Master suggestions as Tasks and is told of every Super Master change.</span>
        </label>
      </div>
    </div>
  );
}
