import { useEffect, useMemo, useRef, useState } from "react";
import { openExport } from "@/components/common/ExportChooser";
import { SearchSelect } from "@/components/common/SearchSelect";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, BarChart3, BookOpen, Download, Grid3x3, History, Info, KeyRound, Loader2, Lock, Plus, Search, Settings2, Tag, Upload, Users, X } from "lucide-react";
import { priceListApi } from "@/services/priceListApi";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { useConfirm } from "@/hooks/useConfirm";
import { currentUser } from "@/lib/roles";
import "@/styles/veriwide.css";

// Price List Management (manual 20, Rajat's design of 30 Nov 2026). A business switch at the top;
// eight pages on the left. Main lists: locked, owners, Sales Reviewers and "Edit the main price list"
// unlock with their own password (Q20.1 A). Special prices: owners and Sales Reviewers every shop, a
// salesperson their own shops (Q20.2 B). Everyone with the right to
// see prices can look. The server checks every right.
// The left menu exactly as the simulator (ROUTES.pricelists). "Different power charge" is its own page
// under Price List Management in the main menu; "Final OK file upload & export" opens from the Main
// Price List page.
const PAGES = [
  ["Management", [["main", "Main Price List", Lock]]],
  ["Sales workspace · Sub price lists", [["sub", "Sub Price List Workspace", Users], ["bulk", "Sub-list Bulk Functions", Settings2], ["premium", "Single-lens premium", Tag]]],
  ["Sub-list insights & audit", [["bylist", "Customers by Main List", Users], ["report", "All Sub-list Report", BarChart3], ["product", "Product-wise Report", Search], ["logs", "Change History", History]]],
  ["System", [["rules", "Pricing Rules", Info]]],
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
// Print, Excel or PDF (manual 5.9, no CSV): rows[0] is the heading row.
const csv = (title, rows) => openExport(title, rows[0], rows.slice(1));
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
  const Body = { main: MainPage, sub: SubPage, bulk: BulkPage, bylist: ByListPage, report: ReportPage, product: ProductPage, logs: LogPage, premium: PremiumPage, rules: RulesPage, file: FilePage }[page] || SubPage;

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
      {page === "file" ? (
        <div className="flex flex-col gap-4">
          <div><button type="button" className={btn} onClick={() => go("main")}><ArrowLeft size={14} />Back to Price List Management</button></div>
          {!ov ? <div className={`${card} py-10 text-center text-slate-400`}><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : <FilePage {...ctx} />}
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-4 items-start">
        <nav className={`${card} p-3 lg:sticky lg:top-20`}>
          {PAGES.map(([g, items]) => (
            <div key={g} className="mb-2">
              <div className="text-[10px] font-bold uppercase tracking-[.08em] text-slate-400 mt-1 mb-1.5 px-1">{g}</div>
              {items.map(([k, l, Icon]) => (
                <button key={k} type="button" onClick={() => go(k)} className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] font-semibold text-left mb-0.5 ${page === k ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}>
                  <Icon size={15} className="shrink-0" /><span className="flex-1">{l}</span>
                  {k === "main" && (unlocked ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Unlocked</span> : <Lock size={13} className={page === k ? "" : "text-slate-400"} />)}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="min-w-0 flex flex-col gap-4">{!ov ? <div className={`${card} py-10 text-center text-slate-400`}><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : <Body {...ctx} />}</div>
      </div>
      )}
      {confirmDialog}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Main Price List
// ---------------------------------------------------------------------------------------------
function MainPage({ E, ov, reloadOv, confirm, unlocked, go }) {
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
        if (!(await confirm(op.list === "all" ? "Every main price list changes. Special prices stay as they are." : "Only this main price list changes. Special prices stay as they are.", { title: `Change ${prev.count} price(s) in ${prev.list}?`, acceptLabel: "Apply" }))) return;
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
            {unlocked ? <><span className="text-[12px] font-semibold px-2.5 py-1.5 rounded-full bg-emerald-50 text-emerald-700 self-center">Management editing unlocked</span><button type="button" className={btn} onClick={doLock}><Lock size={14} />Lock editing</button></>
              : <><span className="text-[12px] font-semibold px-2.5 py-1.5 rounded-full bg-amber-50 text-amber-800 self-center">Management only · locked</span>{ov.can_edit_main && <button type="button" className={pri} onClick={() => setPw("")}><KeyRound size={14} />Unlock management access</button>}</>}
            <button type="button" className={btn} onClick={() => go("file")}>Final OK file upload &amp; export</button>
          </div>
        </div>
        <Note><b>Restricted:</b> only top management (owners, Sales Reviewers, or a person an owner gives the right “Edit the main price list”) can edit prices or create categories, and only on this page. Everyone else sees it read-only. Every change is in Change History.</Note>
        {isOwner && (
          <div>
            {!editors ? <button type="button" className="text-[13px] font-semibold text-blue-600 hover:underline" onClick={loadEditors}>Who may edit the main price list?</button> : (
              <div className="rounded-lg border border-slate-100 p-3">
                <div className="text-[12px] font-bold text-slate-600 mb-2">“Edit the main price list” (owners and Sales Reviewers always have it)</div>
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
          <input className={`${inp} w-48`} value={f.q} onChange={(e) => { setF({ ...f, q: e.target.value }); setLimit(60); }} placeholder="Search product / range / RG..." />
          <span className="w-48"><SearchSelect inputClassName={`${inp} w-full`} ariaLabel="Brand" value={f.brand} onChange={(v) => setF({ ...f, brand: v })} options={[{ value: "", label: "All brands" }, ...(data?.brands || []).map((b) => ({ value: b, label: b }))]} /></span>
          <select className={inp} value={f.coating} onChange={(e) => setF({ ...f, coating: e.target.value })}><option value="">All coatings</option>{(data?.coatings || []).map((b) => <option key={b}>{b}</option>)}</select>
          <select className={inp} value={f.list || data?.filter_list || ""} onChange={(e) => setF({ ...f, list: e.target.value })} title="The price filter uses this list">{lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
          <input className={`${inp} w-20`} type="number" min="0" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} placeholder="Min ₹" />
          <input className={`${inp} w-20`} type="number" min="0" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} placeholder="Max ₹" />
          <button type="button" className={`${btn} h-9`} onClick={() => setF({ q: "", brand: "", coating: "", list: "", min: "", max: "" })}>Clear</button>
        </div>
        <div className="px-3 pt-2 text-[12px] text-slate-500">{unlocked ? "Click a price to edit it. Enter or ↓ moves to the next range in the same column, ↑ moves up. Save all edited prices together." : "Read-only. Unlock management access to edit."} {data ? `${data.total} of ${data.all_ranges} ranges.` : ""}</div>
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
                <div className="flex flex-wrap gap-2 items-center">
          <b className="text-[13px]">Bulk operation</b>
          <select className={inp} value={op.op} onChange={(e) => { setOp({ ...op, op: e.target.value, list: e.target.value === "setOne" && op.list === "all" ? "" : op.list }); setPrev(null); }}>{[["allUp", "Increase all prices by %"], ["allDown", "Decrease all prices by %"], ["oneUp", "Increase one product by %"], ["oneDown", "Decrease one product by %"], ["setOne", "Set one product rate"], ["allAdd", "Add an amount (₹) to all prices"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <span className="text-[12px] text-slate-500">Target category</span>
          <select className={inp} value={op.list || lists[lists.length - 1]?.key} onChange={(e) => { setOp({ ...op, list: e.target.value }); setPrev(null); }}>{lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}{op.op !== "setOne" && <option value="all">All main lists</option>}</select>
          <input className={`${inp} w-44`} type="number" step="0.01" value={op.value} onChange={(e) => { setOp({ ...op, value: e.target.value }); setPrev(null); }} placeholder={op.op === "setOne" ? "New price ₹" : op.op === "allAdd" ? "₹ per pair (−20 to lower)" : "Percentage %"} />
          {single && <div className="w-full sm:w-80"><RangePicker entity={E} value={op.product} onChange={(p) => { setOp({ ...op, product: p }); setPrev(null); }} /></div>}
          <button type="button" className={btn} disabled={!unlocked} onClick={() => bulk(true)}>Preview</button>
          <button type="button" className={pri} disabled={!unlocked || !prev} onClick={() => bulk(false)}>Apply</button>
        </div>
        {prev ? (
          <Note><b>Preview · {prev.list}:</b> {prev.count} range(s) change. {prev.samples.slice(0, 5).map((x) => `${x.name} ${x.range}${op.list === "all" ? ` (${x.list_name})` : ""}: ${money(x.old)} → ${money(x.new)}`).join(" · ")}{prev.count > 5 ? ` · +${prev.count - 5} more` : ""}. Not saved yet.</Note>
        ) : <p className="text-[12px] text-slate-500">Bulk operations change one selected main price list (or all main lists). They never change customers’ special prices; customers without a special price get the new main price automatically.</p>}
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

function SubPage({ E, ov }) {
  const sp = useSalespeople(E);
  const [who, setWho] = useState("");
  const NOF = { q: "", state: "", city: "", list: "" };
  const [f, setF] = useState(NOF);
  const [data, setData] = useState(null);
  const [sel, setSel] = useState(null);
  const [sub, setSub] = useState(null);
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState(null);
  const [easy, setEasy] = useState(false);
  const [create, setCreate] = useState(null);
  const [busy, setBusy] = useState(false);
  const person = who || sp?.first || sp?.list?.[0]?._id || "";
  const spName = (sp?.list || []).find((u) => String(u._id) === String(person))?.name || "";

  const load = () => person && priceListApi.shops({ entity: E, salesperson: person, ...f }).then((r) => setData(r.data)).catch((e) => notify.error(e.message));
  useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [E, person, f]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(null); setSub(null); setWho(""); }, [E]);
  const open = (id) => { setSel(id); priceListApi.shop(id).then((r) => setSub(r.data)).catch((e) => notify.error(e.message)); };
  const reload = () => { open(sel); load(); };

  const saveEdit = async () => {
    if (edit.reason.trim().length < 3) return notify.warning("Write the reason for the change.");
    setBusy(true);
    try { await priceListApi.setSpecial(sel, { product_id: edit.product_id, price: Number(edit.price), reason: edit.reason, mode: "edit" }); notify.success("Special price saved and logged"); setEdit(null); reload(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  // Remove takes one special price away at once (simulator); it stays in Changes History.
  const remove = async (r) => {
    try { await priceListApi.removeSpecial(sel, r.product_id); notify.success("Override removed; the main price now applies"); reload(); } catch (e) { notify.error(e.message); }
  };
  const doReset = async () => {
    if (!reset.password) return notify.warning("Type your password.");
    setBusy(true);
    try { const r = await priceListApi.resetShop(sel, { password: reset.password, product_ids: reset.ids }); notify.success(`Reset and logged (batch ${r.data.batch})`); setReset(null); reload(); }
    catch (e) { notify.error(e.message || "Wrong password. Nothing was reset."); }
    finally { setBusy(false); }
  };

  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="font-bold text-slate-900">Sub Price List Workspace</h3><p className="text-[12px] text-slate-500">Customer-specific prices for the customers of the selected salesperson.</p></div>
          {ov.can_edit_sub && <button type="button" className={pri} onClick={() => setCreate({ shop: null })}><Plus size={14} />Create customer sub-list</button>}
        </div>
        <Note><b>Current working salesperson:</b> choose whose customer portfolio you are managing. Each customer has exactly one sub price list, linked to its main price list and its salesperson.</Note>
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-[12px] text-slate-500">Salesperson</span>
          <select className={inp} value={person} onChange={(e) => { setWho(e.target.value); setSel(null); setSub(null); }} disabled={sp?.only_me} title={sp?.only_me ? "Salespeople see only their own customers" : undefined}>{(sp?.list || []).map((u) => <option key={u._id} value={u._id}>{u.name}{u._id === "none" ? "" : ` · ${u.shops} shops`}</option>)}</select>
          <input className={`${inp} w-52`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Customer name or code" />
          <select className={inp} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value, city: "" })}><option value="">All states</option>{(data?.states || []).map((x) => <option key={x}>{x}</option>)}</select>
          <select className={inp} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}><option value="">All cities</option>{(data?.cities || []).map((x) => <option key={x}>{x}</option>)}</select>
          <select className={inp} value={f.list} onChange={(e) => setF({ ...f, list: e.target.value })}><option value="">All main price lists</option>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
          <button type="button" className={`${btn} h-8`} onClick={() => setF(NOF)}>Clear filters</button>
        </div>
        <div className="text-[12px] text-slate-500">{data ? `${data.total} customers shown · salesperson ${spName}` : ""}</div>
      </div>
      <div className={`${card} overflow-hidden`} style={{ padding: 0 }}>
        <div className="overflow-auto max-h-[420px]">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-white"><tr className="border-b border-slate-100"><th className={th}>Customer</th><th className={th}>City</th><th className={th}>State</th><th className={th}>Assigned main list</th><th className={`${th} text-right`}>Special products</th><th className={th}>Sub price list</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-slate-50">
              {(data?.list || []).map((c) => (
                <tr key={c._id} className={sel === c._id ? "bg-blue-50/60" : ""}>
                  <td className={td}><b>{c.name}</b><div className="text-[11px] text-slate-500">{c.code}</div></td><td className={td}>{c.city}</td><td className={td}>{c.state}</td><td className={td}>{c.list_name}</td>
                  <td className={`${td} text-right`}>{c.specials}</td><td className={td}><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">1 sub-list</span></td>
                  <td className={`${td} text-right`}><button type="button" className={`${btn} h-8`} onClick={() => open(c._id)}>Manage</button></td>
                </tr>
              ))}
              {data && !data.list.length && <tr><td colSpan={7} className="py-10 text-center text-slate-500">No customers match this salesperson and filter</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className={`${card} overflow-hidden`} style={{ padding: 0 }}>
        <div className="px-4 py-3 flex flex-wrap items-center gap-2 border-b border-slate-100">
          <h3 className="font-bold text-slate-900">{sub ? `${sub.shop.name} · ${sub.shop.list_name}${sub.shop.state ? ` · ${sub.shop.state}` : ""}` : "Customer sub price list"}</h3>
          <span className="flex-1" /><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">One sub-list per customer</span>
        </div>
        {!sub ? <div className="py-10 text-center text-slate-500 text-[13px]"><b className="block text-slate-700">Select Manage beside a customer</b>to open and edit its one sub price list.</div> : (
          <SubEditor sub={sub} onEdit={(r) => setEdit({ ...r, price: r.special, reason: "" })} onRemove={remove}
            onAdd={() => setAdding(true)} onReset={(ids, label, n) => setReset({ ids, label, n, password: "" })} onEasy={() => setEasy(true)} />
        )}
      </div>
      {easy && sub && <EasySelection shop={sub.shop} limits={sub.sub_limits} onClose={() => setEasy(false)} onSaved={() => { setEasy(false); reload(); }} />}
      {adding && sub && <AddProduct shop={sub.shop} limits={sub.sub_limits} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }}
        onEditIt={(r) => { setAdding(false); const cur = sub.specials.find((x) => String(x.product_id) === String(r.product_id)); if (cur) setEdit({ ...cur, price: cur.special, reason: "" }); }} />}
      {edit && (
        <Modal title="Edit customer special price" sub={`${sub?.shop.name} · ${edit.name} ${edit.range}`} onClose={() => setEdit(null)}
          footer={<><button type="button" className={btn} onClick={() => setEdit(null)}>Cancel</button><button type="button" className={pri} disabled={busy} onClick={saveEdit}>Save price</button></>}>
          <KV rows={[[`Main price (${sub?.shop.list_name})`, money(edit.main)], ["Current special price", inr(edit.special)]]} />
          <Field label="New price (₹) *"><input autoFocus type="number" min="0" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} className={`${inp} w-full`} /></Field>
          <LimitHint limits={sub?.sub_limits} main={edit.main} />
          <Field label="Reason *"><input value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value.slice(0, 200) })} className={`${inp} w-full`} /></Field>
        </Modal>
      )}
      {reset && (
        <Modal title="Reset to Main Price List?" sub={`${sub?.shop.name} · ${reset.ids ? `${reset.label} · ` : "whole sub price list · "}${reset.n} special price${reset.n === 1 ? "" : "s"} go back to the ${sub?.shop.list_name} price. Every removed price stays in Changes History and can be restored.`} onClose={() => setReset(null)}
          footer={<><button type="button" className={btn} onClick={() => setReset(null)}>Cancel</button><button type="button" className="h-9 px-3.5 rounded-lg bg-rose-600 text-white text-[13px] font-semibold disabled:opacity-50" disabled={busy} onClick={doReset}>Reset</button></>}>
          <Field label="Your password *"><input autoFocus type="password" autoComplete="current-password" value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} onKeyDown={(e) => e.key === "Enter" && doReset()} className={`${inp} w-full`} /></Field>
        </Modal>
      )}
      {create && (
        <Modal title="Create customer sub price list" sub="A customer can have only one sub-list, linked to one main price list and one salesperson." onClose={() => setCreate(null)}
          footer={<><button type="button" className={btn} onClick={() => setCreate(null)}>Cancel</button><button type="button" className={pri} disabled={!create.shop} onClick={() => { open(create.shop._id); setCreate(null); }}>Open its sub-list</button></>}>
          <Field label="Customer *"><CustomerPicker value={create.shop} onChange={(c) => setCreate({ shop: c })} params={{ kind: "direct", entity: E }} /></Field>
          <Note tone="grey">Every shop already has its one sub price list. Its main price list and salesperson are set on the customer’s page.</Note>
        </Modal>
      )}
    </>
  );
}

const KV = ({ rows }) => <div className="rounded-lg border border-slate-100 divide-y divide-slate-100 text-[13px]">{rows.filter(Boolean).map(([k, v]) => <div key={k} className="flex justify-between gap-3 px-3 py-2"><span className="text-slate-500">{k}</span><b>{v}</b></div>)}</div>;

// The allowed band for one main price (manual 20.7), under the price box.
function LimitHint({ limits, main }) {
  if (!limits?.on || !(main > 0)) return null;
  return <div className="text-[12px] text-slate-500">Allowed: {inr(Math.round(main * (1 - limits.max / 100)))} to {inr(Math.round(main * (1 - limits.min / 100)))} (discount {limits.min}% to {limits.max}% on the main price {inr(main)})</div>;
}

// Manage: special prices grouped by product (simulator plEditor).
function SubEditor({ sub, onEdit, onRemove, onAdd, onReset, onEasy }) {
  const NOF = { q: "", pid: "", brand: "", coating: "", index: "", sp: "" };
  const [f, setF] = useState(NOF);
  const all = sub.specials;
  const nSp = all.filter((r) => r.is_special).length;
  const nMain = all.length - nSp;
  const base = f.sp ? all.filter((r) => (f.sp === "sp" ? r.is_special : !r.is_special)) : all;
  const q = f.q.trim().toLowerCase();
  const rows = base.filter((r) => (!q || `${r.name} ${r.range} ${r.code}`.toLowerCase().includes(q)) && (!f.pid || r.group === f.pid) && (!f.brand || r.brand === f.brand) && (!f.coating || r.coating === f.coating) && (!f.index || String(r.index) === f.index));
  const groups = [];
  rows.forEach((r) => { const g = groups.find((x) => x.key === r.group); if (g) g.rows.push(r); else groups.push({ key: r.group, first: r, rows: [r] }); });
  const uniq = (fn) => [...new Map(base.map((r) => [fn(r)[0], fn(r)[1]])).entries()].filter(([v]) => v !== "" && v !== null && v !== undefined && v !== "null").sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const sel = (k, allLabel, vals) => <select className={inp} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">{allLabel}</option>{vals.map(([v, l]) => <option key={v} value={String(v)}>{l}</option>)}</select>;
  const ed = sub.can_edit;
  return (
    <>
      <div className="px-4 py-3 flex flex-wrap gap-2 items-center border-b border-slate-100">
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Salesperson {sub.shop.salesperson}</span>
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{sub.shop.list_name}</span>
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{all.length} special prices</span>
        <span className="flex-1" />
        <Link to={`/customer/${sub.shop._id}`} className={`${btn} h-8`}>Open customer</Link>
        {ed && <button type="button" className={`${pri} h-8`} onClick={onAdd}><Plus size={14} />Add product</button>}
        {ed && <button type="button" className={`${btn} h-8`} onClick={onEasy}><Grid3x3 size={14} />Easy Selection</button>}
        {ed && all.length > 0 && <button type="button" className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50" onClick={() => onReset(null, "", all.length)}>Reset to Main Price List</button>}
      </div>
      <div className="px-4 py-3 flex flex-wrap gap-2 items-center border-b border-slate-100">
        <input className={`${inp} w-56`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search product or power range" />
        {sel("pid", "All product groups", uniq((r) => [r.group, r.name]))}
        {sel("brand", "All brands", uniq((r) => [r.brand, r.brand]))}
        {sel("coating", "All coatings", uniq((r) => [r.coating, r.coating]))}
        {sel("index", "All indexes", uniq((r) => [String(r.index), String(r.index)]))}
        <select className={inp} value={f.sp} onChange={(e) => setF({ ...f, sp: e.target.value })}><option value="">Special prices: all entries</option><option value="sp">Only special prices ({nSp})</option><option value="main">Only at main price ({nMain})</option></select>
        <button type="button" className={`${btn} h-8`} onClick={() => setF(NOF)}>Clear</button>
        <span className="text-[12px] text-slate-500">{rows.length} shown · <b>{nSp}</b> with a special price · {nMain} at the main price</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead><tr className="border-b border-slate-100"><th className={th}>Product group · power range</th><th className={`${th} text-right`}>Main price</th><th className={`${th} text-right`}>Special / sub price</th><th className={`${th} text-right`}>Difference</th><th className={th}>Since</th><th className={th} /></tr></thead>
          <tbody>
            {groups.map((g) => [
              <tr key={`h-${g.key}`} className="bg-slate-50 border-y border-slate-100">
                <td className={td} colSpan={5}><b>{g.first.name}</b> <span className="text-[11px] text-slate-500">{[g.first.brand, g.first.index != null ? `index ${g.first.index}` : "", g.first.coating, `${g.rows.length} range${g.rows.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</span></td>
                <td className={`${td} text-right`}>{ed && <button type="button" className="h-7 px-2.5 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600" onClick={() => onReset(g.rows.map((r) => r.product_id), g.first.name, g.rows.length)}>Reset group to main</button>}</td>
              </tr>,
              ...g.rows.map((r) => (
                <tr key={r.product_id} className="border-b border-slate-50">
                  <td className={`${td} pl-6`}><b>{r.name}</b> · <span className="tabular-nums">{r.range || "—"}</span> <span className="text-[11px] text-slate-500 font-mono">{r.code}</span></td>
                  <td className={`${td} text-right`}>{money(r.main)}</td>
                  <td className={`${td} text-right`}><b>{inr(r.special)}</b></td>
                  <td className={`${td} text-right`}>{r.diff === null ? "—" : <>{r.diff > 0 ? "+" : ""}{inr(r.diff)} <span className="text-[11px]">{r.diff_pct}%</span></>}</td>
                  <td className={`${td} text-[12px]`}>{r.since ? new Date(r.since).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : ""}{r.by ? ` · ${r.by}` : ""}</td>
                  <td className={`${td} text-right whitespace-nowrap`}>{ed && <><button type="button" className={`${btn} h-8`} onClick={() => onEdit(r)}>Edit</button> <button type="button" className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600" onClick={() => onRemove(r)}>Remove</button></>}</td>
                </tr>
              ))
            ])}
            {!rows.length && <tr><td colSpan={6} className="py-8 text-center text-slate-500"><b className="block text-slate-700">{all.length ? (f.sp ? "Nothing to show" : "No special price matches") : "No special prices"}</b>{all.length ? (f.sp ? "No entries match the Special Prices filter." : "Clear the filters.") : "Every range uses the main price list. Add product to give a special price."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

// Add product (simulator peAddHTML): product, then power range, then the price.
function AddProduct({ shop, limits, onClose, onSaved, onEditIt }) {
  const [list, setList] = useState(null);
  const [pid, setPid] = useState("");
  const [rid, setRid] = useState("");
  const [price, setPrice] = useState("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { priceListApi.catalog(shop._id).then((r) => setList(r.data.list.filter((g) => g.ranges.some((x) => x.main != null)).sort((a, b) => a.name.localeCompare(b.name)))).catch((e) => { notify.error(e.message); onClose(); }); }, [shop._id]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = (list || []).find((x) => x.group === pid);
  const r = g?.ranges.find((x) => String(x.product_id) === rid);
  const dup = r && r.special != null;
  const save = async () => {
    setBusy(true);
    try { await priceListApi.setSpecial(shop._id, { product_id: r.product_id, price: Number(price), reason: why, mode: "add" }); notify.success("Added and logged"); onSaved(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={`Add a product to ${shop.name}’s sub price list`} sub={`Choose the product, then the power range, then type the sub price. Main list: ${shop.list_name}.`} onClose={onClose}
      footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={pri} disabled={!r || dup || busy || !(Number(price) > 0)} onClick={save}>Save to sub price list</button></>}>
      {!list ? <div className="py-6 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : <>
        <Field label="Product *"><select className={`${inp} w-full`} value={pid} onChange={(e) => { setPid(e.target.value); setRid(""); }}><option value="">Choose the product</option>{list.map((x) => <option key={x.group} value={x.group}>{x.name}{x.lens_type ? ` · ${x.lens_type}` : ""}</option>)}</select></Field>
        {g && <Field label="Power range *"><select className={`${inp} w-full`} value={rid} onChange={(e) => { setRid(e.target.value); const x = g.ranges.find((y) => String(y.product_id) === e.target.value); setPrice(x?.main ?? ""); }}><option value="">Choose the range</option>{g.ranges.filter((x) => x.main != null).map((x) => <option key={x.product_id} value={String(x.product_id)}>{x.range || x.code}{x.special != null ? " · already on the sub price list" : ""}</option>)}</select></Field>}
        {r && (dup ? (
          <Note tone="amber">This range is already on the sub price list at <b>{inr(r.special)}</b>. Edit that price instead. <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => onEditIt(r)}>Edit it</button></Note>
        ) : <>
          <KV rows={[[`Main price (${shop.list_name})`, money(r.main)]]} />
          <Field label="Sub price (₹) *"><input autoFocus type="number" min="1" className={`${inp} w-full`} value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <LimitHint limits={limits} main={r.main} />
          <Field label="Reason (optional)"><input className={`${inp} w-full`} value={why} onChange={(e) => setWhy(e.target.value.slice(0, 200))} /></Field>
        </>)}
      </>}
    </Modal>
  );
}

// Easy Selection (simulator esHTML with the 1.30 product filter and % change): one brand, every product
// and power range, saved in one batch. The main price list never changes.
function EasySelection({ shop, limits, onClose, onSaved }) {
  const [cat, setCat] = useState(null);
  const [brand, setBrand] = useState("");
  const [picked, setPicked] = useState([]);
  const [pickOpen, setPickOpen] = useState(null);
  const [chg, setChg] = useState({ dir: "up", pct: "" });
  const [applied, setApplied] = useState(null);
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { priceListApi.catalog(shop._id).then((r) => setCat(r.data.list)).catch((e) => { notify.error(e.message); onClose(); }); }, [shop._id]); // eslint-disable-line react-hooks/exhaustive-deps
  const brands = useMemo(() => [...new Set((cat || []).filter((g) => g.ranges.some((x) => x.main != null)).map((g) => g.brand).filter(Boolean))].sort(), [cat]);
  const prods = (cat || []).filter((g) => g.brand === brand && g.ranges.some((x) => x.main != null)).sort((a, b) => String(a.coating || "").localeCompare(String(b.coating || "")) || a.name.localeCompare(b.name));
  const shownProds = picked.length ? prods.filter((g) => picked.includes(g.group)) : prods;
  const rows = shownProds.flatMap((g) => g.ranges.filter((x) => x.main != null).map((x) => {
    const raw = vals[x.product_id];
    const v = raw == null ? (x.special != null ? String(x.special) : "") : raw;
    const n = Math.round(Number(v));
    const st = v === "" || !(n > 0) ? (x.special != null ? "same" : "none") : x.special == null ? "new" : n !== x.special ? "upd" : "same";
    return { ...x, g, v, n, st };
  }));
  const nNew = rows.filter((x) => x.st === "new").length;
  const nUpd = rows.filter((x) => x.st === "upd").length;
  const band = (main) => (limits?.on && main > 0 ? [Math.round(main * (1 - limits.max / 100)), Math.round(main * (1 - limits.min / 100))] : null);
  const out = (x) => { const b = band(x.main); return (x.st === "new" || x.st === "upd") && b && (x.n < b[0] || x.n > b[1]); };
  const nOut = rows.filter(out).length;
  const applyPct = () => {
    const pct = Number(chg.pct);
    if (!(pct > 0 && pct <= 90)) return notify.warning("Type a % between 0.5 and 90");
    const next = { ...vals };
    rows.forEach((x) => { const n = Math.round(x.main * (1 + ((chg.dir === "down" ? -1 : 1) * pct) / 100)); if (n > 0) next[x.product_id] = String(n); });
    setVals(next); setApplied({ dir: chg.dir, pct });
    notify.success(`${chg.dir === "down" ? "−" : "+"}${pct}% on the main rate of ${rows.length} rows: review, then Save`);
  };
  const save = async () => {
    const items = rows.filter((x) => x.st === "new" || x.st === "upd").map((x) => ({ product_id: x.product_id, price: x.n }));
    if (!items.length) return;
    setBusy(true);
    try { const r = await priceListApi.easySave(shop._id, { items, change: applied }); notify.success(`${r.data.saved} prices saved (batch ${r.data.batch})`); onSaved(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const ST = { none: null, same: ["bg-slate-100 text-slate-600", "Unchanged"], new: ["bg-emerald-50 text-emerald-700", "New"], upd: ["bg-amber-50 text-amber-800", "Updated"] };
  const pill = (cls, t) => <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${cls}`}>{t}</span>;
  const n = nNew + nUpd;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div><h3 className="font-bold text-slate-900">Easy Selection · {shop.name}</h3><p className="text-[12px] text-slate-500 mt-0.5">Choose a brand (and, if you want, one or more of its products): every power range is listed with the {shop.list_name} main rate and this shop’s current sub rate. Type the sub prices you want, review, then press Save. The main price list is never changed.</p></div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-3 flex flex-wrap gap-3 items-end border-b border-slate-100">
          <Field label="Brand"><select className={`${inp} min-w-[240px]`} value={brand} onChange={(e) => { setBrand(e.target.value); setPicked([]); setPickOpen(null); setVals({}); setApplied(null); }}><option value="">Choose a brand</option>{brands.map((b) => <option key={b}>{b}</option>)}</select></Field>
          {brand && <>
            <div className="relative">
              <button type="button" className={btn} onClick={() => setPickOpen(pickOpen ? null : [...picked])}>Product: {picked.length ? `${picked.length} of ${prods.length}` : "all products"}</button>
              {pickOpen && (
                <div className="absolute z-30 mt-1 w-80 bg-white border border-slate-200 rounded-lg shadow-lg p-2">
                  <div className="max-h-64 overflow-y-auto">{prods.map((g) => <label key={g.group} className="flex items-start gap-2 px-2 py-1.5 text-[13px] hover:bg-slate-50 rounded"><input type="checkbox" className="mt-0.5" checked={pickOpen.includes(g.group)} onChange={(e) => setPickOpen(e.target.checked ? [...pickOpen, g.group] : pickOpen.filter((x) => x !== g.group))} /><span>{g.name}{g.lens_type ? <span className="text-slate-400"> · {g.lens_type}</span> : null}</span></label>)}</div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-slate-100 mt-1">
                    <button type="button" className={`${btn} h-8`} onClick={() => setPickOpen([])}>All products</button>
                    <button type="button" className={`${pri} h-8`} onClick={() => { setPicked(pickOpen); setPickOpen(null); }}>OK · Done</button>
                  </div>
                </div>
              )}
            </div>
            <Field label="Change the main rate by"><div className="flex gap-1.5"><select className={inp} value={chg.dir} onChange={(e) => setChg({ ...chg, dir: e.target.value })}><option value="up">Increase by %</option><option value="down">Decrease by % (discount)</option></select><input type="number" min="0" max="90" step="0.5" className={`${inp} w-24`} value={chg.pct} onChange={(e) => setChg({ ...chg, pct: e.target.value })} placeholder="%" /></div></Field>
            <button type="button" className={btn} onClick={applyPct}>Apply to the {rows.length} row{rows.length === 1 ? "" : "s"} shown</button>
            <button type="button" className="h-9 px-3 text-[13px] font-semibold text-slate-600 hover:text-slate-900" onClick={() => { setVals({}); setApplied(null); }}>Undo my changes</button>
            <span className="flex-1" />
            <span className="flex gap-1.5">{pill("bg-emerald-50 text-emerald-700", `${nNew} new`)}{pill("bg-amber-50 text-amber-800", `${nUpd} updated`)}{pill("bg-slate-100 text-slate-600", `${rows.length - n} unchanged`)}</span>
          </>}
        </div>
        <div className="overflow-auto flex-1 px-5 py-3">
          {!cat ? <div className="py-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : !brand ? <Note>Choose a brand to load all its products and power ranges.</Note> : (
            <div className="border border-slate-100 rounded-xl overflow-hidden">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 bg-white z-10"><tr className="border-b border-slate-100"><th className={th}>Product · coating · power range</th><th className={`${th} text-right`}>Main price list rate</th><th className={`${th} text-right`}>Current sub rate</th><th className={`${th} text-right w-[150px]`}>New sub price (₹)</th><th className={`${th} text-right`}>Difference from main</th><th className={th}>Status</th></tr></thead>
                <tbody>
                  {rows.map((x, i) => [
                    i === 0 || rows[i - 1].g.group !== x.g.group ? <tr key={`h-${x.g.group}`} className="bg-slate-50 border-y border-slate-100"><td className={td} colSpan={6}><b>{x.g.name}</b> <span className="text-[11px] text-slate-500">{[x.g.coating, x.g.index != null ? `index ${x.g.index}` : "", x.g.lens_type].filter(Boolean).join(" · ")}</span></td></tr> : null,
                    <tr key={x.product_id} className={`border-b border-slate-50 ${out(x) ? "bg-rose-50/60" : ""}`}>
                      <td className={`${td} pl-6`}><span className="tabular-nums">{x.range || "—"}</span> <span className="text-[11px] text-slate-500 font-mono">{x.code}</span></td>
                      <td className={`${td} text-right`}>{money(x.main)}</td>
                      <td className={`${td} text-right`}>{x.special != null ? <b>{inr(x.special)}</b> : <span className="text-slate-400">—</span>}</td>
                      <td className={`${td} text-right`}><input className={`${inp} h-8 w-[120px] text-right ${out(x) ? "border-rose-300" : ""}`} inputMode="decimal" value={x.v} onChange={(e) => setVals({ ...vals, [x.product_id]: e.target.value.trim() })} />{out(x) && <div className="text-[11px] text-rose-600">Allowed {inr(band(x.main)[0])}–{inr(band(x.main)[1])}</div>}</td>
                      <td className={`${td} text-right`}>{x.n > 0 ? `${x.n - x.main > 0 ? "+" : ""}${inr(x.n - x.main)}` : ""}</td>
                      <td className={td}>{ST[x.st] ? pill(ST[x.st][0], ST[x.st][1]) : <span className="text-[11px] text-slate-400">No sub price</span>}</td>
                    </tr>
                  ])}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70 rounded-b-2xl">
          <span className="text-[12px] text-slate-500 mr-auto">{nOut ? <b className="text-rose-600">{nOut} price(s) outside the discount limits. </b> : null}Saved together in one batch; every price goes into Changes History.</span>
          <button type="button" className={btn} onClick={onClose}>Cancel</button>
          <button type="button" className={pri} disabled={busy || !n || nOut > 0} onClick={save}>Save {n ? `${n} price${n === 1 ? "" : "s"} ` : ""}to {shop.name}</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Sub-list Bulk Functions
// ---------------------------------------------------------------------------------------------
const BULK = [["add", "Add product to all matching sub-lists"], ["delete", "Delete product from all matching sub-lists"], ["set", "Set product price in all matching sub-lists"], ["productUp", "Increase one product price by %"], ["productDown", "Decrease one product price by %"], ["listUp", "Increase complete sub-list by %"], ["listDown", "Decrease complete sub-list by %"], ["resetAll", "Reset all sub-list prices to main-list defaults"], ["resetOne", "Reset one customer’s sub-list to main-list defaults"]];
function BulkPage({ E, ov }) {
  const sp = useSalespeople(E);
  const [f, setF] = useState({ scope: "salesperson", who: "", list: "", op: "add", product: null, value: "", shop: null });
  const [shops, setShops] = useState([]);
  const [prev, setPrev] = useState(null);
  const [showPrev, setShowPrev] = useState(false);
  const [typed, setTyped] = useState({});
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const person = f.who || sp?.first || sp?.list?.[0]?._id || "";
  const spName = (sp?.list || []).find((u) => String(u._id) === String(person))?.name || "";
  const one = f.scope === "customer" || f.op === "resetOne";
  const list = f.scope === "customer" ? f.shop?.pricing_tier || "" : f.list || ov.lists[ov.lists.length - 1]?.key;
  const listName = ov.lists.find((l) => l.key === list)?.name || "";
  const needP = ["add", "delete", "set", "productUp", "productDown"].includes(f.op);
  const needV = ["set", "productUp", "productDown", "listUp", "listDown"].includes(f.op);
  const set = (p) => { setF({ ...f, ...p }); setPrev(null); setDone(null); };
  useEffect(() => {
    if (f.scope === "customer") return;
    priceListApi.shops({ entity: E, ...(f.scope === "all" ? {} : { salesperson: person }), list, limit: 2000 }).then((r) => setShops(r.data.list)).catch(() => setShops([]));
  }, [E, person, list, f.scope]);
  const overrides = () => Object.fromEntries(Object.entries(typed).filter(([, v]) => v !== "" && v !== null));
  const body = (preview) => ({ entity: E, scope: f.scope, salesperson: person, list, op: f.op, product_id: f.product?.product_id, value: f.value, customer_id: f.shop?._id, overrides: overrides(), preview });
  const preview = async () => {
    if (!ov.can_edit_sub) return notify.warning("Not allowed");
    if (one && !f.shop) return notify.warning("Choose the customer");
    setBusy(true);
    try { const r = await priceListApi.subBulk(body(true)); setPrev(r.data); setTyped({}); setShowPrev(true); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    setBusy(true);
    try { const r = await priceListApi.subBulk(body(false)); setDone(r.data); setPrev(null); setAsk(false); setShowPrev(false); notify.success(`Applied: ${r.data.items} price items (batch ${r.data.batch})`); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const SCOPES = [["salesperson", "Salesperson and main list"], ["customer", "One customer"], ...(ov.can_edit_all_subs ? [["all", "All price lists"]] : [])];
  const nCust = prev ? new Set(prev.rows.map((x) => x.customer_id)).size : 0;
  const nTyped = Object.values(typed).filter((v) => v !== "").length;
  return (
    <>
      <div className={`${card} p-4`}><h3 className="font-bold text-slate-900">Sub-list Bulk Functions</h3><p className="text-[12px] text-slate-500">Bulk functions change customer sub price lists only, inside one salesperson’s portfolio and one main category. Main prices are never changed here.</p></div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <div className={`${card} p-4 flex flex-col gap-3`}>
          <b className="text-[13px]">1. Choose the scope</b>
          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 self-start">
            {SCOPES.map(([k, l]) => <button key={k} type="button" onClick={() => set({ scope: k, op: k === "customer" && f.op === "resetOne" ? "resetAll" : f.op, shop: null })} className={`h-8 px-3 rounded-lg text-[13px] font-semibold ${f.scope === k ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}>{l}</button>)}
          </div>
          {f.scope === "customer" && <Field label="Customer"><CustomerPicker value={f.shop} onChange={(c) => set({ shop: c })} params={{ kind: "direct", entity: E }} /></Field>}
          {f.scope === "all" && <Note tone="amber"><b>All price lists:</b> every customer sub price list of this business on the chosen main list ({shops.length} customers). Owner and sales reviewer only.</Note>}
          {f.scope !== "customer" && <>
            {f.scope === "salesperson" && <><b className="text-[13px]">Salesperson and main category</b>
              <Field label="Salesperson"><select className={`${inp} w-full`} value={person} onChange={(e) => set({ who: e.target.value })} disabled={sp?.only_me}>{(sp?.list || []).map((u) => <option key={u._id} value={u._id}>{u.name}{u._id === "none" ? "" : ` · ${u.shops} shops`}</option>)}</select></Field></>}
            <Field label="Main category (decides which customers’ sub-lists are affected)"><select className={`${inp} w-full`} value={list} onChange={(e) => set({ list: e.target.value })}>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select></Field>
          </>}
          {f.scope === "salesperson" ? <Note><b>{shops.length} customer sub-lists</b> will be targeted for {spName} ({listName}). Main prices are not modified.</Note>
            : f.scope === "customer" ? (f.shop && <Note><b>1 customer sub-list</b> in this scope. Main prices are not modified.</Note>)
              : <Note><b>{shops.length} customer sub-list{shops.length === 1 ? "" : "s"}</b> in this scope. Main prices are not modified.</Note>}
          <b className="text-[13px] mt-1">2. Choose operation</b>
          <Field label="Function"><select className={`${inp} w-full`} value={f.op} onChange={(e) => set({ op: e.target.value, shop: f.scope === "customer" ? f.shop : null })}>{BULK.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          {needP && <Field label="Product (range)"><RangePicker entity={E} value={f.product} onChange={(p) => set({ product: p })} placeholder="Type the range" /></Field>}
          {f.op === "resetOne" && f.scope !== "customer" && <Field label="Customer"><CustomerPicker value={f.shop} onChange={(c) => set({ shop: c })} params={{ kind: "direct", entity: E }} /></Field>}
          {needV && <Field label={f.op === "set" ? "New price (₹)" : "Percentage (%)"}><input type="number" min="0" className={`${inp} w-full`} value={f.value} onChange={(e) => set({ value: e.target.value })} /></Field>}
          {f.op === "add" && <p className="text-[12px] text-slate-500">The new special price starts at each customer’s current main-list price; change it per customer afterwards.</p>}
          {["productUp", "productDown", "listUp", "listDown"].includes(f.op) && <p className="text-[12px] text-slate-500">Percentages are worked out from each customer’s current special price. List-wide changes apply to existing special prices only.</p>}
          <div className="flex justify-end gap-2"><button type="button" className={btn} disabled={busy} onClick={preview}>Preview affected customers</button><button type="button" className={pri} disabled={busy || !ov.can_edit_sub} onClick={preview}>Apply function</button></div>
        </div>
        <div className={`${card} p-4 flex flex-col gap-3`}>
          <b className="text-[13px]">Operation guide</b>
          <div className="text-[12px] text-slate-700 leading-6">✓ Add / delete affects only the selected product.<br />✓ Set price writes the same special price into each matching sub-list.<br />✓ Percentage operations use the current special price as the base.<br />✓ Reset removes special prices so billing uses the assigned main list.<br />✓ Every saved change goes into Change History with the old and new price and a batch number.</div>
          {prev ? <Note><b>Preview</b> · {nCust} customer{nCust === 1 ? "" : "s"}, {prev.rows.length} price{prev.rows.length === 1 ? "" : "s"}. Opened in a large window. <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => setShowPrev(true)}>Open again</button></Note>
            : done ? <Note tone="green"><b>Applied.</b> {done.items} price item(s) in {done.customers} customer sub-list(s) (batch {done.batch}). See Change History.</Note>
              : <Note tone="grey">The preview appears here before you apply a function.</Note>}
        </div>
      </div>
      {prev && showPrev && !ask && <BulkPreview prev={prev} scopeText={f.scope === "all" ? "All price lists" : f.scope === "customer" ? `One customer: ${f.shop?.company_name || f.shop?.name || ""}` : `${spName} · ${listName}`} typed={typed} setTyped={setTyped} limits={ov.sub_limits} canApply={ov.can_edit_sub} onApply={() => { if (Object.entries(typed).some(([, v]) => v !== "" && !(Number(v) > 0))) return notify.warning("Type a valid price"); setAsk(true); }} onClose={() => setShowPrev(false)} />}
      {prev && ask && (
        <Modal title={`Apply to ${nCust} customer${nCust === 1 ? "" : "s"}?`} sub={`${BULK.find((x) => x[0] === f.op)?.[1]} · ${prev.rows.length} price${prev.rows.length === 1 ? "" : "s"}${nTyped ? ` · ${nTyped} changed by hand in the preview` : ""}. Old and new prices of every customer go into Changes History with one batch number.`} onClose={() => setAsk(false)}
          footer={<><button type="button" className={btn} onClick={() => setAsk(false)}>Back to the preview</button><button type="button" className={pri} disabled={busy} onClick={apply}>Apply function</button></>}>
          {null}
        </Modal>
      )}
    </>
  );
}

// Preview affected customers (simulator bpvHTML): every customer, Change price, export.
function BulkPreview({ prev, scopeText, typed, setTyped, limits, canApply, onApply, onClose }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const nCust = new Set(prev.rows.map((r) => r.customer_id)).size;
  const priceOf = (r) => (typed[r.key] !== undefined && typed[r.key] !== "" ? Math.round(Number(typed[r.key])) : r.new);
  const outOf = (r) => { const p = priceOf(r); if (p === null || !limits?.on || !(r.main > 0)) return false; return p < Math.round(r.main * (1 - limits.max / 100)) || p > Math.round(r.main * (1 - limits.min / 100)); };
  const nOut = prev.rows.filter(outOf).length;
  const exportIt = () => csv(`Bulk function preview · ${prev.action}`, [["Customer", "Code", "City", "Product", "Range", "Old price", "New price"], ...prev.rows.map((r) => [r.shop, r.shop_code || "", r.city, r.name, r.range, r.old ?? "", priceOf(r) ?? r.main ?? ""])]);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div><h3 className="font-bold text-slate-900">Preview affected customers</h3><p className="text-[12px] text-slate-500 mt-0.5"><b>{prev.action}</b> · scope <b>{scopeText}</b> · {prev.customers} customer sub-list{prev.customers === 1 ? "" : "s"} checked · <b>{nCust} customer{nCust === 1 ? "" : "s"}</b> and <b>{prev.rows.length} price{prev.rows.length === 1 ? "" : "s"}</b> change. Nothing is saved until you press Apply.</p></div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-3 flex flex-wrap gap-2 items-center">
          <input autoFocus className={`${inp} w-60`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a customer" />
          <span className="flex-1" />
          {nOut > 0 && <span className="text-[12px] font-semibold text-rose-600">{nOut} price(s) outside the discount limits</span>}
          <span className="text-[12px] text-slate-500">Change price: type a different new price for one customer. Main prices are never changed.</span>
        </div>
        <div className="overflow-auto flex-1 mx-5 mb-3 border border-slate-100 rounded-xl">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-white z-10"><tr className="border-b border-slate-100"><th className={th}>#</th><th className={th}>Customer</th><th className={th}>City</th><th className={th}>Product · power range</th><th className={`${th} text-right`}>Old price</th><th className={`${th} text-right`}>New price</th><th className={`${th} text-right w-[150px]`}>Change price (₹)</th></tr></thead>
            <tbody className="divide-y divide-slate-50">
              {prev.rows.map((r, i) => (t && !r.shop.toLowerCase().includes(t)) || i >= 1000 ? null : (
                <tr key={r.key} className={outOf(r) ? "bg-rose-50/60" : ""}>
                  <td className={`${td} text-[11px] text-slate-400`}>{i + 1}</td>
                  <td className={td}><b>{r.shop}</b>{r.shop_code ? <span className="block text-[11px] text-slate-500 font-mono">{r.shop_code}</span> : null}</td><td className={`${td} text-[12px]`}>{r.city}</td>
                  <td className={td}>{r.name} <span className="text-[11px] text-slate-500">{r.range}</span></td>
                  <td className={`${td} text-right`}>{money(r.old)}{r.had === false ? <span className="text-[11px] text-slate-500"> main</span> : null}</td>
                  <td className={`${td} text-right`}><b>{r.new === null ? `Main ${money(r.main)}` : inr(priceOf(r))}</b>{typed[r.key] ? <span className="text-[11px] text-amber-600"> changed</span> : null}</td>
                  <td className={`${td} text-right`}>{r.new === null ? <span className="text-[11px] text-slate-400">removed</span> : <input className={`${inp} h-8 w-[110px] text-right`} inputMode="decimal" value={typed[r.key] ?? ""} placeholder={String(r.new)} onChange={(e) => setTyped({ ...typed, [r.key]: e.target.value.trim() })} />}</td>
                </tr>
              ))}
              {!prev.rows.length && <tr><td colSpan={7} className="py-10 text-center text-slate-500"><b className="block text-slate-700">No price changes</b>Nothing matches this function for these customers.</td></tr>}
            </tbody>
          </table>
          {prev.rows.length > 1000 && <p className="px-4 py-2 text-[12px] text-slate-500">Showing 1,000 of {prev.rows.length}. Use Find a customer.</p>}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70 rounded-b-2xl">
          <button type="button" className={btn} onClick={onClose}>Close</button>
          <button type="button" className={btn} onClick={exportIt}><Download size={14} />Excel · PDF · Print</button>
          <button type="button" className={pri} disabled={!canApply || !prev.rows.length || nOut > 0} onClick={onApply}>Apply to {nCust} customer{nCust === 1 ? "" : "s"}</button>
        </div>
      </div>
    </div>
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
          <button type="button" className={btn} disabled={!d} onClick={() => csv(`Customers on ${d.list_name}`, [["Customer", "Code", "City", "State", "Status", "Main list", "Special products", "Pairs 3 months"], ...d.list.map((c) => [c.name, c.code, c.city, c.state, c.status, d.list_name, c.specials, c.pairs_3m])])}><Download size={14} />Export</button></div>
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
  // Simulator rcsv: one "Customer / product details" column, lines Brand → Coating → range.
  const exp = () => csv(`All sub price list report ${d.year}`, [["Customer / product details", "Main", "Sub", "Variance", ...MON], ...d.list.flatMap((c) => c.lines.map((l) => [`${c.name} (${c.list_name})\n${[l.brand, l.coating, l.range].filter(Boolean).join(" · ")}\n${l.name}`, l.main, l.special, l.variance, ...l.months.map((m) => m || "")]))]);
  const body = (c) => {
    let lb = null;
    let lc = null;
    const out = [];
    c.lines.forEach((l) => {
      if (l.brand !== lb) {
        lb = l.brand;
        lc = null;
        out.push(<tr key={`b${l.product_id}`} className="bg-slate-50"><td colSpan={16} className={td}><b>{l.brand || "—"}</b></td></tr>);
      }
      if ((l.coating || "") !== lc) {
        lc = l.coating || "";
        out.push(<tr key={`c${l.product_id}`}><td colSpan={16} className={`${td} pl-[14px]`}><b className="text-[12px]">{lc || "—"}</b></td></tr>);
      }
      out.push(
        <tr key={l.product_id} className="bg-amber-50/50">
          <td className={`${td} pl-6`}><b>{l.range}</b><div className="text-[11px] text-slate-500">{l.name}</div></td>
          <td className={`${td} text-right`}>{money(l.main)}</td>
          <td className={`${td} text-right`}><b>{inr(l.special)}</b>{l.special !== l.main ? <span className="text-amber-600"> ★</span> : null}</td>
          <td className={`${td} text-right`}>{l.variance === null ? "—" : `${l.variance > 0 ? "+" : ""}${inr(l.variance)}`}</td>
          {l.months.map((m, i) => <td key={i} className={`${td} text-right`}>{m || ""}</td>)}
        </tr>
      );
    });
    return out;
  };
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold text-slate-900">All sub price list report</h3><p className="text-[12px] text-slate-500">Customer by customer, then Brand → Coating → Power range (minus ranges first, then plus): special prices, difference from the main list and pairs bought each month (from orders, not cancelled). The printout and PDF use the same order.</p></div><button type="button" className={btn} disabled={!d} onClick={exp}><Download size={14} />Excel · PDF · Print</button></div>
        <div className="flex flex-wrap gap-2"><input className={`${inp} w-60`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search customer or product" />
          <select className={inp} value={f.list} onChange={(e) => setF({ ...f, list: e.target.value })}><option value="">All main lists</option>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
          <select className={inp} value={f.year} onChange={(e) => setF({ ...f, year: Number(e.target.value) })}>{[y0, y0 - 1].map((y) => <option key={y} value={y}>January–December {y}</option>)}</select></div>
      </div>
      {(d?.list || []).slice(0, 40).map((c) => (
        <div key={c._id} className={`${card} overflow-hidden`} style={{ padding: 0 }}>
          <div className="p-3 flex flex-wrap items-center gap-2 border-b border-slate-100"><b>{c.name}</b><small className="text-[12px] text-slate-500">{c.city ? `${c.city} · ` : ""}{c.pairs_3m} pairs in the last 3 months</small><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{c.list_name}</span><span className="flex-1" /><button type="button" className={`${btn} h-8`} onClick={() => go("sub")}>Manage sub-list</button></div>
          <div className="overflow-x-auto"><table className="w-full text-[12px]"><thead><tr className="border-b border-slate-100"><th className={th}>Product · power range</th><th className={`${th} text-right`}>Main</th><th className={`${th} text-right`}>Sub</th><th className={`${th} text-right`}>Variance</th>{MON.map((m) => <th key={m} className={`${th} text-right`}>{m}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-50">{body(c)}</tbody></table></div>
        </div>
      ))}
      {d && !d.list.length && <div className={`${card} py-10 text-center text-slate-500`}><b className="block text-slate-700">No customer sub-lists</b>No customer matches these filters.</div>}
      {d && d.list.length > 40 && <p className="text-[12px] text-slate-500">Showing 40 of {d.list.length} customers. Narrow the filters or download.</p>}
    </>
  );
}

function ProductPage({ E, ov }) {
  const y0 = new Date().getFullYear();
  const [p, setP] = useState(null);
  const [inc, setInc] = useState(false);
  const [list, setList] = useState("");
  const [year, setYear] = useState(y0);
  const [d, setD] = useState(null);
  useEffect(() => { if (p) priceListApi.productReport({ entity: E, product_id: p.product_id, include: inc, year }).then((r) => setD(r.data)).catch((e) => notify.error(e.message)); else setD(null); }, [E, p, inc, year]);
  const rows = (d?.list || []).filter((c) => !list || c.list_key === list || c.list_name === ov.lists.find((l) => l.key === list)?.name);
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold text-slate-900">Product-wise special price report</h3><p className="text-[12px] text-slate-500">Every customer with a special price for the selected range, with the main price, the difference and pairs bought each month.</p></div>
          <button type="button" className={btn} disabled={!d?.product} onClick={() => csv(`Special prices · ${d.product.code}`, [["Customer", "City", "Main category", "Main price", "Special price", ...MON, "Total"], ...rows.map((c) => [c.name, c.city, c.list_name, c.main, c.special ?? "Inherits main", ...c.months, c.total])])}><Download size={14} />Excel · PDF · Print</button></div>
        <div className="flex flex-wrap gap-3 items-center"><div className="w-full sm:w-96"><RangePicker entity={E} value={p} onChange={setP} /></div>
          <select className={inp} value={list} onChange={(e) => setList(e.target.value)}><option value="">All main categories</option>{ov.lists.map((l) => <option key={l.key} value={l.key}>{l.name}</option>)}</select>
          <select className={inp} value={year} onChange={(e) => setYear(Number(e.target.value))}>{[y0, y0 - 1].map((y) => <option key={y} value={y}>January–December {y}</option>)}</select>
          <label className="text-[12px] text-slate-600 inline-flex items-center gap-1.5"><input type="checkbox" checked={inc} onChange={(e) => setInc(e.target.checked)} />Include customers who inherit the main price</label></div>
      </div>
      {d?.product && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Customers with a special price</div><div className="text-2xl font-bold">{d.with_special}</div></div><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Main price (Retailer)</div><div className="text-2xl font-bold">{money(d.retailer_price)}</div></div><div className={`${card} p-4`}><div className="text-[12px] text-slate-500">Pairs bought by them <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">January–December {d.year}</span></div><div className="text-2xl font-bold">{d.pairs}</div></div></div>
          <div className={`${card} overflow-x-auto`} style={{ padding: 0 }}>
            <table className="w-full text-[12px]"><thead><tr className="border-b border-slate-100"><th className={th}>Customer</th><th className={th}>Main category</th><th className={`${th} text-right`}>Main price</th><th className={`${th} text-right`}>Special price</th><th className={`${th} text-right`}>Variance</th>{MON.map((m) => <th key={m} className={`${th} text-right`}>{m}</th>)}<th className={`${th} text-right`}>Total</th></tr></thead>
              <tbody className="divide-y divide-slate-50">{rows.map((c) => <tr key={c._id} className={c.special !== null ? "bg-blue-50/30" : ""}><td className={td}><b>{c.name}</b><div className="text-[11px] text-slate-500">{c.city}</div></td><td className={td}>{c.list_name}</td><td className={`${td} text-right`}>{money(c.main)}</td><td className={`${td} text-right`}>{c.special !== null ? <b>{inr(c.special)}</b> : <span className="text-slate-400">Inherits main</span>}</td><td className={`${td} text-right`}>{c.variance === null ? "—" : `${c.variance > 0 ? "+" : ""}${inr(c.variance)}`}</td>{c.months.map((m, i) => <td key={i} className={`${td} text-right`}>{m || ""}</td>)}<td className={`${td} text-right font-bold`}>{c.total}</td></tr>)}
                {!rows.length && <tr><td colSpan={18} className="py-10 text-center text-slate-500">No customer sub-list has this range</td></tr>}</tbody></table>
          </div>
        </>
      )}
      {!p && <div className={`${card} py-10 text-center text-slate-500 text-[13px]`}>Choose a range to see who has a special price for it.</div>}
    </>
  );
}

// Changes History (simulator plLogs): filters, Restore on a sub price list entry, export.
function LogPage({ E }) {
  const sp = useSalespeople(E);
  const NOF = { q: "", cq: "", product: "", salesperson: "", kind: "", list: "", by: "", from: "", to: "" };
  const [f, setF] = useState(NOF);
  const [d, setD] = useState(null);
  const [rs, setRs] = useState(null);
  const [busy, setBusy] = useState(false);
  const params = (n) => ({ entity: E, ...f, limit: n });
  const load = () => priceListApi.log(params(300)).then((r) => setD(r.data)).catch((e) => notify.error(e.message));
  useEffect(() => { const t = setTimeout(load, f.q || f.cq ? 250 : 0); return () => clearTimeout(t); }, [E, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const exp = async () => {
    let r;
    try { r = await priceListApi.log(params(5000)); } catch (e) { notify.error(e.message); return; }
    csv("Changes History", [["Date & time", "Scope", "Customer / list", "Product · power range", "Old price", "New price", "Action", "By", "Batch"], ...r.data.list.map((x) => [dt(x.at), x.scope === "main" ? "Main list" : "Customer sub-list", x.who, x.product, x.old ?? "", x.new ?? "", `${x.kind} · ${x.action}${x.reason ? ` · ${x.reason}` : ""}`, x.by, x.batch])]);
  };
  const openRestore = async (x) => {
    try { const r = await priceListApi.restoreInfo(x._id); setRs({ id: x._id, ...r.data, reason: "" }); } catch (e) { notify.error(e.message); }
  };
  const doRestore = async () => {
    if (rs.reason.trim().length < 3) return notify.warning("Write the reason for the restore.");
    setBusy(true);
    try { await priceListApi.restore(rs.id, rs.reason); notify.success("Restored. Saved as a new entry in Changes History."); setRs(null); load(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const only = !!sp?.only_me;
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold text-slate-900">Changes History</h3><p className="text-[12px] text-slate-500">Every add, edit, remove, reset and restore, with the old and new price, product and power range, customer, user and date and time. Append-only: a restore is a new entry.{only ? " You see the changes of your own customers." : ""}</p></div><button type="button" className={btn} onClick={exp}><Download size={14} />Excel · PDF · Print</button></div>
        <div className="flex flex-wrap gap-2 items-center">
          <input className={`${inp} w-[200px]`} value={f.q} onChange={on("q")} placeholder="Product, range, batch" />
          <input className={`${inp} w-[170px]`} value={f.cq} onChange={on("cq")} placeholder="Customer" />
          <select className={inp} value={f.product} onChange={on("product")}><option value="">All product groups</option>{(d?.products || []).map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
          {!only && <select className={inp} value={f.salesperson} onChange={on("salesperson")}><option value="">All salespeople</option>{(sp?.list || []).filter((u) => u._id !== "none").map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select>}
          <select className={inp} value={f.kind} onChange={on("kind")}><option value="">All actions</option>{["Add", "Edit", "Remove", "Reset", "Restore"].map((x) => <option key={x}>{x}</option>)}</select>
          {!only && <select className={inp} value={f.list} onChange={on("list")}><option value="">Main and sub lists</option><option value="sub">Customer sub lists</option><option value="main">Main price lists</option></select>}
          <select className={inp} value={f.by} onChange={on("by")}><option value="">Anyone</option>{(d?.people || []).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select>
          <span className="text-[12px] text-slate-500">From</span><input type="date" className={inp} value={f.from} onChange={on("from")} />
          <span className="text-[12px] text-slate-500">to</span><input type="date" className={inp} value={f.to} onChange={on("to")} />
          <button type="button" className={`${btn} h-8`} onClick={() => setF(NOF)}>Clear</button>
          <span className="text-[12px] text-slate-500">{d ? `${d.total.toLocaleString("en-IN")} changes` : ""}</span>
        </div>
      </div>
      <div className={`${card} overflow-x-auto`} style={{ padding: 0 }}>
        <table className="w-full text-[12px]"><thead><tr className="border-b border-slate-100"><th className={th}>Date &amp; time</th><th className={th}>Scope</th><th className={th}>Customer / list</th><th className={th}>Product · power range</th><th className={`${th} text-right`}>Old price</th><th className={`${th} text-right`}>New price</th><th className={th}>Action</th><th className={th}>By</th><th className={th}>Batch</th><th className={th} /></tr></thead>
          <tbody className="divide-y divide-slate-50">{(d?.list || []).map((x) => (
            <tr key={x._id}><td className={`${td} whitespace-nowrap`}>{dt(x.at)}</td><td className={td}><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${x.scope === "main" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>{x.scope === "main" ? "Main list" : "Customer sub-list"}</span></td>
              <td className={td}><b>{x.who}</b></td><td className={td}>{x.product || "—"}</td>
              <td className={`${td} text-right text-rose-600 line-through`}>{x.old != null ? inr(x.old) : ""}</td><td className={`${td} text-right text-emerald-700 font-bold`}>{x.new != null ? inr(x.new) : ""}</td>
              <td className={td}>{x.kind} · {x.action}{x.reason ? ` · ${x.reason}` : ""}</td><td className={td}>{x.by}</td><td className={`${td} text-slate-500`}>{x.batch}</td>
              <td className={`${td} text-right`}>{x.can_restore && <button type="button" className={`${btn} h-7 text-[12px]`} onClick={() => openRestore(x)}>Restore</button>}</td></tr>
          ))}{d && !d.list.length && <tr><td colSpan={10} className="py-10 text-center text-slate-500"><b className="block text-slate-700">No changes match</b></td></tr>}</tbody></table>
        {d && d.total > d.list.length && <div className="p-3 border-t border-slate-100 text-[12px] text-slate-500">Showing {d.list.length} of {d.total.toLocaleString("en-IN")}. Narrow the filters or download.</div>}
      </div>
      {rs && (
        <Modal title="Restore this price?" sub={`${rs.shop} · ${rs.product}`} onClose={() => setRs(null)}
          footer={<><button type="button" className={btn} onClick={() => setRs(null)}>Cancel</button><button type="button" className={pri} disabled={busy} onClick={doRestore}>Restore</button></>}>
          <KV rows={[["Price now", rs.now_is_main ? `${money(rs.main)} (main price)` : `${inr(rs.now)} (sub price)`], ["Restore to", rs.restore_to_main ? `${money(rs.main)} (main price, special price removed)` : inr(rs.restore_to)], ["From the change of", `${dt(rs.at)} by ${rs.by} · ${rs.action}`]]} />
          <div className="text-[12px] text-slate-500">The restore is saved as a new entry in Changes History.</div>
          <Field label="Reason *"><input autoFocus value={rs.reason} onChange={(e) => setRs({ ...rs, reason: e.target.value.slice(0, 200) })} className={`${inp} w-full`} /></Field>
        </Modal>
      )}
    </>
  );
}

// Single-lens premium of progressive lenses (simulator lensPremPage): the default, lenses with their own,
// and By range · Sph / Cyl / Comp for one lens.
const premText = (p) => (p.kind === "pct" ? `${p.v}% of half the pair price` : `${inr(p.v)} a lens`);
function PremiumPage({ E }) {
  const [d, setD] = useState(null);
  const [def, setDef] = useState(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [lensEd, setLensEd] = useState(null);
  const [rangeOf, setRangeOf] = useState(null);
  const load = () => priceListApi.premium(E).then((r) => { setD(r.data); setDef({ kind: r.data.standard.kind, v: String(r.data.standard.v) }); }).catch((e) => notify.error(e.message || "Could not load the premium."));
  useEffect(() => { setD(null); load(); }, [E]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (data, ok) => {
    setBusy(true);
    try { await priceListApi.setPremium(data); notify.success(ok); await load(); return true; } catch (e) { notify.error(e.message || "Could not save."); return false; } finally { setBusy(false); }
  };
  if (!d || !def) return <div className={`${card} py-10 text-center text-slate-400`}><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>;
  const t = q.trim().toLowerCase();
  const rows = d.list.filter((x) => !t || x.name.toLowerCase().includes(t));
  const kindSel = (v, on, label) => <select className={inp} value={v} aria-label={label} onChange={(e) => on(e.target.value)}><option value="amt">₹ a lens</option><option value="pct">% of half the pair price</option></select>;
  const okVal = (p) => p.v !== "" && Number(p.v) >= 0 && (p.kind !== "pct" || Number(p.v) <= 100);
  return (
    <>
      <div className={`${card} p-4 flex flex-col gap-3`}>
        <h3 className="font-bold text-slate-900">Single-lens premium (progressive)</h3>
        <div className="text-[12px] text-slate-500">When a shop orders only the right or only the left progressive lens (for example one lens broke), the lens costs half the pair price plus a premium. Example: a {inr(d.example.pair)} pair is {inr(d.example.half)} a lens; with a {inr(d.example.premium)} premium the shop pays {inr(d.example.half + d.example.premium)} for one lens. The premium is added by itself on every right-only or left-only line, in the app and in New Order.</div>
        <div className="flex flex-wrap items-end gap-2">
          <b className="text-[13px] h-9 inline-flex items-center">For every progressive lens:</b>
          {d.can_edit ? <>{kindSel(def.kind, (kind) => setDef({ ...def, kind }), "Kind of premium")}<input type="number" min="0" className={`${inp} w-[90px]`} aria-label="Premium" value={def.v} onChange={(e) => setDef({ ...def, v: e.target.value })} />
            <button type="button" className={pri} disabled={busy || !okVal(def)} onClick={() => save({ premium: { kind: def.kind, v: Number(def.v) } }, `Single-lens premium: ${premText({ kind: def.kind, v: Number(def.v) })}`)}>Save</button></>
            : <span className="text-[13px] h-9 inline-flex items-center">{premText(d.standard)}</span>}
        </div>
      </div>
      <div className={`${card} overflow-hidden`} style={{ padding: 0 }}>
        <div className="p-3 border-b border-slate-100 flex flex-wrap gap-2 items-center"><input className={`${inp} w-[260px]`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a progressive lens" /><span className="text-[12px] text-slate-500">{rows.length} progressive {rows.length === 1 ? "lens" : "lenses"} · a lens of its own overrides the default</span></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-[13px]">
          <thead><tr className="border-b border-slate-100"><th className={th}>Lens</th><th className={th}>Premium</th><th className={th}>Example (retailer price)</th><th className={th} /></tr></thead>
          <tbody className="divide-y divide-slate-50">{rows.slice(0, 80).map((r) => {
            const nOwn = (r.ranges || []).filter((x) => x.sph || x.cyl || x.comp).length;
            return (
              <tr key={r.ids[0]}><td className={td}><b>{r.name}</b><div className="text-[11px] text-slate-500">{(r.ranges || []).length} range{(r.ranges || []).length === 1 ? "" : "s"}{nOwn ? ` · ${nOwn} with their own range premium` : ""}</div></td>
                <td className={td}>{r.premium ? <b>{premText(r.premium)}</b> : <span className="text-slate-500">{premText(d.standard)} (default)</span>}</td>
                <td className={`${td} text-[12px]`}>{r.pair ? `${inr(r.pair)} a pair → ${inr(r.lens)} a lens` : "—"}</td>
                <td className={`${td} text-right whitespace-nowrap`}>{d.can_edit && <>
                  <button type="button" className={`${btn} h-8`} onClick={() => setLensEd({ r, kind: (r.premium || d.standard).kind, v: String((r.premium || d.standard).v) })}>Set for this lens</button>{" "}
                  <button type="button" className={`${btn} h-8`} disabled={!(r.ranges || []).length} onClick={() => setRangeOf(r)}>By range · Sph / Cyl / Comp</button>
                  {r.premium && <> <button type="button" className="text-[12px] font-semibold text-blue-600 hover:underline" disabled={busy} onClick={() => save({ ids: r.ids, premium: null }, "Uses the default again")}>Use default</button></>}</>}</td>
              </tr>
            );
          })}{!rows.length && <tr><td colSpan={4} className="py-10 text-center text-slate-500">{d.list.length ? "Nothing matches" : "No progressive products"}</td></tr>}</tbody>
        </table></div>
        {rows.length > 80 && <div className="p-3 border-t border-slate-100 text-[12px] text-slate-500">Showing 80 of {rows.length}. Search to find a lens.</div>}
      </div>
      {lensEd && (
        <Modal title="Single-lens premium" sub={lensEd.r.name} onClose={() => setLensEd(null)}
          footer={<><button type="button" className={btn} onClick={() => setLensEd(null)}>Cancel</button><button type="button" className={pri} disabled={busy || !okVal(lensEd)} onClick={async () => { if (await save({ ids: lensEd.r.ids, premium: { kind: lensEd.kind, v: Number(lensEd.v) } }, "Saved for this lens")) setLensEd(null); }}>Save</button></>}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kind">{kindSel(lensEd.kind, (kind) => setLensEd({ ...lensEd, kind }), "Kind")}</Field>
            <Field label="Premium"><input autoFocus type="number" min="0" className={`${inp} w-full`} value={lensEd.v} onChange={(e) => setLensEd({ ...lensEd, v: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
      {rangeOf && <RangePremium lens={d.list.find((x) => x.ids[0] === rangeOf.ids[0]) || rangeOf} std={d.standard} onClose={() => setRangeOf(null)} onSaved={load} />}
    </>
  );
}

// By range · Sph / Cyl / Comp (simulator rp9Modal): one lens; choose a range, then the premium for
// spherical, cylinder and compound powers. Empty = the lens premium. Stays open after Save.
const PK = [["sph", "Spherical"], ["cyl", "Cylinder"], ["comp", "Compound"]];
function RangePremium({ lens, std, onClose, onSaved }) {
  const ranges = lens.ranges || [];
  const lp = lens.premium || std;
  const blank = (x) => (x ? { kind: x.kind, v: String(x.v) } : { kind: "amt", v: "" });
  const fill = (r) => ({ sph: blank(r?.sph), cyl: blank(r?.cyl), comp: blank(r?.comp) });
  const [id, setId] = useState(ranges[0]?._id || "");
  const cur = ranges.find((r) => r._id === id);
  const [v, setV] = useState(() => fill(ranges[0]));
  const [busy, setBusy] = useState(false);
  const pick = (nid) => { setId(nid); setV(fill(ranges.find((x) => x._id === nid))); };
  const send = async (body, ok) => {
    setBusy(true);
    try { await priceListApi.setRangePremium(body); notify.success(ok); await onSaved(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const save = () => {
    for (const [k, l] of PK) {
      const x = v[k];
      if (x.v !== "" && (!(Number(x.v) >= 0) || (x.kind === "pct" && Number(x.v) > 100))) return notify.warning(`${l}: ${x.kind === "pct" ? "0 to 100%" : "type an amount"}`);
    }
    const one = (x) => (x.v === "" ? null : { kind: x.kind, v: Number(x.v) });
    send({ id, sph: one(v.sph), cyl: one(v.cyl), comp: one(v.comp) }, `Saved for ${cur?.range || "this range"}`);
  };
  const own = cur && (cur.sph || cur.cyl || cur.comp);
  return (
    <Modal title="Single-lens premium by range" sub={`${lens.name}. Choose a range, then the premium for spherical, cylinder and compound powers. Empty = the lens premium (${premText(lp)}).`} onClose={onClose}
      footer={<><button type="button" className={btn} onClick={onClose}>Close</button>{own && <button type="button" className={btn} disabled={busy} onClick={() => { setV(fill(null)); send({ id, sph: null, cyl: null, comp: null }, "Back to the lens premium"); }}>Use the lens premium</button>}<button type="button" className={pri} disabled={busy || !id} onClick={save}>Save for this range</button></>}>
      <Field label="Range"><select className={`${inp} w-full`} value={id} onChange={(e) => pick(e.target.value)}>{ranges.map((r) => <option key={r._id} value={r._id}>{r.range}{r.sph || r.cyl || r.comp ? " · own premium" : ""}</option>)}</select></Field>
      <table className="w-full text-[13px]"><thead><tr className="border-b border-slate-100"><th className={th}>Powers</th><th className={th}>Kind</th><th className={`${th} text-right`}>Premium</th></tr></thead>
        <tbody className="divide-y divide-slate-50">{PK.map(([k, l]) => (
          <tr key={k}><td className={td}><b>{l}</b></td>
            <td className={td}><select className={inp} value={v[k].kind} aria-label={`${l} kind`} onChange={(e) => setV({ ...v, [k]: { ...v[k], kind: e.target.value } })}><option value="amt">₹ a lens</option><option value="pct">% of half the pair price</option></select></td>
            <td className={`${td} text-right`}><input type="number" min="0" className={`${inp} w-28 text-right`} value={v[k].v} placeholder={String(lp.v)} aria-label={`${l} premium`} onChange={(e) => setV({ ...v, [k]: { ...v[k], v: e.target.value } })} /></td></tr>
        ))}</tbody></table>
      <div><button type="button" className={`${btn} h-8`} onClick={() => setV({ sph: { ...v.sph }, cyl: { ...v.sph }, comp: { ...v.sph } })}>Same premium for all three</button></div>
    </Modal>
  );
}

// Different power charge (simulator dpcharge): its own page under Price List Management in the main menu.
// Not per business: products and their groups are the same for everyone.
const GROUPS = ["A", "B", "C", "D"];
export function PowerChargePage() {
  const [d, setD] = useState(null);
  const [ed, setEd] = useState({});
  const [f, setF] = useState({ q: "", group: "" });
  const [sel, setSel] = useState([]);
  const [to, setTo] = useState("A");
  const [limit, setLimit] = useState(60);
  const [busy, setBusy] = useState(false);
  const load = () => priceListApi.progressive().then((r) => setD(r.data)).catch((e) => notify.error(e.message || "Could not load the charges."));
  useEffect(() => { load(); }, []);
  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); notify.success(ok); await load(); return true; } catch (e) { notify.error(e.message || "Could not save."); return false; } finally { setBusy(false); }
  };
  const head = (
    <div className="mt-1 sm:mt-2 mb-4">
      <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Different power charge</h1>
      <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-3xl">Progressive lenses: an extra charge for each R + L pair with different powers. Set per progressive group by an owner or an authorised person.</p>
    </div>
  );
  if (!d) return <>{head}<div className={`${card} py-10 text-center text-slate-400`}><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div></>;
  const t = f.q.trim().toLowerCase();
  const rows = d.products.filter((p) => (!f.group || (f.group === "none" ? !p.group : p.group === f.group)) && (!t || `${p.name} ${p.range} ${p.code}`.toLowerCase().includes(t)));
  const shown = rows.slice(0, limit);
  const ids = new Set(sel);
  const allOn = rows.length > 0 && rows.every((p) => ids.has(p._id));
  const move = async (group) => { if (await run(() => priceListApi.setProgressiveGroup(sel, group), group ? `Moved to Group ${group}` : "Taken out of the groups")) setSel([]); };
  const namesOf = (g) => [...new Set(d.products.filter((p) => p.group === g.key).map((p) => p.name))];
  const saveCharge = async (g) => {
    const v = ed[g.key];
    if (v === undefined || String(v) === String(g.charge)) return;
    if (v === "" || !(Number(v) >= 0)) return notify.warning("Type an amount");
    if (await run(() => priceListApi.setProgressiveCharge(g.key, Number(v)), "Saved and logged")) setEd((o) => { const n = { ...o }; delete n[g.key]; return n; });
  };
  const x = d.example;
  return (
    <div className="flex flex-col gap-4">
      {head}
      <div className={`${card} overflow-x-auto`} style={{ padding: 0 }}>
        <table className="w-full text-[13px]"><thead><tr className="border-b border-slate-100"><th className={th}>Group</th><th className={`${th} text-right`}>Products</th><th className={`${th} text-right`}>Charge per different-power pair (₹)</th></tr></thead>
          <tbody className="divide-y divide-slate-50">{d.groups.map((g) => { const nm = namesOf(g); return (
            <tr key={g.key}><td className={td}><b>{g.name}</b><div className="text-[11px] text-slate-500">{nm.slice(0, 3).join(", ")}{nm.length > 3 ? " …" : ""}</div></td><td className={`${td} text-right`}>{g.products}</td>
              <td className={`${td} text-right`}><input type="number" min="0" className={`${inp} w-[100px] text-right`} disabled={!d.can_edit || busy} aria-label={`Charge of ${g.name}`} value={ed[g.key] ?? g.charge} onChange={(e) => setEd({ ...ed, [g.key]: e.target.value })} onBlur={() => saveCharge(g)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></td></tr>
          ); })}</tbody></table>
      </div>
      {d.no_group > 0 && <Note tone="amber">{d.no_group} of {d.products.length} progressive products have no group yet: different power pairs of these are not charged. Put them in a group below.</Note>}
      {!d.can_edit && <Note>Only an owner or a Reviewer can change the charges and the groups.</Note>}
      {x && <div className={`${card} p-4 flex flex-col gap-1`}><b className="text-[14px]">Check the rule</b><div className="text-[13px] text-slate-600">Example from Rajat: R +1.00, +1.50, +2.00 and L +1.00, +2.00, +2.50 → {x.match} matching pairs, {x.diff} different-power pair = {x.diff} charge ({inr(x.amount)} in Group A). The charge is its own line on the bill and the Proforma, with the GST of the lenses.</div></div>}
      <div className={`${card} overflow-hidden`} style={{ padding: 0 }}>
        <div className="p-3 flex flex-wrap items-center gap-2 border-b border-slate-100">
          <b className="text-[13px]">Products in each group</b>
          <input className={`${inp} w-64`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search product, range or code" />
          <select className={inp} value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })}><option value="">All groups</option>{GROUPS.map((g) => <option key={g} value={g}>Group {g}</option>)}<option value="none">No group</option></select>
          <span className="flex-1" />
          {d.can_edit && sel.length > 0 && <><span className="text-[12px] text-slate-600">{sel.length} chosen</span><select className={inp} value={to} onChange={(e) => setTo(e.target.value)}>{GROUPS.map((g) => <option key={g} value={g}>Group {g}</option>)}</select><button type="button" className={pri} disabled={busy} onClick={() => move(to)}>Put in Group {to}</button><button type="button" className={btn} disabled={busy} onClick={() => move(null)}>No group</button></>}
        </div>
        <div className="overflow-x-auto"><table className="w-full text-[13px]">
          <thead><tr className="border-b border-slate-100">{d.can_edit && <th className={`${th} w-10`}><input type="checkbox" aria-label="Choose all in this list" checked={allOn} onChange={() => setSel(allOn ? [] : rows.map((p) => p._id))} /></th>}<th className={th}>Product</th><th className={th}>Range</th><th className={th}>Code</th><th className={th}>Group</th></tr></thead>
          <tbody className="divide-y divide-slate-50">{shown.map((p) => (
            <tr key={p._id}>{d.can_edit && <td className={td}><input type="checkbox" aria-label={`Choose ${p.code}`} checked={ids.has(p._id)} onChange={() => setSel((v) => (ids.has(p._id) ? v.filter((i) => i !== p._id) : [...v, p._id]))} /></td>}<td className={td}><b>{p.name}</b></td><td className={td}>{p.range}</td><td className={`${td} font-mono`}>{p.code}</td><td className={td}>{p.group ? `Group ${p.group}` : <span className="text-amber-700">No group</span>}</td></tr>
          ))}{!rows.length && <tr><td colSpan={5} className="py-10 text-center text-slate-500">{d.products.length ? "Nothing matches" : "No progressive products"}</td></tr>}</tbody>
        </table></div>
        {rows.length > shown.length && <div className="p-3 border-t border-slate-100 flex items-center justify-between text-[12px] text-slate-500">Showing {shown.length} of {rows.length}.<button type="button" className={btn} onClick={() => setLimit((n) => n + 60)}>Show 60 more</button></div>}
      </div>
    </div>
  );
}

// Pricing Rules › Discount limits for special prices (simulator lim9): owners change them in a window.
function LimitsCard({ ov, reloadOv }) {
  const L = ov.sub_limits || { min: -10, max: 25, on: true };
  const [ed, setEd] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const a = Number(ed.min);
    const b = Number(ed.max);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b || b > 90 || a < -90) return notify.warning("The minimum must be lower than the maximum (−90 to 90)");
    setBusy(true);
    try { await priceListApi.saveLimits({ min: a, max: b, on: ed.on === "1" }); notify.success("Saved"); setEd(null); reloadOv(); }
    catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className={`${card} p-4 flex flex-col gap-2`}>
      <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-slate-900">Discount limits for special prices</h3>{ov.can_set_limits && <button type="button" className={`${btn} h-8`} onClick={() => setEd({ min: String(L.min), max: String(L.max), on: L.on ? "1" : "0" })}>Change</button>}</div>
      <div className="text-[13px] text-slate-700">Every special (sub price list) price must lie between <b>{L.min}%</b> and <b>{L.max}%</b> discount on the customer’s main price list. {L.on ? <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Enforced</span> : <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Off</span>}</div>
      <div className="text-[12px] text-slate-500">Checked when a special price is added, edited, set in Easy Selection or applied by a bulk function. A negative minimum allows a price above the main price (−10% = up to 10% above).</div>
      {ed && (
        <Modal title="Discount limits" sub="For every special price, as a discount on the main price list price." onClose={() => setEd(null)}
          footer={<><button type="button" className={btn} onClick={() => setEd(null)}>Cancel</button><button type="button" className={pri} disabled={busy} onClick={save}>Save</button></>}>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Minimum discount %"><input autoFocus type="number" step="0.5" className={`${inp} w-full`} value={ed.min} onChange={(e) => setEd({ ...ed, min: e.target.value })} /></Field>
            <Field label="Maximum discount %"><input type="number" step="0.5" className={`${inp} w-full`} value={ed.max} onChange={(e) => setEd({ ...ed, max: e.target.value })} /></Field>
            <Field label="Check"><select className={`${inp} w-full`} value={ed.on} onChange={(e) => setEd({ ...ed, on: e.target.value })}><option value="1">On</option><option value="0">Off</option></select></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

function RulesPage({ ov, reloadOv }) {
  const C = ({ title, children }) => <div className={`${card} p-4`}><b className="text-[14px]">{title}</b><div className="text-[12px] text-slate-600 mt-1.5 leading-6">{children}</div></div>;
  return (
    <>
      <div className={`${card} p-4`}><h3 className="font-bold text-slate-900">Pricing rules</h3><p className="text-[12px] text-slate-500">How the system works out a price. The same rules run in the ERP, the shop app and the website.</p></div>
      <C title="Billing price"><ol className="list-decimal pl-5"><li>Find the customer’s assigned main price list.</li><li>Look in that customer’s sub price list for the exact range.</li><li>If there is a special price, it is the price on the bill.</li><li>If not, use the range’s price in the customer’s main price list.</li><li>If neither exists, the bill is not completed and goes for approval. A price is never made up or set to zero.</li></ol></C>
      <C title="Main price list access">Everyone who can see prices sees the main price list read-only. Only top management (owners, Sales Reviewers, or a person an owner gives the right) creates categories or changes main prices, and only on the Main Price List page, after unlocking with their own password. Salespeople cannot change main prices from any other screen.</C>
      <C title="Bulk function scope">A sub-list bulk function changes only the sub-lists of the chosen salesperson’s customers on the chosen main list. It never changes the main list. Main-list changes are a separate action on the Main Price List page.</C>
      <C title="History">Every change keeps the old price, new price, range, customer or list, action, person, time and batch number. A reset keeps each removed special price and the main price that now applies.</C>
      <LimitsCard ov={ov} reloadOv={reloadOv} />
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
