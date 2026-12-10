import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { BarChart3, BookOpen, Download, History, Info, KeyRound, Loader2, Lock, Plus, Search, Settings2, Unlock, Upload, Users, X } from "lucide-react";
import { priceListApi } from "@/services/priceListApi";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { useConfirm } from "@/hooks/useConfirm";
import { currentUser } from "@/lib/roles";
import "@/styles/veriwide.css";

// Price List Management (manual 20, Rajat's design of 30 Nov 2026). A business switch at the top;
// eight pages on the left. Main lists: locked, owners and "Edit the main price list" unlock with
// their own password. Special prices: Accounts, reviewers and owners. Everyone with the right to
// see prices can look. The server checks every right.
const PAGES = [
  ["Management", [["main", "Main Price List", Lock]]],
  ["Sales workspace · Sub price lists", [["sub", "Sub Price List Workspace", Users], ["bulk", "Sub-list Bulk Functions", Settings2]]],
  ["Sub-list insights & audit", [["bylist", "Customers by Main List", Users], ["report", "All Sub-list Report", BarChart3], ["product", "Product-wise Report", Search], ["logs", "Change History", History]]],
  ["System", [["rules", "Pricing Rules", Info], ["file", "Final OK file upload & export", Upload]]],
];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const money = (v) => (v === null || v === undefined ? "—" : inr(v));
const inp = "h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500";
const btn = "h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50";
const pri = "vw-btn-primary h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50";
const card = "vw-card";
const th = "px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap";
const td = "px-3 py-2.5 align-top";
const dt = (d) => (d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const csv = (name, rows) => {
  const text = rows.map((r) => r.map((c) => { const s = c === null || c === undefined ? "" : String(c); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([`﻿${text}`], { type: "text/csv;charset=utf-8" }));
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
};
const Note = ({ tone = "blue", children }) => (
  <div className={`rounded-lg p-3 text-[13px] flex gap-2 ${tone === "amber" ? "bg-amber-50 text-amber-900" : tone === "green" ? "bg-emerald-50 text-emerald-900" : tone === "grey" ? "bg-slate-50 text-slate-600" : "bg-sky-50 text-sky-900"}`}><Info size={16} className="shrink-0 mt-0.5" /><div>{children}</div></div>
);
const Field = ({ label, children }) => <label className="block"><span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{label}</span>{children}</label>;

function Modal({ title, sub, children, footer, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div><h3 className="font-bold text-slate-900">{title}</h3>{sub && <p className="text-[12px] text-slate-500 mt-0.5">{sub}</p>}</div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-4 space-y-3 overflow-y-auto">{children}</div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70 rounded-b-2xl">{footer}</div>
      </div>
    </div>
  );
}

// A range chooser: type 2 letters, pick one (server search).
function RangePicker({ value, onChange, customerId, entity, placeholder = "Type 2 letters of a product or range" }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  useEffect(() => {
    if (q.trim().length < 2) { setList([]); return undefined; }
    const t = setTimeout(() => priceListApi.ranges({ q: q.trim(), customerId, entity }).then((r) => setList(r.data?.list || [])).catch(() => setList([])), 250);
    return () => clearTimeout(t);
  }, [q, customerId, entity]);
  if (value) return <div className="flex items-center justify-between h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13px]"><span className="truncate"><b>{value.name}</b> · {value.range} · {value.code}</span><button type="button" onClick={() => onChange(null)} className="text-[12px] font-semibold text-blue-600 shrink-0 ml-2">Change</button></div>;
  return (
    <div className="relative">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className={`${inp} w-full`} />
      {list.length > 0 && (
        <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {list.map((r) => <button key={r.product_id} type="button" onClick={() => { onChange(r); setQ(""); setList([]); }} className="w-full text-left px-3 py-2 text-[12px] hover:bg-slate-50 border-b border-slate-50"><b>{r.name}</b> · {r.range} · <span className="font-mono">{r.code}</span>{r.main != null ? <span className="text-slate-500"> · main {inr(r.main)}</span> : null}</button>)}
        </div>
      )}
    </div>
  );
}

export function PriceLists() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) || {};
  const page = search.page || "sub";
  const [entity, setEntity] = useState(search.entity || "");
  const [ov, setOv] = useState(null);
  const { confirm, confirmDialog } = useConfirm();

  const loadOv = () => priceListApi.overview(entity || undefined).then((r) => { setOv(r.data); if (!entity) setEntity(r.data.entity); }).catch((e) => notify.error(e.message || "Could not load the price lists."));
  useEffect(() => { loadOv(); }, [entity]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (p) => navigate({ to: "/price-lists", search: { page: p, ...(entity ? { entity } : {}) } });
  const E = ov?.entity;
  const unlocked = !!ov?.unlocked_until && new Date(ov.unlocked_until) > new Date();

  const ctx = { E, ov, reloadOv: loadOv, confirm, unlocked, go };
  const Body = { main: MainPage, sub: SubPage, bulk: BulkPage, bylist: ByListPage, report: ReportPage, product: ProductPage, logs: LogPage, rules: RulesPage, file: FilePage }[page] || SubPage;

  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Price List Management</h1>
          <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-3xl">Main price lists are company-wide; only top management edits them, on the Main Price List page. Each customer has one main price list and one sub price list of special prices. A bill uses the sub price list price if there is one, otherwise the main price list price.</p>
        </div>
        {ov && ov.businesses.length > 1 && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shrink-0">
            {ov.businesses.map((b) => <button key={b.entity} type="button" onClick={() => setEntity(b.entity)} className={`h-8 px-3 rounded-lg text-[13px] font-semibold whitespace-nowrap ${E === b.entity ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}>{b.label}</button>)}
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-4 items-start">
        <nav className={`${card} p-3 lg:sticky lg:top-20`}>
          {PAGES.map(([g, items]) => (
            <div key={g} className="mb-2">
              <div className="text-[10px] font-bold uppercase tracking-[.08em] text-slate-400 mt-1 mb-1.5 px-1">{g}</div>
              {items.map(([k, l, Icon]) => (
                <button key={k} type="button" onClick={() => go(k)} className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] font-semibold text-left mb-0.5 ${page === k ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}>
                  <Icon size={15} className="shrink-0" /><span className="flex-1">{l}</span>
                  {k === "main" && (unlocked ? <Unlock size={13} /> : <Lock size={13} className={page === k ? "" : "text-slate-400"} />)}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="min-w-0 flex flex-col gap-4">{!ov ? <div className={`${card} py-10 text-center text-slate-400`}><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : <Body {...ctx} />}</div>
      </div>
      {confirmDialog}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Main Price List
// ---------------------------------------------------------------------------------------------
function MainPage({ E, ov, reloadOv, confirm, unlocked }) {
  const [f, setF] = useState({ q: "", brand: "", coating: "", list: "", min: "", max: "" });
  const [data, setData] = useState(null);
  const [limit, setLimit] = useState(60);
  const [ed, setEd] = useState({});
  const [pw, setPw] = useState(null);
  const [busy, setBusy] = useState(false);
  const [op, setOp] = useState({ op: "allUp", list: "", value: "", product: null });
  const [prev, setPrev] = useState(null);
  const [cat, setCat] = useState(null);
  const [editors, setEditors] = useState(null);
  const isOwner = currentUser()?.role?.name === "admin" || currentUser()?.role_name === "admin";

  const load = () => priceListApi.main({ entity: E, ...f, limit }).then((r) => setData(r.data)).catch((e) => notify.error(e.message));
  useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [E, f, limit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setEd({}); setPrev(null); }, [E]);
  const lists = data?.lists || ov.lists;
  const dirty = Object.keys(ed).length;

  const doUnlock = async () => {
    setBusy(true);
    try { await priceListApi.unlock(pw); notify.success("Main price list editing unlocked for 30 minutes"); setPw(null); reloadOv(); }
    catch (e) { notify.error(e.message || "Wrong password."); }
    finally { setBusy(false); }
  };
  const doLock = async () => { await priceListApi.lock().catch(() => {}); setEd({}); reloadOv(); notify.success("Main price list editing locked"); };
  const save = async () => {
    const changes = Object.entries(ed).map(([k, v]) => { const [pid, list] = k.split("|"); return { product_id: pid, list, price: Number(v) }; });
    if (changes.some((c) => !(c.price >= 1))) return notify.warning("Correct the price below ₹1 before saving.");
    if (!(await confirm(`Across ${new Set(changes.map((c) => c.list)).size} price list(s). Customers with a special price for these ranges keep their special price.`, { title: `Save ${changes.length} changed main price(s)?`, acceptLabel: "Save all prices" }))) return;
    setBusy(true);
    try { const r = await priceListApi.saveMain({ entity: E, changes }); notify.success(`${r.data.changed} prices saved (batch ${r.data.batch})`); setEd({}); load(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const bulk = async (preview) => {
    const body = { entity: E, list: op.list || lists[lists.length - 1]?.key, op: op.op, value: op.value, product_id: op.product?.product_id, preview };
    try {
      if (!preview) {
        if (!prev) return notify.warning("Press Preview first.");
        if (!(await confirm("Only this main price list changes. Special prices stay as they are.", { title: `Change ${prev.count} price(s) in ${prev.list}?`, acceptLabel: "Apply" }))) return;
      }
      const r = await priceListApi.mainBulk(body);
      if (preview) setPrev(r.data);
      else { notify.success(`${r.data.changed} prices changed (batch ${r.data.batch})`); setPrev(null); load(); }
    } catch (e) { notify.error(e.message); }
  };
  const makeList = async () => {
    setBusy(true);
    try { const r = await priceListApi.createList({ entity: E, ...cat }); notify.success(`${r.data.list.name} created`); setCat(null); reloadOv(); load(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const loadEditors = () => priceListApi.editors().then((r) => setEditors(r.data.list)).catch((e) => notify.error(e.message));

  // Enter / ↓ next range in the same column, ↑ the one above.
  const onKey = (e) => {
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const col = e.target.dataset.col;
    const cells = [...document.querySelectorAll(`input[data-col="${col}"]`)];
    const nx = cells[cells.indexOf(e.target) + (e.key === "ArrowUp" ? -1 : 1)];
    if (nx) { nx.focus(); nx.select(); }
  };
  const single = ["oneUp", "oneDown", "setOne"].includes(op.op);

  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div><h3 className="font-bold text-slate-900">Main Price List</h3><p className="text-[12px] text-slate-500">Company-wide standard prices for every range. Not assigned to salespeople.</p></div>
          <div className="flex flex-wrap gap-2">
            {unlocked ? <><span className="text-[12px] font-semibold px-2.5 py-1.5 rounded-full bg-emerald-50 text-emerald-700 self-center">Editing unlocked</span><button type="button" className={btn} onClick={doLock}><Lock size={14} />Lock editing</button></>
              : <><span className="text-[12px] font-semibold px-2.5 py-1.5 rounded-full bg-amber-50 text-amber-800 self-center">Management only · locked</span>{ov.can_edit_main && <button type="button" className={pri} onClick={() => setPw("")}><KeyRound size={14} />Unlock editing</button>}</>}
          </div>
        </div>
        <Note><b>Restricted:</b> only top management (owners, or a person an owner gives the right “Edit the main price list”) can edit prices or create lists, and only after unlocking with their own password. Everyone else sees it read-only. Every change is in Change History.</Note>
        {isOwner && (
          <div>
            {!editors ? <button type="button" className="text-[13px] font-semibold text-blue-600 hover:underline" onClick={loadEditors}>Who may edit the main price list?</button> : (
              <div className="rounded-lg border border-slate-100 p-3">
                <div className="text-[12px] font-bold text-slate-600 mb-2">“Edit the main price list” (owners always have it)</div>
                <div className="flex flex-wrap gap-2">{editors.map((u) => (
                  <label key={u._id} className={`inline-flex items-center gap-1.5 text-[12px] px-2.5 py-1 rounded-full border cursor-pointer ${u.on ? "bg-blue-50 border-blue-200 text-blue-800" : "bg-white border-slate-200 text-slate-600"}`}>
                    <input type="checkbox" checked={u.on} onChange={async (e) => { try { await priceListApi.setEditor(u._id, e.target.checked); loadEditors(); } catch (er) { notify.error(er.message); } }} />{u.name} <span className="text-slate-400">{u.role}</span>
                  </label>
                ))}</div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className={`${card} overflow-hidden`} style={{ padding: 0 }}>
        <div className="p-3 flex flex-wrap gap-2 items-center border-b border-slate-100">
          <b className="text-[13px] mr-1">Main price lists</b>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{lists.length} price columns</span>
          {unlocked && lists.length < ov.max_lists && <button type="button" className={`${pri} h-8`} onClick={() => setCat({ name: "", after: lists[lists.length - 1].key, copy_from: lists[lists.length - 1].key })}><Plus size={14} />Create main list</button>}
          <span className="flex-1" />
          <input className={`${inp} w-48`} value={f.q} onChange={(e) => { setF({ ...f, q: e.target.value }); setLimit(60); }} placeholder="Search product / range / code" />
          <select className={inp} value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })}><option value="">All brands</option>{(data?.brands || []).map((b) => <option key={b}>{b}</option>)}</select>
          <select className={inp} value={f.coating} onChange={(e) => setF({ ...f, coating: e.target.value })}><option value="">All coatings</option>{(data?.coatings || []).map((b) => <option key={b}>{b}</option>)}</select>
          <select className={inp} value={f.list || data?.filter_list || ""} onChange={(e) => setF({ ...f, list: e.target.value })} title="The price filter uses this list">{lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
          <input className={`${inp} w-20`} type="number" min="0" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} placeholder="Min ₹" />
          <input className={`${inp} w-20`} type="number" min="0" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} placeholder="Max ₹" />
          <button type="button" className={`${btn} h-9`} onClick={() => setF({ q: "", brand: "", coating: "", list: "", min: "", max: "" })}>Clear</button>
        </div>
        <div className="px-3 pt-2 text-[12px] text-slate-500">{unlocked ? "Click a price to change it. Enter or ↓ moves to the next range in the same column, ↑ moves up. Save all edited prices together." : "Read-only. Unlock editing to change prices."} {data ? `${data.total} of ${data.all_ranges} ranges.` : ""}</div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="border-b border-slate-100"><th className={`${th} min-w-[220px]`}>Product</th>{lists.map((l) => <th key={l.key} className={`${th} text-right min-w-[110px]`}>{l.name}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-50">
              {(data?.rows || []).map((r) => (
                <tr key={r.product_id}>
                  <td className={td}><b>{r.name}</b><div className="text-[11px] text-slate-500">{r.range} · <span className="font-mono">{r.code}</span></div></td>
                  {lists.map((l) => {
                    const k = `${r.product_id}|${l.key}`, orig = r.prices[l.key], v = ed[k] !== undefined ? ed[k] : orig ?? "";
                    return (
                      <td key={l.key} className={`${td} text-right`}>
                        {unlocked ? (
                          <input data-col={l.key} type="number" min="1" value={v} onKeyDown={onKey}
                            onChange={(e) => { const val = e.target.value; setEd((x) => { const n = { ...x }; if (val === "" || Number(val) === orig) delete n[k]; else n[k] = val; return n; }); }}
                            className={`w-24 h-8 px-2 text-right font-bold rounded-md border ${ed[k] !== undefined ? "border-amber-400 bg-amber-50" : "border-slate-200"}`} placeholder="on request" />
                        ) : <b className={orig == null ? "text-slate-400 font-normal" : ""}>{orig == null ? "On request" : inr(orig)}</b>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
          <span className="text-[12px] text-slate-500">{dirty ? `${dirty} unsaved price change(s).` : "No unsaved price changes."}</span>
          <div className="flex gap-2">
            {data && data.total > data.rows.length && <button type="button" className={btn} onClick={() => setLimit((n) => n + 60)}>Show 60 more</button>}
            {unlocked && <><button type="button" className={btn} disabled={!dirty} onClick={() => setEd({})}>Discard changes</button><button type="button" className={pri} disabled={!dirty || busy} onClick={save}>Save all prices</button></>}
          </div>
        </div>
      </div>

      <div className={`${card} p-4 flex flex-col gap-3`}>
        <b className="text-[13px]">Bulk operation</b>
        <div className="flex flex-wrap gap-2 items-center">
          <select className={inp} value={op.op} onChange={(e) => { setOp({ ...op, op: e.target.value }); setPrev(null); }}>{[["allUp", "Increase all prices by %"], ["allDown", "Decrease all prices by %"], ["oneUp", "Increase one product by %"], ["oneDown", "Decrease one product by %"], ["setOne", "Set one product rate"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <span className="text-[12px] text-slate-500">Target list</span>
          <select className={inp} value={op.list || lists[lists.length - 1]?.key} onChange={(e) => { setOp({ ...op, list: e.target.value }); setPrev(null); }}>{lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
          <input className={`${inp} w-32`} type="number" min="0" step="0.5" value={op.value} onChange={(e) => { setOp({ ...op, value: e.target.value }); setPrev(null); }} placeholder={op.op === "setOne" ? "New price ₹" : "Percentage %"} />
          {single && <div className="w-full sm:w-80"><RangePicker entity={E} value={op.product} onChange={(p) => { setOp({ ...op, product: p }); setPrev(null); }} /></div>}
          <button type="button" className={btn} onClick={() => bulk(true)}>Preview</button>
          <button type="button" className={pri} disabled={!unlocked || !prev} onClick={() => bulk(false)}>Apply</button>
        </div>
        {prev ? (
          <Note><b>Preview · {prev.list}:</b> {prev.count} range(s) change. {prev.samples.slice(0, 5).map((x) => `${x.name} ${x.range}: ${money(x.old)} → ${money(x.new)}`).join(" · ")}{prev.count > 5 ? ` · +${prev.count - 5} more` : ""}. Not saved yet.</Note>
        ) : <p className="text-[12px] text-slate-500">Bulk operations change one main price list only. They never change customers’ special prices; customers without a special price get the new main price automatically. Lines with no price (on request) are left alone by a %.</p>}
      </div>

      {pw !== null && (
        <Modal title="Unlock main price list editing" sub="Type your own login password. Editing stays open for 30 minutes, or until you press Lock." onClose={() => setPw(null)}
          footer={<><button type="button" className={btn} onClick={() => setPw(null)}>Cancel</button><button type="button" className={pri} disabled={busy || !pw} onClick={doUnlock}>Unlock editing</button></>}>
          <Field label="Your password"><input autoFocus type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && pw) doUnlock(); }} className={`${inp} w-full`} /></Field>
        </Modal>
      )}
      {cat && (
        <Modal title="Create main price list" sub={`A new list for this business (up to ${ov.max_lists}). Shops on it order Parcel only until the client says otherwise.`} onClose={() => setCat(null)}
          footer={<><button type="button" className={btn} onClick={() => setCat(null)}>Cancel</button><button type="button" className={pri} disabled={busy || cat.name.trim().length < 2} onClick={makeList}>Create list</button></>}>
          <Field label="List name"><input autoFocus value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value.slice(0, 40) })} placeholder="e.g. Premium retailers" className={`${inp} w-full`} /></Field>
          <Field label="Comes after"><select className={`${inp} w-full`} value={cat.after} onChange={(e) => setCat({ ...cat, after: e.target.value })}>{lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select></Field>
          <p className="text-[12px] text-slate-500">A salesperson may give a shop the price of the list just above its own on one order, so the place matters.</p>
          <Field label="Starting prices copied from"><select className={`${inp} w-full`} value={cat.copy_from} onChange={(e) => setCat({ ...cat, copy_from: e.target.value })}>{lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select></Field>
        </Modal>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Sub Price List Workspace
// ---------------------------------------------------------------------------------------------
function useSalespeople(E) {
  const [sp, setSp] = useState(null);
  useEffect(() => { if (E) priceListApi.salespeople(E).then((r) => setSp(r.data)).catch((e) => notify.error(e.message)); }, [E]);
  return sp;
}

function SubPage({ E, ov, confirm }) {
  const sp = useSalespeople(E);
  const [who, setWho] = useState("");
  const [f, setF] = useState({ q: "", state: "", list: "" });
  const [data, setData] = useState(null);
  const [sel, setSel] = useState(null);
  const [sub, setSub] = useState(null);
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(null);
  const [busy, setBusy] = useState(false);
  const person = who || sp?.first || sp?.list?.[0]?._id || "";

  const load = () => person && priceListApi.shops({ entity: E, salesperson: person, ...f }).then((r) => setData(r.data)).catch((e) => notify.error(e.message));
  useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [E, person, f]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(null); setSub(null); setWho(""); }, [E]);
  const open = (id) => { setSel(id); priceListApi.shop(id).then((r) => setSub(r.data)).catch((e) => notify.error(e.message)); };
  const reload = () => { open(sel); load(); };

  const saveEdit = async () => {
    setBusy(true);
    try { await priceListApi.setSpecial(sel, { product_id: edit.product_id, price: Number(edit.price), reason: edit.reason }); notify.success("Special price saved and logged"); setEdit(null); setAdding(null); reload(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const remove = async (r) => {
    if (!(await confirm(`${r.name} ${r.range} goes back to the main price (${money(r.main)}).`, { title: "Remove this special price?", acceptLabel: "Remove", danger: true }))) return;
    try { await priceListApi.removeSpecial(sel, r.product_id); notify.success("Override removed; the main price now applies"); reload(); } catch (e) { notify.error(e.message); }
  };
  const reset = async () => {
    if (!(await confirm(`All ${sub.specials.length} special prices are removed. Each removed price is kept in Change History.`, { title: `Reset ${sub.shop.name} to main-list prices?`, acceptLabel: "Reset sub-list", danger: true }))) return;
    try { const r = await priceListApi.resetShop(sel); notify.success(`${r.data.removed} special prices removed (batch ${r.data.batch})`); reload(); } catch (e) { notify.error(e.message); }
  };

  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div><h3 className="font-bold text-slate-900">Sub Price List Workspace</h3><p className="text-[12px] text-slate-500">Customer-specific prices for the customers of the selected salesperson.</p></div>
        <Note><b>Current working salesperson:</b> choose whose customers you are working on. Each customer has exactly one sub price list, linked to its main price list and its salesperson. {ov.can_edit_sub ? "" : "You can look; only Accounts, reviewers and owners change special prices."}</Note>
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-[12px] text-slate-500">Salesperson</span>
          <select className={inp} value={person} onChange={(e) => { setWho(e.target.value); setSel(null); setSub(null); }} disabled={sp?.only_me}>{(sp?.list || []).map((u) => <option key={u._id} value={u._id}>{u.name} · {u.shops} shops</option>)}</select>
          <input className={`${inp} w-52`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search customer / city" />
          <select className={inp} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}><option value="">All states</option>{(data?.states || []).map((s) => <option key={s}>{s}</option>)}</select>
          <select className={inp} value={f.list} onChange={(e) => setF({ ...f, list: e.target.value })}><option value="">All main price lists</option>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
        </div>
        <div className="text-[12px] text-slate-500">{data ? `${data.total} customers` : ""}</div>
      </div>
      <div className={`${card} overflow-hidden`} style={{ padding: 0 }}>
        <div className="overflow-auto max-h-[420px]">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-white"><tr className="border-b border-slate-100"><th className={th}>Customer</th><th className={th}>City</th><th className={th}>State</th><th className={th}>Assigned main list</th><th className={`${th} text-right`}>Special products</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-slate-50">
              {(data?.list || []).map((c) => (
                <tr key={c._id} className={sel === c._id ? "bg-blue-50/60" : ""}>
                  <td className={td}><b>{c.name}</b><div className="text-[11px] text-slate-500">{c.code}</div></td><td className={td}>{c.city}</td><td className={td}>{c.state}</td><td className={td}>{c.list_name}</td>
                  <td className={`${td} text-right`}>{c.specials}</td><td className={`${td} text-right`}><button type="button" className={`${btn} h-8`} onClick={() => open(c._id)}>Manage</button></td>
                </tr>
              ))}
              {data && !data.list.length && <tr><td colSpan={6} className="py-10 text-center text-slate-500">No customers match this salesperson and filter</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className={`${card} overflow-hidden`} style={{ padding: 0 }}>
        {!sub ? <div className="py-10 text-center text-slate-500 text-[13px]">Press Manage beside a customer to open its sub price list.</div> : (
          <>
            <div className="p-3 flex flex-wrap gap-2 items-center border-b border-slate-100">
              <b className="text-[14px] mr-1">{sub.shop.name}</b>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Salesperson {sub.shop.salesperson}</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{sub.shop.list_name}</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{sub.specials.length} special products</span>
              <span className="flex-1" />
              <Link to={`/customer/${sub.shop._id}`} className={`${btn} h-8`}>Open customer</Link>
              {sub.can_edit && sub.specials.length > 0 && <button type="button" className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50" onClick={reset}>Reset sub-list</button>}
            </div>
            <p className="px-3 pt-2 text-[12px] text-slate-500">The main list and the salesperson are changed on the customer’s page.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead><tr className="border-b border-slate-100"><th className={th}>Product</th><th className={`${th} text-right`}>Main price</th><th className={`${th} text-right`}>Special price</th><th className={`${th} text-right`}>Difference</th><th className={th}>Since</th><th className={th} /></tr></thead>
                <tbody className="divide-y divide-slate-50">
                  {sub.specials.map((r) => (
                    <tr key={r.product_id} className="bg-blue-50/30">
                      <td className={td}><b>{r.name}</b><div className="text-[11px] text-slate-500">{r.range} · <span className="font-mono">{r.code}</span></div></td>
                      <td className={`${td} text-right`}>{money(r.main)}</td>
                      <td className={`${td} text-right`}><b>{inr(r.special)}</b>{r.special !== r.main ? <span className="text-amber-500"> ★</span> : null}</td>
                      <td className={`${td} text-right`}>{r.diff === null ? "—" : <>{r.diff > 0 ? "+" : ""}{inr(r.diff)} <span className="text-[11px] text-slate-500">{r.diff_pct}%</span></>}</td>
                      <td className={`${td} text-[12px] text-slate-500`}>{r.since ? new Date(r.since).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : ""}{r.by ? ` · ${r.by}` : ""}</td>
                      <td className={`${td} text-right whitespace-nowrap`}>{sub.can_edit && <><button type="button" className={`${btn} h-8`} onClick={() => setEdit({ ...r, price: r.special, reason: "", isNew: false })}>Edit</button> <button type="button" className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600" onClick={() => remove(r)}>Remove</button></>}</td>
                    </tr>
                  ))}
                  {!sub.specials.length && <tr><td colSpan={6} className="py-8 text-center text-slate-500">No special prices. Every range uses the main price list price.</td></tr>}
                </tbody>
              </table>
            </div>
            {sub.can_edit && (
              <div className="p-3 border-t border-slate-100">
                <Field label="Add a special price · find a range (it now uses the main price)">
                  <RangePicker customerId={sub.shop._id} value={adding} onChange={(r) => { setAdding(r); if (r) setEdit({ ...r, price: r.main ?? "", reason: "", isNew: true }); }} />
                </Field>
              </div>
            )}
          </>
        )}
      </div>
      {edit && (
        <Modal title={edit.isNew ? "Add special price" : "Edit special price"} sub={`${sub?.shop.name} · ${edit.name} ${edit.range}`} onClose={() => { setEdit(null); setAdding(null); }}
          footer={<><button type="button" className={btn} onClick={() => { setEdit(null); setAdding(null); }}>Cancel</button><button type="button" className={pri} disabled={busy} onClick={saveEdit}>Save price</button></>}>
          <div className="text-[13px] text-slate-600">Main price ({sub?.shop.list_name}): <b>{money(edit.main)}</b>{!edit.isNew && <> · current special price <b>{inr(edit.special)}</b></>}</div>
          <Field label="Special price per pair (₹)"><input autoFocus type="number" min="1" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} className={`${inp} w-full`} /></Field>
          <Field label="Reason (optional)"><input value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value.slice(0, 200) })} className={`${inp} w-full`} /></Field>
        </Modal>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Sub-list Bulk Functions
// ---------------------------------------------------------------------------------------------
const BULK = [["add", "Add product to all matching sub-lists"], ["delete", "Delete product from all matching sub-lists"], ["set", "Set product price in all matching sub-lists"], ["productUp", "Increase one product price by %"], ["productDown", "Decrease one product price by %"], ["listUp", "Increase complete sub-list by %"], ["listDown", "Decrease complete sub-list by %"], ["resetAll", "Reset all sub-list prices to main-list defaults"], ["resetOne", "Reset one customer’s sub-list to main-list defaults"]];
function BulkPage({ E, ov, confirm }) {
  const sp = useSalespeople(E);
  const [f, setF] = useState({ who: "", list: "", op: "add", product: null, value: "", customer: "" });
  const [shops, setShops] = useState([]);
  const [prev, setPrev] = useState(null);
  const [done, setDone] = useState(null);
  const person = f.who || sp?.first || sp?.list?.[0]?._id || "";
  const list = f.list || ov.lists[ov.lists.length - 1]?.key;
  const needP = ["add", "delete", "set", "productUp", "productDown"].includes(f.op);
  const needV = ["set", "productUp", "productDown", "listUp", "listDown"].includes(f.op);
  const set = (p) => { setF({ ...f, ...p }); setPrev(null); setDone(null); };
  useEffect(() => { if (person) priceListApi.shops({ entity: E, salesperson: person, list, limit: 2000 }).then((r) => setShops(r.data.list)).catch(() => setShops([])); }, [E, person, list]);
  const body = (preview) => ({ entity: E, salesperson: person, list, op: f.op, product_id: f.product?.product_id, value: f.value, customer_id: f.customer || shops[0]?._id, preview });
  const run = async (preview) => {
    try {
      if (!preview) {
        if (!prev) return notify.warning("Press Preview affected customers first.");
        if (!(await confirm(`${BULK.find((b) => b[0] === f.op)[1]} · ${prev.items} price item(s). Main prices are not changed.`, { title: `Apply to ${prev.customers} customer sub-lists?`, acceptLabel: "Apply function" }))) return;
      }
      const r = await priceListApi.subBulk(body(preview));
      if (preview) setPrev(r.data); else { setDone(r.data); setPrev(null); notify.success(`Applied: ${r.data.items} price items (batch ${r.data.batch})`); }
    } catch (e) { notify.error(e.message); }
  };
  return (
    <>
      <div className={`${card} p-4`}><h3 className="font-bold text-slate-900">Sub-list Bulk Functions</h3><p className="text-[12px] text-slate-500">Bulk functions change customer sub price lists only, inside one salesperson’s customers and one main list. Main prices are never changed here.</p></div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <div className={`${card} p-4 flex flex-col gap-3`}>
          <b className="text-[13px]">1. Choose salesperson and main list</b>
          <Field label="Salesperson"><select className={`${inp} w-full`} value={person} onChange={(e) => set({ who: e.target.value })} disabled={sp?.only_me}>{(sp?.list || []).map((u) => <option key={u._id} value={u._id}>{u.name} · {u.shops} shops</option>)}</select></Field>
          <Field label="Main list (decides which customers’ sub-lists are affected)"><select className={`${inp} w-full`} value={list} onChange={(e) => set({ list: e.target.value })}>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select></Field>
          <Note><b>{shops.length} customer sub-lists</b> are targeted. Main prices are not changed.</Note>
          <b className="text-[13px] mt-1">2. Choose the function</b>
          <Field label="Function"><select className={`${inp} w-full`} value={f.op} onChange={(e) => set({ op: e.target.value })}>{BULK.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          {needP && <Field label="Product (range)"><RangePicker entity={E} value={f.product} onChange={(p) => set({ product: p })} /></Field>}
          {f.op === "resetOne" && <Field label="Customer"><select className={`${inp} w-full`} value={f.customer || shops[0]?._id || ""} onChange={(e) => set({ customer: e.target.value })}>{shops.map((c) => <option key={c._id} value={c._id}>{c.name} · {c.specials} special</option>)}</select></Field>}
          {needV && <Field label={f.op === "set" ? "New price per pair (₹)" : "Percentage (%)"}><input type="number" min="0" step="0.5" className={`${inp} w-full`} value={f.value} onChange={(e) => set({ value: e.target.value })} /></Field>}
          {f.op === "add" && <p className="text-[12px] text-slate-500">The new special price starts at each customer’s main-list price; change it per customer afterwards.</p>}
          {["productUp", "productDown", "listUp", "listDown"].includes(f.op) && <p className="text-[12px] text-slate-500">Percentages are worked out from each customer’s current special price. Sub-list-wide changes apply to existing special prices only.</p>}
          <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={() => run(true)}>Preview affected customers</button><button type="button" className={pri} disabled={!ov.can_edit_sub || !prev} onClick={() => run(false)}>Apply function</button></div>
        </div>
        <div className={`${card} p-4 flex flex-col gap-3`}>
          <b className="text-[13px]">Operation guide</b>
          <ul className="text-[12px] text-slate-600 list-disc pl-5 space-y-1">
            <li>Add / delete affects only the selected product.</li><li>Set price writes the same special price into each matching sub-list.</li><li>Percentage changes use the current special price as the base.</li><li>Reset removes special prices so billing uses the assigned main list.</li><li>Every saved change goes into Change History with the old and new price and a batch number.</li>
          </ul>
          {prev ? (
            <Note><b>Preview</b> · {prev.customers} customer sub-lists checked; <b>{prev.items}</b> price item(s) change in {prev.shops_changing} shop(s).<br />{prev.samples.map((x, i) => <span key={i}>{x.shop} · {x.name} {x.range}: {money(x.old)} → {x.new === null ? `main ${money(x.main)}` : money(x.new)}<br /></span>)}{prev.items > prev.samples.length ? `+${prev.items - prev.samples.length} more. ` : ""}<small>Nothing has been changed yet.</small></Note>
          ) : done ? <Note tone="green"><b>Applied.</b> {done.items} price item(s) changed (batch {done.batch}). See Change History.</Note> : <Note tone="grey">The preview appears here before you apply a function.</Note>}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Reports, history, rules, file
// ---------------------------------------------------------------------------------------------
function ByListPage({ E, ov }) {
  const [list, setList] = useState(ov.lists[0]?.key);
  const [q, setQ] = useState("");
  const [d, setD] = useState(null);
  useEffect(() => { const t = setTimeout(() => priceListApi.byList({ entity: E, list, q }).then((r) => setD(r.data)).catch((e) => notify.error(e.message)), q ? 300 : 0); return () => clearTimeout(t); }, [E, list, q]);
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div><h3 className="font-bold text-slate-900">Customers by main price list</h3><p className="text-[12px] text-slate-500">Exactly which customers are on each main list.</p></div>
        <div className="flex flex-wrap gap-2"><select className={inp} value={list} onChange={(e) => setList(e.target.value)}>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select><input className={`${inp} w-52`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer" />
          <button type="button" className={btn} disabled={!d} onClick={() => csv(`customers-${d.list_name}`, [["Customer", "Code", "City", "State", "Status", "Main list", "Special products", "Pairs 3 months"], ...d.list.map((c) => [c.name, c.code, c.city, c.state, c.status, d.list_name, c.specials, c.pairs_3m])])}><Download size={14} />Export</button></div>
      </div>
      <div className="grid grid-cols-2 gap-3"><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Assigned customers</div><div className="text-2xl font-bold">{d?.customers ?? "…"}</div></div><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Total pairs, last 3 months</div><div className="text-2xl font-bold">{d?.pairs_3m ?? "…"}</div></div></div>
      <div className={`${card} overflow-x-auto`} style={{ padding: 0 }}>
        <table className="w-full text-[13px]"><thead><tr className="border-b border-slate-100"><th className={th}>Customer</th><th className={th}>Code</th><th className={th}>City / state</th><th className={th}>Status</th><th className={`${th} text-right`}>Special price products</th><th className={`${th} text-right`}>Pairs (3 months)</th></tr></thead>
          <tbody className="divide-y divide-slate-50">{(d?.list || []).map((c) => <tr key={c._id}><td className={td}><Link to={`/customer/${c._id}`} className="font-semibold hover:text-blue-600">{c.name}</Link></td><td className={`${td} text-[12px]`}>{c.code}</td><td className={`${td} text-[12px]`}>{c.city}{c.state ? `, ${c.state}` : ""}</td><td className={td}>{c.status}</td><td className={`${td} text-right`}>{c.specials}</td><td className={`${td} text-right`}>{c.pairs_3m}</td></tr>)}
            {d && !d.list.length && <tr><td colSpan={6} className="py-10 text-center text-slate-500">No customers found</td></tr>}</tbody></table>
      </div>
    </>
  );
}

function ReportPage({ E, ov, go }) {
  const y0 = new Date().getFullYear();
  const [f, setF] = useState({ q: "", list: "", year: y0 });
  const [d, setD] = useState(null);
  useEffect(() => { const t = setTimeout(() => priceListApi.subReport({ entity: E, ...f }).then((r) => setD(r.data)).catch((e) => notify.error(e.message)), f.q ? 300 : 0); return () => clearTimeout(t); }, [E, f]);
  const exp = () => csv(`all-sub-lists-${d.year}`, [["Customer", "Main list", "Product", "Range", "Code", "Main price", "Sub price", "Variance", ...MON], ...d.list.flatMap((c) => c.lines.map((l) => [c.name, c.list_name, l.name, l.range, l.code, l.main, l.special, l.variance, ...l.months]))]);
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold text-slate-900">All sub price list report</h3><p className="text-[12px] text-slate-500">Customer by customer: special prices, difference from the main list and pairs bought each month (from orders, not cancelled).</p></div><button type="button" className={btn} disabled={!d} onClick={exp}><Download size={14} />Export report</button></div>
        <div className="flex flex-wrap gap-2"><input className={`${inp} w-60`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search customer or product" />
          <select className={inp} value={f.list} onChange={(e) => setF({ ...f, list: e.target.value })}><option value="">All main lists</option>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
          <select className={inp} value={f.year} onChange={(e) => setF({ ...f, year: Number(e.target.value) })}>{[y0, y0 - 1].map((y) => <option key={y} value={y}>Jan–Dec {y}</option>)}</select></div>
      </div>
      {(d?.list || []).slice(0, 40).map((c) => (
        <div key={c._id} className={`${card} overflow-hidden`} style={{ padding: 0 }}>
          <div className="p-3 flex flex-wrap items-center gap-2 border-b border-slate-100"><b>{c.name}</b><span className="text-[12px] text-slate-500">{c.city}</span><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{c.list_name}</span><span className="flex-1" /><button type="button" className={`${btn} h-8`} onClick={() => go("sub")}>Manage sub-list</button></div>
          <div className="overflow-x-auto"><table className="w-full text-[12px]"><thead><tr className="border-b border-slate-100"><th className={th}>Product</th><th className={`${th} text-right`}>Main</th><th className={`${th} text-right`}>Sub</th><th className={`${th} text-right`}>Variance</th>{MON.map((m) => <th key={m} className={`${th} text-right`}>{m}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-50">{c.lines.map((l) => <tr key={l.product_id} className="bg-amber-50/40"><td className={td}><b>{l.name}</b><div className="text-[11px] text-slate-500">{l.range}</div></td><td className={`${td} text-right`}>{money(l.main)}</td><td className={`${td} text-right`}><b>{inr(l.special)}</b></td><td className={`${td} text-right`}>{l.variance === null ? "—" : `${l.variance > 0 ? "+" : ""}${inr(l.variance)}`}</td>{l.months.map((m, i) => <td key={i} className={`${td} text-right`}>{m || ""}</td>)}</tr>)}</tbody></table></div>
        </div>
      ))}
      {d && !d.list.length && <div className={`${card} py-10 text-center text-slate-500`}>No matching customers</div>}
      {d && d.list.length > 40 && <p className="text-[12px] text-slate-500">Showing 40 of {d.list.length} customers. Search or export for all.</p>}
    </>
  );
}

function ProductPage({ E }) {
  const [p, setP] = useState(null);
  const [inc, setInc] = useState(false);
  const [d, setD] = useState(null);
  useEffect(() => { if (p) priceListApi.productReport({ entity: E, product_id: p.product_id, include: inc }).then((r) => setD(r.data)).catch((e) => notify.error(e.message)); else setD(null); }, [E, p, inc]);
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div><h3 className="font-bold text-slate-900">Product-wise special price report</h3><p className="text-[12px] text-slate-500">Every customer with a special price for the chosen range, with its monthly purchases.</p></div>
        <div className="flex flex-wrap gap-3 items-center"><div className="w-full sm:w-96"><RangePicker entity={E} value={p} onChange={setP} /></div>
          <label className="text-[12px] text-slate-600 inline-flex items-center gap-1.5"><input type="checkbox" checked={inc} onChange={(e) => setInc(e.target.checked)} />Include customers on the main price (no special price)</label>
          <button type="button" className={btn} disabled={!d?.product} onClick={() => csv(`special-prices-${d.product.code}`, [["Customer", "City", "Main list", "Main price", "Special price", ...MON, "Total"], ...d.list.map((c) => [c.name, c.city, c.list_name, c.main, c.special ?? "", ...c.months, c.total])])}><Download size={14} />Export</button></div>
      </div>
      {d?.product && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Customers with a special price</div><div className="text-2xl font-bold">{d.with_special}</div></div><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Main list price (Retailer)</div><div className="text-2xl font-bold">{money(d.retailer_price)}</div></div><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Pairs bought by them, {d.year}</div><div className="text-2xl font-bold">{d.pairs}</div></div></div>
          <div className={`${card} overflow-x-auto`} style={{ padding: 0 }}>
            <table className="w-full text-[12px]"><thead><tr className="border-b border-slate-100"><th className={th}>Customer</th><th className={th}>Main list</th><th className={`${th} text-right`}>Main price</th><th className={`${th} text-right`}>Special price</th><th className={`${th} text-right`}>Variance</th>{MON.map((m) => <th key={m} className={`${th} text-right`}>{m}</th>)}<th className={`${th} text-right`}>Total</th></tr></thead>
              <tbody className="divide-y divide-slate-50">{d.list.map((c) => <tr key={c._id} className={c.special !== null ? "bg-blue-50/30" : ""}><td className={td}><b>{c.name}</b><div className="text-[11px] text-slate-500">{c.city}</div></td><td className={td}>{c.list_name}</td><td className={`${td} text-right`}>{money(c.main)}</td><td className={`${td} text-right`}>{c.special !== null ? <b>{inr(c.special)}</b> : <span className="text-slate-400">Main price</span>}</td><td className={`${td} text-right`}>{c.variance === null ? "—" : `${c.variance > 0 ? "+" : ""}${inr(c.variance)}`}</td>{c.months.map((m, i) => <td key={i} className={`${td} text-right`}>{m || ""}</td>)}<td className={`${td} text-right font-bold`}>{c.total}</td></tr>)}
                {!d.list.length && <tr><td colSpan={18} className="py-10 text-center text-slate-500">No customer sub-list has this range</td></tr>}</tbody></table>
          </div>
        </>
      )}
      {!p && <div className={`${card} py-10 text-center text-slate-500 text-[13px]`}>Choose a range to see who has a special price for it.</div>}
    </>
  );
}

function LogPage({ E }) {
  const [f, setF] = useState({ q: "", scope: "" });
  const [limit, setLimit] = useState(200);
  const [d, setD] = useState(null);
  useEffect(() => { const t = setTimeout(() => priceListApi.log({ entity: E, ...f, limit }).then((r) => setD(r.data)).catch((e) => notify.error(e.message)), f.q ? 300 : 0); return () => clearTimeout(t); }, [E, f, limit]);
  const exp = async () => {
    const r = await priceListApi.log({ entity: E, ...f, limit: 5000 });
    csv("price-change-history", [["Date", "Scope", "Customer / list", "Product", "Old", "New", "Action", "By", "Batch", "Reason"], ...r.data.list.map((x) => [dt(x.at), x.scope === "main" ? "Main list" : "Customer sub-list", x.who, x.product, x.old, x.new ?? (x.main_after != null ? `main ${x.main_after}` : ""), x.action, x.by, x.batch, x.reason])]);
  };
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold text-slate-900">Price change history</h3><p className="text-[12px] text-slate-500">Every saved price change with the old and new price. Append-only: corrections are new entries.</p></div><button type="button" className={btn} onClick={exp}><Download size={14} />Export log</button></div>
        <div className="flex flex-wrap gap-2"><input className={`${inp} w-72`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search customer, list, product, person, batch" />
          <select className={inp} value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })}><option value="">All scopes</option><option value="sub">Customer sub-list</option><option value="main">Main list</option></select></div>
      </div>
      <div className={`${card} overflow-x-auto`} style={{ padding: 0 }}>
        <table className="w-full text-[12px]"><thead><tr className="border-b border-slate-100"><th className={th}>Date &amp; time</th><th className={th}>Scope</th><th className={th}>Customer / list</th><th className={th}>Product</th><th className={`${th} text-right`}>Old price</th><th className={`${th} text-right`}>New price</th><th className={th}>Action</th><th className={th}>By</th><th className={th}>Batch</th></tr></thead>
          <tbody className="divide-y divide-slate-50">{(d?.list || []).map((x) => (
            <tr key={x._id}><td className={`${td} whitespace-nowrap`}>{dt(x.at)}</td><td className={td}><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${x.scope === "main" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>{x.scope === "main" ? "Main list" : "Customer sub-list"}</span></td>
              <td className={td}><b>{x.who}</b>{x.scope === "sub" && x.list_name ? <div className="text-[11px] text-slate-500">{x.list_name}</div> : null}</td><td className={td}>{x.product || "—"}</td>
              <td className={`${td} text-right text-rose-600 line-through`}>{x.old != null ? inr(x.old) : ""}</td><td className={`${td} text-right text-emerald-700 font-bold`}>{x.new != null ? inr(x.new) : x.main_after != null ? <span className="font-normal text-slate-500 no-underline">main {inr(x.main_after)}</span> : ""}</td>
              <td className={td}>{x.action}{x.reason ? ` · ${x.reason}` : ""}</td><td className={td}>{x.by}</td><td className={`${td} text-slate-500 font-mono`}>{x.batch}</td></tr>
          ))}{d && !d.list.length && <tr><td colSpan={9} className="py-10 text-center text-slate-500">No matching changes</td></tr>}</tbody></table>
        {d && d.total > d.list.length && <div className="p-3 border-t border-slate-100 flex items-center justify-between text-[12px] text-slate-500">Showing {d.list.length} of {d.total}.<button type="button" className={btn} onClick={() => setLimit((n) => n + 200)}>Show 200 more</button></div>}
      </div>
    </>
  );
}

function RulesPage() {
  const C = ({ title, children }) => <div className={`${card} p-4`}><b className="text-[14px]">{title}</b><div className="text-[13px] text-slate-600 mt-1.5">{children}</div></div>;
  return (
    <>
      <div className={`${card} p-4`}><h3 className="font-bold text-slate-900">Pricing rules</h3><p className="text-[12px] text-slate-500">How the system works out a price. The same rules run in the ERP, the shop app and the website.</p></div>
      <C title="Billing price"><ol className="list-decimal pl-5 space-y-1"><li>Find the customer’s main price list.</li><li>Look in that customer’s sub price list for the exact range.</li><li>If there is a special price, it is the price on the bill.</li><li>If not, use the range’s price in the customer’s main price list. The shop never sees its list.</li><li>If neither exists, the lens is “Price on request”: a price is never made up or set to zero.</li></ol></C>
      <C title="On one order">A salesperson can give the price of the main list just above the shop’s own (a small wholesaler gets the medium price). The top list (Big wholesaler) has none, so extra discounts go to Accounts (Settings has the % salespeople may give them). Anything lower is decided by Accounts on that order only, never on the lists.</C>
      <C title="Main price list access">Everyone who can see prices sees the main price list read-only. Only owners, or a person an owner gives “Edit the main price list”, create lists or change main prices, after unlocking with their own password (30 minutes). This holds for the product form and the Excel upload too.</C>
      <C title="Bulk function scope">A sub-list bulk function changes only the sub-lists of the chosen salesperson’s customers on the chosen main list. It never changes the main list.</C>
      <C title="History">Every change keeps the old price, new price, range, customer or list, action, person, time and batch number. A reset keeps each removed special price and the main price that now applies.</C>
    </>
  );
}

function FilePage({ E, ov }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const upload = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    setBusy(true);
    try { const r = await productApi.bulkExcelUpload(fd); setRes(r.message || "Uploaded."); notify.success(r.message || "Uploaded"); }
    catch (e) { notify.error(e.message || "Upload failed."); }
    finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };
  const label = useMemo(() => ov.businesses.find((b) => b.entity === E)?.label || E, [ov, E]);
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div><h3 className="font-bold text-slate-900">Final OK file upload &amp; export</h3><p className="text-[12px] text-slate-500">Export {label}’s main price lists as Excel in the upload layout (one sheet named after the owner, a column per list). Change prices in it and upload it again.</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => priceListApi.exportExcel(E).catch((e) => notify.error(e.message))}><Download size={14} />Export {label}’s price lists</button>
          <button type="button" className={btn} onClick={() => productApi.downloadMasterExcelTemplate().catch((e) => notify.error(e.message))}><BookOpen size={14} />Product upload template</button>
          <button type="button" className={pri} disabled={busy} onClick={() => ref.current?.click()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}Upload file</button>
          <input ref={ref} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        </div>
        <Note tone="amber">Prices in an upload are saved only for main price list editors with the list unlocked (Main Price List page). For anyone else the price columns are skipped: “Prices were not changed: only the main price list editors can change them”. Every price change goes into Change History.</Note>
        {res && <Note tone="green">{res}</Note>}
      </div>
    </>
  );
}
