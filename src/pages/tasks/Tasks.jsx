// Dashboard › Tasks (manual section 7): work one person gives to another inside Vishal.
// Tabs For me / I gave / Everyone (Owner only). New task: what needs doing, for whom, department,
// urgency. The tick marks a task Done (the giver gets a message); only the two people on the task,
// or an owner, can tick it or open it again.
import { useEffect, useState } from "react";
import { Plus, Check, Loader2, X, ClipboardList } from "lucide-react";
import { taskService } from "@/services/taskService";
import { notify } from "@/lib/notify";
import { currentUser, roleLabel, businessLabel } from "@/lib/roles";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { timeAgo } from "@/pages/dashboard/parts";

// Same list as the server (db/models/Task.js): the client's departments.
const DEPARTMENTS = ["Sales", "Purchase", "Accounts", "Order Processing", "Stock Management"];
const URGENCY = [
  ["Urgent", "Urgent (also sends an alert)"],
  ["Short", "Short (soon)"],
  ["Long", "Long (when possible)"],
];
const URG_STYLE = {
  Urgent: { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" },
  Short: { background: "var(--p-pending-bg)", color: "var(--p-pending)" },
  Long: { background: "var(--p-packed-bg)", color: "var(--p-packed)" },
};
const inputCls = (bad) =>
  `w-full h-10 px-3 rounded-lg border bg-white text-[14px] focus:outline-none ${bad ? "border-rose-400 bg-rose-50/40" : "border-slate-200 focus:border-blue-500"}`;

function NewTask({ onClose, onCreated }) {
  const [people, setPeople] = useState(null);
  const [form, setForm] = useState({ title: "", to: "", department: DEPARTMENTS[0], urgency: "Short" });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    taskService.people().then((r) => setPeople(r.data || [])).catch(() => setPeople([]));
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const bad = {};
    if (form.title.trim().length < 2) bad.title = "Write what needs doing.";
    if (!form.to) bad.to = "Choose who the task is for.";
    if (Object.keys(bad).length) { setErrors(bad); return; }
    setSaving(true);
    try {
      const res = await taskService.create({ ...form, title: form.title.trim() });
      notify.success(res.message || "Task given.");
      onCreated();
    } catch (err) {
      notify.error(err.message || "Could not create the task.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden" role="dialog" aria-label="New task">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center">
          <h2 className="text-[17px] font-bold text-slate-900 flex-1">New task</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4">
          <label className="block">
            <span className="block text-[13px] font-semibold text-slate-700 mb-1">What needs doing <span className="text-rose-500">*</span></span>
            <textarea autoFocus rows={3} maxLength={500} value={form.title} onChange={set("title")} placeholder="Example: Check the credit limit request of Sharma Opticals" className={`${inputCls(errors.title)} h-auto py-2 resize-y`} />
            {errors.title && <span role="alert" className="text-[12px] text-rose-600">{errors.title}</span>}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block sm:col-span-3">
              <span className="block text-[13px] font-semibold text-slate-700 mb-1">For <span className="text-rose-500">*</span></span>
              <select value={form.to} onChange={set("to")} className={inputCls(errors.to)} disabled={!people}>
                <option value="">{people ? "Choose a person" : "Loading staff…"}</option>
                {(people || []).map((p) => (
                  <option key={p._id} value={p._id}>{p.name} · {roleLabel(p.role)} · {businessLabel(p.entity)}</option>
                ))}
              </select>
              {errors.to && <span role="alert" className="text-[12px] text-rose-600">{errors.to}</span>}
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-[13px] font-semibold text-slate-700 mb-1">Department</span>
              <select value={form.department} onChange={set("department")} className={inputCls(false)}>
                {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="block text-[13px] font-semibold text-slate-700 mb-1">Urgency</span>
              <select value={form.urgency} onChange={set("urgency")} className={inputCls(false)}>
                {URGENCY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 px-4 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer">Cancel</button>
          <button type="submit" disabled={saving} className="vw-btn-primary h-10 px-5 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60">
            {saving && <Loader2 size={15} className="animate-spin" />} Create
          </button>
        </div>
      </form>
    </div>
  );
}

export function Tasks() {
  const user = currentUser();
  const isOwner = user?.role?.name === "admin";
  const [tab, setTab] = useState("mine");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const pager = useShowMore([tab]);

  const load = async () => {
    if (!pager.growing) setLoading(true);
    try {
      const res = await taskService.list(tab, pager.limit);
      setData(res.data || null);
    } catch (err) {
      notify.error(err.message || "Could not load tasks.");
    } finally {
      setLoading(false);
      pager.done();
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab, pager.limit]);

  const tick = async (t) => {
    setBusyId(t._id);
    try {
      const done = t.status !== "done";
      await taskService.setDone(t._id, done);
      notify.success(done ? "Task done." : "Task opened again.");
      await load();
    } catch (err) {
      notify.error(err.message || "Could not update the task.");
    } finally {
      setBusyId(null);
    }
  };

  const counts = data?.counts || {};
  const tabs = [["mine", "For me", counts.mine], ["given", "I gave", counts.given], ...(isOwner ? [["all", "Everyone", counts.all]] : [])];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start gap-3 mt-1">
        <div className="flex-1">
          <div className="text-[12px] text-slate-400">Dashboard › Tasks</div>
          <h1 className="text-[22px] font-bold text-slate-900">Tasks</h1>
          <p className="text-[13px] text-slate-500">Work one person gives to another inside Vishal, by department and urgency. Urgent tasks also send an alert.</p>
        </div>
        <button type="button" onClick={() => setShowNew(true)} className="vw-btn-primary h-10 px-4 inline-flex items-center gap-1.5 text-[13px] self-start">
          <Plus size={16} /> New task
        </button>
      </div>

      <div className="flex gap-1.5 flex-wrap" role="tablist">
        {tabs.map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`h-9 px-4 rounded-full text-[13px] font-semibold border inline-flex items-center gap-2 cursor-pointer ${tab === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            {l}
            {n > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] grid place-items-center ${tab === k ? "bg-white text-blue-700" : "bg-slate-100 text-slate-600"}`}>{n}</span>}
          </button>
        ))}
      </div>

      <div className="vw-card overflow-hidden">
        {loading && !data ? (
          <div className="p-10 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading tasks…</div>
        ) : !data || data.list.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardList size={28} className="mx-auto text-slate-300 mb-2" />
            <div className="text-[14px] font-semibold text-slate-700">No tasks</div>
            <div className="text-[12px] text-slate-400">{tab === "mine" ? "Nothing has been given to you." : tab === "given" ? "You have not given any task yet." : "No tasks yet."}</div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.list.map((t) => {
              const done = t.status === "done";
              return (
                <li key={t._id} className={`flex items-start gap-3 px-4 py-3 ${done ? "opacity-60" : ""}`}>
                  <button
                    type="button"
                    onClick={() => tick(t)}
                    disabled={!t.can_tick || busyId === t._id}
                    aria-label={done ? "Open this task again" : "Done"}
                    title={!t.can_tick ? "Only the two people on this task, or an owner, can tick it" : done ? "Open this task again" : "Done"}
                    className={`mt-0.5 grid place-items-center w-7 h-7 rounded-full border-2 shrink-0 transition-colors ${done ? "bg-emerald-500 border-emerald-500 text-white" : "border-slate-300 text-transparent hover:border-emerald-500 hover:text-emerald-500"} ${t.can_tick ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}
                  >
                    {busyId === t._id ? <Loader2 size={14} className="animate-spin text-slate-400" /> : <Check size={15} strokeWidth={3} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={`text-[14px] font-semibold text-slate-800 break-words ${done ? "line-through" : ""}`}>{t.title}</div>
                    <div className="text-[12px] text-slate-500">
                      {t.department} · from {t.from_user?.name || "—"} to {t.to_user?.name || "—"} · {timeAgo(new Date(t.created_at).getTime())}
                      {done && t.done_at ? ` · done by ${t.done_by?.name || "—"} ${timeAgo(new Date(t.done_at).getTime())}` : ""}
                    </div>
                  </div>
                  <span className="vw-pill shrink-0" style={URG_STYLE[t.urgency]}>{t.urgency}</span>
                </li>
              );
            })}
          </ul>
        )}
        {data && <ShowMore shown={data.list.length} total={data.total} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(data.total)} noun="tasks" />}
      </div>

      {showNew && (
        <NewTask
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false);
            if (tab === "given") load();
            else setTab("given");
          }}
        />
      )}
    </div>
  );
}
