// Interaction › Hashtag Library (manual 7.6, 7.9; simulator ROUTES.hashtags + owner-only delete).
// Shared hashtags by department. Create one, see how many tasks use it, click it for those tasks.
// Delete: owners only, with the owner's own password. Old tasks keep the hashtag.
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Plus, Loader2 } from "lucide-react";
import { taskService } from "@/services/taskService";
import { notify } from "@/lib/notify";
import { Modal } from "./Tasks";

const inCls = "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[14px] focus:outline-none focus:border-blue-500";
const btn = (k) => `h-9 px-3 rounded-lg text-[13px] font-semibold border inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${k === "pri" ? "bg-blue-600 border-blue-600 text-white hover:bg-blue-700" : k === "bad" ? "bg-rose-600 border-rose-600 text-white hover:bg-rose-700" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`;
const dmy = (t) => new Date(t).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

export function Hashtags() {
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [tick, setTick] = useState(0);
  const [mk, setMk] = useState(null); // { name, department }
  const [del, setDel] = useState(null); // { tag, pw }
  const [busy, setBusy] = useState(false);
  useEffect(() => { taskService.hashtags().then((r) => setD(r.data)).catch((e) => notify.error(e.message || "Could not load hashtags.")); }, [tick]);
  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const create = async () => {
    if (!mk.name.trim()) return notify.error("Type a hashtag name");
    setBusy(true);
    try { const r = await taskService.createHashtag(mk.name, mk.department); notify.success(r.message || "Created"); setMk(null); setTick((t) => t + 1); }
    catch (e) { notify.error(e.message || "Could not create the hashtag."); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!del.pw) return notify.error("Type the owner's password");
    setBusy(true);
    try { await taskService.deleteHashtag(del.tag._id, del.pw); notify.success("Hashtag deleted"); setDel(null); setTick((t) => t + 1); }
    catch (e) { notify.error(e.message || "Could not delete the hashtag."); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-[22px] font-bold text-slate-900">Hashtag Library</h1>
          <p className="text-[13px] text-slate-500">Shared hashtags, organised by department. Any team creates tags for its own work, uses them on tasks and filters tasks by them. Deleting a hashtag hides it from new tasks and filters; old tasks keep it.</p>
        </div>
        <button type="button" className="vw-btn-primary h-10 px-4 text-[13px] inline-flex items-center gap-1.5" onClick={() => setMk({ name: "", department: d.departments[0] })}><Plus size={16} />Create hashtag</button>
      </div>
      {d.departments.map((dep) => {
        const G = d.live.filter((t) => t.department === dep);
        return (
          <div key={dep} className="vw-card p-4">
            <div className="flex items-center justify-between mb-2.5"><b className="text-[14px]">{dep}</b><span className="text-[12px] text-slate-500">{G.length} hashtags</span></div>
            <div className="flex flex-wrap gap-2">
              {G.length ? G.map((t) => (
                <span key={t._id} className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-slate-100 text-[12.5px]">
                  <button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => nav({ to: "/tasks", search: { tag: t.name } })}>{t.name}</button>
                  <small className="text-slate-500">{t.tasks} tasks</small>
                  {d.can_delete && <button type="button" title={`Delete ${t.name}`} className="font-extrabold text-rose-600" onClick={() => setDel({ tag: t, pw: "" })}>×</button>}
                </span>
              )) : <span className="text-[12px] text-slate-400">No hashtags in this department yet.</span>}
            </div>
          </div>
        );
      })}
      {d.deleted.length > 0 && (
        <div className="vw-card p-4">
          <b className="text-[14px]">Deleted hashtags</b>
          <p className="text-[12px] text-slate-500 mb-2">Not offered for new tasks or filters. Tasks that used them keep the text.</p>
          <div className="flex flex-wrap gap-1.5">{d.deleted.map((t) => <span key={t._id} className="px-2 py-0.5 rounded-full bg-slate-100 text-[11.5px] text-slate-600">{t.name} · {t.department} · deleted {dmy(t.deleted_at)}</span>)}</div>
        </div>
      )}
      {mk && (
        <Modal title="Create hashtag" onClose={() => setMk(null)} footer={<><button type="button" className={btn()} onClick={() => setMk(null)}>Cancel</button><button type="button" className={btn("pri")} disabled={busy} onClick={create}>Create</button></>}>
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block"><span className="block text-[13px] font-semibold text-slate-700 mb-1">Department</span><select className={inCls} value={mk.department} onChange={(e) => setMk({ ...mk, department: e.target.value })}>{d.departments.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="block"><span className="block text-[13px] font-semibold text-slate-700 mb-1">Hashtag name <span className="text-rose-500">*</span></span><input autoFocus className={inCls} value={mk.name} onChange={(e) => setMk({ ...mk, name: e.target.value })} placeholder="#NewRange" /></label>
          </div>
        </Modal>
      )}
      {del && (
        <Modal title={`Delete ${del.tag.name}?`} sub="It will no longer be offered for new tasks or filters. Tasks that already use it keep the hashtag text." onClose={() => setDel(null)}
          footer={<><button type="button" className={btn()} onClick={() => setDel(null)}>Cancel</button><button type="button" className={btn("bad")} disabled={busy} onClick={remove}>Confirm</button></>}>
          <div className="p-5"><label className="block"><span className="block text-[13px] font-semibold text-slate-700 mb-1">Owner's password <span className="text-rose-500">*</span></span>
            <input autoFocus type="password" autoComplete="current-password" className={inCls} value={del.pw} onChange={(e) => setDel({ ...del, pw: e.target.value })} onKeyDown={(e) => e.key === "Enter" && remove()} /></label></div>
        </Modal>
      )}
    </div>
  );
}
