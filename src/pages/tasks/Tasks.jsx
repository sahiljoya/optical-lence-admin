// Interaction › Tasks (manual 7.1; simulator ROUTES.tasks + ixForm / ixRecord and their later changes).
// - A task belongs to its creator. It is for one or more people, or for everyone.
// - Four views: All tasks, I assigned, Assigned to me, Tasks for me. Filter by hashtag; Show closed.
// - The people it is for post work updates: In progress, Done or Dispute (a dispute needs a reason).
// - Only the creator or an owner closes a task; it then leaves the list ("Show closed" shows it).
// - "Tasks I gave to others": Given / Completed / Open and the completed ones.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { Plus, Loader2, X } from "lucide-react";
import { taskService } from "@/services/taskService";
import { notify } from "@/lib/notify";
import { currentUser, roleLabel } from "@/lib/roles";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { DateInput } from "@/components/common/DateInput";

const PRI = [["Urgent", "Urgent"], ["Short", "Short"], ["Long", "Long"]];
const WM = { pending: "Not updated", progress: "In progress", done: "Done", dispute: "Dispute · unable to do" };
const VIEWS = [["all", "All tasks"], ["given", "I assigned"], ["assigned", "Assigned to me"], ["self", "Tasks for me"]];
const STORE = "voc_tasks_view";
const dmy = (t) => (t ? new Date(t).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "");
const hhmm = (t) => new Date(t).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true });
const ymd = (t) => new Date(t + 330 * 60000).toISOString().slice(0, 10);
const inCls = "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[14px] focus:outline-none focus:border-blue-500";
const btn = (kind = "") => `h-8 px-3 rounded-lg text-[12.5px] font-semibold border inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${kind === "pri" ? "bg-blue-600 border-blue-600 text-white hover:bg-blue-700" : kind === "bad" ? "bg-white border-rose-200 text-rose-700 hover:bg-rose-50" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`;
const Pill = ({ tone = "grey", children }) => {
  const T = { grey: "bg-slate-100 text-slate-600", bad: "bg-rose-50 text-rose-700", good: "bg-emerald-50 text-emerald-700", warn: "bg-amber-50 text-amber-800", info: "bg-sky-50 text-sky-700", blue: "bg-blue-50 text-blue-700" };
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${T[tone]}`}>{children}</span>;
};
const statusPill = (x) => (x.closed ? <Pill>Closed</Pill> : x.overdue ? <Pill tone="bad">Overdue</Pill> : x.work === "done" ? <Pill tone="good">Done · waiting to close</Pill> : x.work === "dispute" ? <Pill tone="warn">Dispute</Pill> : x.work === "progress" ? <Pill tone="info">In progress</Pill> : <Pill tone="blue">Open</Pill>);

export function Modal({ title, kicker, sub, wide, onClose, children, footer, top }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`bg-white rounded-2xl shadow-xl w-full ${wide ? "max-w-4xl" : "max-w-lg"} max-h-[92vh] flex flex-col overflow-hidden`} role="dialog" aria-label={title}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-2">
          <div className="flex-1 min-w-0">
            {top}
            {kicker && <div className="text-[11px] font-bold tracking-widest text-slate-400">{kicker}</div>}
            <h2 className="text-[17px] font-bold text-slate-900">{title}</h2>
            {sub && <p className="text-[12.5px] text-slate-500">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-auto">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

// Product chooser: type, choose from the list (Add), several products as chips.
function ProductChips({ value, onChange }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => taskService.products(q).then((r) => setList(r.data || [])).catch(() => setList([])), 250);
    return () => clearTimeout(t);
  }, [q, open]);
  const add = () => {
    if (!pick) return notify.error("Choose a product from the list");
    if (!value.some((p) => p._id === pick._id)) onChange([...value, pick]);
    setPick(null); setQ("");
  };
  return (
    <div>
      <div className="flex gap-1.5 relative">
        <input className={inCls} value={pick ? `${pick.name}${pick.code ? ` · ${pick.code}` : ""}` : q} placeholder="Type a product"
          onChange={(e) => { setPick(null); setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
        <button type="button" className={btn()} style={{ height: 40 }} onClick={add}>Add</button>
        {open && !pick && list.length > 0 && (
          <ul className="absolute z-10 top-11 left-0 right-16 max-h-56 overflow-auto bg-white border border-slate-200 rounded-lg shadow-lg">
            {list.map((p) => <li key={p._id}><button type="button" className="w-full text-left px-3 py-1.5 text-[13px] hover:bg-slate-50" onMouseDown={(e) => { e.preventDefault(); setPick(p); setOpen(false); }}>{p.name}{p.code && <span className="text-slate-400"> · {p.code}</span>}</button></li>)}
          </ul>
        )}
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {value.map((p) => <button key={p._id} type="button" title="Click to take it off" onClick={() => onChange(value.filter((x) => x._id !== p._id))} className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[12px] font-semibold">{p.name} ×</button>)}
        </div>
      )}
    </div>
  );
}

function TaskForm({ task, people, tags, onClose, onSaved, preset = null }) {
  const me = String(currentUser()?._id || currentUser()?.id || "");
  const [f, setF] = useState(() => ({
    title: task?.title || "",
    urgency: task?.urgency || "Short",
    deadline: task?.deadline ? ymd(task.deadline) : ymd(Date.now() + 2 * 86400000),
    customer: task?.customer ? { _id: task.customer._id, company_name: task.customer.name, city: task.customer.city } : preset,
    products: task?.products || [],
    detail: task?.detail || "",
    assignees: task ? task.assignees.map((a) => a._id) : me ? [me] : [],
    to_all: !!task?.to_all,
    hashtags: task?.hashtags || [],
  }));
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (k, v) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));
  const save = async () => {
    if (!f.title.trim()) return notify.error("Please write a title");
    if (!f.to_all && !f.assignees.length) return notify.error("Choose at least one ID, or Assign to everyone");
    setSaving(true);
    const body = { title: f.title, urgency: f.urgency, deadline: f.deadline || null, customer_id: f.customer?._id || null, product_ids: f.products.map((p) => p._id), detail: f.detail, assignees: f.assignees, to_all: f.to_all, hashtags: f.hashtags };
    try {
      const r = task ? await taskService.update(task._id, body) : await taskService.create(body);
      notify.success(r.message || "Task saved");
      onSaved(r.data);
    } catch (e) { notify.error(e.message || "Could not save the task."); } finally { setSaving(false); }
  };
  const L = (t, req) => <span className="block text-[13px] font-semibold text-slate-700 mb-1">{t}{req && <span className="text-rose-500"> *</span>}</span>;
  return (
    <Modal wide title={task ? "Edit task" : "Create task"} sub="The creator (you) and the time are saved by the system." onClose={onClose}
      footer={<><button type="button" className={btn()} onClick={onClose}>Cancel</button><button type="button" className={btn("pri")} disabled={saving} onClick={save}>{saving && <Loader2 size={14} className="animate-spin" />}Save task</button></>}>
      <div className="p-5 space-y-4">
        <label className="block">{L("Title / subject", true)}<input autoFocus className={inCls} value={f.title} maxLength={500} onChange={(e) => set("title", e.target.value)} placeholder="Enter a clear title" /></label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">{L("Priority / task length")}<select className={inCls} value={f.urgency} onChange={(e) => set("urgency", e.target.value)}>{PRI.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="block">{L("Deadline")}<DateInput value={f.deadline} onChange={(v) => set("deadline", v)} ariaLabel="Deadline" /></label>
          <div className="block">{L("Customer (optional)")}<CustomerPicker value={f.customer} onChange={(c) => set("customer", c)} placeholder="Type a shop name" fetcher={taskService.shops} /></div>
        </div>
        <div>{L("Products (optional, add as many as needed)")}<ProductChips value={f.products} onChange={(v) => set("products", v)} /></div>
        <label className="block">{L("Complete description, instructions or complaint details")}<textarea rows={6} className={`${inCls} h-auto py-2`} value={f.detail} onChange={(e) => set("detail", e.target.value)} placeholder="Enter the complete details here..." /></label>
        <div>
          {L("Assign to IDs (one or more)")}
          <div className={`flex flex-wrap gap-x-4 gap-y-1.5 p-2.5 border border-slate-200 rounded-xl max-h-44 overflow-auto ${f.to_all ? "opacity-50" : ""}`}>
            {(people || []).map((p) => (
              <label key={p._id} className="inline-flex items-center gap-1.5 text-[13px]"><input type="checkbox" disabled={f.to_all} checked={f.assignees.includes(String(p._id))} onChange={() => toggle("assignees", String(p._id))} /> {p.name} <span className="text-slate-400">· {roleLabel(p.role)}</span></label>
            ))}
            {!people && <span className="text-[12px] text-slate-400">Loading staff…</span>}
          </div>
          <label className="inline-flex items-center gap-2 text-[13px] mt-2"><input type="checkbox" checked={f.to_all} onChange={(e) => set("to_all", e.target.checked)} /> <b>Assign to everyone</b> (all company IDs)</label>
        </div>
        <div>
          {L("Hashtags")}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {tags.map((t) => <label key={t.name} className="inline-flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={f.hashtags.includes(t.name)} onChange={() => toggle("hashtags", t.name)} /> {t.name} <span className="text-[11px] text-slate-400">{t.department}</span></label>)}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// Work update window: explanation optional, needed for a dispute.
function WorkModal({ task, v, onClose, onSaved }) {
  const [why, setWhy] = useState("");
  const [bad, setBad] = useState(false);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (v === "dispute" && !why.trim()) { setBad(true); return notify.error("Please write why it cannot be done"); }
    setSaving(true);
    try { const r = await taskService.work(task._id, v, why); notify.success("Update saved"); onSaved(r.data); } catch (e) { notify.error(e.message || "Could not save the update."); } finally { setSaving(false); }
  };
  return (
    <Modal title={`Work update: ${WM[v]}`} sub={task.title} onClose={onClose}
      footer={<><button type="button" className={btn()} onClick={onClose}>Cancel</button><button type="button" className={btn("pri")} disabled={saving} onClick={save}>{saving && <Loader2 size={14} className="animate-spin" />}Save update</button></>}>
      <div className="p-5 space-y-2">
        <label className="block"><span className="block text-[13px] font-semibold text-slate-700 mb-1">Explanation {v === "dispute" ? <span className="text-rose-500">*</span> : "(optional)"}</span>
          <textarea autoFocus rows={3} className={`${inCls} h-auto py-2 ${bad ? "border-rose-400 bg-rose-50/40" : ""}`} value={why} onChange={(e) => { setWhy(e.target.value); setBad(false); }} placeholder={v === "dispute" ? "Why this cannot be done" : "Anything the creator should know"} /></label>
        <div className="text-[12px] text-slate-500">Every update is kept in the task history with your name and the time. Done does not close the task: the creator closes it.</div>
      </div>
    </Modal>
  );
}

function WorkSelect({ task, onPick }) {
  if (!task.can_update) return <Pill>{WM[task.work] || "Not updated"}</Pill>;
  return (
    <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-500 whitespace-nowrap">My update
      <select className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-[12.5px]" value={task.work} onChange={(e) => onPick(e.target.value)}>
        {Object.entries(WM).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </label>
  );
}

// Open full task: the complete record in a large reading window.
function TaskRecord({ id, onClose, onEdit, onWork, onClosed, reloadKey }) {
  const [x, setX] = useState(null);
  useEffect(() => { taskService.get(id).then((r) => setX(r.data)).catch((e) => { notify.error(e.message || "Could not load the task."); onClose(); }); }, [id, reloadKey, onClose]);
  if (!x) return <Modal title="Loading…" onClose={onClose}><div className="p-8 flex justify-center"><Loader2 className="animate-spin text-slate-400" /></div></Modal>;
  const meta = ["TASK", `Deadline: ${x.deadline ? dmy(x.deadline) : "No deadline"}`, `Priority: ${x.urgency}`, `Task control: ${x.closed ? "Closed" : "Open"}`, `Latest work update: ${WM[x.work]}`, x.customer && `Customer: ${x.customer.name}`, ...x.products.map((p) => `Product: ${p.name}`), `Assigned: ${x.who}`, `Created by: ${x.from_user.name} · ${dmy(x.created_at)}`, ...x.hashtags].filter(Boolean);
  const closeTask = async () => { try { await taskService.close(x._id); notify.success("Task closed and removed"); onClosed(); } catch (e) { notify.error(e.message || "Could not close the task."); } };
  return (
    <Modal wide kicker="COMPLETE TASK RECORD" title={x.title} onClose={onClose}
      top={x.customer && (
        <div className="mb-1">
          <div className="text-[24px] font-extrabold text-slate-900 leading-tight">{x.customer.name}</div>
          <div className="text-[12.5px] text-slate-500">{x.customer.city}{x.customer.phone ? ` · ${x.customer.phone}` : ""} · <Link to="/customer/$id" params={{ id: String(x.customer._id) }} className="text-blue-600 hover:underline" onClick={onClose}>open customer</Link></div>
        </div>
      )}
      footer={<>
        <WorkSelect task={x} onPick={(v) => onWork(x, v)} />
        <span className="flex-1" />
        {x.can_close && <button type="button" className={btn("bad")} onClick={closeTask}>Close task</button>}
        <button type="button" className={btn()} onClick={onClose}>Close window</button>
        {x.can_edit && <button type="button" className={btn("pri")} onClick={() => onEdit(x)}>Edit record</button>}
      </>}>
      <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-slate-100">{meta.map((m, i) => <Pill key={i}>{m}</Pill>)}</div>
      <div className="bg-slate-50 p-4">
        <article className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-lg px-8 py-7 whitespace-pre-wrap break-words" style={{ font: "15px/1.8 Georgia, serif" }}>
          <h3 className="text-[19px] font-bold mb-3" style={{ fontFamily: "inherit" }}>{x.title}</h3>
          {x.detail || "No description has been entered yet."}
          {x.history.length > 0 && (
            <>
              <hr className="my-4 border-slate-200" />
              <b>Work update history</b>
              {"\n"}
              {x.history.map((h, i) => <div key={i}>{dmy(h.at)} {hhmm(h.at)} · {h.by} · {h.from && h.v !== "closed" ? `${h.from_name} → ` : ""}<b>{h.v_name}</b>{h.why ? ` · ${h.why}` : ""}</div>)}
            </>
          )}
        </article>
      </div>
    </Modal>
  );
}

export function Tasks() {
  const user = currentUser();
  const search = useSearch({ strict: false });
  const saved = useMemo(() => { try { return JSON.parse(sessionStorage.getItem(STORE) || "{}"); } catch { return {}; } }, []);
  const [view, setView] = useState(saved.view || "all");
  const [tag, setTag] = useState(search?.tag || saved.tag || "");
  const [closed, setClosed] = useState(!!saved.closed);
  const [gv, setGv] = useState(false);
  const [d, setD] = useState(null);
  const [people, setPeople] = useState(null);
  const [form, setForm] = useState(null); // { task } or { task: null }
  const [rec, setRec] = useState(null);
  const [work, setWork] = useState(null); // { task, v }
  const [tick, setTick] = useState(0);
  const recKey = useRef(0);

  useEffect(() => { try { sessionStorage.setItem(STORE, JSON.stringify({ view, tag, closed })); } catch { /* blocked */ } }, [view, tag, closed]);
  useEffect(() => { if (search?.tag) setTag(search.tag); }, [search?.tag]);
  useEffect(() => {
    let alive = true;
    taskService.list({ view, tag: tag || undefined, closed: closed ? 1 : undefined, gv: gv ? 1 : undefined })
      .then((r) => { if (alive) setD(r.data); })
      .catch((e) => notify.error(e.message || "Could not load tasks."));
    return () => { alive = false; };
  }, [view, tag, closed, gv, tick]);
  useEffect(() => { if (form && !people) taskService.people().then((r) => setPeople(r.data || [])).catch(() => setPeople([])); }, [form, people]);
  const reload = () => { setTick((t) => t + 1); recKey.current += 1; };
  const closeRec = useCallback(() => setRec(null), []);
  const closeTask = async (x) => { try { await taskService.close(x._id); notify.success("Task closed and removed"); reload(); } catch (e) { notify.error(e.message || "Could not close the task."); } };

  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const G = d.given;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-[22px] font-bold text-slate-900">Tasks</h1>
          <p className="text-[13px] text-slate-500">Company-wide tasks. Anyone can give a task to one ID, several IDs or everyone. The people it is assigned to update their work; only the person who created it (or an owner) closes it.</p>
        </div>
        <button type="button" className="vw-btn-primary h-10 px-4 text-[13px] inline-flex items-center gap-1.5" onClick={() => setForm({ task: null })}><Plus size={16} />New task</button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button type="button" className="vw-card p-4 text-left hover:shadow-md cursor-pointer" onClick={() => { setView("all"); setTag(""); setClosed(false); }}>
          <div className="text-[12px] text-slate-500 font-medium">Open tasks</div>
          <div className="text-[22px] font-bold text-slate-900">{d.metrics.open}</div>
          <div className="text-[11px] text-slate-400">Click to view all open tasks</div>
        </button>
        <button type="button" className="vw-card p-4 text-left hover:shadow-md cursor-pointer" style={d.metrics.overdue ? { boxShadow: "inset 3px 0 0 var(--down)" } : undefined} onClick={() => { setView("all"); setTag(""); setClosed(false); }}>
          <div className="text-[12px] text-slate-500 font-medium">Due / overdue</div>
          <div className="text-[22px] font-bold" style={{ color: d.metrics.overdue ? "var(--down)" : undefined }}>{d.metrics.due}</div>
          <div className="text-[11px] text-slate-400">{d.metrics.overdue} overdue · overdue tasks show first, then the nearest deadlines</div>
        </button>
      </div>

      <div className="vw-card p-4 flex flex-wrap items-center gap-4">
        <b className="text-[14px]">Tasks I gave to others</b>
        <span className="text-[13px]">Given <b>{G.n}</b></span>
        <span className="text-[13px]" style={{ color: "var(--up)" }}>Completed <b>{G.done}</b></span>
        <span className="text-[13px]">Open <b>{G.open}</b></span>
        <span className="flex-1" />
        <button type="button" className={btn(gv ? "pri" : "")} onClick={() => setGv((x) => !x)}>{gv ? "Hide" : "Show"} the completed ones</button>
      </div>
      {gv && G.completed && (
        <div className="vw-card overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-slate-50"><tr>{["Task", "Given to", "Given", "Done", "State"].map((h) => <th key={h} className="text-left px-3 py-2 text-[12px] text-slate-500 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {G.completed.length ? G.completed.map((x) => (
                <tr key={x._id} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => setRec(x._id)}>
                  <td className="px-3 py-1.5 font-semibold">{x.title}</td><td className="px-3 py-1.5">{x.who}</td><td className="px-3 py-1.5">{dmy(x.created_at)}</td>
                  <td className="px-3 py-1.5">{x.work_at ? dmy(x.work_at) : x.closed_at ? dmy(x.closed_at) : "—"}</td><td className="px-3 py-1.5"><Pill tone="good">{x.closed ? "Closed" : "Done"}</Pill></td>
                </tr>
              )) : <tr><td colSpan={5} className="text-center py-6 text-slate-400">None completed yet</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <div className="vw-card overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
          <h3 className="text-[15px] font-semibold text-slate-800">Open tasks <span className="text-slate-400 font-normal">({d.list.length})</span></h3>
          <span className="flex-1" />
          <label className="inline-flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Show closed</label>
        </div>
        <div className="px-4 py-3 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden">
              {VIEWS.map(([k, l]) => <button key={k} type="button" onClick={() => setView(k)} className={`h-9 px-3 text-[13px] font-semibold border-r last:border-r-0 border-slate-200 ${view === k ? "bg-blue-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50"}`}>{l} <span className={view === k ? "text-blue-100" : "text-slate-400"}>{d.counts[k]}</span></button>)}
            </div>
            <span className="flex-1" />
            <span className="text-[12px] text-slate-500">Viewing as <b>{user?.name}</b></span>
          </div>
          <div>
            <div className="text-[11px] font-bold tracking-wider text-slate-400 mb-1.5">FILTER BY HASHTAG</div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={btn(!tag ? "pri" : "")} onClick={() => setTag("")}>All hashtags</button>
              {d.hashtags.map((t) => <button key={t.name} type="button" className={btn(tag === t.name ? "pri" : "")} onClick={() => setTag(t.name)}>{t.name}</button>)}
            </div>
          </div>
          <div className="text-[11.5px] text-slate-500">Each task is in one view only: <b>Tasks for me</b> (I made it for myself), <b>I assigned</b> (I made it for someone else) or <b>Assigned to me</b> (someone else made it for me or for everyone). Assigned people mark In progress, Done or Dispute; only the creator closes it.</div>
        </div>
        <div className="divide-y divide-slate-100">
          {d.list.length ? d.list.map((x) => (
            <div key={x._id} className={`flex flex-wrap lg:flex-nowrap items-start gap-3 px-4 py-3 ${x.closed ? "opacity-60" : ""}`}>
              <div className="flex-1 min-w-0">
                <button type="button" className="text-left text-[14px] font-bold text-blue-700 hover:underline" onClick={() => setRec(x._id)}>{x.title}</button>
                <div className="text-[12.5px] text-slate-600 whitespace-pre-wrap break-words mt-1">{(x.detail || "No description entered.").slice(0, 220)}{x.detail.length > 220 ? "…" : ""}</div>
                <div className="text-[11.5px] text-slate-500 mt-1.5 leading-relaxed">
                  Deadline: <b>{x.deadline ? dmy(x.deadline) : "No deadline"}</b> · Priority: {x.urgency} · Assigned: {x.who}<br />
                  Created by: {x.from_user.name} · Customer: {x.customer ? x.customer.name : "—"} · {x.products.length > 1 ? "Products" : "Product"}: {x.products.length ? x.products.map((p) => p.name).join(", ") : "—"}<br />
                  Work update: <b>{WM[x.work]}</b> · Task control: <b>{x.closed ? "Closed" : "Open"}</b> {x.hashtags.map((t) => <span key={t} className="ml-1"><Pill>{t}{d.hashtags.some((h) => h.name === t) ? "" : " (deleted)"}</Pill></span>)}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5 lg:max-w-[420px]">
                {statusPill(x)}
                <WorkSelect task={x} onPick={(v) => setWork({ task: x, v })} />
                <button type="button" className={btn()} onClick={() => setRec(x._id)}>Open full task</button>
                {x.can_close && <button type="button" className={btn("bad")} onClick={() => closeTask(x)}>Close task</button>}
              </div>
            </div>
          )) : <div className="text-center py-10 text-slate-400 text-[13px]"><b className="block text-slate-500">No tasks match this view</b>Try another view or hashtag.</div>}
        </div>
      </div>

      {form && <TaskForm task={form.task} people={people} tags={d.hashtags} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      {rec && <TaskRecord id={rec} reloadKey={recKey.current} onClose={closeRec} onEdit={(x) => setForm({ task: x })} onWork={(x, v) => setWork({ task: x, v })} onClosed={() => { setRec(null); reload(); }} />}
      {work && <WorkModal task={work.task} v={work.v} onClose={() => setWork(null)} onSaved={() => { setWork(null); reload(); }} />}
    </div>
  );
}

// The customer page's Interactions (manual 10.9): Create task opens a new task already linked to the
// shop; a task row opens its complete record (work update, edit, close) as on the Tasks page.
export function CustomerTaskDialogs({ shop, mode, taskId, onClose, onChanged }) {
  const [people, setPeople] = useState(null);
  const [tags, setTags] = useState([]);
  const [form, setForm] = useState(mode === "new" ? { task: null } : null);
  const [work, setWork] = useState(null);
  const [key, setKey] = useState(0);
  useEffect(() => { taskService.people().then((r) => setPeople(r.data || [])).catch(() => setPeople([])); taskService.hashtags().then((r) => setTags(r.data?.live || [])).catch(() => {}); }, []);
  const preset = shop ? { _id: shop._id, company_name: shop.name, city: shop.city || "" } : null;
  return (
    <>
      {mode === "open" && taskId && !form && <TaskRecord id={taskId} reloadKey={key} onClose={onClose} onEdit={(x) => setForm({ task: x })} onWork={(x, v) => setWork({ task: x, v })} onClosed={() => { onChanged(); onClose(); }} />}
      {form && <TaskForm task={form.task} people={people} tags={tags} preset={preset} onClose={() => (mode === "new" ? onClose() : setForm(null))} onSaved={() => { onChanged(); if (mode === "new") onClose(); else { setForm(null); setKey((k) => k + 1); } }} />}
      {work && <WorkModal task={work.task} v={work.v} onClose={() => setWork(null)} onSaved={() => { setWork(null); setKey((k) => k + 1); onChanged(); }} />}
    </>
  );
}
