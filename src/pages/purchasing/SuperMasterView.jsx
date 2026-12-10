import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Lock, FileSpreadsheet, FileText, Printer, Pencil, Trash2, Loader2, AlertTriangle } from "lucide-react";
import { superMasterApi, powerRangeApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { PurchasingShell, Loading, ErrorNote, Pill, Modal, btnPrimary, btnSecondary, inputCls, labelCls, fmtDate, fmtNum, fmtPower } from "./shared";
import { SuperMasterMatrix, selectionText, selectedKeys, boxValue } from "./SuperMasterMatrix";
import { LinkedModal } from "./SuperMasters";

// Manual 22.4 One Super Master (simulator of 1 Dec; decisions 1 Dec 2026, no password anywhere).
const noSel = () => ({ r: new Set(), c: new Set() });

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
  const [cmp, setCmp] = useState(null);
  const [modal, setModal] = useState(null); // linked | range | remove | suggest | stop | naResult
  const [busy, setBusy] = useState(false);

  const load = () => superMasterApi.detail(id).then((d) => { setM(d); setError(""); return d; }).catch((e) => setError(e.message || "Could not load."));
  useEffect(() => {
    setMode("view"); setCmp(null); setSel(noSel());
    load().then((d) => { if (d && search?.edit && d.rights?.edit) startEdit(); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const r = m?.rights || {};
  const na = useMemo(() => new Set(m?.na_powers || []), [m]);
  const removed = !!m?.removed;

  const startEdit = () => { setDraft({}); setNote(""); setMode("edit"); setCmp(null); };
  const cancel = () => { setMode("view"); setDraft({}); setNote(""); };
  const onCell = (k, v) => setDraft((d) => ({ ...d, [k]: v.replace(/[^0-9.]/g, "") }));

  // Edit tools (manual 22.4): ± % on the selected rows / columns, Multiply all by. Only boxes that
  // have a number change; the totals follow; Save keeps it.
  const applyPct = () => {
    if (!sel.r.size && !sel.c.size) return notify.warning("Select rows or columns first (click their headings)");
    const p = Number(String(pct).replace(/[−–]/g, "-")) || 0; let n = 0;
    const next = { ...draft };
    selectedKeys(m.rows, m.cols, sel).forEach((k) => { const v = boxValue(m.cells, next, k); if (v === "" || v === undefined) return; next[k] = String(Math.max(0, Math.round(Number(v) * (1 + p / 100)))); n += 1; });
    setDraft(next); notify.success(`${n} powers changed by ${p}%. Save to keep it.`);
  };
  const applyMul = () => {
    const f = Number(String(mul).replace(",", ".")) || 1;
    const next = { ...draft };
    m.rows.forEach((rr) => m.cols.forEach((c) => { const k = `${Math.round(rr * 100) / 100}|${Math.round(c * 100) / 100}`; const v = boxValue(m.cells, next, k); if (v === "" || v === undefined) return; next[k] = String(Math.max(0, Math.round(Number(v) * f))); }));
    setDraft(next); notify.success(`Multiplied by ${f}. Save to keep it.`);
  };
  const save = async () => {
    if (!note.trim()) return notify.error("Please fill this in: Note: why this change was made");
    const cells = {}; Object.entries(draft).forEach(([k, v]) => { const was = m.cells[k] ?? ""; if (String(was) !== String(v)) cells[k] = v === "" ? null : Number(v); });
    if (!Object.keys(cells).length) { cancel(); return notify.warning("Nothing was changed"); }
    setBusy(true);
    try {
      const res = await superMasterApi.save(m.id, cells, note.trim());
      notify.success(`${m.code} saved as version ${res.version}`);
      setMode("view"); setDraft({}); setNote(""); await load();
    } catch (e) { notify.error(e.message); }
    setBusy(false);
  };

  const startNa = () => { setNaDraft(new Set(m.na_powers || [])); setMode("na"); setCmp(null); };
  const toggleNa = (k) => setNaDraft((s) => { const x = new Set(s); if (x.has(k)) x.delete(k); else x.add(k); return x; });
  const saveNa = async () => {
    setBusy(true);
    try { const res = await superMasterApi.setNa(m.id, [...naDraft]); setMode("view"); await load(); setModal({ kind: "naResult", res }); } catch (e) { notify.error(e.message); }
    setBusy(false);
  };

  const toggleCompare = async () => {
    if (cmp) return setCmp(null);
    try { setCmp(await superMasterApi.compare(m.id)); } catch (e) { notify.error(e.message); }
  };
  const act = async (fn, ok) => { setBusy(true); try { const res = await fn(); if (ok) notify.success(typeof ok === "function" ? ok(res) : ok); setModal(null); await load(); return res; } catch (e) { notify.error(e.message); } finally { setBusy(false); } return null; };
  const dl = (format) => superMasterApi.exportMaster(m.id, format).catch((e) => notify.error(e.message));

  if (error) return <PurchasingShell live icon={Lock} title="Super Master" crumbs={[{ label: "Super Masters", to: "/purchasing/super-masters" }]}><ErrorNote>{error}</ErrorNote></PurchasingShell>;
  if (!m) return <PurchasingShell live icon={Lock} title="Super Master"><Loading /></PurchasingShell>;

  const valueOf = (k) => (mode === "edit" ? boxValue(m.cells, draft, k) : m.cells[k] ?? 0);
  const selText = selectionText({ rows: m.rows, cols: m.cols, colAxis: m.col_axis, sel, valueOf, na: mode === "na" ? naDraft : na });
  const liveTotal = m.rows.reduce((s, rr) => s + m.cols.reduce((t, c) => { const k = `${Math.round(rr * 100) / 100}|${Math.round(c * 100) / 100}`; return t + (na.has(k) ? 0 : Number(valueOf(k)) || 0); }, 0), 0);
  const subtitle = [m.kind_text, `version ${m.version}`, m.index ? `index ${m.index}` : "any index", m.diameter ? `${m.diameter} mm` : "any diameter", m.from].join(" · ");

  const actions = removed ? (r.restore && <button type="button" className={btnPrimary + " px-4"} disabled={busy} onClick={() => act(() => superMasterApi.restore(m.id), `${m.code} is back`)}>Bring back</button>)
    : mode === "view" && (
      <>
        <button type="button" className={btnSecondary + " px-3"} onClick={() => dl("xlsx")}><FileSpreadsheet size={14} /> Excel</button>
        <button type="button" className={btnSecondary + " px-3"} onClick={() => dl("pdf")}><FileText size={14} /> PDF</button>
        <button type="button" className={btnSecondary + " px-3"} onClick={() => { dl("pdf"); notify.success("The PDF downloads: print it from there"); }}><Printer size={14} /> Print</button>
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

      {m.follow && !removed && (
        <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900 flex flex-wrap items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span className="flex-1 min-w-[220px]">Version {m.follow.version} changes the ratios. <b>{m.follow.count} Product Master{m.follow.count === 1 ? "" : "s"}</b> made from it will change (each keeps its total pairs).</span>
          {r.review ? (
            <>
              <button type="button" className={btnPrimary + " px-3 h-8"} disabled={busy} onClick={() => act(() => superMasterApi.follow(m.id, true), (x) => `${x.updated} Product Masters updated${x.skipped ? ` · ${x.skipped} skipped` : ""}`)}>Update them now</button>
              <button type="button" className={btnSecondary + " px-3 h-8"} disabled={busy} onClick={() => act(() => superMasterApi.follow(m.id, false), "Left as they are")}>Not now</button>
            </>
          ) : <span className="text-[12px]">Waiting for a reviewer or an owner.</span>}
        </div>
      )}

      {/* Power range, linked Product Masters, compare, N/A, suggest */}
      <div className="vw-card px-4 py-3 mb-3 flex flex-wrap items-center gap-2.5">
        <span className="text-[13px]"><b>Power range</b> {m.power_range ? <>{m.power_range.code} · {m.power_range.label}</> : <span className="text-amber-700 font-semibold">none yet</span>}</span>
        {r.edit && !removed && mode === "view" && <button type="button" className="text-[12.5px] text-blue-700 font-semibold hover:underline cursor-pointer" onClick={() => setModal({ kind: "range" })}>Change</button>}
        <span className="flex-1" />
        <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setModal({ kind: "linked" })}>{fmtNum(m.linked.length)} Product Master{m.linked.length === 1 ? "" : "s"} linked</button>
        {m.has_prev && mode === "view" && <button type="button" className={(cmp ? btnPrimary : btnSecondary) + " px-3 h-8"} onClick={toggleCompare}>Compare with the previous version</button>}
        {r.edit && !removed && mode === "view" && <button type="button" className={btnSecondary + " px-3 h-8"} onClick={startNa}>Mark N/A powers</button>}
        {r.suggest && !removed && <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setModal({ kind: "suggest" })}>Suggest a change (Task)</button>}
      </div>

      {mode === "edit" && (
        <div className="vw-card px-4 py-3 mb-3 flex flex-wrap items-end gap-2.5">
          <label className="w-[150px]"><span className={labelCls}>Selected powers ± %</span><input className={inputCls} value={pct} onChange={(e) => setPct(e.target.value)} /></label>
          <button type="button" className={btnSecondary + " px-3"} onClick={applyPct}>Apply to the selected powers</button>
          <span className="text-[12px] text-slate-500 flex-1 min-w-[200px]">Select rows and/or columns by clicking their headings. Only those powers change, so the total goes up or down with them.</span>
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
          <span className="flex-1 min-w-[220px]">N/A mode: click the powers that are <b>not kept</b> (click again to undo). <b>{naDraft.size}</b> marked. N/A powers are copied to the Product Masters made from this master and are never ordered; shops see them as “Not kept in stock”.</span>
          <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setMode("view")}>Cancel</button>
          <button type="button" className={btnPrimary + " px-3 h-8"} disabled={busy} onClick={saveNa}>{busy && <Loader2 size={14} className="animate-spin" />}Save N/A powers</button>
        </div>
      )}

      {cmp && mode === "view" && (
        <div className="vw-card p-4 mb-3">
          <div className="flex flex-wrap items-start gap-2 mb-2">
            <div className="flex-1 min-w-0"><h2 className="text-[15px] font-bold text-slate-900">Compared with the previous version</h2>
              <p className="text-[12px] text-slate-500">{cmp.changed.length} power{cmp.changed.length === 1 ? "" : "s"} changed in version {cmp.version}{cmp.note ? `: ${cmp.note}` : ""} · {cmp.by} · {fmtDate(cmp.at)}. Changed boxes show old → new.</p></div>
            <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setCmp(null)}>Close</button>
          </div>
          <SuperMasterMatrix rows={m.rows} cols={m.cols} colAxis={m.col_axis} cells={m.cells} na={na} mode="compare" prev={cmp.prev_cells} maxHeight="52vh" />
        </div>
      )}

      <div className="vw-card p-4 mb-3">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h2 className="text-[15px] font-bold text-slate-900 flex-1">{mode === "edit" ? "Editing" : mode === "na" ? "Mark N/A powers" : "Ratio per power"}</h2>
          <span className="text-[12.5px] text-slate-500">Total {fmtNum(Math.round(liveTotal * 100) / 100)} · {fmtNum(m.powers)} powers in the range{na.size ? ` · ${na.size} N/A` : ""}</span>
        </div>
        {mode === "edit" && <p className="mb-2 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-[12.5px] text-blue-900">Edit mode. Change any box; empty boxes inside the range can be filled. Give the note of why and press <b>Save as version {m.version + 1}</b>. Product Masters made from this master change only when a reviewer or an owner presses Update them now.</p>}
        <SuperMasterMatrix rows={m.rows} cols={m.cols} colAxis={m.col_axis} cells={m.cells} na={na} mode={mode} draft={draft} onCell={onCell} naDraft={naDraft} onToggleNa={toggleNa} sel={sel} onSel={setSel} />
        <div className="mt-2 min-h-[22px] flex flex-wrap items-center gap-2 text-[12.5px] text-slate-700">
          {selText ? <><span>{selText}</span><button type="button" className="text-blue-700 font-semibold hover:underline cursor-pointer" onClick={() => setSel(noSel())}>Clear</button></> : <span className="text-slate-400">Click a row or column heading to select it and see its total.</span>}
        </div>
        {mode === "edit" && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[240px]"><span className={labelCls}>Note: why this change was made *</span><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. new sales pattern for −4 to −6" maxLength={500} /></label>
            <button type="button" className={btnSecondary + " px-4"} onClick={cancel}>Cancel</button>
            <button type="button" className={btnPrimary + " px-4"} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save as version {m.version + 1}</button>
          </div>
        )}
      </div>

      <div className="vw-card p-4">
        <h2 className="text-[15px] font-bold text-slate-900 mb-2">Versions</h2>
        <ol className="relative border-l border-slate-200 ml-2 space-y-3">
          {m.versions.map((v) => (
            <li key={v.version} className="ml-4">
              <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-blue-600" />
              <div className="text-[13px] text-slate-900"><b>Version {v.version}</b>: {v.what}{v.note && v.kind === "edit" ? `: ${v.note}` : ""}{v.kind === "file" && v.file_name ? ` (${v.file_name})` : ""}</div>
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
      {modal?.kind === "stop" && (
        <Modal title={`Stop using ${m.code}?`} onClose={() => setModal(null)} footer={<><button type="button" className={btnSecondary + " px-4"} onClick={() => setModal(null)}>No, keep using it</button><button type="button" className={btnPrimary + " px-4 !bg-rose-600"} disabled={busy} onClick={() => act(() => superMasterApi.setInUse(m.id, false), `${m.code} is not in use`)}>Stop using it</button></>}>
          <p className="text-[13px] text-slate-700">It stays in the list as Not in use and cannot be picked for new Product Masters. <b>{m.linked.length} Product Master{m.linked.length === 1 ? "" : "s"}</b> made from it keep their quantities{m.linked.length ? ":" : "."}</p>
          {m.linked.length > 0 && <ul className="text-[12.5px] text-slate-600 list-disc ml-5">{m.linked.slice(0, 8).map((x) => <li key={x.product_id}>{x.product}{x.range_code ? ` · ${x.range_code}` : ""}</li>)}{m.linked.length > 8 && <li>…</li>}</ul>}
        </Modal>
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

function ReasonModal({ title, subtitle, note, label, placeholder, button, danger, textarea, busy, onClose, onSave }) {
  const [t, setT] = useState("");
  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}
      footer={<><button type="button" className={btnSecondary + " px-4"} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary + ` px-4 ${danger ? "!bg-rose-600" : ""}`} disabled={busy} onClick={() => (t.trim() ? onSave(t.trim()) : notify.error("Please fill this in"))}>{button}</button></>}>
      {note && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">{note}</p>}
      <label className="block"><span className={labelCls}>{label}</span>
        {textarea ? <textarea className={inputCls + " h-24 py-2"} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} maxLength={400} /> : <input className={inputCls} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} />}
      </label>
    </Modal>
  );
}
