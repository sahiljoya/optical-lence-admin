import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Lock, Plus, FileSpreadsheet, FileText, Printer, ChevronRight, Info, RotateCcw } from "lucide-react";
import { superMasterApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { runExport } from "@/lib/exporter";
import { ShowMore, PAGE_STEP } from "@/components/common/ShowMore";
import { PurchasingShell, Loading, Empty, ErrorNote, Pill, btnPrimary, btnSecondary, thCls, tdCls, tableHead, fmtDate, fmtNum, inputCls, Modal } from "./shared";
import { AddSuperMasterModal } from "./AddSuperMasterModal";

// Manual 22.3 Super Masters list (simulator of 1 Dec): boxes per kind and who can edit, tabs
// Single vision / KT / Progressive (V2) (KT and Progressive masters are shared), Removed (N),
// search by code or name, All power ranges. Excel / PDF / Print give only what is on the screen.
const TABS = [
  { id: "sv", label: "Single vision" },
  { id: "kt", label: "KT" },
  { id: "prog", label: "Progressive (V2)" },
];

const Kpi = ({ label, value, hint, warn }) => (
  <div className={`rounded-xl border px-4 py-3 ${warn ? "bg-amber-50 border-amber-200" : "bg-white border-slate-200"}`}>
    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</div>
    <div className="text-[22px] font-bold text-slate-900 leading-tight mt-0.5">{value}</div>
    {hint && <div className="text-[12px] text-slate-500 mt-0.5">{hint}</div>}
  </div>
);

export function LinkedModal({ id, code, onClose }) {
  const [rows, setRows] = useState(null);
  const navigate = useNavigate();
  useEffect(() => { superMasterApi.detail(id).then((d) => setRows(d.linked)).catch((e) => { notify.error(e.message); onClose(); }); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal title={`Product Masters linked to ${code}`} subtitle={rows ? `${rows.length} made from this Super Master.` : ""} onClose={onClose} footer={<button type="button" className={btnSecondary} onClick={onClose}>Close</button>}>
      {!rows ? <Loading /> : rows.length === 0 ? <Empty>None yet.</Empty> : (
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => (
            <li key={r.product_id}>
              <button type="button" onClick={() => navigate({ to: "/products/$id", params: { id: r.product_id } })} className="w-full text-left py-2 flex items-center gap-3 hover:bg-slate-50 rounded-lg px-2 cursor-pointer">
                <span className="flex-1 min-w-0"><b className="text-[13px] text-slate-900">{r.product}</b><span className="block text-[12px] text-slate-500">{[r.item_code, r.range_code, `uses version ${r.version_used}`].filter(Boolean).join(" · ")}</span></span>
                <span className="text-[13px] font-semibold tabular-nums">{fmtNum(r.pairs)} pairs</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export function SuperMasters() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("sv");
  const [q, setQ] = useState("");
  const [range, setRange] = useState(""); // power range id
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(PAGE_STEP);
  const [adding, setAdding] = useState(false);
  const [linked, setLinked] = useState(null);
  const [busy, setBusy] = useState("");

  const load = () => {
    setError("");
    return superMasterApi.list(tab, q.trim(), tab === "removed" ? "" : range).then(setData).catch((e) => setError(e.message || "Could not load."));
  };
  useEffect(() => { setShown(PAGE_STEP); const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [tab, q, range]); // eslint-disable-line react-hooks/exhaustive-deps

  const rights = data?.rights || {};
  const counts = data?.counts || {};
  const list = data?.list || [];
  const open = (id) => navigate({ to: "/purchasing/super-masters/$id", params: { id } });
  const ranges = data?.power_ranges || [];
  const pr = tab === "removed" ? null : ranges.find((x) => x.id === range);
  const print = () => {
    const words = q.trim();
    const sub = [`${list.length} master${list.length === 1 ? "" : "s"}${words ? ` matching "${words}"` : ""}`, pr && `power range ${pr.code} ${pr.name}`, fmtDate(new Date())].filter(Boolean).join(" · ");
    runExport("print", `Super Masters · ${TABS.find((t) => t.id === tab).label}`, ["Code", "Name", "Kind", "Power range", "Powers", "Product Masters linked", "Version", "In use"],
      list.map((r) => [r.code, r.title, r.kind_text, r.power_range ? `${r.power_range.code} ${r.power_range.name}` : "", r.powers, r.linked, r.version, r.in_use ? "Yes" : "No"]), { sub, boldCol0: true });
  };
  const dl = async (format) => { setBusy(format); try { await superMasterApi.exportList(format, { tab, q: q.trim(), power_range: range }); } catch (e) { notify.error(e.message); } setBusy(""); };
  const bringBack = async (row) => {
    try { const r = await superMasterApi.restore(row.id); notify.success(`${row.code} is back`); setTab(r.kind === "sv" ? "sv" : r.kind); } catch (e) { notify.error(e.message); }
  };

  return (
    <PurchasingShell
      live
      icon={Lock}
      title="Super Masters"
      subtitle="Every Super Master in one place, by name: single vision, KT (the older progressive) and progressive (V2). Click one to open its full matrix or download it."
      actions={rights.edit && <button type="button" className={`${btnPrimary} px-4`} onClick={() => setAdding(true)}><Plus size={15} /> Add a Super Master</button>}
    >
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-[12.5px] text-blue-900">
        <Info size={15} className="mt-0.5 shrink-0" />
        <div>
          <b>How Super Masters are kept.</b> A Super Master is the ratio of how much of each power to keep; it drives every purchase order.
          Only owners and purchase reviewers edit one. Every edit is a new version, old versions are kept, and the linked Product Masters follow it at once with their own total pairs.
          The purchase team views them and suggests a change as a Task{data?.purchase_owner ? ` to ${data.purchase_owner}` : ""}. A master written for an index or diameter is used only for products with that index and diameter.
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Kpi label="Single vision" value={counts.sv ?? "—"} hint={`${counts.from_files?.sv ?? 0} from files`} />
        <Kpi label="KT" value={counts.kt ?? "—"} hint={`${counts.from_files?.kt ?? 0} KT / progressive from files`} warn />
        <Kpi label="Progressive (V2)" value={counts.prog ?? "—"} hint="KT masters count here too" warn />
        <Kpi label="Who can edit" value={<span className="text-[15px]">Owners and reviewers</span>} hint="Purchase views; suggests by Task" />
      </div>

      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}

      {pr && (
        <div className="mb-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[13px] text-blue-900">
          Showing {list.length} Super Master{list.length === 1 ? "" : "s"} of power range <b>{pr.code} · {pr.name}</b> in this tab.{" "}
          <button type="button" className="text-blue-700 font-semibold hover:underline cursor-pointer" onClick={() => setRange("")}>Show all</button>
        </div>
      )}

      <div className="vw-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-slate-100">
          {tab === "removed" ? (
            <button type="button" className={btnSecondary + " px-3"} onClick={() => setTab("sv")}><RotateCcw size={14} /> Back to the masters</button>
          ) : (
            <div role="tablist" className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 gap-1">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                  className={`h-8 px-3 rounded-md text-[12.5px] font-semibold cursor-pointer ${tab === t.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                  {t.label} <span className="ml-1 text-slate-400">{counts[t.id] ?? ""}</span>
                </button>
              ))}
            </div>
          )}
          {tab !== "removed" && counts.removed > 0 && <button type="button" className={btnSecondary + " px-3"} onClick={() => setTab("removed")}>Removed ({counts.removed})</button>}
          <span className="flex-1" />
          {tab !== "removed" && (
            <>
              <button type="button" className={btnSecondary + " px-3"} disabled={!!busy} onClick={() => dl("xlsx")}><FileSpreadsheet size={14} /> Excel</button>
              <button type="button" className={btnSecondary + " px-3"} disabled={!!busy} onClick={() => dl("pdf")}><FileText size={14} /> PDF</button>
              <button type="button" className={btnSecondary + " px-3"} disabled={!data || !list.length} onClick={print}><Printer size={14} /> Print</button>
            </>
          )}
          <input className={inputCls + " max-w-[240px]"} placeholder="Code or name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search Super Masters" />
          {tab !== "removed" && (
            <select className={inputCls + " !w-auto max-w-[280px]"} value={range} onChange={(e) => setRange(e.target.value)} aria-label="Power range">
              <option value="">All power ranges</option>
              {ranges.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name}{x.cross ? " · cross" : ""} ({x.masters})</option>)}
            </select>
          )}
        </div>

        {!data && !error && <Loading />}
        {data && list.length === 0 && <Empty>{tab === "removed" ? "No removed masters." : q || pr ? "None found." : "No Super Masters here yet."}</Empty>}
        {data && list.length > 0 && tab === "removed" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[760px]" style={{ borderCollapse: "collapse" }}>
              <thead style={tableHead}><tr><th className={thCls}>Code</th><th className={thCls}>Name</th><th className={thCls}>Removed</th><th className={thCls}>Reason</th><th className={thCls} /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {list.slice(0, shown).map((r) => (
                  <tr key={r.id}>
                    <td className={tdCls}><b>{r.code}</b></td>
                    <td className={tdCls}>{r.title}<span className="block text-[12px] text-slate-500">{r.kind_text}</span></td>
                    <td className={tdCls}>{fmtDate(r.removed?.at)}<span className="block text-[12px] text-slate-500">{r.removed?.by_name}</span></td>
                    <td className={tdCls}>{r.removed?.reason}</td>
                    <td className={tdCls + " text-right"}>{rights.restore ? <button type="button" className={btnSecondary + " px-3"} onClick={() => bringBack(r)}>Bring back</button> : <span className="text-[12px] text-slate-400">An owner brings it back</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && list.length > 0 && tab !== "removed" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[980px]" style={{ borderCollapse: "collapse" }}>
              <thead style={tableHead}>
                <tr>
                  <th className={thCls}>Code</th><th className={thCls}>Name</th><th className={thCls}>Index · diameter</th><th className={thCls}>From</th>
                  <th className={thCls + " text-right"}>Powers</th><th className={thCls}>Power range</th><th className={thCls + " text-right"}>Product Masters linked</th><th className={thCls}>Version</th><th className={thCls} />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.slice(0, shown).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => open(r.id)}>
                    <td className={tdCls}><b>{r.code}</b>{!r.in_use && <span className="block mt-0.5"><Pill tone="grey">Not in use</Pill></span>}</td>
                    <td className={tdCls}>{r.title}<span className="block text-[12px] text-slate-500">{r.cross ? "cross cylinder · " : ""}{r.rows} rows × {r.cols} columns{r.kind !== "sv" ? ` · ${r.kind_text}` : ""}</span></td>
                    <td className={tdCls + " text-[12px]"}>{r.index ? r.index : "Any index"} · {r.diameter ? `${r.diameter} mm` : "any diameter"}</td>
                    <td className={tdCls + " text-[12px]"}>{r.from}<span className="block text-slate-400">{fmtDate(r.from_at)}</span></td>
                    <td className={tdCls + " text-right tabular-nums"}>{fmtNum(r.powers)}</td>
                    <td className={tdCls + " text-[12px]"}>{r.power_range ? <>{r.power_range.code}<span className="block text-slate-500">{r.power_range.name}</span></> : <span className="text-amber-700 font-semibold">None yet</span>}</td>
                    <td className={tdCls + " text-right"}>
                      <button type="button" className="text-blue-700 font-semibold hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); setLinked(r); }}>{fmtNum(r.linked)}</button>
                    </td>
                    <td className={tdCls}>v{r.version}</td>
                    <td className={tdCls + " text-slate-300"}><ChevronRight size={16} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && list.length > 0 && <ShowMore shown={Math.min(shown, list.length)} total={list.length} onMore={() => setShown((s) => s + PAGE_STEP)} onAll={() => setShown(list.length)} noun="masters" />}
      </div>

      {adding && <AddSuperMasterModal defaultKind={["kt", "prog"].includes(tab) ? tab : "sv"} onClose={() => setAdding(false)} onAdded={(r) => { setAdding(false); navigate({ to: "/purchasing/super-masters/$id", params: { id: r.id }, search: r.open_edit ? { edit: 1 } : {} }); }} />}
      {linked && <LinkedModal id={linked.id} code={linked.code} onClose={() => setLinked(null)} />}
    </PurchasingShell>
  );
}
