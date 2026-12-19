// Customer Intelligence Dashboard › Interactions of one shop (manual 10.9, 10.12; simulator custIx with
// its later changes). Interactions date (Any / Today / Yesterday / 7 days / 30 days / From – to) filters the
// tasks, the follow-ups and the approvals; notes are permanent and always show.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, Phone, Trash2 } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { canOpenPaymentReminders } from "@/lib/roles";
import { useConfirm } from "@/hooks/useConfirm";
import { RangeBar, rangeOf, rangeTxt, ShopReminders } from "@/pages/billing/PaymentReminders";
import { CustomerTaskDialogs } from "@/pages/tasks/Tasks";
import { CustomerNoteForm } from "@/pages/tasks/Notes";
import { useLoad, Loading } from "./DashTabs";

const dmy = (t) => (t ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");
const IST = 330 * 60000, DAY = 86400000;
const dayEnd = (t) => Math.floor((t + IST) / DAY) * DAY - IST + DAY;
const PILL = {
  Pending: "bg-amber-100 text-amber-800", Overdue: "bg-rose-100 text-rose-700", Closed: "bg-slate-100 text-slate-600",
  Open: "bg-amber-100 text-amber-800", Done: "bg-slate-100 text-slate-600", Logged: "bg-slate-100 text-slate-500",
  Approved: "bg-emerald-100 text-emerald-700", Declined: "bg-rose-100 text-rose-700",
};
const Pill = ({ s }) => <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${PILL[s] || "bg-blue-100 text-blue-700"}`}>{s}</span>;
const btn = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer";
const btnPri = "h-8 px-3 rounded-lg bg-blue-600 text-white text-[12px] font-semibold hover:bg-blue-700 inline-flex items-center gap-1 cursor-pointer";
const th = "py-2 px-2 font-semibold text-left";
const Card = ({ title, sub, right, children }) => (
  <div className="vw-card">
    <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-slate-100">
      <div className="flex-1 min-w-0"><b className="text-[14px] text-slate-800">{title}</b>{sub && <div className="text-[12px] text-slate-500">{sub}</div>}</div>
      {right}
    </div>
    {children}
  </div>
);
const Kpi = ({ label, value, sub, bad }) => (
  <div className={`vw-card p-3 ${bad ? "bg-rose-50/60" : ""}`}>
    <span className="block text-[12px] text-slate-500">{label}</span>
    <b className={`block text-[20px] ${bad ? "text-rose-700" : "text-slate-900"}`}>{value}</b>
    {sub && <small className="block text-[11px] text-slate-500">{sub}</small>}
  </div>
);

export function InteractionsTab({ c, onCall, reloadKey = 0 }) {
  const [tick, setTick] = useState(0);
  const [d, err] = useLoad(() => customerService.dashInteractions(c._id), [c._id, tick, reloadKey]);
  const [rng, setRng] = useState(() => { try { return JSON.parse(sessionStorage.getItem("voc_cdash_ix") || "{}"); } catch { return {}; } });
  const setR = (v) => { setRng(v); sessionStorage.setItem("voc_cdash_ix", JSON.stringify(v)); };
  const [task, setTask] = useState(null); // { mode: "new" } | { mode: "open", id }
  const [noteNew, setNoteNew] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const reload = () => setTick((t) => t + 1);
  if (err) return <div className="vw-card p-6 text-[13px] text-rose-600">{err}</div>;
  if (!d) return <Loading />;

  const shop = { _id: c._id, name: c.company_name || c.name, city: c.city || "" };
  const R = rangeOf(rng);
  const inR = (t) => !R || (t && t >= R[0] && t < R[1]);
  const tasks = d.tasks.filter((t) => inR(t.created_at) || inR(t.due));
  const follows = d.follow ? d.follow.list.filter((f) => inR(f.at)) : [];
  const approvals = d.approvals.filter((a) => inR(a.at));
  const open = tasks.filter((t) => t.status !== "Closed");
  const types = {};
  open.forEach((t) => { types[t.first_tag] = (types[t.first_tag] || 0) + 1; });
  const fuOpen = d.follow ? d.follow.list.filter((f) => f.state === "Open" || f.state === "Overdue").length : 0;
  const now = Date.now();
  const nx = d.follow?.next;

  const delNote = async (n) => {
    if (!(await confirm("It is removed from the customer’s notes. The deletion is logged.", { title: "Delete this note?", acceptLabel: "Delete", danger: true }))) return;
    try { await customerService.deleteIxNote(c._id, n.k, n._id); notify.success("Note deleted"); reload(); }
    catch (e) { notify.error(e.message || "Could not delete the note."); }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="vw-card p-3 flex flex-wrap items-center gap-2">
        <RangeBar label="Interactions date" v={rng} set={setR} />
        <span className="flex-1" />
        <span className="text-[12px] text-slate-500">Tasks, follow-ups and approvals {R ? `from ${rangeTxt(rng)}` : "of any date"}; notes are permanent and always shown.</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {!d.sub && <Kpi label="Follow-ups open" value={fuOpen} sub={`${d.follow?.list.length || 0} logged`} />}
        <Kpi label="Open tasks" value={open.length} sub={Object.entries(types).map(([k, n]) => `${k} ${n}`).join(" · ") || "none"} />
        <Kpi label="Overdue" value={open.filter((t) => t.status === "Overdue").length} bad={open.some((t) => t.status === "Overdue")} />
        <Kpi label="Notes" value={d.notes.length} />
        {!d.sub && <Kpi label="Calls logged" value={d.calls_logged.n} sub={d.calls_logged.last ? `last ${dmy(d.calls_logged.last)}` : "none yet"} />}
      </div>

      <Card title="Tasks for this customer" right={<>
        {!d.sub && <button type="button" className={btn} onClick={() => onCall("callback")}><Plus size={13} />New follow-up</button>}
        <button type="button" className={btnPri} onClick={() => setTask({ mode: "new" })}><Plus size={13} />Create task</button>
      </>}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead><tr className="text-slate-500 border-b border-slate-200"><th className={th}>Task</th><th className={th}>Type</th><th className={th}>Due</th><th className={th}>Status</th><th className={th}>Assigned</th></tr></thead>
            <tbody>
              {tasks.slice(0, 40).map((t) => (
                <tr key={t._id} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => setTask({ mode: "open", id: t._id })}>
                  <td className="py-2 px-2 font-semibold text-slate-800">{t.title}</td>
                  <td className="py-2 px-2 text-slate-600">{t.type}</td>
                  <td className={`py-2 px-2 ${t.status === "Overdue" ? "text-rose-600 font-semibold" : ""}`}>{dmy(t.due)}</td>
                  <td className="py-2 px-2"><Pill s={t.status} /></td>
                  <td className="py-2 px-2 text-slate-600">{t.who}</td>
                </tr>
              ))}
              {tasks.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">No tasks for this customer</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Notes" right={<button type="button" className={btn} onClick={() => setNoteNew(true)}><Plus size={13} />New note</button>}>
        <div className="p-3 flex flex-col gap-2">
          {d.notes.map((n) => (
            <div key={`${n.k}${n._id}`} className="rounded-xl border border-slate-200 px-3 py-2">
              <div className="flex items-start justify-between gap-2">
                <b className="text-[13px] text-slate-800">{n.title}</b>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-slate-400">{n.by} · {dmy(n.at)}</span>
                  {n.can_delete && <button type="button" className={btn} onClick={() => delNote(n)}><Trash2 size={12} />Delete</button>}
                </span>
              </div>
              {n.text && n.text !== n.title && <div className="text-[12.5px] text-slate-700 whitespace-pre-wrap mt-1">{n.text}</div>}
            </div>
          ))}
          {d.notes.length === 0 && <span className="text-[12.5px] text-slate-400">No notes yet. Notes written here stay here; follow-up notes are in the Follow-ups table below.</span>}
        </div>
      </Card>

      {!d.sub && (
        <Card title="Follow-ups" right={<>
          <button type="button" className={btn} onClick={() => onCall(null)}><Phone size={13} />Call · log</button>
          <button type="button" className={btnPri} onClick={() => onCall("callback")}><Plus size={13} />New follow-up</button>
        </>}>
          <div className="p-3 flex flex-col gap-1.5">
            {nx ? (
              <div className={`rounded-xl px-3 py-2 text-[13px] ${nx.at < dayEnd(now) ? "bg-rose-50 text-rose-700" : "bg-blue-50 text-blue-800"}`}>
                <b>Next follow-up {nx.at < dayEnd(now) ? "due now" : dmy(nx.at)}:</b> {nx.why}{nx.note ? ` · “${nx.note}”` : ""}
              </div>
            ) : <span className="text-[12.5px] text-slate-400">No follow-up booked.</span>}
            <span className="text-[12px] text-slate-500">Follow-up every: <b>{d.follow.follow_days ? `${d.follow.follow_days} days` : "not set"}</b></span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead><tr className="text-slate-500 border-y border-slate-200"><th className={th}>Logged</th><th className={th}>By</th><th className={th}>Result</th><th className={th}>Next follow-up</th><th className={th}>State</th><th className={th}>Note</th></tr></thead>
              <tbody>
                {follows.slice(0, 30).map((f) => (
                  <tr key={f._id} className="border-b border-slate-100">
                    <td className="py-2 px-2 whitespace-nowrap">{dmy(f.at)}</td>
                    <td className="py-2 px-2">{f.by}</td>
                    <td className="py-2 px-2">{f.result}</td>
                    <td className="py-2 px-2 whitespace-nowrap">{f.next_at ? dmy(f.next_at) : "—"}</td>
                    <td className="py-2 px-2"><Pill s={f.state} /></td>
                    <td className="py-2 px-2 text-slate-600">{f.note}</td>
                  </tr>
                ))}
                {follows.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">No follow-ups yet. Use New follow-up to book the next call.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Manual 10.12: account managers, Accounts reviewers and owners, without leaving the customer. */}
      {!d.sub && canOpenPaymentReminders() && (
        <Card title="Payment reminders & plans" sub="The same plans as Interaction › Payment reminders, for this shop only.">
          <div className="p-3"><ShopReminders shop={shop} /></div>
        </Card>
      )}

      <Card title="Approvals for this customer">
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead><tr className="text-slate-500 border-b border-slate-200"><th className={th}>Request</th><th className={th}>What</th><th className={th}>Asked by</th><th className={th}>Date</th><th className={th}>Status</th></tr></thead>
            <tbody>
              {approvals.map((a, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-2 px-2 font-semibold text-slate-800">{a.type}</td>
                  <td className="py-2 px-2">{a.order_id ? <Link to="/orders/$id" params={{ id: String(a.order_id) }} className="text-blue-600 hover:underline">{a.what}</Link> : a.what}</td>
                  <td className="py-2 px-2 text-slate-600">{a.by || "—"}</td>
                  <td className="py-2 px-2 whitespace-nowrap">{dmy(a.at)}</td>
                  <td className="py-2 px-2"><Pill s={String(a.status).startsWith("Pending") ? "Pending" : a.status} />{String(a.status).includes("(") && <small className="block text-[11px] text-slate-500">{a.status}</small>}</td>
                </tr>
              ))}
              {approvals.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">None</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      {task && <CustomerTaskDialogs shop={shop} mode={task.mode} taskId={task.id} onClose={() => setTask(null)} onChanged={reload} />}
      {noteNew && <CustomerNoteForm shop={shop} onClose={() => setNoteNew(false)} onSaved={() => { setNoteNew(false); reload(); }} />}
      {confirmDialog}
    </div>
  );
}
