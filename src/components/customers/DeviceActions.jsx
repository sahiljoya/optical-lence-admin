import { useState } from "react";
import { X, Loader2, Smartphone, Globe } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/hooks/useConfirm";

// Shared bits of Customer devices (manual 15): the device cell, status pill, and the
// Approve (code check) / Refuse / Sign out / Remove buttons.
export const ago = (ms) => {
  if (!ms) return "—";
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
};
const ST = { approved: ["Approved", "bg-emerald-50 text-emerald-700 border-emerald-200"], waiting: ["Waiting for a call", "bg-amber-50 text-amber-800 border-amber-200"], refused: ["Refused", "bg-rose-50 text-rose-700 border-rose-200"], removed: ["Removed", "bg-slate-50 text-slate-500 border-slate-200"] };
export const DevicePill = ({ d }) => (
  <>
    <span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${ST[d.status]?.[1]}`}>{ST[d.status]?.[0] || d.status}</span>
    {d.status === "approved" && !d.signed_in && <div className="text-[11px] text-slate-400">signed out</div>}
  </>
);
export const DeviceCell = ({ d }) => (
  <div className="flex items-start gap-2">
    <span className="mt-0.5 text-slate-500">{d.device.kind === "web" ? <Globe size={15} /> : <Smartphone size={15} />}</span>
    <div className="min-w-0">
      <div className="text-slate-800">{d.device.name}</div>
      <div className="text-[11px] text-slate-500">{d.device.kind === "web" ? "Website" : "Mobile app"} · <span className="font-mono">{String(d.device.id).slice(0, 14)}</span></div>
    </div>
  </div>
);
export const Seen = ({ d }) => (d.active ? <b className="text-emerald-600">● Active now</b> : <span>{ago(d.last_used)}</span>);

const btn = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-60";

export function DeviceButtons({ d, limitText, onDone }) {
  const { confirm, confirmDialog } = useConfirm();
  const [approving, setApproving] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn, okMsg) => {
    setBusy(true);
    try { const r = await fn(); notify.success(r?.message || okMsg); onDone?.(); return true; }
    catch (e) { notify.error(e.message || "Could not do that."); return false; }
    finally { setBusy(false); }
  };
  const approve = async () => {
    if (!code.trim()) return notify.warning("Type the code the caller reads from the screen.");
    if (await run(() => customerService.approveDevice(d._id, code.trim()), "Approved")) { setApproving(false); setCode(""); }
  };
  return (
    <div className="flex gap-1.5 justify-end">
      {d.status === "waiting" && <>
        <button disabled={busy} className="vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg" onClick={() => setApproving(true)}>Approve</button>
        <button disabled={busy} className={btn} onClick={async () => { if (await confirm(`${d.shop.name} · ${d.login.name} · ${d.device.name}. It stays blocked.`, { title: "Refuse this device?", acceptLabel: "Refuse" })) run(() => customerService.refuseDevice(d._id), "Refused"); }}>Refuse</button>
      </>}
      {d.status === "approved" && <>
        {d.signed_in && <button disabled={busy} className={btn} onClick={() => run(() => customerService.signOutDevice(d._id), "Signed out")}>Sign out</button>}
        <button disabled={busy} className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60" onClick={async () => { if (await confirm(`${d.shop.name} · ${d.login.name}. The device is signed out and can no longer sign in without a new approval. The login's limit stays, so a new device can be approved in its place.`, { title: `Remove ${d.device.name}?`, acceptLabel: "Remove device", danger: true })) run(() => customerService.removeDevice(d._id), "Removed"); }}>Remove</button>
      </>}
      {approving && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4 text-left">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <div><h3 className="font-bold text-slate-900">Approve this device?</h3><p className="text-[12px] text-slate-500">{d.shop.name} · {d.login.name} ({d.login.phone}) · {d.device.name}, {d.device.kind === "web" ? "website" : "mobile app"}</p></div>
              <button onClick={() => setApproving(false)} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[12px] text-amber-900">Approve only on a call with the shop's owner, and only if the code the caller reads out matches.</div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">Code the caller reads from the screen</label>
              <input autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === "Enter" && approve()} placeholder="e.g. K7Q-42M" className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[14px] font-mono tracking-wider focus:outline-none focus:border-blue-500" />
              {limitText && <p className="text-[12px] text-slate-500">{limitText}</p>}
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">
              <button className={btn} onClick={() => setApproving(false)}>Cancel</button>
              <button disabled={busy} onClick={approve} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg inline-flex items-center gap-1.5">{busy && <Loader2 size={13} className="animate-spin" />}Approve device</button>
            </div>
          </div>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
