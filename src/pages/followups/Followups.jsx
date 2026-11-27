import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Loader2, Search, X } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { PRICE_GRADES, priceGradeLabel } from "@/lib/terms";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { CallWindow } from "@/components/customers/CallWindow";
import "@/styles/veriwide.css";

// Customers › Order follow-ups (manual 13.4): who to call today, the next 14 days, promises to pay,
// grievances, shops on follow-up and every call logged.
const DAY = 24 * 60 * 60 * 1000;
const IST = 330 * 60 * 1000;
const dayStart = (ts) => Math.floor((ts + IST) / DAY) * DAY - IST;
const fmt = (ms, o = { day: "numeric", month: "short", year: "numeric" }) => (ms ? new Date(ms).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...o }) : "—");
const dm = (ms) => fmt(ms, { day: "numeric", month: "short" });
const tm = (ms) => new Date(ms).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const TABS = [["due", "To call"], ["up", "Upcoming (calendar)"], ["ptp", "Promises to pay"], ["griev", "Grievances"], ["set", "Shops on follow-up"], ["log", "Calls logged"]];
const PILL = { Kept: "bg-emerald-50 text-emerald-700 border-emerald-200", Broken: "bg-rose-50 text-rose-700 border-rose-200", Pending: "bg-amber-50 text-amber-800 border-amber-200", Open: "bg-amber-50 text-amber-800 border-amber-200", Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200" };
const Pill = ({ s }) => <span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${PILL[s] || "bg-slate-50 text-slate-600 border-slate-200"}`}>{s}</span>;
const th = "py-2.5 px-3 text-left text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 font-semibold";
const td = "py-2.5 px-3 align-top";
const btn = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap";

const ShopCell = ({ s }) => (
  <>
    <Link to={`/customer/${s._id}`} className="font-semibold text-blue-600 hover:underline">{s.name}</Link>
    <div className="text-[11px] text-slate-500">{s.city}{s.phone ? ` · ${s.phone}` : ""}</div>
  </>
);

function Modal({ title, sub, children, footer, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div><h3 className="font-bold text-slate-900">{title}</h3>{sub && <p className="text-[12px] text-slate-500 mt-0.5">{sub}</p>}</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">{children}</div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">{footer}</div>
      </div>
    </div>
  );
}

export function Followups() {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const [tab, setTab] = useState(TABS.some(([k]) => k === search?.tab) ? search.tab : "due");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [day, setDay] = useState(null);
  const [calling, setCalling] = useState(null);
  const [resolving, setResolving] = useState(null);
  const [resolveNote, setResolveNote] = useState("");
  const [setting, setSetting] = useState(null); // { shop, days }
  const [bulk, setBulk] = useState(null); // { grade, days, only_empty }
  const [busy, setBusy] = useState(false);
  const canOrder = hasPermission("PLACE_ORDER");

  const load = useCallback(async (t = tab, text = q, p = 1, append = false) => {
    setLoading(true);
    try {
      const r = await customerService.getFollowups({ tab: t, q: text || undefined, page: p });
      setData((prev) => (append && prev ? { ...r.data, list: [...prev.list, ...r.data.list] } : r.data));
      setPage(p);
    } catch (e) {
      notify.error(e.message || "Could not load follow-ups.");
    } finally {
      setLoading(false);
    }
  }, [tab, q]);

  useEffect(() => { setDay(null); load(tab, q, 1); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickTab = (t) => { setTab(t); navigate({ to: "/followups", search: { tab: t }, replace: true }); };
  const s = data?.summary;
  const money = !!s?.money;
  const canSet = !!s?.can_set;
  const list = data?.list || [];

  const resolve = async () => {
    if (!resolveNote.trim()) return notify.warning("Write how it was resolved.");
    setBusy(true);
    try { await customerService.resolveGrievance(resolving.call._id, resolveNote.trim()); notify.success("Grievance resolved"); setResolving(null); setResolveNote(""); load(tab, q, 1); }
    catch (e) { notify.error(e.message || "Could not resolve."); }
    finally { setBusy(false); }
  };
  const saveDays = async () => {
    const days = setting.off ? null : Math.round(Number(setting.days));
    if (!setting.off && !(days >= 1)) return notify.warning("Type the days, or choose Off.");
    setBusy(true);
    try { const r = await customerService.setFollowDays(setting.shop._id, days); notify.success(r.message || "Saved"); setSetting(null); load(tab, q, 1); }
    catch (e) { notify.error(e.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const saveBulk = async () => {
    const days = bulk.off ? null : Math.round(Number(bulk.days));
    if (!bulk.off && !(days >= 1)) return notify.warning("Type Every (days), or choose Off.");
    setBusy(true);
    try { const r = await customerService.bulkFollowDays({ grade: bulk.grade, days, only_empty: bulk.only_empty }); notify.success(r.message || "Applied"); setBulk(null); load(tab, q, 1); }
    catch (e) { notify.error(e.message || "Could not apply."); }
    finally { setBusy(false); }
  };

  const actions = (shop) => (
    <div className="flex gap-1.5 justify-end">
      <button className="vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg" onClick={() => setCalling(shop._id)}>Called</button>
      {canOrder && <Link to="/orders/new" search={{ customer: String(shop._id) }} className={btn}>New order</Link>}
    </div>
  );

  const callRows = (rows, showDate) => (
    <table className="w-full min-w-[820px] text-[12px] sm:text-[13px]">
      <thead style={{ background: "var(--soft-bg)" }}><tr><th className={th}>Shop</th><th className={th}>Why</th><th className={th}>{showDate ? "Date" : "Due"}</th><th className={th}>Last order</th><th className={th}>Calls to</th><th className={th} /></tr></thead>
      <tbody>
        {rows.map((x) => {
          const late = x.next_at < dayStart(Date.now());
          return (
            <tr key={x.shop._id} className="border-t border-slate-100">
              <td className={td}><ShopCell s={x.shop} /></td>
              <td className={td}>
                <b className="text-slate-800">{x.why}</b>
                {x.set_call && x.set_call.note && <div className="text-[11px] text-slate-500">“{x.set_call.note}” · {x.set_call.by}, {dm(x.set_call.at)}</div>}
                {!x.set_call && x.last_call && <div className="text-[11px] text-slate-500">Last call {dm(x.last_call.at)}: {x.last_call.outcome_label} · {x.last_call.by}</div>}
              </td>
              <td className={`${td} whitespace-nowrap ${!showDate && late ? "text-rose-600 font-semibold" : ""}`}>
                {showDate ? `${fmt(x.next_at)}${x.has_time ? `, ${tm(x.next_at)}` : ""}` : late ? `Since ${dm(x.next_at)}` : `Today${x.has_time ? `, ${tm(x.next_at)}` : ""}`}
              </td>
              <td className={`${td} whitespace-nowrap`}>{x.last_order ? fmt(x.last_order) : "Never"}</td>
              <td className={td}>{x.shop.calls_to}</td>
              <td className={td}>{actions(x.shop)}</td>
            </tr>
          );
        })}
        {!rows.length && <tr><td colSpan={6} className="py-10 text-center text-slate-500">{tab === "due" ? "Nobody to call right now." : "Nothing booked."}</td></tr>}
      </tbody>
    </table>
  );

  let body = null;
  if (tab === "due") body = callRows(list, false);
  else if (tab === "up") {
    const rows = day ? list.filter((x) => dayStart(x.next_at) === day) : list;
    body = (
      <>
        <div className="flex gap-1.5 overflow-x-auto p-3 border-b border-slate-100">
          {(data?.days || []).map((d) => (
            <button key={d.day} onClick={() => setDay(day === d.day ? null : d.day)}
              className={`min-w-[52px] rounded-lg border px-2 py-1.5 text-center ${day === d.day ? "bg-blue-600 border-blue-600 text-white" : d.count ? "bg-blue-50 border-blue-200 text-slate-800" : "bg-white border-slate-200 text-slate-400"}`}>
              <div className="text-[10px] uppercase">{fmt(d.day, { weekday: "short" })}</div>
              <div className="text-[15px] font-bold">{fmt(d.day, { day: "numeric" })}</div>
              <div className="text-[10px] h-3">{d.count || ""}</div>
            </button>
          ))}
        </div>
        {callRows(rows, true)}
      </>
    );
  } else if (tab === "ptp") body = (
    <table className="w-full min-w-[760px] text-[12px] sm:text-[13px]">
      <thead style={{ background: "var(--soft-bg)" }}><tr><th className={th}>Shop</th>{money && <th className={`${th} text-right`}>Promised</th>}<th className={th}>By</th>{money && <th className={`${th} text-right`}>Paid since</th>}<th className={th}>State</th><th className={th}>Promised to</th><th className={th} /></tr></thead>
      <tbody>
        {list.map((x) => (
          <tr key={x.call._id} className="border-t border-slate-100">
            <td className={td}><ShopCell s={x.shop} />{x.call.note && <div className="text-[11px] text-slate-500">“{x.call.note}”</div>}</td>
            {money && <td className={`${td} text-right font-semibold`}>{inr(x.promised)}</td>}
            <td className={`${td} whitespace-nowrap`}>{fmt(x.by_date)}</td>
            {money && <td className={`${td} text-right`}>{inr(x.paid)}</td>}
            <td className={td}><Pill s={x.state} />{x.call.superseded && x.state !== "Kept" && <div className="text-[10px] text-slate-400 mt-0.5">a later call replaced it</div>}</td>
            <td className={td}>{x.call.by} · {dm(x.call.at)}</td>
            <td className={`${td} text-right`}>{x.state !== "Kept" && <button className={btn} onClick={() => setCalling(x.shop._id)}>Call</button>}</td>
          </tr>
        ))}
        {!list.length && <tr><td colSpan={7} className="py-10 text-center text-slate-500">No promises to pay in the last 60 days.</td></tr>}
      </tbody>
    </table>
  );
  else if (tab === "griev") body = (
    <table className="w-full min-w-[820px] text-[12px] sm:text-[13px]">
      <thead style={{ background: "var(--soft-bg)" }}><tr><th className={th}>Shop</th><th className={th}>About</th><th className={th}>What</th><th className={th}>Raised</th><th className={th}>Follow up</th><th className={th}>State</th><th className={th} /></tr></thead>
      <tbody>
        {list.map((x) => {
          const late = !x.call.resolved && x.call.next_at < Date.now();
          return (
            <tr key={x.call._id} className="border-t border-slate-100">
              <td className={td}><ShopCell s={x.shop} /></td>
              <td className={td}><b>{x.call.reason}</b></td>
              <td className={td}>{x.call.note}</td>
              <td className={td}>{x.call.by} · {dm(x.call.at)}</td>
              <td className={`${td} whitespace-nowrap ${late ? "text-rose-600 font-semibold" : ""}`}>{fmt(x.call.next_at)}</td>
              <td className={td}><Pill s={x.state} />{x.call.resolved && <div className="text-[11px] text-slate-500 mt-0.5">{x.call.resolved.note} · {x.call.resolved.by}, {dm(x.call.resolved.at)}</div>}</td>
              <td className={`${td} text-right`}>{!x.call.resolved && <button className="vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg" onClick={() => { setResolving(x); setResolveNote(""); }}>Resolve</button>}</td>
            </tr>
          );
        })}
        {!list.length && <tr><td colSpan={7} className="py-10 text-center text-slate-500">No grievances.</td></tr>}
      </tbody>
    </table>
  );
  else if (tab === "set") body = (
    <>
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <b className="text-[13px] text-slate-800">{list.length} shop{list.length === 1 ? "" : "s"} on follow-up</b>
        {canSet && <button className={btn} onClick={() => setBulk({ grade: "all", days: 10, only_empty: true, off: false })}>Set for many shops</button>}
      </div>
      <table className="w-full min-w-[640px] text-[12px] sm:text-[13px]">
        <thead style={{ background: "var(--soft-bg)" }}><tr><th className={th}>Shop</th><th className={th}>Every</th><th className={th}>Next call</th><th className={th}>Salesperson</th><th className={th} /></tr></thead>
        <tbody>
          {list.map((x) => {
            const due = x.next_at && x.next_at <= dayStart(Date.now()) + DAY;
            return (
              <tr key={x.shop._id} className="border-t border-slate-100">
                <td className={td}><ShopCell s={x.shop} /><div className="text-[11px] text-slate-400">{priceGradeLabel(x.shop.grade)}</div></td>
                <td className={td}>{x.follow_days} days</td>
                <td className={`${td} ${due ? "text-rose-600 font-semibold" : ""}`}>{due ? "Due now" : fmt(x.next_at)}{x.why && <div className="text-[11px] text-slate-500 font-normal">{x.why}</div>}</td>
                <td className={td}>{x.shop.calls_to}</td>
                <td className={`${td} text-right`}>{canSet && <button className={btn} onClick={() => setSetting({ shop: x.shop, days: x.follow_days, off: false })}>Change</button>}</td>
              </tr>
            );
          })}
          {!list.length && <tr><td colSpan={5} className="py-10 text-center text-slate-500">No shop has follow-up days yet.{canSet ? " Use Set follow-ups." : ""}</td></tr>}
        </tbody>
      </table>
    </>
  );
  else body = (
    <>
      <ul className="divide-y divide-slate-100">
        {list.map((x) => (
          <li key={x.call._id} className="px-4 py-2.5 text-[13px]">
            <div><Link to={`/customer/${x.shop._id}`} className="font-semibold text-blue-600 hover:underline">{x.shop.name}</Link> · <b className="text-slate-800">{x.call.outcome_label}</b>{x.call.reason ? ` · ${x.call.reason}` : ""}{money && x.call.amount ? ` · ${inr(x.call.amount)}` : ""}</div>
            <div className="text-[12px] text-slate-500">{x.call.by} · {fmt(x.call.at)}, {tm(x.call.at)}{x.call.next_at ? ` · next ${fmt(x.call.next_at)}` : ""}{x.call.note ? ` · ${x.call.note}` : ""}</div>
          </li>
        ))}
        {!list.length && <li className="py-10 text-center text-slate-500">No calls logged yet.</li>}
      </ul>
      {data?.hasMore && (
        <div className="px-4 py-2.5 border-t border-slate-100 text-[12px] text-slate-500 flex justify-between">
          <span>Showing {list.length} of {data.total}</span>
          <button disabled={loading} onClick={() => load(tab, q, page + 1, true)} className="font-semibold text-blue-600 hover:underline disabled:opacity-60">Show 50 more</button>
        </div>
      )}
    </>
  );

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 mt-1 sm:mt-2 mb-4">
        <div className="min-w-0">
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Order follow-ups</h1>
          <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Who to call today: shops with a date set on the last call (call back, promise to pay, no response, grievance…) and shops that have not ordered for their set number of days.</p>
          <BusinessScopeNote subject="shops and calls" />
        </div>
        {canSet && <button className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 shrink-0" onClick={() => setBulk({ grade: "all", days: 10, only_empty: true, off: false })}>Set follow-ups</button>}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-4">
        {[["To call now", s?.to_call, "text-rose-600"], ["Booked · next 14 days", s?.booked_14, "text-slate-900"], ["Promises to pay broken", s?.ptp_broken, "text-rose-600"], ["Open grievances", s?.open_grievances, "text-amber-600"], ["Calls logged · 7 days", s?.calls_7d, "text-emerald-700"]].map(([l, v, c]) => (
          <div key={l} className="vw-card px-3.5 py-3"><div className="text-[11px] text-slate-500">{l}</div><div className={`text-[20px] font-bold ${c}`}>{v ?? "—"}</div></div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map(([k, l]) => {
            const n = s?.tabs?.[k];
            return (
              <button key={k} onClick={() => pickTab(k)} className={`h-9 px-3.5 rounded-full text-[12px] sm:text-[13px] font-semibold whitespace-nowrap border ${tab === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>
                {l}{n !== undefined && <span className={`ml-1.5 ${tab === k ? "text-blue-100" : "text-slate-400"}`}>{n}</span>}
              </button>
            );
          })}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); load(tab, q, 1); }} className="relative sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search shop, city, phone…" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[12px] sm:text-[13px] focus:outline-none focus:border-blue-500" />
        </form>
      </div>

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        {loading && !data ? <div className="py-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : <div className="overflow-x-auto">{body}</div>}
      </div>

      {calling && <CallWindow customerId={calling} onClose={() => setCalling(null)} onSaved={() => load(tab, q, 1)} />}

      {resolving && (
        <Modal title="Resolve the grievance" sub={`${resolving.shop.name} · ${resolving.call.reason}: ${resolving.call.note}`} onClose={() => setResolving(null)}
          footer={<><button className={btn} onClick={() => setResolving(null)}>Cancel</button><button disabled={busy} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg" onClick={resolve}>Resolve</button></>}>
          <label className="block text-[12px] font-semibold text-slate-700">How it was resolved *</label>
          <input autoFocus value={resolveNote} onChange={(e) => setResolveNote(e.target.value)} maxLength={1000} placeholder="e.g. Credit note CN-M3 for the rate difference" className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500" />
          <p className="text-[11px] text-slate-500">The resolution is added to the shop's case notes.</p>
        </Modal>
      )}

      {setting && (
        <Modal title={`Follow-up for ${setting.shop.name}`} sub="Call the shop when it has not ordered for this many days." onClose={() => setSetting(null)}
          footer={<><button className={btn} onClick={() => setSetting(null)}>Cancel</button><button disabled={busy} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg" onClick={saveDays}>Save</button></>}>
          <div className="flex items-center gap-2">
            <input inputMode="numeric" disabled={setting.off} value={setting.days ?? ""} onChange={(e) => setSetting({ ...setting, days: e.target.value })} className="w-24 h-10 px-3 rounded-lg border border-slate-200 text-[13px]" />
            <span className="text-[13px] text-slate-600">days</span>
            <label className="ml-3 inline-flex items-center gap-2 text-[13px]"><input type="checkbox" checked={setting.off} onChange={(e) => setSetting({ ...setting, off: e.target.checked })} /> Off</label>
          </div>
          <p className="text-[11px] text-slate-500">Important shops can be set shorter. Off stops follow-ups for this shop.</p>
        </Modal>
      )}

      {bulk && (
        <Modal title="Set follow-ups for many shops" sub="Applies to every direct shop you can see that matches." onClose={() => setBulk(null)}
          footer={<><button className={btn} onClick={() => setBulk(null)}>Cancel</button><button disabled={busy} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg" onClick={saveBulk}>Apply</button></>}>
          <label className="block text-[12px] font-semibold text-slate-700">Price grade</label>
          <select value={bulk.grade} onChange={(e) => setBulk({ ...bulk, grade: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] bg-white">
            <option value="all">All grades</option>
            {PRICE_GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
          <label className="block text-[12px] font-semibold text-slate-700">Every (days)</label>
          <div className="flex items-center gap-2">
            <input inputMode="numeric" disabled={bulk.off} value={bulk.days ?? ""} onChange={(e) => setBulk({ ...bulk, days: e.target.value })} className="w-24 h-10 px-3 rounded-lg border border-slate-200 text-[13px]" />
            <label className="ml-3 inline-flex items-center gap-2 text-[13px]"><input type="checkbox" checked={bulk.off} onChange={(e) => setBulk({ ...bulk, off: e.target.checked })} /> Off</label>
          </div>
          <label className="inline-flex items-center gap-2 text-[13px]"><input type="checkbox" checked={bulk.only_empty} onChange={(e) => setBulk({ ...bulk, only_empty: e.target.checked })} /> Only shops with no follow-up yet</label>
        </Modal>
      )}
    </>
  );
}
