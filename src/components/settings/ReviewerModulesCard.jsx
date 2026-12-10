import { useEffect, useState } from "react";
import { accessService } from "@/services/accessService";
import { notify } from "@/lib/notify";

// Access › People › Reviewer modules (manual 4.2). Owners only.
// Tick the modules each reviewer looks after. A reviewer sees only the menus, approvals, tasks and
// logs of the ticked modules. At least one module. Saved at once and written in the Activity log.
const MODULES = [
  { key: "sales", label: "Sales" },
  { key: "purchase", label: "Purchase" },
  { key: "stock", label: "Stock" },
];

const when = (at) =>
  new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function ReviewerModulesCard() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState("");

  const load = () => accessService.reviewerModules().then(setList).catch((e) => setErr(e.message || "Could not load"));
  useEffect(() => { load(); }, []);

  const toggle = async (r, key, on) => {
    const next = on ? [...r.modules, key] : r.modules.filter((m) => m !== key);
    // As in the simulator: the last module stays ticked and a message says why.
    if (!next.length) {
      notify.error("A reviewer needs at least one module");
      return;
    }
    setSaving(`${r._id}:${key}`);
    try {
      const saved = await accessService.setReviewerModules(r._id, next);
      setList((rows) => rows.map((x) => (String(x._id) === String(r._id) ? { ...x, ...saved } : x)));
      notify.success("Saved and logged");
    } catch (e) {
      notify.error(e.message || "Could not save");
    } finally {
      setSaving("");
    }
  };

  if (err) return <div className="vw-card p-4 mb-4 text-[13px] text-rose-600">{err}</div>;
  if (!list) return <div className="vw-card p-4 mb-4 text-[13px] text-slate-500">Loading reviewer modules…</div>;

  return (
    <div className="vw-card mb-4 overflow-hidden">
      <div className="p-4 sm:p-5 pb-3">
        <h3 className="font-black text-[15px] text-slate-800">Reviewer modules</h3>
        <p className="text-[12px] text-slate-500 mt-0.5">
          Tick the modules each reviewer looks after. A reviewer sees only the menus, approvals, tasks and logs of the ticked modules (change request 1).
        </p>
      </div>
      {list.length === 0 ? (
        <p className="px-5 pb-5 text-[13px] text-slate-500">No reviewers yet. Add a person with the Reviewer role in People.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-500 border-y border-slate-100 bg-slate-50/60">
                <th className="text-left font-bold px-5 py-2">Reviewer</th>
                {MODULES.map((m) => <th key={m.key} className="text-center font-bold px-3 py-2">{m.label}</th>)}
                <th className="text-left font-bold px-5 py-2">Last change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((r) => (
                <tr key={r._id} className={r.is_active ? "" : "opacity-60"}>
                  <td className="px-5 py-2.5">
                    <div className="font-bold text-slate-800">{r.name}</div>
                    <div className="text-[11.5px] text-slate-500">{r.title || "Accounts · credit reviewer"}{r.is_active ? "" : " · not active"}</div>
                  </td>
                  {MODULES.map((m) => {
                    const on = r.modules.includes(m.key);
                    return (
                      <td key={m.key} className="text-center px-3 py-2.5">
                        <input
                          type="checkbox"
                          className="h-4 w-4 cursor-pointer accent-blue-600 disabled:cursor-not-allowed"
                          aria-label={`${m.label} module for ${r.name}`}
                          title={`${on ? "Untick" : "Tick"} ${m.label} for ${r.name}`}
                          checked={on}
                          disabled={saving === `${r._id}:${m.key}`}
                          onChange={(e) => toggle(r, m.key, e.target.checked)}
                        />
                      </td>
                    );
                  })}
                  <td className="px-5 py-2.5 text-slate-600">
                    {r.last_change ? `${r.last_change.by} · ${when(r.last_change.at)}` : "Default: all three"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
