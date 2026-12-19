import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Lock, FileSpreadsheet, FileText, Printer, Pencil, Trash2, Loader2 } from "lucide-react";
import { superMasterApi, powerRangeApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { runExport } from "@/lib/exporter";
import { OwnerPasswordModal } from "@/components/common/OwnerPasswordModal";
import { PurchasingShell, Loading, ErrorNote, Pill, Modal, btnPrimary, btnSecondary, inputCls, labelCls, thCls, tdCls, tableHead, fmtDate, fmtDateTime, fmtNum, fmtPower } from "./shared";
import { gridRows, subtotalGroups } from "@/lib/powerChart";
import { SuperMasterMatrix, cellKey, outOfChart, selectionText, selectedKeys, boxValue, roundHalfDown } from "./SuperMasterMatrix";
import { SuperMasterCompare } from "./SuperMasterCompare";
import { LinkedModal } from "./SuperMasters";

// Manual 22.4 One Super Master (release 1.34; decisions 19 Dec 2026, Q22.1 A, Q22.2 A, Q22.3 A).
const noSel = () => ({ r: new Set(), c: new Set() });
const plural = (n, word) => `${fmtNum(n)} ${word}${n === 1 ? "" : "s"}`;

// "This changes 6 Product Masters": shown before every save that moves them.
function LinkedChange({ linked }) {
  if (!linked.length) return <p>No Product Master is linked to this master, so nothing else changes.</p>;
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
      <b>This changes {plural(linked.length, "Product Master")}.</b> Each keeps its total pairs; only the ratios change. The purchase team is told.
      <ul className="list-disc ml-5 mt-1">
        {linked.slice(0, 6).map((x) => <li key={x.product_id}>{x.product}{x.range_code ? ` · ${x.range_code}` : ""} · {fmtNum(x.pairs)} pairs</li>)}
        {linked.length > 6 && <li>and {linked.length - 6} more</li>}
      </ul>
    </div>
  );
}

export function SuperMasterView() {
  const { id } = useParams({ strict: false });
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const [m, setM] = useState(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("view"); // view | edit | na
  const [draft, setDraft] = useState({});
  const [note, setNote] = useState("");
  const [naDraft, setNaDraft] = useState(new Set());
  const [sel, setSel] = useState(noSel());
  const [pct, setPct] = useState("10");
  const [mul, setMul] = useState("2");
  const [boxes, setBoxes] = useState(new Set()); // single boxes picked with Ctrl / ⌘ + click
  const [cmp, setCmp] = useState(null); // { a, b }: the two versions compared
  const [modal, setModal] = useState(null); // linked | range | remove | suggest | stop | save | na | naResult | remarks | putBack
  const [busy, setBusy] = useState(false);

  const load = () => superMasterApi.detail(id).then((d) => { setM(d); setError(""); return d; }).catch((e) => setError(e.message || "Could not load."));
  useEffect(() => {
    setMode("view"); setSel(noSel()); setBoxes(new Set());
    setCmp(search?.a && search?.b ? { a: search.a, b: search.b } : null);
    load().then((d) => { if (d && search?.edit && d.rights?.edit) startEdit(); });
  }, [id, search?.a, search?.b]); // eslint-disable-line react-hooks/exhaustive-deps

  const r = m?.rights || {};
  const isOut = useMemo(() => (m ? outOfChart(m.rows, m.cols, m.col_axis, m.cells) : () => false), [m]); // beige boxes
  const na = useMemo(() => {
    if (!m) return new Set();
    const marked = new Set(m.na_powers || []);
    return new Set(m.rows.flatMap((rr) => m.cols.filter((c) => !isOut(rr, c)).map((c) => cellKey(rr, c))).filter((k) => marked.has(k)));
  }, [m, isOut]);
  const removed = !!m?.removed;

  const startEdit = () => { setDraft({}); setNote(""); setMode("edit"); setCmp(null); setBoxes(new Set()); };
  const cancel = () => { setMode("view"); setDraft({}); setNote(""); setBoxes(new Set()); };
  const onCell = (k, v) => setDraft((d) => ({ ...d, [k]: v.replace(/[^0-9.]/g, "") }));

  // Edit tools (manual 22.4): ± % on the single boxes picked, else on the selected rows / columns;
  // Multiply all by. Only boxes that have a number change; the totals follow; Save keeps it.
  const changeKeys = (keys, factor) => {
    const next = { ...draft }; let n = 0;
    keys.forEach((k) => {
      const v = boxValue(m.cells, next, k);
      if (v === "" || v === undefined) return;
      next[k] = String(Math.max(0, roundHalfDown(Number(v) * factor)));
      n += 1;
    });
    setDraft(next);
    return n;
  };
  const applyPct = () => {
    const keys = boxes.size ? [...boxes] : selectedKeys(m.rows, m.cols, sel, isOut);
    if (!keys.length) return notify.warning("Select rows, columns or single boxes first");
    const p = Number(String(pct).replace(/[−–]/g, "-")) || 0;
    const n = changeKeys(keys, 1 + p / 100);
    notify.success(`${plural(n, "power")} changed by ${p}%. Save to keep it.`);
  };
  const applyMul = () => {
    const f = Number(String(mul).replace(",", ".")) || 1;
    changeKeys(m.rows.flatMap((rr) => m.cols.filter((c) => !isOut(rr, c)).map((c) => cellKey(rr, c))), f);
    notify.success(`Multiplied by ${f}. Save to keep it.`);
  };

  // Only the boxes that are different from the saved ones.
  const changedCells = () => {
    const cells = {};
    Object.entries(draft).forEach(([k, v]) => { if ((Number(m.cells[k]) || 0) !== (Number(v) || 0)) cells[k] = v === "" ? null : Number(v); });
    return cells;
  };
  const save = async () => {
    setBusy(true);
    try {
      const res = await superMasterApi.save(m.id, changedCells(), note.trim());
      savedMessage(res);
      setModal(null); cancel(); await load();
    } catch (e) { notify.error(e.message); }
    setBusy(false);
  };
  const askSave = () => {
    if (!note.trim()) return notify.error("Please fill this in: Note: why this change was made");
    if (!Object.keys(changedCells()).length) { cancel(); return notify.warning("Nothing was changed"); }
    if (m.linked.length) return setModal({ kind: "save" });
    save();
  };
  const savedMessage = (res) => {
    const linked = res.updated ? ` ${plural(res.updated, "linked Product Master")} updated automatically, totals kept.` : "";
    notify.success(`${m.code} saved as version ${res.version}.${linked}`);
    if (res.skipped) notify.warning(`${plural(res.skipped, "Product Master")} not updated: their powers have no ratio now.`);
  };

  const startNa = () => { setNaDraft(new Set(na)); setMode("na"); setCmp(null); };
  const toggleNa = (k) => setNaDraft((s) => { const x = new Set(s); if (x.has(k)) x.delete(k); else x.add(k); return x; });
  // Returns "" when saved, else the message for the password window.
  const saveNa = async (password) => {
    try {
      const res = await superMasterApi.setNa(m.id, [...naDraft], password);
      setMode("view"); await load(); setModal({ kind: "naResult", res });
      return "";
    } catch (e) { return e.message; }
  };
  const askNa = () => {
    const same = naDraft.size === na.size && [...naDraft].every((k) => na.has(k));
    if (same) { setMode("view"); return notify.warning("Nothing was changed"); }
    setModal({ kind: "na" });
  };
  const stopUsing = async (password) => {
    try {
      await superMasterApi.setInUse(m.id, false, password);
      notify.success(`${m.code} is not in use`); setModal(null); await load();
      return "";
    } catch (e) { return e.message; }
  };

  const act = async (fn, ok) => { setBusy(true); try { const res = await fn(); if (ok) notify.success(typeof ok === "function" ? ok(res) : ok); setModal(null); await load(); return res; } catch (e) { notify.error(e.message); } finally { setBusy(false); } return null; };
  const dl = (format) => superMasterApi.exportMaster(m.id, format).catch((e) => notify.error(e.message));

  const print = () => {
    const isAdd = m.col_axis === "add";
    const side = gridRows(m.rows, m.col_axis);
    const value = (rr, c) => { const k = cellKey(rr, c); return na.has(k) ? "N/A" : isOut(rr, c) ? "×" : m.cells[k] || ""; };
    const sum = (list) => Math.round(list.reduce((t, v) => t + (Number(v) || 0), 0) * 100) / 100;
    const rows = m.rows.map((rr) => { const v = m.cols.map((c) => value(rr, c)); return [side.label(rr), ...v, sum(v)]; });
    const totalOf = (label, list) => Object.assign([label, ...m.cols.map((_, j) => sum(list.map((x) => x[j + 1]))), sum(list.map((x) => x[x.length - 1]))], { _tot: true });
    const subtotals = subtotalGroups(m.rows).map((g) => totalOf(g.label, g.at.map((i) => rows[i])));
    runExport("print", `Super Master ${m.code} · ${m.title}`, [side.corner, ...m.cols.map((c) => (isAdd ? `ADD ${fmtPower(c)}` : fmtPower(c))), "Total"], [...rows, totalOf("Total", rows), ...subtotals], { sub: subtitle, boldCol0: true, notes: m.remarks ? `Remarks: ${m.remarks.text}` : "" });
  };

  if (error) return <PurchasingShell live icon={Lock} title="Super Master" crumbs={[{ label: "Super Masters", to: "/purchasing/super-masters" }]}><ErrorNote>{error}</ErrorNote></PurchasingShell>;
  if (!m) return <PurchasingShell live icon={Lock} title="Super Master"><Loading /></PurchasingShell>;

  const valueOf = (k) => (mode === "edit" ? boxValue(m.cells, draft, k) : m.cells[k] ?? 0);
  const selText = selectionText({ rows: m.rows, cols: m.cols, colAxis: m.col_axis, sel, valueOf, na: mode === "na" ? naDraft : na, out: isOut });
  const liveTotal = m.rows.reduce((s, rr) => s + m.cols.reduce((t, c) => { const k = cellKey(rr, c); return t + (na.has(k) ? 0 : Number(valueOf(k)) || 0); }, 0), 0);
  const subtitle = [m.kind_text, `version ${m.version}`, m.index ? `index ${m.index}` : "any index", m.diameter ? `${m.diameter} mm` : "any diameter", m.from, m.last_modified ? `last modified ${fmtDateTime(m.last_modified)}` : "last modified — (not changed since it was made)"].join(" · ");

  const canPutBack = r.edit && !removed && m.versions.length > 1;
  const actions = removed ? (r.restore && <button type="button" className={btnPrimary + " px-4"} disabled={busy} onClick={() => act(() => superMasterApi.restore(m.id), `${m.code} is back`)}>Bring back</button>)
    : mode === "view" && (
      <>
        <button type="button" className={btnSecondary + " px-3"} onClick={() => dl("xlsx")}><FileSpreadsheet size={14} /> Excel</button>
        <button type="button" className={btnSecondary + " px-3"} onClick={() => dl("pdf")}><FileText size={14} /> PDF</button>
        <button type="button" className={btnSecondary + " px-3"} onClick={print}><Printer size={14} /> Print</button>
        {r.edit && <button type="button" className={btnSecondary + " px-3 text-rose-700"} onClick={() => setModal({ kind: "remove" })}><Trash2 size={14} /> Remove</button>}
        {r.edit && <button type="button" className={btnPrimary + " px-4"} onClick={startEdit}><Pencil size={14} /> Edit</button>}
      </>
    );

  return (
    <PurchasingShell live icon={Lock} title={`${m.code} · ${m.title}`} subtitle={subtitle} actions={actions} crumbs={[{ label: "Super Masters", to: "/purchasing/super-masters" }, { label: m.code }]}>
      {removed && (
        <div className="mb-3 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-[13px] text-slate-700">
          <b>Removed</b> {fmtDate(m.removed.at)} by {m.removed.by_name}: {m.removed.reason}. Product Masters made from it keep their quantities; new ones cannot be made from it.{!r.restore && " An owner can bring it back."}
        </div>
      )}

      {/* Power range, linked Product Masters, compare, N/A, suggest */}
      <div className="vw-card px-4 py-3 mb-3 flex flex-wrap items-center gap-2.5">
        <span className="text-[13px]"><b>Power range</b> {m.power_range ? <>{m.power_range.code} · {m.power_range.label}</> : <span className="text-amber-700 font-semibold">none yet</span>}</span>
        {r.edit && !removed && mode === "view" && <button type="button" className="text-[12.5px] text-blue-700 font-semibold hover:underline cursor-pointer" onClick={() => setModal({ kind: "range" })}>Change</button>}
        <span className="flex-1" />
        <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setModal({ kind: "linked" })}>{fmtNum(m.linked.length)} Product Master{m.linked.length === 1 ? "" : "s"} linked</button>
        {m.version > 1 && mode === "view" && <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setCmp({ a: m.version - 1, b: m.version })}>Compare with the previous version</button>}
        {r.mark_na && !removed && mode === "view" && <button type="button" className={btnSecondary + " px-3 h-8"} onClick={startNa}>Mark N/A powers</button>}
        {r.suggest && !removed && <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setModal({ kind: "suggest" })}>Suggest a change (Task)</button>}
      </div>

      {mode === "edit" && (
        <div className="vw-card px-4 py-3 mb-3 flex flex-wrap items-end gap-2.5">
          <label className="w-[150px]"><span className={labelCls}>Selected powers ± %</span><input className={inputCls} value={pct} onChange={(e) => setPct(e.target.value)} /></label>
          <button type="button" className={btnSecondary + " px-3"} onClick={applyPct}>Apply to the selected powers</button>
          <span className="text-[12px] text-slate-500 flex-1 min-w-[240px]">Select rows and/or columns by clicking their headings, or hold Ctrl (⌘ on a Mac) and click single boxes · <b className="text-slate-800">{boxes.size}</b> selected{boxes.size > 0 && <button type="button" className="ml-1.5 text-blue-700 font-semibold hover:underline cursor-pointer" onClick={() => setBoxes(new Set())}>Clear</button>}. Only those powers change, so the total goes up or down with them.</span>
          <label className="w-[130px]"><span className={labelCls}>Multiply all by</span><input className={inputCls} value={mul} onChange={(e) => setMul(e.target.value)} /></label>
          <button type="button" className={btnSecondary + " px-3"} onClick={applyMul}>Multiply</button>
        </div>
      )}

      {!removed && mode === "view" && (
        <div className="vw-card px-4 py-3 mb-3 flex flex-wrap items-center gap-3">
          <Pill tone={m.in_use ? "green" : "grey"}>{m.in_use ? "In use" : "Not in use"}</Pill>
          <span className="text-[13px] text-slate-600 flex-1 min-w-[220px]">{m.in_use ? "This master can be picked when making a Product Master." : "This master cannot be picked when making a Product Master. Product Masters already made from it keep their quantities."}</span>
          {r.edit && (m.in_use
            ? <button type="button" className={btnSecondary + " px-3"} onClick={() => setModal({ kind: "stop" })}>Stop using it</button>
            : <button type="button" className={btnSecondary + " px-3"} disabled={busy} onClick={() => act(() => superMasterApi.setInUse(m.id, true), `${m.code} is in use again`)}>Use it again</button>)}
        </div>
      )}

      {mode === "na" && (
        <div className="mb-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-[13px] text-blue-900 flex flex-wrap items-center gap-2">
          <span className="flex-1 min-w-[220px]">N/A mode: click the powers that are <b>not kept</b> (click again to undo). <b>{naDraft.size}</b> marked. N/A powers are copied to the Product Masters made from this master and are never ordered; shops see them as “Not kept in stock”. Saving needs the owner’s password.</span>
          <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setMode("view")}>Cancel</button>
          <button type="button" className={btnPrimary + " px-3 h-8"} onClick={askNa}>Save N/A powers</button>
        </div>
      )}

      <div className="vw-card p-4 mb-3">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h2 className="text-[15px] font-bold text-slate-900 flex-1">{mode === "edit" ? "Editing" : mode === "na" ? "Mark N/A powers" : "Ratio per power"}</h2>
          <span className="text-[12.5px] text-slate-500">Total {fmtNum(Math.round(liveTotal * 100) / 100)} · {fmtNum(m.powers)} powers in the range{na.size ? ` · ${na.size} N/A` : ""}</span>
        </div>
        {mode === "edit" && <p className="mb-2 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-[12.5px] text-blue-900">Edit mode. Change any box; empty boxes inside the range can be filled. Give the note of why and press <b>Save as version {m.version + 1}</b>. The {plural(m.linked.length, "linked Product Master")} follow at once and keep their total pairs.</p>}
        <SuperMasterMatrix rows={m.rows} cols={m.cols} colAxis={m.col_axis} cells={m.cells} na={na} mode={mode} draft={draft} onCell={onCell} naDraft={naDraft} onToggleNa={toggleNa} sel={sel} onSel={setSel} boxes={boxes} onBoxes={setBoxes} />
        <div className="mt-2 min-h-[22px] flex flex-wrap items-center gap-2 text-[12.5px] text-slate-700">
          {selText ? <><span>{selText}</span><button type="button" className="text-blue-700 font-semibold hover:underline cursor-pointer" onClick={() => setSel(noSel())}>Clear</button></> : <span className="text-slate-400">Click a row or column heading to select it and see its total.</span>}
        </div>
        {mode === "edit" && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[240px]"><span className={labelCls}>Note: why this change was made *</span><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. new sales pattern for −4 to −6" maxLength={500} /></label>
            <button type="button" className={btnSecondary + " px-4"} onClick={cancel}>Cancel</button>
            <button type="button" className={btnPrimary + " px-4"} disabled={busy} onClick={askSave}>{busy && <Loader2 size={14} className="animate-spin" />}Save as version {m.version + 1}</button>
          </div>
        )}
      </div>

      {mode === "view" && (
        <div className="vw-card px-4 py-3 mb-3 flex flex-wrap items-start gap-2">
          <div className="flex-1 min-w-[240px] text-[13px] text-slate-700 whitespace-pre-wrap break-words"><b className="text-slate-900">Remarks</b>{" "}
            {m.remarks ? <>{m.remarks.text} <span className="text-slate-500">· {m.remarks.by}, {fmtDateTime(m.remarks.at)}</span></> : <span className="text-slate-500">none</span>}
          </div>
          {r.edit && !removed && <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setModal({ kind: "remarks" })}>Edit remarks</button>}
        </div>
      )}

      {cmp && mode === "view" && <SuperMasterCompare master={m} a={cmp.a} b={cmp.b} onChange={(a, b) => setCmp({ a, b })} onClose={() => setCmp(null)} />}
      {!cmp && mode === "view" && (
        <div className="vw-card p-4 mb-3">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="flex-1 min-w-[240px]">
              <h2 className="text-[15px] font-bold text-slate-900">Version history</h2>
              <p className="text-[12.5px] text-slate-500">{plural(m.versions.length, "version")}. Each keeps the full matrix with who, when, where and why.</p>
            </div>
            {m.versions.length > 1 && <button type="button" className={btnSecondary + " px-3"} onClick={() => setCmp({ a: m.version - 1, b: m.version })}>Compare two versions</button>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[640px]" style={{ borderCollapse: "collapse" }}>
              <thead style={tableHead}><tr><th className={thCls}>Version</th><th className={thCls}>Who</th><th className={thCls}>When</th><th className={thCls}>Where</th><th className={thCls}>Why</th>{canPutBack && <th className={thCls} />}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {m.versions.map((v) => (
                  <tr key={v.version}>
                    <td className={tdCls}><b>{v.version}</b></td><td className={tdCls}>{v.by}</td><td className={tdCls + " whitespace-nowrap"}>{fmtDateTime(v.at)}</td><td className={tdCls}>{v.where}</td><td className={tdCls}>{v.why}</td>
                    {canPutBack && <td className={tdCls + " text-right"}>{v.version !== m.version && <button type="button" className="text-[12.5px] text-blue-700 font-semibold hover:underline cursor-pointer whitespace-nowrap" onClick={() => setModal({ kind: "putBack", v })}>Put back</button>}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="vw-card p-4">
        <h2 className="text-[15px] font-bold text-slate-900 mb-2">Versions</h2>
        <ol className="relative border-l border-slate-200 ml-2 space-y-3">
          {m.versions.map((v) => (
            <li key={v.version} className="ml-4">
              <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-blue-600" />
              <div className="text-[13px] text-slate-900"><b>Version {v.version}</b>: {v.what}{v.note && v.kind === "edit" ? `: ${v.note}` : v.note && v.kind === "na" ? ` (${v.note})` : ""}{v.kind === "file" && v.file_name ? ` (${v.file_name})` : ""}</div>
              <div className="text-[12px] text-slate-500">{v.by} · {fmtDate(v.at)} · total {fmtNum(v.prev_total ?? v.total)}{v.prev_total !== null && v.prev_total !== undefined ? ` → ${fmtNum(v.total)}` : ""}</div>
            </li>
          ))}
        </ol>
      </div>

      {modal?.kind === "linked" && <LinkedModal id={m.id} code={m.code} onClose={() => setModal(null)} />}
      {modal?.kind === "range" && <RangeModal m={m} busy={busy} onClose={() => setModal(null)} onSave={(prId) => act(() => superMasterApi.setPowerRange(m.id, prId), "Power range saved")} />}
      {modal?.kind === "remove" && <ReasonModal title={`Remove Super Master ${m.code}?`} subtitle={m.title} danger button={`Remove ${m.code}`} busy={busy}
        note={`${m.linked.length} Product Master${m.linked.length === 1 ? " was" : "s were"} made from it. They keep today’s quantities; nothing in stock or in open orders changes. New Product Masters can no longer be made from it. It moves to Removed, where an owner can bring it back.`}
        label="Reason *" placeholder="e.g. replaced by Rajat’s new 1.56 master" onClose={() => setModal(null)}
        onSave={async (reason) => { const res = await act(() => superMasterApi.remove(m.id, reason), `${m.code} removed`); if (res) navigate({ to: "/purchasing/super-masters" }); }} />}
      {modal?.kind === "suggest" && <ReasonModal title={`Suggest a change to ${m.code}`} subtitle={`The purchase team does not edit Super Masters. Your suggestion goes as a task to ${m.purchase_owner || "the owner who looks after purchasing"}.`} button="Send as a task" busy={busy} textarea
        label="What should change and why *" placeholder="e.g. −4 to −6 rows sell 20% more since September" onClose={() => setModal(null)}
        onSave={(text) => act(() => superMasterApi.suggest(m.id, text), (x) => `Task sent to ${x.to}`)} />}
      {modal?.kind === "save" && (
        <Modal title={`Save ${m.code} as version ${m.version + 1}?`} subtitle={`${plural(Object.keys(changedCells()).length, "power")} changed: ${note.trim()}`} onClose={() => setModal(null)}
          footer={<><button type="button" className={btnSecondary + " px-4"} onClick={() => setModal(null)}>Go back</button><button type="button" className={btnPrimary + " px-4"} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save as version {m.version + 1}</button></>}>
          <LinkedChange linked={m.linked} />
        </Modal>
      )}
      {modal?.kind === "putBack" && (
        <ReasonModal title={`Put back version ${modal.v.version}?`} subtitle={`Its ratios become version ${m.version + 1}. Nothing is deleted; N/A powers stay as they are today.`} button={`Put back version ${modal.v.version}`} busy={busy}
          label="Note: why this change was made *" placeholder="e.g. version 3 was saved by mistake" onClose={() => setModal(null)}
          onSave={async (why) => { const res = await act(() => superMasterApi.putBack(m.id, modal.v.version, why)); if (res) savedMessage(res); }}>
          <LinkedChange linked={m.linked} />
        </ReasonModal>
      )}
      {modal?.kind === "remarks" && (
        <ReasonModal title={`Remarks · ${m.code}`} subtitle="Shown on this page and in its print, PDF and Excel. Empty removes it." button="Save" busy={busy} textarea optional maxLength={1000} start={m.remarks?.text || ""}
          label="Remarks" placeholder="e.g. Check −8.00 to −10.00 with the factory before the next order" onClose={() => setModal(null)}
          onSave={(text) => act(() => superMasterApi.setRemarks(m.id, text), "Remarks saved")} />
      )}
      {modal?.kind === "na" && (
        <OwnerPasswordModal title="Save the N/A powers" button="Save N/A powers" onClose={() => setModal(null)} onConfirm={saveNa}>
          <p>{plural(naDraft.size, "power")} marked N/A. They are never ordered; shops see them as “Not kept in stock”.{m.linked.length ? ` This changes ${plural(m.linked.length, "Product Master")}.` : ""}</p>
        </OwnerPasswordModal>
      )}
      {modal?.kind === "stop" && (
        <OwnerPasswordModal title={`Stop using ${m.code}?`} button="Stop using it" cancel="No, keep using it" danger onClose={() => setModal(null)} onConfirm={stopUsing}>
          <p>It stays in the list as Not in use and cannot be picked for new Product Masters. <b>{plural(m.linked.length, "Product Master")}</b> made from it keep their quantities{m.linked.length ? ":" : "."}</p>
          {m.linked.length > 0 && <ul className="text-[12.5px] text-slate-600 list-disc ml-5">{m.linked.slice(0, 6).map((x) => <li key={x.product_id}>{x.product}{x.range_code ? ` · ${x.range_code}` : ""}</li>)}{m.linked.length > 6 && <li>…</li>}</ul>}
        </OwnerPasswordModal>
      )}
      {modal?.kind === "naResult" && (
        <Modal title="N/A powers saved" onClose={() => setModal(null)} footer={<button type="button" className={btnPrimary + " px-4"} onClick={() => setModal(null)}>OK</button>}>
          <p className="text-[13px] text-slate-700">{modal.res.na} N/A powers on {m.code}. Copied to {modal.res.product_masters} Product Master{modal.res.product_masters === 1 ? "" : "s"} (never ordered). {modal.res.now_na} power{modal.res.now_na === 1 ? " is" : "s are"} now “Not kept in stock”.</p>
          {modal.res.with_stock?.length > 0 && (
            <>
              <p className="text-[13px] text-slate-700">These still have stock. They keep selling and switch to “Not kept in stock” by themselves when their stock is 0 (for information):</p>
              <ul className="text-[12.5px] text-slate-600 divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {modal.res.with_stock.map((x, i) => <li key={i} className="py-1">{x.product} · SPH {fmtPower(x.sph)}{x.cyl !== null ? ` CYL ${fmtPower(x.cyl)}` : ""}{x.add !== null ? ` ADD ${fmtPower(x.add)}` : ""}{x.axis ? ` × ${x.axis}°` : ""}: <b>{x.pairs} pairs</b></li>)}
              </ul>
            </>
          )}
        </Modal>
      )}
    </PurchasingShell>
  );
}

function RangeModal({ m, busy, onClose, onSave }) {
  const [list, setList] = useState([]);
  const [v, setV] = useState(m.power_range?.id || "");
  useEffect(() => { powerRangeApi.list({ lens_type: m.kind === "sv" ? "SV" : "KT" }).then((r) => setList(r.list || [])).catch(() => {}); }, [m.kind]);
  return (
    <Modal title={`Power range of ${m.code}`} subtitle="Every Super Master has exactly one power range." onClose={onClose}
      footer={<><button type="button" className={btnSecondary + " px-4"} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary + " px-4"} disabled={busy || !v} onClick={() => onSave(v)}>Save</button></>}>
      <label className="block"><span className={labelCls}>Power range</span>
        <select className={inputCls} value={v} onChange={(e) => setV(e.target.value)}>
          <option value="">Choose a power range</option>
          {list.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.label}</option>)}
        </select>
      </label>
    </Modal>
  );
}

function ReasonModal({ title, subtitle, note, label, placeholder, button, danger, textarea, optional, start = "", maxLength = 400, busy, onClose, onSave, children }) {
  const [t, setT] = useState(start);
  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}
      footer={<><button type="button" className={btnSecondary + " px-4"} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary + ` px-4 ${danger ? "!bg-rose-600" : ""}`} disabled={busy} onClick={() => (t.trim() || optional ? onSave(t.trim()) : notify.error("Please fill this in"))}>{button}</button></>}>
      {note && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">{note}</p>}
      {children}
      <label className="block"><span className={labelCls}>{label}</span>
        {textarea ? <textarea className={inputCls + " h-24 py-2"} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} maxLength={maxLength} /> : <input className={inputCls} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} maxLength={maxLength} />}
      </label>
    </Modal>
  );
}
