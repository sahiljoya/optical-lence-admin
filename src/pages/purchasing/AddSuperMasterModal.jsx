import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { superMasterApi, powerRangeApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { CROSS_NOTE, BOTH_SIGNS_NOTE, gridExcluded, included, isCross, powerValues } from "@/lib/powerChart";
import { SignedPowerInput } from "@/components/powerChart/SignedPowerInput";
import { SignedListInput } from "@/components/powerChart/SignedListInput";
import { Modal, Segmented, inputCls, labelCls, btnPrimary, btnSecondary, fmtNum } from "./shared";

// Manual 22.6 Add a Super Master (owners and purchase reviewers). Start empty (default), Upload a
// file (one row per power, or a matrix like Rajat's files) or Copy of another master. Every master
// needs exactly one power range. Cross is found from the numbers (manual 21.6); every SPH and CYL box has
// a − / + switch; KT / Progressive take a list of CYL values and their axis.
const KINDS = [{ id: "sv", label: "Single vision" }, { id: "kt", label: "KT" }, { id: "prog", label: "Progressive (V2)" }];
const FROM = [{ id: "empty", label: "Start empty" }, { id: "file", label: "Upload a file" }, { id: "copy", label: "Copy of another master" }];
const INDEXES = ["1.5", "1.56", "1.59", "1.6", "1.61", "1.67", "1.74"];

const n = (v) => (v === "" || v === null || v === undefined ? NaN : Number(String(v).replace(/[−–]/g, "-").replace("+", "")));
const MAX_POWERS = 3000;
const START = {
  sv: { sph_from: "0", sph_to: "-6" },
  kt: { sph_from: "0", sph_to: "+3" },
};
const signed = (v) => (v > 0 ? `+${v}` : String(v));
const listOf = (text) => String(text).split(",").map((v) => v.trim()).filter(Boolean);

// What "Start empty" makes, worked out as the server does (serviceSuperMasterPage.emptyGrid).
function blankOf(f, sv, past10) {
  const sph = powerValues(n(f.sph_from), n(f.sph_to), n(f.sph_step), past10);
  if (!sph) return { err: "Type the SPH from and to, and the step." };
  let rows; let cols; let powers; let note = "";
  if (sv) {
    const cyl = powerValues(n(f.cyl_from), n(f.cyl_to), n(f.cyl_step));
    if (!cyl) return { err: "Type the CYL from and to, and the step." };
    const out = gridExcluded(sph, cyl, "cyl");
    rows = sph.filter((s) => cyl.some((c) => !out(s, c)));
    cols = cyl.filter((c) => sph.some((s) => !out(s, c)));
    powers = rows.reduce((t, s) => t + cols.filter((c) => !out(s, c)).length, 0);
    if (isCross(Math.min(...sph), Math.max(...sph), Math.min(...cyl), Math.max(...cyl))) note = CROSS_NOTE;
    else if (powers < sph.length * cyl.length) note = BOTH_SIGNS_NOTE;
  } else {
    cols = powerValues(n(f.add_from), n(f.add_to), n(f.add_step));
    if (!cols || cols.some((c) => !(c > 0))) return { err: "Type the ADD from and to (above 0), and the step." };
    const cyl = [...new Set((listOf(f.cyl_text).length ? listOf(f.cyl_text) : ["0"]).map((v) => f.cyl_sign * Number(v) || (Number(v) === 0 ? 0 : NaN)))];
    if (cyl.some((c) => !Number.isFinite(c) || Math.abs(c) > 30)) return { err: "CYL values: numbers with a comma between, for example 0, 0.5, 1 (0 for sphere only)." };
    const axis = Number(f.axis);
    if (cyl.some((c) => c !== 0) && !(Number.isInteger(axis) && axis >= 1 && axis <= 180)) return { err: "The axis is needed with a cylinder: 1 to 180." };
    const cross = isCross(sph[0], sph[sph.length - 1], Math.min(...cyl), Math.max(...cyl));
    rows = cyl.flatMap((c) => sph.filter((s) => !c || included(s, c, cross)));
    powers = rows.length * cols.length;
    if (cross) note = CROSS_NOTE;
    else if (rows.length < sph.length * cyl.length) note = BOTH_SIGNS_NOTE;
  }
  if (!powers) return { err: "This range has no powers: SPH and CYL have opposite signs and |SPH| must be smaller than |CYL|." };
  if (powers > MAX_POWERS) return { err: `That is ${fmtNum(powers)} powers. Keep it under 3,000: narrow the range or use bigger steps.` };
  return { rows: rows.length, cols: cols.length, powers, note };
}

const Field = ({ label, children, className = "" }) => <label className={`block ${className}`}><span className={labelCls}>{label}</span>{children}</label>;

export function AddSuperMasterModal({ defaultKind = "sv", onClose, onAdded }) {
  const [f, setF] = useState({ code: "", title: "", kind: defaultKind, index: "", diameter: "", from: "empty", power_range_id: "", copy_id: "",
    ...START[defaultKind === "sv" ? "sv" : "kt"], sph_step: "0.25", cyl_from: "0", cyl_to: "-2", cyl_step: "0.25", cyl_text: "0", cyl_sign: -1, add_from: "1", add_to: "3", add_step: "0.25", axis: "180" });
  const [typed, setTyped] = useState(false); // range boxes typed by hand are not filled again
  const [ranges, setRanges] = useState([]);
  const [copies, setCopies] = useState([]);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setRange = (k, v) => { setTyped(true); set(k, v); };
  const sv = f.kind === "sv";

  useEffect(() => { superMasterApi.nextCode().then((r) => setF((x) => ({ ...x, code: x.code || r.code }))).catch(() => {}); }, []);
  useEffect(() => {
    powerRangeApi.list({ lens_type: sv ? "SV" : "KT" }).then((r) => setRanges(r.list || [])).catch(() => setRanges([]));
    superMasterApi.copyOptions(f.kind).then(setCopies).catch(() => setCopies([]));
    setF((x) => ({ ...x, power_range_id: "", copy_id: "", ...(typed ? {} : START[sv ? "sv" : "kt"]) }));
    setPreview(null); setFile(null);
  }, [f.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const pr = ranges.find((r) => r.id === f.power_range_id);
  // Choosing a power range fills the range boxes with its numbers, unless they were typed by hand.
  const pickRange = (id) => {
    const r = ranges.find((x) => x.id === id);
    if (!r) return set("power_range_id", id);
    const fill = { sph_from: signed(r.sph_from), sph_to: signed(r.sph_to), sph_step: String(r.step) };
    if (sv) {
      Object.assign(fill, { cyl_from: signed(r.cyl_from), cyl_to: signed(r.cyl_to), cyl_step: String(r.cyl_step || r.step) });
    } else {
      const sgn = (r.cyl_to || r.cyl_from) > 0 ? 1 : -1;
      const cyl = (powerValues(r.cyl_from || 0, r.cyl_to || 0, r.cyl_step || r.step) || [0]).filter((c) => c * sgn >= 0);
      Object.assign(fill, { cyl_text: cyl.map(Math.abs).join(", "), cyl_sign: sgn, axis: String(r.axis || 180), add_from: String(r.add_from ?? 1), add_to: String(r.add_to ?? 3), add_step: String(r.add_step || 0.25) });
    }
    setF((x) => ({ ...x, power_range_id: id, ...(typed ? {} : fill), ...(r.index && !x.index ? { index: String(r.index) } : {}), ...(r.diameter && !x.diameter ? { diameter: String(r.diameter) } : {}) }));
  };

  const blank = useMemo(() => (f.from === "empty" ? blankOf(f, sv, pr?.step_past10) : null), [f, sv, pr]);

  const readFile = async (fl) => {
    setFile(fl); setPreview(null);
    if (!fl) return;
    setReading(true);
    try { setPreview(await superMasterApi.readFile(fl, f.kind)); } catch (e) { setPreview({ ok: false, errors: [{ why: e.message }], file_name: fl.name }); }
    setReading(false);
  };

  const submit = async () => {
    if (!f.power_range_id) return notify.error("Choose its power range first");
    if (blank?.err) return notify.error(blank.err);
    if (f.from === "file" && !preview?.ok) return notify.error(preview ? "Fix the problems in the file first" : "Upload the file first");
    if (f.from === "copy" && !f.copy_id) return notify.error("Pick the master to copy");
    setSaving(true);
    try {
      const fields = { code: f.code.trim().toUpperCase(), title: f.title.trim(), kind: f.kind, index: f.index, diameter: f.diameter, from: f.from, power_range_id: f.power_range_id, copy_id: f.copy_id,
        sph_from: f.sph_from, sph_to: f.sph_to, sph_step: f.sph_step, cyl_from: f.cyl_from, cyl_to: f.cyl_to, cyl_step: f.cyl_step, add_from: f.add_from, add_to: f.add_to, add_step: f.add_step,
        ...(sv ? {} : { cyl_values: listOf(f.cyl_text).map((v) => (Number(v) ? `${f.cyl_sign < 0 ? "-" : ""}${v}` : v)).join(", "), axis: f.axis }) };
      const r = await superMasterApi.create(fields, f.from === "file" ? file : null);
      notify.success(`${r.code} added`);
      onAdded(r);
    } catch (e) { notify.error(e.message); }
    setSaving(false);
  };

  const power = (k, label) => <div><span className={labelCls}>{label}</span><SignedPowerInput key={f.kind + k} value={f[k]} onChange={(v) => setRange(k, v)} defaultSign={sv || k.startsWith("cyl") ? -1 : 1} label={label} /></div>;
  const plain = (k, label) => <Field label={label}><input className={inputCls} inputMode="decimal" value={f[k]} onChange={(e) => setRange(k, e.target.value.replace(/[^\d.]/g, ""))} /></Field>;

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
        <span className="text-[12.5px] text-slate-500 self-end pb-2">Cross: detected from the numbers</span>
      </div>
      <div><span className={labelCls}>Where the ratios come from</span><Segmented options={FROM} value={f.from} onChange={(v) => set("from", v)} label="Where the ratios come from" /></div>

      {f.from === "empty" && (
        <div className="rounded-xl border border-slate-200 p-3 space-y-3">
          <p className="text-[12.5px] text-slate-600">Type where the range starts and ends. Every power starts at 0; the master then opens in edit mode so you can type the numbers. One fixed interval per range; ADD is always positive; opposite signs (cross) are detected and cut automatically.</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {power("sph_from", "SPH from")}
            {power("sph_to", "SPH to")}
            {plain("sph_step", "SPH step")}
          </div>
          {sv ? (
            <div className="grid sm:grid-cols-3 gap-3">
              {power("cyl_from", "CYL from")}
              {power("cyl_to", "CYL to")}
              {plain("cyl_step", "CYL step")}
            </div>
          ) : (
            <>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2"><span className={labelCls}>CYL values (comma between)</span><SignedListInput text={f.cyl_text} sign={f.cyl_sign} onText={(v) => setRange("cyl_text", v)} onSign={(v) => setRange("cyl_sign", v)} label="CYL values" placeholder="0, 0.5, 1" /></div>
                <Field label="Axis (1–180°, required with CYL)"><input className={inputCls} inputMode="numeric" list="sm-axis" value={f.axis} onChange={(e) => setRange("axis", e.target.value.replace(/\D/g, ""))} /><datalist id="sm-axis"><option>180</option><option>90</option><option>135</option><option>45</option></datalist></Field>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                {plain("add_from", "ADD from")}
                {plain("add_to", "ADD to")}
                {plain("add_step", "ADD step")}
              </div>
            </>
          )}
          {pr?.step_past10 && <p className="text-[12px] text-slate-500">This power range uses {pr.step_past10} steps past ±10.00.</p>}
          {blank?.note && <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[12.5px] text-blue-900">{blank.note}</p>}
          {blank?.err ? <p className="text-[12.5px] text-rose-700 font-semibold">{blank.err}</p>
            : blank && <p className="text-[12.5px] text-emerald-700 font-semibold">{fmtNum(blank.powers)} powers: {blank.rows} rows × {blank.cols} columns. After Add the master opens in edit mode with every power at 0.</p>}
        </div>
      )}

      {f.from === "file" && (
        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnSecondary + " px-3"} onClick={() => superMasterApi.template(f.kind).catch((e) => notify.error(e.message))}><FileSpreadsheet size={14} /> Download the template</button>
            <span className="text-[12px] text-slate-500">{sv ? "One row per power (SPH, CYL, Ratio), or a matrix like Rajat’s files: SPH down the side, CYL across the top." : "One row per power (SPH, CYL, Axis, ADD, Ratio), or a matrix: SPH (or +1.00−1.25*90) down the side, ADD across the top."}</span>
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

      <Field label="Power range * (every Super Master has exactly one)">
        <select className={inputCls} value={f.power_range_id} onChange={(e) => pickRange(e.target.value)}>
          <option value="">Choose a power range</option>
          {ranges.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.label}</option>)}
        </select>
        {ranges.length === 0 && <span className="block text-[12px] text-amber-700 mt-1">No {sv ? "single vision" : "KT / Progressive"} power range yet. A reviewer or an owner creates one in <Link to="/purchasing/power-ranges" className="underline">Power ranges</Link>.</span>}
      </Field>
    </Modal>
  );
}
