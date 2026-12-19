import { useEffect, useState } from "react";
import { Loader2, PhoneCall, Plus, X } from "lucide-react";
import { notify } from "@/lib/notify";
import { customerService } from "@/services/customerService";

// Settings › Interaction Settings · Call Outcomes (manual 13.7, release 1.26; owners only).
// The choices under "What happened" when a call is logged. The 7 original outcomes are locked: they
// cannot be removed or renamed. Promise to Purchase can be edited (not renamed) or turned off; the
// expected date is always asked (1.30). Added outcomes: name, needs a follow-up, default days,
// required fields; Edit and Deactivate / Activate.
const th = "py-2.5 px-3 text-left text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 font-semibold";
const td = "py-2.5 px-3 align-top";
const btn = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-60";
const pill = (on, txt) => <span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${on ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>{txt}</span>;
const ok = (res) => res && res.error !== true;

export function CallOutcomesCard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null); // { k, name, follow, days, req: Set, sys }
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    customerService.getCallOutcomes()
      .then((res) => { if (ok(res)) setData(res.data); else notify.error(res?.message || "Could not load call outcomes."); })
      .catch((e) => notify.error(e.message || "Could not load call outcomes."))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const fieldName = (k) => data?.fields?.find((f) => f.k === k)?.label || k;
  const reqText = (req) => (req || []).map(fieldName).join(", ") || "—";

  const save = async () => {
    const name = edit.name.trim();
    if (!edit.sys && !name) return notify.warning("Type the outcome name.");
    setBusy(true);
    try {
      const res = await customerService.saveCallOutcome({ k: edit.k || undefined, name, follow: edit.follow, days: Math.max(0, Math.round(Number(edit.days) || 0)), req: [...edit.req] });
      if (!ok(res)) return notify.error(res?.message || "Could not save.");
      setData(res.data);
      setEdit(null);
      notify.success("Saved");
    } catch (e) { notify.error(e.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const toggle = async (x) => {
    setBusy(true);
    try {
      const res = await customerService.toggleCallOutcome(x.k);
      if (!ok(res)) return notify.error(res?.message || "Could not change it.");
      setData(res.data);
      notify.success(x.on ? `"${x.name}" deactivated` : `"${x.name}" activated`);
    } catch (e) { notify.error(e.message || "Could not change it."); }
    finally { setBusy(false); }
  };

  return (
    <div className="vw-card overflow-hidden h-fit">
      <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-black text-[15px] text-slate-800 flex items-center gap-2"><PhoneCall size={18} className="text-blue-600" /> Interaction Settings · Call Outcomes</h3>
          <p className="text-[12px] text-slate-500 mt-1 max-w-2xl">The choices under “What happened” when a call is logged. The 7 original outcomes cannot be removed or renamed; new ones are added to them.</p>
        </div>
        <button className="vw-btn-primary h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5" onClick={() => setEdit({ k: "", name: "", follow: true, days: 3, req: new Set(), sys: false })}><Plus size={15} />Add outcome</button>
      </div>
      {loading && !data ? (
        <div className="p-10 text-center text-slate-500 text-[13px]"><Loader2 size={16} className="inline animate-spin mr-2" />Loading…</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[12px] sm:text-[13px]">
            <thead style={{ background: "var(--soft-bg)" }}><tr><th className={th}>Outcome</th><th className={th}>State</th><th className={th}>Needs a follow-up</th><th className={th}>Default follow-up</th><th className={th}>Required fields</th><th className={th} /></tr></thead>
            <tbody>
              {(data?.base || []).map((x) => (
                <tr key={x.k} className="border-t border-slate-100">
                  <td className={td}><b>{x.name}</b></td>
                  <td className={td}>{pill(false, "Always on")}</td>
                  <td className={td}>{x.follow ? "Yes" : "No"}</td>
                  <td className={td}>{x.days ? `${x.days} day${x.days === 1 ? "" : "s"}` : "—"}</td>
                  <td className={td}>—</td>
                  <td className={`${td} text-right text-[11px] text-slate-400`}>original · locked</td>
                </tr>
              ))}
              {(data?.list || []).map((x) => (
                <tr key={x.k} className="border-t border-slate-100">
                  <td className={td}><b>{x.name}</b></td>
                  <td className={td}>{pill(x.on, x.on ? "Active" : "Off")}</td>
                  <td className={td}>{x.follow ? "Yes" : "No"}</td>
                  <td className={td}>{x.days ? `${x.days} day${x.days === 1 ? "" : "s"}` : "—"}</td>
                  <td className={td}>{reqText(x.req)}</td>
                  <td className={`${td} text-right`}>
                    <div className="flex gap-1.5 justify-end">
                      <button disabled={busy} className={btn} onClick={() => setEdit({ k: x.k, name: x.name, follow: !!x.follow, days: x.days ?? 0, req: new Set(x.req || []), sys: !!x.sys })}>Edit</button>
                      <button disabled={busy} className={btn} onClick={() => toggle(x)}>{x.on ? "Deactivate" : "Activate"}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {edit && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900">{edit.k ? "Edit outcome" : "Add a call outcome"}</h3>
                <p className="text-[12px] text-slate-500 mt-0.5">Shown with the original outcomes when a call is logged in Follow-ups.</p>
              </div>
              <button onClick={() => setEdit(null)} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <label className="block">
                <span className="block text-[12px] font-semibold text-slate-700 mb-1">Outcome name *</span>
                <input value={edit.name} disabled={edit.sys} maxLength={60} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Sample sent" className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500 disabled:bg-slate-50" />
                {edit.sys && <span className="text-[11px] text-slate-500">Promise to Purchase cannot be renamed.</span>}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex gap-2 items-start p-3 rounded-xl border border-slate-200">
                  <input type="checkbox" className="mt-0.5" checked={edit.follow} disabled={edit.sys} onChange={(e) => setEdit({ ...edit, follow: e.target.checked })} />
                  <span><b className="text-[13px]">Needs a follow-up</b><span className="block text-[11px] text-slate-500">A next date is asked and the shop comes back to call on it.</span></span>
                </label>
                <label className="block">
                  <span className="block text-[12px] font-semibold text-slate-700 mb-1">Default follow-up days</span>
                  <input inputMode="numeric" value={edit.days} onChange={(e) => setEdit({ ...edit, days: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px]" />
                </label>
              </div>
              <div>
                <span className="block text-[12px] font-semibold text-slate-700 mb-1">Required fields</span>
                <div className="flex flex-wrap gap-3">
                  {(data?.fields || []).map((f) => {
                    const locked = edit.sys && f.k === "date";
                    return (
                      <label key={f.k} className="inline-flex items-center gap-1.5 text-[13px]">
                        <input type="checkbox" disabled={locked} checked={edit.req.has(f.k) || locked}
                          onChange={(e) => { const n = new Set(edit.req); if (e.target.checked) n.add(f.k); else n.delete(f.k); setEdit({ ...edit, req: n }); }} />
                        {f.label}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">
              <button className={btn} onClick={() => setEdit(null)}>Cancel</button>
              <button disabled={busy} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg" onClick={save}>{busy && <Loader2 size={13} className="inline animate-spin mr-1" />}Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
