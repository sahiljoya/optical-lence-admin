import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Clock, Info, Loader2, Search } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { BarsChart } from "@/pages/dashboard/components/Charts";
import { DeviceButtons, DeviceCell, DevicePill, Seen, ago } from "@/components/customers/DeviceActions";
import "@/styles/veriwide.css";

// Customers › Customer devices (manual 15): which phones and computers each shop login uses, who
// is signed in and active now, and new devices waiting for the shop's call.
const TABS = [["waiting", "Waiting for a call"], ["now", "Active now"], ["all", "All devices"], ["rules", "Rules"]];
const th = "py-2.5 px-3 text-left text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 font-semibold";
const td = "py-2.5 px-3 align-top";
const nf = (n) => Number(n || 0).toLocaleString("en-IN");

// Manual 15.1 (release 1.14): the four top boxes are filters; the chosen one has a blue border.
function Kpi({ label, value, sub, tone, on, onClick }) {
  const c = { good: "var(--t-green-ic)", warn: "var(--t-orange-ic)", none: "var(--t-blue-ic)" }[tone] || "var(--t-blue-ic)";
  return (
    <button type="button" onClick={onClick} title={`Show the ${label.toLowerCase()} list`} className={`vw-card p-3.5 border-l-4 text-left ${on ? "ring-2 ring-blue-500" : "hover:bg-slate-50"}`} style={{ borderLeftColor: c }}>
      <div className="text-[12px] text-slate-500">{label} ›</div>
      <div className="text-[24px] font-bold" style={tone === "warn" ? { color: "var(--t-orange-ic)" } : tone === "good" ? { color: "var(--t-green-ic)" } : undefined}>{nf(value)}</div>
      <div className="text-[11px] text-slate-500">{sub}</div>
    </button>
  );
}

function Rules({ s, onSaved }) {
  const [limit, setLimit] = useState(s.rules.new_login_limit);
  const [days, setDays] = useState(s.rules.session_days);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await customerService.setDeviceRules({ new_login_limit: Math.round(Number(limit)), session_days: Math.round(Number(days)) }); notify.success("Rules saved"); onSaved(); }
    catch (e) { notify.error(e.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const rows = [
    ["Devices a new login may use", `${s.rules.new_login_limit} (raised one at a time when Vishal approves another device)`],
    ["A device stays signed in for", `${s.rules.session_days} days of no use, then OTP again on the same device (no call needed)`],
    ["How a device is recognised", "Mobile app: an ID the app creates on install, kept in the phone's secure storage, with the model. Website: a long-lived device cookie with the browser. Reinstalling the app or clearing the browser makes it a new device."],
    ["Why not the MAC address", "iPhones, Android phones and browsers do not let apps read it, so it cannot be used."],
  ];
  return (
    <div className="vw-card p-4 sm:p-5 space-y-4">
      <h3 className="font-bold text-slate-800">Device rules</h3>
      <dl className="divide-y divide-slate-100 text-[13px]">
        {rows.map(([k, v]) => <div key={k} className="grid sm:grid-cols-[240px_1fr] gap-1 py-2"><dt className="text-slate-500">{k}</dt><dd className="text-slate-800">{v}</dd></div>)}
      </dl>
      {s.is_owner && (
        <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end max-w-xl">
          <label className="text-[12px] font-semibold text-slate-700">Devices per new login<input inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px]" /></label>
          <label className="text-[12px] font-semibold text-slate-700">Signed-in days without use<input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px]" /></label>
          <button disabled={busy} onClick={save} className="vw-btn-primary h-10 px-4 text-[13px] font-semibold rounded-lg disabled:opacity-60">Save</button>
        </div>
      )}
    </div>
  );
}

export function CustomerDevices() {
  const [tab, setTab] = useState("waiting");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [signed, setSigned] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const reqId = useRef(0);

  const load = async (page = 1, append = false, t = tab, text = q) => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const r = await customerService.getDevices({ tab: t, q: text.trim() || undefined, page, kind: kind || undefined, status: t === "all" ? status || undefined : undefined, signed: t === "all" ? signed || undefined : undefined });
      if (id !== reqId.current) return; // an older answer arrived late
      setData((prev) => (append && prev ? { ...r.data, list: [...prev.list, ...r.data.list] } : r.data));
    } catch (e) { if (id === reqId.current) notify.error(e.message || "Could not load devices."); }
    finally { if (id === reqId.current) setLoading(false); }
  };
  // Tab, filters or search changed: the first 50 again (typing waits a moment).
  useEffect(() => {
    if (tab === "rules") { load(1, false, tab); return undefined; }
    const t = setTimeout(() => load(1, false, tab), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [tab, q, kind, status, signed]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = !!(q.trim() || kind || status || signed);
  const clear = () => { setQ(""); setKind(""); setStatus(""); setSigned(""); };
  const chip = (on) => `h-8 px-3 rounded-full text-[12px] font-semibold border whitespace-nowrap ${on ? "bg-blue-50 border-blue-500 text-blue-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`;

  const s = data?.summary;
  const list = data?.list || [];
  const chart = (s?.hours || []).map((v, h) => ({ label: String(h), value: v, dim: h !== s.now_hour }));

  const table = (
    <table className="w-full min-w-[760px] text-[12px] sm:text-[13px]">
      <thead style={{ background: "var(--soft-bg)" }}><tr><th className={th}>Shop and login</th><th className={th}>Device</th><th className={th}>{tab === "waiting" ? "Tried" : "Seen"}</th><th className={th}>Status</th><th className={th} /></tr></thead>
      <tbody>
        {list.map((d) => (
          <tr key={d._id} className="border-t border-slate-100">
            <td className={td}><Link to={`/customer/${d.shop._id}`} className="font-semibold text-blue-600 hover:underline">{d.shop.name}</Link><div className="text-[11px] text-slate-500">{d.login.name} · {d.login.role} · {d.login.phone}</div></td>
            <td className={td}><DeviceCell d={d} /></td>
            <td className={`${td} whitespace-nowrap`}>{d.status === "waiting" ? `${d.tries} ${d.tries === 1 ? "try" : "tries"}, last ${ago(d.last_try)}` : <Seen d={d} />}</td>
            <td className={td}><DevicePill d={d} />{d.decided && d.status !== "waiting" && <div className="text-[11px] text-slate-400">{d.migrated ? "From the old device lock" : d.auto ? "First device" : `${d.decided.by}`}</div>}</td>
            <td className={td}>{s?.can_manage && <DeviceButtons d={d} onDone={() => load(1, false)} />}</td>
          </tr>
        ))}
        {!list.length && <tr><td colSpan={5} className="py-10 text-center text-slate-500">{filtered ? "Nothing matches the search or filters." : tab === "waiting" ? "No device waiting. New-device attempts appear here until someone approves or refuses them." : tab === "now" ? "Nobody is active right now." : tab === "signed" ? "No device is signed in." : "No devices."}</td></tr>}
      </tbody>
    </table>
  );

  const loginsTable = (
    <table className="w-full min-w-[640px] text-[12px] sm:text-[13px]">
      <thead style={{ background: "var(--soft-bg)" }}><tr><th className={th}>Shop</th><th className={th}>Login</th><th className={`${th} text-right`}>Devices</th><th className={`${th} text-right`}>Approved</th></tr></thead>
      <tbody>
        {list.map((x) => (
          <tr key={x._id} className="border-t border-slate-100">
            <td className={td}><Link to={`/customer/${x.shop._id}`} className="font-semibold text-blue-600 hover:underline">{x.shop.name}</Link><div className="text-[11px] text-slate-500">{x.shop.city}</div></td>
            <td className={td}>{x.login.name}<div className="text-[11px] text-slate-500">{x.login.role} · {x.login.phone}</div></td>
            <td className={`${td} text-right`}>{nf(x.devices)}</td>
            <td className={`${td} text-right`}>{nf(x.approved)}</td>
          </tr>
        ))}
        {!list.length && <tr><td colSpan={4} className="py-10 text-center text-slate-500">{filtered ? "Nothing matches the search." : "No shop logins."}</td></tr>}
      </tbody>
    </table>
  );
  const heading = { signed: `Signed in · ${nf(data?.total || 0)} devices`, logins: `Shop logins · ${nf(data?.total || 0)}` }[tab];

  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4">
        <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Customer devices</h1>
        <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Which phones and computers each shop login uses, who is signed in and active now, and new devices waiting for approval.</p>
        <BusinessScopeNote subject="shops and devices" />
      </div>

      {!s ? <div className="py-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <Kpi label="Active now" value={s.active_now} sub={`${nf(s.active_app)} mobile app · ${nf(s.active_web)} website`} tone="good" on={tab === "now"} onClick={() => setTab("now")} />
            <Kpi label="Signed in" value={s.signed_in} sub={`${nf(s.signed_app)} mobile app · ${nf(s.signed_web)} website`} on={tab === "signed"} onClick={() => setTab("signed")} />
            <Kpi label="New devices waiting" value={s.waiting} sub="shop has to call" tone="warn" on={tab === "waiting"} onClick={() => setTab("waiting")} />
            <Kpi label="Shop logins" value={s.logins} sub={`${nf(s.approved_devices)} approved devices`} on={tab === "logins"} onClick={() => setTab("logins")} />
          </div>

          <div className="vw-card p-4 mb-4">
            <div className="flex items-center gap-2 mb-2"><Clock size={16} className="text-blue-600" /><b className="text-[14px] text-slate-800">Shop logins active, by hour</b><span className="text-[12px] text-slate-500">typical day (last 14 days); now {s.now_hour}:00</span></div>
            <BarsChart data={chart} fmt={(v) => `${nf(v)} logins`} short={nf} height={190} />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {TABS.map(([k, l]) => {
                const n = k === "waiting" ? s.waiting : k === "now" ? s.active_now : undefined;
                return <button key={k} onClick={() => setTab(k)} className={`h-9 px-3.5 rounded-full text-[12px] sm:text-[13px] font-semibold whitespace-nowrap border ${tab === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>{l}{n !== undefined && <span className={`ml-1.5 ${tab === k ? "text-blue-100" : "text-slate-400"}`}>{n}</span>}</button>;
              })}
            </div>
          </div>

          {tab === "waiting" && (
            <div className="flex gap-2 p-3 mb-3 rounded-xl text-[12px] sm:text-[13px]" style={{ background: "var(--p-process-bg)", color: "var(--p-process)" }}>
              <Info size={15} className="shrink-0 mt-0.5" />
              <span>The shop typed the right OTP on a device that is not approved. The app showed it a <b>device code</b> and asked it to call Vishal. When it calls, check that the caller is the shop's owner and ask for the code; approve only if it matches.</span>
            </div>
          )}

          {tab !== "rules" && (
            <div className="vw-card p-3 mb-3 flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative lg:w-80">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Shop, login, phone, model or device ID" className="w-full h-9 pl-9 pr-8 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" />
                {q && <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-[16px] leading-none" aria-label="Clear search">×</button>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {tab !== "logins" && [["", "App and website"], ["app", "Mobile app"], ["web", "Website"]].map(([v, l]) => <button key={v || "both"} type="button" onClick={() => setKind(v)} className={chip(kind === v)}>{l}</button>)}
                {tab === "all" && (
                  <>
                    <select value={status} onChange={(e) => { setStatus(e.target.value); setSigned(""); }} className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[12px]">
                      <option value="">Every status</option>
                      <option value="approved">Approved</option>
                      <option value="waiting">Waiting for a call</option>
                      <option value="refused">Refused</option>
                      <option value="removed">Removed</option>
                    </select>
                    <select value={signed} onChange={(e) => { setSigned(e.target.value); setStatus(""); }} className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[12px]">
                      <option value="">Signed in or out</option>
                      <option value="in">Signed in</option>
                      <option value="out">Signed out</option>
                    </select>
                  </>
                )}
                {filtered && <button type="button" onClick={clear} className="h-8 px-2 text-[12px] font-semibold text-blue-600 hover:underline">Clear</button>}
                {loading && <Loader2 size={14} className="animate-spin text-slate-400" />}
              </div>
            </div>
          )}

          {tab === "rules" ? <Rules s={s} onSaved={() => load(1, false, "rules")} /> : (
            <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
              {heading && <div className="px-4 py-3 border-b border-slate-100 font-bold text-slate-900 text-[14px]">{heading}</div>}
              <div className="overflow-x-auto">{tab === "logins" ? loginsTable : table}</div>
              {list.length > 0 && (
                <div className="px-4 py-2.5 border-t border-slate-100 text-[12px] text-slate-500 flex items-center justify-between gap-3">
                  <span>Showing {nf(list.length)} of {nf(data.total)}{filtered ? " (filtered)" : ""}</span>
                  {data.hasMore ? (
                    <button disabled={loading} onClick={() => load(data.page + 1, true)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-blue-600 hover:bg-slate-50 disabled:opacity-60 inline-flex items-center gap-1.5">
                      {loading && <Loader2 size={13} className="animate-spin" />}Show 50 more
                    </button>
                  ) : <span>All shown</span>}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
