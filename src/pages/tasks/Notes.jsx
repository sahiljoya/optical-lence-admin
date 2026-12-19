// Interaction › Notes (manual 7.5; simulator ROUTES.notes + nForm + its hashtag change).
// Short or long notes (paste from Word), no deadline. Optionally about a customer, product, courier
// service or person. Who can view: only me, all IDs (view only), selected IDs (view only).
// Only the person who wrote a note edits it. Hashtags written in a note can be used as a filter.
import { useEffect, useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { taskService } from "@/services/taskService";
import { notify } from "@/lib/notify";
import { roleLabel, currentUser } from "@/lib/roles";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { Modal } from "./Tasks";

const VIS = { private: "Only me (private)", all: "All IDs · view only", selected: "Selected IDs · view only" };
const inCls = "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[14px] focus:outline-none focus:border-blue-500";
const selCls = "h-10 px-2.5 rounded-lg border border-slate-200 bg-white text-[13px] min-w-[150px]";
const btn = (pri) => `h-8 px-3 rounded-lg text-[12.5px] font-semibold border inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${pri ? "bg-blue-600 border-blue-600 text-white hover:bg-blue-700" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`;
const when = (t) => new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
const Pill = ({ children }) => <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">{children}</span>;

function NoteForm({ note, opts, onClose, onSaved, preset = null }) {
  const me = String(currentUser()?._id || "");
  const [f, setF] = useState(() => ({
    title: note?.title || "", content: note?.content || "",
    customer: note?.customer ? { _id: note.customer._id, company_name: note.customer.name, city: note.customer.city } : preset,
    product_id: note?.product?._id || "", product_name: note?.product?.name || "",
    courier: note?.courier || "", related_user: note?.related?._id || "",
    visibility: note?.visibility || "private", viewer_ids: (note?.viewers || []).map((v) => v._id),
  }));
  const [plist, setPlist] = useState([]);
  const [pq, setPq] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { const t = setTimeout(() => taskService.products(pq).then((r) => setPlist(r.data || [])).catch(() => {}), 250); return () => clearTimeout(t); }, [pq]);
  const save = async () => {
    if (!f.title.trim()) return notify.error("Please give the note a title");
    if (f.visibility === "selected" && !f.viewer_ids.length) return notify.error("Choose at least one ID who can view it");
    setSaving(true);
    const body = { title: f.title, content: f.content, customer_id: f.customer?._id || null, product_id: f.product_id || null, courier: f.courier, related_user: f.related_user || null, visibility: f.visibility, viewer_ids: f.viewer_ids };
    try { const r = note ? await taskService.updateNote(note._id, body) : await taskService.createNote(body); notify.success("Note saved"); onSaved(r.data); }
    catch (e) { notify.error(e.message || "Could not save the note."); } finally { setSaving(false); }
  };
  const L = (t, req) => <span className="block text-[13px] font-semibold text-slate-700 mb-1">{t}{req && <span className="text-rose-500"> *</span>}</span>;
  const prodOpts = f.product_id && !plist.some((p) => p._id === f.product_id) ? [{ _id: f.product_id, name: f.product_name }, ...plist] : plist;
  return (
    <Modal wide kicker="NOTES & RECORDS" title={note ? "Edit note" : "Create note"} onClose={onClose}
      footer={<><button type="button" className={btn()} onClick={onClose}>Cancel</button><button type="button" className={btn(true)} disabled={saving} onClick={save}>{saving && <Loader2 size={14} className="animate-spin" />}Save note</button></>}>
      <div className="p-5 space-y-4">
        <label className="block">{L("Note title", true)}<input autoFocus className={inCls} maxLength={160} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Give this note a clear title" /></label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>{L("Customer (optional)")}<CustomerPicker value={f.customer} onChange={(c) => set("customer", c)} placeholder="Independent / no customer" fetcher={taskService.shops} /></div>
          <label className="block">{L("Product (optional)")}
            <input className={`${inCls} mb-1`} value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Type to find a product" />
            <select className={inCls} value={f.product_id} onChange={(e) => { const p = prodOpts.find((x) => x._id === e.target.value); set("product_id", e.target.value); set("product_name", p?.name || ""); }}>
              <option value="">No product selected</option>
              {prodOpts.map((p) => <option key={p._id} value={p._id}>{p.name}{p.code ? ` · ${p.code}` : ""}</option>)}
            </select>
          </label>
          <label className="block">{L("Courier service (optional)")}<select className={inCls} value={f.courier} onChange={(e) => set("courier", e.target.value)}><option value="">No courier selected</option>{opts.couriers.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="block">{L("Related ID (optional)")}<select className={inCls} value={f.related_user} onChange={(e) => set("related_user", e.target.value)}><option value="">No ID selected</option>{opts.people.map((u) => <option key={u._id} value={u._id}>{u.name} · {roleLabel(u.role)}</option>)}</select></label>
        </div>
        <label className="block">{L("Who can view this note?")}<select className={inCls} value={f.visibility} onChange={(e) => set("visibility", e.target.value)}>{Object.entries(VIS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {f.visibility === "selected" && (
          <div>{L("IDs allowed to view")}
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 p-2.5 border border-slate-200 rounded-xl max-h-40 overflow-auto">
              {opts.people.filter((u) => String(u._id) !== me).map((u) => <label key={u._id} className="inline-flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={f.viewer_ids.includes(String(u._id))} onChange={() => set("viewer_ids", f.viewer_ids.includes(String(u._id)) ? f.viewer_ids.filter((x) => x !== String(u._id)) : [...f.viewer_ids, String(u._id)])} /> {u.name}</label>)}
            </div>
          </div>
        )}
        <label className="block">{L("Note content")}
          <textarea className={`${inCls} h-auto py-3`} style={{ minHeight: "46vh", lineHeight: 1.7, fontFamily: "Georgia, serif", fontSize: 15, whiteSpace: "pre-wrap" }} value={f.content} onChange={(e) => set("content", e.target.value)} placeholder="Write a short note or a long document. You can paste from Word; paragraphs and line breaks are kept." />
          <span className="block text-[12px] text-slate-500 mt-1">No deadline. Only you can edit this note; shared notes are view-only for others. Write hashtags such as #Important to filter by them.</span>
        </label>
      </div>
    </Modal>
  );
}

function NoteRead({ note, onClose, onEdit }) {
  const meta = [note.customer ? `Customer: ${note.customer.name}` : "Independent note", note.product && `Product: ${note.product.name}`, note.courier && `Courier: ${note.courier}`, note.related && `Related ID: ${note.related.name}`, `By ${note.by.name}`, `Last updated: ${when(note.updated_at)}`, VIS[note.visibility]].filter(Boolean);
  return (
    <Modal wide kicker="SAVED NOTE" title={note.title} onClose={onClose}
      footer={<><button type="button" className={btn()} onClick={onClose}>Close</button>{note.can_edit ? <button type="button" className={btn(true)} onClick={() => onEdit(note)}>Edit note</button> : <span className="text-[12px] text-slate-500">Read-only note · only its creator can edit</span>}</>}>
      <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-slate-100">{meta.map((m, i) => <Pill key={i}>{m}</Pill>)}</div>
      <div className="bg-slate-50 p-4">
        <article className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-lg px-9 py-8 whitespace-pre-wrap break-words" style={{ font: "15px/1.85 Georgia, serif" }}>
          <h3 className="text-[19px] font-bold mb-3" style={{ fontFamily: "inherit" }}>{note.title}</h3>{note.content}
        </article>
      </div>
    </Modal>
  );
}

export function Notes() {
  const [f, setF] = useState({ q: "", tag: "", customer: "", product: "", courier: "", related: "" });
  const [qText, setQText] = useState("");
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [read, setRead] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, q: qText })), 250); return () => clearTimeout(t); }, [qText]);
  useEffect(() => {
    let alive = true;
    taskService.notes(Object.fromEntries(Object.entries(f).filter(([, v]) => v))).then((r) => { if (alive) setD(r.data); }).catch((e) => notify.error(e.message || "Could not load notes."));
    return () => { alive = false; };
  }, [f, tick]);
  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const O = d.options;
  const sel = (k, all, opts) => (
    <select className={selCls} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} aria-label={all}>
      <option value="">{all}</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-[22px] font-bold text-slate-900">Notes</h1>
          <p className="text-[13px] text-slate-500">Short or long notes and documents (paste from Word), with no deadline. Link a note to a customer, product, courier or ID. Write hashtags such as #Important in the note and filter by them. Private notes are yours only; shared notes are view-only for others and only the creator edits.</p>
        </div>
        <button type="button" className="vw-btn-primary h-10 px-4 text-[13px] inline-flex items-center gap-1.5" onClick={() => setForm({ note: null })}><Plus size={16} />New note</button>
      </div>
      <div className="vw-card overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
          <h3 className="text-[15px] font-semibold text-slate-800 flex-1">Company Notes</h3>
          <span className="text-[12px] text-slate-500">{d.list.length} notes you can see</span>
        </div>
        <div className="flex flex-wrap gap-2 px-4 py-3 border-b border-slate-100">
          {sel("tag", "All hashtags", O.hashtags.map((t) => [t.key, t.name]))}
          <input className={`${inCls} flex-1 min-w-[200px]`} value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Search note title, content or related record..." />
          {sel("customer", "All customers", O.customers.map((c) => [c._id, c.name]))}
          {sel("product", "All products", O.products.map((p) => [p._id, p.name]))}
          {sel("courier", "All courier services", O.couriers.map((k) => [k, k]))}
          {sel("related", "All IDs", O.people.map((u) => [u._id, u.name]))}
        </div>
        <div className="p-4 flex flex-col gap-2.5">
          {d.list.length ? d.list.map((n) => (
            <div key={n._id} className="border border-slate-200 rounded-xl p-3.5 flex flex-wrap sm:flex-nowrap items-start gap-3">
              <div className="flex-1 min-w-0">
                <b className="text-[14px] text-slate-900">{n.title}</b>
                <div className="text-[12.5px] text-slate-500 whitespace-pre-wrap overflow-hidden mt-1" style={{ maxHeight: 42 }}>{n.content || "No text entered yet."}</div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-slate-500 mt-2">
                  {n.customer ? <span>Customer: <b>{n.customer.name}</b></span> : <span>Independent note</span>}
                  {n.product && <span>Product: <b>{n.product.name}</b></span>}
                  {n.courier && <span>Courier: <b>{n.courier}</b></span>}
                  {n.related && <span>Related ID: <b>{n.related.name}</b></span>}
                  <span>{VIS[n.visibility]}{n.visibility === "selected" ? `: ${n.viewers.map((v) => v.name).join(", ")}` : ""}</span>
                  <span>By {n.by.name} · updated {when(n.updated_at)}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" className={btn()} onClick={() => setRead(n)}>Open / View</button>
                {n.can_edit ? <button type="button" className={btn()} onClick={() => setForm({ note: n })}>Edit</button> : <span className="text-[11px] text-slate-400">View only</span>}
              </div>
            </div>
          )) : <div className="text-center py-10 text-slate-400 text-[13px]"><b className="block text-slate-500">No notes match this view</b>Create a note and link it to any record if you like.</div>}
        </div>
      </div>
      {form && <NoteForm note={form.note} opts={O} onClose={() => setForm(null)} onSaved={() => { setForm(null); setRead(null); setTick((t) => t + 1); }} />}
      {read && !form && <NoteRead note={read} onClose={() => setRead(null)} onEdit={(n) => setForm({ note: n })} />}
    </div>
  );
}

// The customer page's Interactions › Notes › New note (manual 10.9): the note form with the shop filled in.
export function CustomerNoteForm({ shop, onClose, onSaved }) {
  const [opts, setOpts] = useState(null);
  useEffect(() => {
    Promise.all([taskService.couriers().catch(() => ({ data: [] })), taskService.people().catch(() => ({ data: [] }))])
      .then(([c, p]) => setOpts({ couriers: (c.data || []).map((x) => (typeof x === "string" ? x : x.name)).filter(Boolean), people: p.data || [] }));
  }, []);
  if (!opts) return <Modal title="Loading…" onClose={onClose}><div className="p-8 flex justify-center"><Loader2 className="animate-spin text-slate-400" /></div></Modal>;
  return <NoteForm note={null} opts={opts} preset={{ _id: shop._id, company_name: shop.name, city: shop.city || "" }} onClose={onClose} onSaved={onSaved} />;
}
