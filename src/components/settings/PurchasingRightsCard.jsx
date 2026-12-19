import { useEffect, useState } from "react";
import { KeyRound, Lock } from "lucide-react";
import { superMasterApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { Modal, btnPrimary, btnSecondary, inputCls, labelCls, fmtDateTime } from "@/pages/purchasing/shared";

// Access (owners), decisions 19 Dec 2026:
// - Purchase reviewers (Reviewer with the Purchase module, ticked above per reviewer) edit Super
//   Masters like the owners do. Shown here, changed with the modules.
// - The owner's password: one separate password, asked for when powers are marked N/A and when
//   someone stops using a Super Master. Not anyone's login password.
// - Looks after purchasing: gets Super Master suggestions as Tasks and is told of every change.
export function PurchasingRightsCard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState(false);
  const load = () => superMasterApi.people().then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (err) return null;
  if (!d) return <div className="vw-card p-4 mb-4 text-[13px] text-slate-500">Loading purchasing rights…</div>;

  const pw = d.owner_password;
  const setOwner = async (id) => { try { await superMasterApi.setPurchaseOwner(id); notify.success("Saved"); load(); } catch (e) { notify.error(e.message); } };
  const title = "block text-[12px] font-bold text-slate-700 mb-1";
  const hint = "block text-[11.5px] text-slate-500 mt-1";

  return (
    <div className="vw-card p-4 sm:p-5 mb-4">
      <h3 className="font-black text-[15px] text-slate-800 flex items-center gap-2"><Lock size={16} className="text-blue-600" /> Purchasing rights</h3>
      <p className="text-[12px] text-slate-500 mt-0.5 mb-4">Super Masters, N/A powers and suggestions. Each change is in Activity Logs.</p>
      <div className="grid md:grid-cols-3 gap-4">
        <div>
          <span className={title}>Who edits Super Masters</span>
          <p className="text-[13px] text-slate-800">Owners{d.reviewers.length ? ` and ${d.reviewers.map((u) => u.name).join(", ")}` : ""}</p>
          <span className={hint}>Owners, and reviewers with the Purchase module (change it under Reviewer modules). The purchase team views them and suggests by Task.</span>
        </div>
        <div>
          <span className={title}>Owner’s password</span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnSecondary + " px-3"} onClick={() => setAsking(true)}><KeyRound size={14} /> {pw.set ? "Change the owner’s password" : "Set the owner’s password"}</button>
          </div>
          <span className={hint + (pw.set ? "" : " !text-rose-700 font-semibold")}>{pw.set ? `Last set ${fmtDateTime(pw.set_at)} by ${pw.set_by}.` : "Not set yet: nobody can mark N/A powers or stop using a Super Master."}</span>
          <span className={hint}>Asked for when powers are marked N/A and when someone stops using a Super Master. Not a login password.</span>
        </div>
        <label className="block">
          <span className={title}>Looks after purchasing</span>
          <select className="h-9 w-full px-2 rounded-lg border border-slate-200 bg-white text-[13px]" value={d.purchase_owner?._id || ""} onChange={(e) => e.target.value && setOwner(e.target.value)}>
            {!d.purchase_owner && <option value="">Choose an owner</option>}
            {d.owners.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
          <span className={hint}>Gets the purchase team’s Super Master suggestions as Tasks and is told of every Super Master change.</span>
        </label>
      </div>
      {asking && <PasswordWindow isSet={pw.set} onClose={() => setAsking(false)} onSaved={() => { setAsking(false); load(); }} />}
    </div>
  );
}

function PasswordWindow({ isSet, onClose, onSaved }) {
  const [f, setF] = useState({ current: "", password: "", again: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const type = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setError(""); };
  const save = async (e) => {
    e.preventDefault();
    if (f.password.length < 4) return setError("The new password needs at least 4 characters.");
    if (f.password !== f.again) return setError("The two new passwords are not the same.");
    setBusy(true);
    try { await superMasterApi.setOwnerPassword(f.current, f.password); notify.success("Password saved"); onSaved(); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  const field = (k, label, auto) => (
    <label className="block"><span className={labelCls}>{label}</span><input className={inputCls} type="password" autoComplete={auto} value={f[k]} onChange={type(k)} /></label>
  );
  return (
    <Modal title={isSet ? "Change the owner’s password" : "Set the owner’s password"} subtitle="One password for purchasing, different from your login password." onClose={onClose}
      footer={<><button type="button" className={btnSecondary + " px-4"} onClick={onClose}>Cancel</button><button type="submit" form="set-owner-password" className={btnPrimary + " px-4"} disabled={busy}>{isSet ? "Change" : "Set"}</button></>}>
      <form id="set-owner-password" onSubmit={save} className="space-y-3">
        {field("current", isSet ? "Current password (forgotten? type your own login password)" : "Your own login password", "off")}
        {field("password", "New password (4 or more characters)", "new-password")}
        {field("again", "New password again", "new-password")}
        {error && <p className="text-[12.5px] font-semibold text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
