import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { superMasterApi, powerRangeApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { Modal, Segmented, inputCls, labelCls, btnPrimary, btnSecondary, fmtNum } from "./shared";

// Manual 22.6 Add a Super Master (the Super Masters & N/A person). Start empty (default), Upload a
// file (one row per power, or a matrix like Rajat's files) or Copy of another master. Every master
// needs exactly one power range.
const KINDS = [{ id: "sv", label: "Single vision" }, { id: "kt", label: "KT" }, { id: "prog", label: "Progressive (V2)" }];
const FROM = [{ id: "empty", label: "Start empty" }, { id: "file", label: "Upload a file" }, { id: "copy", label: "Copy of another master" }];
const INDEXES = ["1.5", "1.56", "1.59", "1.6", "1.61", "1.67", "1.74"];

const n = (v) => (v === "" || v === null || v === undefined ? NaN : Number(String(v).replace(/[−–]/g, "-").replace("+", "")));
// Same as the server (utils/powerRanges.sphereValues): one step up to ±10.00 and another past it.
const steps = (from, to, step, past10) => {
  const a = n(from); const b = n(to); const s = Math.abs(n(step));
  if (!Number.isFinite(a) || !Number.isFinite(b) || !(s > 0)) return null;
  const s2 = past10 > 0 ? past10 : s; const dir = b >= a ? 1 : -1; const out = []; let v = a; let g = 0;
  while ((dir > 0 ? v <= b + 1e-9 : v >= b - 1e-9) && g++ < 401) { out.push(Math.round(v * 100) / 100); v += dir * (Math.abs(v) >= 10 - 1e-9 ? s2 : s); }
  return out;
};

const Field = ({ label, children, className = "" }) => <label className={`block ${className}`}><span className={labelCls}>{label}</span>{children}</label>;

export function AddSuperMasterModal({ defaultKind = "sv", onClose, onAdded }) {
  const [f, setF] = useState({ code: "", title: "", kind: defaultKind, index: "", diameter: "", cross: false, from: "empty", power_range_id: "", copy_id: "",
    sph_from: "0", sph_to: "-6", sph_step: "0.25", cyl_from: "0", cyl_to: "-2", cyl_step: "0.25", add_from: "0.75", add_to: "3", add_step: "0.25", axis: "" });
  const [ranges, setRanges] = useState([]);
  const [copies, setCopies] = useState([]);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const sv = f.kind === "sv";

  useEffect(() => { superMasterApi.nextCode().then((r) => setF((x) => ({ ...x, code: x.code || r.code }))).catch(() => {}); }, []);
  useEffect(() => {
    powerRangeApi.list({ lens_type: sv ? "SV" : "KT" }).then((r) => setRanges(r.list || [])).catch(() => setRanges([]));
    superMasterApi.copyOptions(f.kind).then(setCopies).catch(() => setCopies([]));
    setF((x) => ({ ...x, power_range_id: "", copy_id: "" }));
    setPreview(null); setFile(null);
  }, [f.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const pr = ranges.find((r) => r.id === f.power_range_id);
  // Choosing a power range fills the empty range fields with its numbers.
  const pickRange = (id) => {
    const r = ranges.find((x) => x.id === id);
    setF((x) => ({ ...x, power_range_id: id, ...(r ? { sph_from: String(r.sph_from), sph_to: String(r.sph_to), sph_step: String(r.step),
      ...(sv ? { cyl_from: String(r.cyl_from), cyl_to: String(r.cyl_to), cyl_step: String(r.step) } : { add_from: String(r.add_from ?? 0.75), add_to: String(r.add_to ?? 3) }),
      ...(r.index && !x.index ? { index: r.index } : {}), ...(r.diameter && !x.diameter ? { diameter: String(r.diameter) } : {}), ...(sv ? { cross: r.cross } : {}) } : {}) }));
  };

  const blank = useMemo(() => {
    if (f.from !== "empty") return null;
    const rows = steps(f.sph_from, f.sph_to, f.sph_step, pr?.step_past10);
    const cols = sv ? steps(f.cyl_from, f.cyl_to, f.cyl_step) : steps(f.add_from, f.add_to, f.add_step);
    if (!rows || !cols) return { err: "Type where the range starts and ends, and the step." };
    if (rows.length > 400 || cols.length > 400) return { err: "That makes more than 400 values. Check the step." };
    if (!sv && cols.some((c) => !(c > 0))) return { err: "ADD values must be above 0." };
    return { rows: rows.length, cols: cols.length };
  }, [f, sv, pr]);

  const readFile = async (fl) => {
    setFile(fl); setPreview(null);
    if (!fl) return;
    setReading(true);
    try { setPreview(await superMasterApi.readFile(fl, f.kind)); } catch (e) { setPreview({ ok: false, errors: [{ why: e.message }], file_name: fl.name }); }
    setReading(false);
  };

  const submit = async () => {
    if (!f.power_range_id) return notify.error("Choose its power range first");
    if (f.from === "file" && !preview?.ok) return notify.error(preview ? "Fix the problems in the file first" : "Upload the file first");
    if (f.from === "copy" && !f.copy_id) return notify.error("Pick the master to copy");
    setSaving(true);
    try {
      const fields = { code: f.code.trim().toUpperCase(), title: f.title.trim(), kind: f.kind, index: f.index, diameter: f.diameter, cross: sv && f.cross, from: f.from, power_range_id: f.power_range_id, copy_id: f.copy_id,
        sph_from: f.sph_from, sph_to: f.sph_to, sph_step: f.sph_step, cyl_from: f.cyl_from, cyl_to: f.cyl_to, cyl_step: f.cyl_step, add_from: f.add_from, add_to: f.add_to, add_step: f.add_step, axis: f.axis };
      const r = await superMasterApi.create(fields, f.from === "file" ? file : null);
      notify.success(`${r.code} added`);
      onAdded(r);
    } catch (e) { notify.error(e.message); }
    setSaving(false);
  };

  return (
    <Modal wide title="Add a Super Master" subtitle="A new master can be used for making Product Masters at once. It can be edited later like any other master." onClose={onClose}
      footer={<><button type="button" className={btnSecondary + " px-4"} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary + " px-4"} disabled={saving} onClick={submit}>{saving && <Loader2 size={14} className="animate-spin" />}Add {f.code || "the master"}</button></>}>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Code *"><input className={inputCls} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="M27" maxLength={12} /><span className="text-[11px] text-slate-500">2 to 12 letters, numbers or dashes; not already used (removed masters too).</span></Field>
        <Field label="Name *"><input className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. −8/−2 · CR HC 1.56 · 70 mm" /></Field>
      </div>
      <div><span className={labelCls}>Lens type</span><Segmented options={KINDS} value={f.kind} onChange={(v) => set("kind", v)} label="Lens type" /></div>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Only for index"><select className={inputCls} value={f.index} onChange={(e) => set("index", e.target.value)}><option value="">Any index</option>{INDEXES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Only for diameter (mm)"><input className={inputCls} inputMode="numeric" value={f.diameter} onChange={(e) => set("diameter", e.target.value)} placeholder="Any" /></Field>
        {sv ? <label className="flex items-center gap-2 text-[13px] font-semibold text-slate-700 self-end pb-2"><input type="checkbox" checked={f.cross} onChange={(e) => set("cross", e.target.checked)} /> Cross cylinder</label>
          : <Field label="Axis (empty = every axis)"><input className={inputCls} inputMode="numeric" value={f.axis} onChange={(e) => set("axis", e.target.value)} placeholder="Every axis" /></Field>}
      </div>
      <Field label="Power range * (every Super Master has exactly one)">
        <select className={inputCls} value={f.power_range_id} onChange={(e) => pickRange(e.target.value)}>
          <option value="">Choose a power range</option>
          {ranges.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.label}</option>)}
        </select>
        {ranges.length === 0 && <span className="block text-[12px] text-amber-700 mt-1">No {sv ? "single vision" : "KT / Progressive"} power range yet. A reviewer or an owner creates one in <Link to="/purchasing/power-ranges" className="underline">Power ranges</Link>.</span>}
      </Field>
      <div><span className={labelCls}>Where the ratios come from</span><Segmented options={FROM} value={f.from} onChange={(v) => set("from", v)} label="Where the ratios come from" /></div>

      {f.from === "empty" && (
        <div className="rounded-xl border border-slate-200 p-3 space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Field label="SPH from"><input className={inputCls} value={f.sph_from} onChange={(e) => set("sph_from", e.target.value)} /></Field>
            <Field label="SPH to"><input className={inputCls} value={f.sph_to} onChange={(e) => set("sph_to", e.target.value)} /></Field>
            <Field label="SPH step"><input className={inputCls} value={f.sph_step} onChange={(e) => set("sph_step", e.target.value)} /></Field>
          </div>
          {sv ? (
            <div className="grid grid-cols-3 gap-3">
              <Field label="CYL from"><input className={inputCls} value={f.cyl_from} onChange={(e) => set("cyl_from", e.target.value)} /></Field>
              <Field label="CYL to"><input className={inputCls} value={f.cyl_to} onChange={(e) => set("cyl_to", e.target.value)} /></Field>
              <Field label="CYL step"><input className={inputCls} value={f.cyl_step} onChange={(e) => set("cyl_step", e.target.value)} /></Field>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <Field label="ADD from"><input className={inputCls} value={f.add_from} onChange={(e) => set("add_from", e.target.value)} /></Field>
              <Field label="ADD to"><input className={inputCls} value={f.add_to} onChange={(e) => set("add_to", e.target.value)} /></Field>
              <Field label="ADD step"><input className={inputCls} value={f.add_step} onChange={(e) => set("add_step", e.target.value)} /></Field>
            </div>
          )}
          {pr?.step_past10 && <p className="text-[12px] text-slate-500">This power range uses {pr.step_past10} steps past ±10.00.</p>}
          {blank?.err ? <p className="text-[12.5px] text-rose-700 font-semibold">{blank.err}</p>
            : blank && <p className="text-[12.5px] text-emerald-700 font-semibold">{fmtNum(blank.rows * blank.cols)} powers: {blank.rows} rows × {blank.cols} columns. After Add the master opens in edit mode with every power at 0.</p>}
        </div>
      )}

      {f.from === "file" && (
        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnSecondary + " px-3"} onClick={() => superMasterApi.template(f.kind).catch((e) => notify.error(e.message))}><FileSpreadsheet size={14} /> Download the template</button>
            <span className="text-[12px] text-slate-500">{sv ? "One row per power (SPH, CYL, Ratio), or a matrix like Rajat’s files: SPH down the side, CYL across the top." : "One row per power (SPH, ADD, Ratio), or a matrix: SPH down the side, ADD across the top."}</span>
          </div>
          <Field label="File (.xlsx, .csv or PDF)"><input type="file" accept=".xlsx,.csv,.pdf" className="text-[13px]" onChange={(e) => readFile(e.target.files?.[0] || null)} /></Field>
          {reading && <p className="text-[12.5px] text-slate-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Reading the file…</p>}
          {preview && !preview.ok && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-[12.5px] text-rose-800">
              <b>{preview.file_name}</b>: {preview.errors.length} problem{preview.errors.length === 1 ? "" : "s"}, fix the file and upload again.
              <ul className="list-disc ml-5 mt-1">{preview.errors.slice(0, 6).map((e, i) => <li key={i}>{e.line ? `Row ${e.line}: ` : ""}{e.why}</li>)}</ul>
            </div>
          )}
          {preview?.ok && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-[12.5px] text-emerald-800"><b>{preview.file_name}</b>: {fmtNum(preview.powers)} powers · {preview.rows.length} rows × {preview.cols.length} columns · total {fmtNum(preview.ratio_total)}. Ready to save.{preview.warnings?.length ? ` ${preview.warnings.length} note(s) from the file.` : ""}</div>}
        </div>
      )}

      {f.from === "copy" && (
        <Field label="Copy this master">
          <select className={inputCls} value={f.copy_id} onChange={(e) => set("copy_id", e.target.value)}>
            <option value="">Choose a master</option>
            {copies.map((m) => <option key={m.id} value={m.id}>{m.code} · {m.title}</option>)}
          </select>
          {copies.length === 0 && <span className="block text-[12px] text-amber-700 mt-1">There is no {sv ? "single vision" : "KT or Progressive"} master to copy yet. Upload a file instead.</span>}
        </Field>
      )}
    </Modal>
  );
}
