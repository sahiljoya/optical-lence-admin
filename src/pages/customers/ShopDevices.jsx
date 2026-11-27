import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, MonitorSmartphone } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { currentUser } from "@/lib/roles";
import { DeviceButtons, DeviceCell, DevicePill, Seen } from "@/components/customers/DeviceActions";

// Customer page › Switches & logins › Devices (manual 15): every login's devices with its limit.
export function ShopDevices({ c }) {
  const [data, setData] = useState(null);
  const load = () => customerService.getShopDevices(c._id).then((r) => setData(r.data)).catch(() => setData({ logins: [], devices: [] }));
  useEffect(() => { load(); }, [c._id]); // eslint-disable-line react-hooks/exhaustive-deps
  const canManage = hasPermission("MANAGE_CUSTOMER_DEVICES");
  const isOwner = currentUser()?.role?.name === "admin";
  const change = async (l) => {
    const v = window.prompt(`Devices allowed for ${l.name} (app and website together). Normally raised only when a new device is approved on a call.`, String(l.limit));
    if (v === null) return;
    const n = Math.round(Number(v));
    if (!(n >= 1 && n <= 50)) return notify.warning("Type a number from 1 to 50.");
    try { const r = await customerService.setDeviceLimit(l._id, n); notify.success(r.message || "Saved"); load(); }
    catch (e) { notify.error(e.message || "Could not save."); }
  };
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2"><MonitorSmartphone size={16} className="text-blue-600" /> Devices</h3>
          <p className="text-[12px] text-slate-500 mt-0.5">Only approved devices can sign in, even with the right OTP.</p>
          {data && (
            <p className="text-[12px] text-slate-600 mt-1">Devices allowed: {data.logins.map((l, i) => (
              <span key={l._id}>{i ? " · " : ""}<b>{l.name}</b> {l.approved} of {l.limit}{isOwner && <button type="button" onClick={() => change(l)} className="ml-1 text-blue-600 font-semibold hover:underline">change</button>}</span>
            ))}</p>
          )}
        </div>
        <Link to="/devices" className="h-8 px-3 inline-flex items-center rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 shrink-0">All devices</Link>
      </div>
      {!data ? <div className="p-5 text-slate-400"><Loader2 size={16} className="animate-spin" /></div> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[12px] sm:text-[13px]">
            <thead style={{ background: "var(--soft-bg)" }}><tr>{["Login", "Device", "Seen", "Status", ""].map((h) => <th key={h} className="py-2 px-3 text-left text-[11px] uppercase tracking-wider text-slate-500 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {data.devices.map((d) => (
                <tr key={d._id} className="border-t border-slate-100">
                  <td className="py-2 px-3"><b className="text-slate-800">{d.login.name}</b><div className="text-[11px] text-slate-500">{d.login.phone}</div></td>
                  <td className="py-2 px-3"><DeviceCell d={d} /></td>
                  <td className="py-2 px-3 text-[12px]">{d.status === "waiting" ? `${d.tries} ${d.tries === 1 ? "try" : "tries"}` : <Seen d={d} />}</td>
                  <td className="py-2 px-3"><DevicePill d={d} /></td>
                  <td className="py-2 px-3">{canManage && <DeviceButtons d={d} onDone={load} />}</td>
                </tr>
              ))}
              {!data.devices.length && <tr><td colSpan={5} className="py-8 text-center text-slate-500">No devices yet. The first device a login signs in on is approved by itself.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
