import { useEffect, useMemo, useState } from "react";
import { Ruler, Plus, Info, Loader2 } from "lucide-react";
import { powerRangeApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/hooks/useConfirm";
import { BOTH_SIGNS_NOTE, CROSS_NOTE, buildPowerChart } from "@/lib/powerChart";
import { SignedPowerInput } from "@/components/powerChart/SignedPowerInput";
import { IntervalSelect } from "@/components/powerChart/IntervalSelect";
import { PowerChartTable } from "@/components/powerChart/PowerChartTable";
import { ShowMore, PAGE_STEP } from "@/components/common/ShowMore";
import { PurchasingShell, Loading, Empty, ErrorNote, Modal, btnPrimary, btnSecondary, inputCls, labelCls, thCls, tdCls, tableHead, fmtPower } from "./shared";

// Purchasing › Power ranges (manual 22.1 / 30.14; Rajat 28 Nov; step past ±10.00 from 1 Dec). Cross is
// found from the numbers and the preview follows the one rule set for power charts (manual 21.6).
// Reviewers and owners create and change them; a range used by a Super Master cannot be removed.
const EMPTY = { name: "", lens_type: "SV", step: "0.25", step_past10: "", sph_from: "0", sph_to: "-6", cyl_from: "0", cyl_to: "-2", cyl_step: "", add_step: "", axis: "180", add_from: "1", add_to: "3", index: "", diameter: "" };
const number = (v) => (String(v).trim() === "" ? NaN : Number(v));

// The chart the form describes (the one rule set, manual 21.6).
const chartOf = (f) => {
  const kt = f.lens_type === "KT", step = number(f.step);
  const cyl = { min: number(f.cyl_from), max: number(f.cyl_to), step: number(f.cyl_step) || step };
  return buildPowerChart({
    family: kt ? "prog" : "sv",
    sph: { min: number(f.sph_from), max: number(f.sph_to), step, past10: number(f.step_past10) || null },
    cyl: cyl.min === 0 && cyl.max === 0 ? null : cyl,
    axis: f.axis,
    add: kt ? { min: number(f.add_from), max: number(f.add_to), step: number(f.add_step) || step } : null,
    title: f.name,
  });
};

function RangeForm({ init, onClose, onSaved }) {
  const [f, setF] = useState(init ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, init[k] === null || init[k] === undefined ? "" : String(init[k])])) } : EMPTY);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const kt = f.lens_type === "KT";
  const chart = useMemo(() => chartOf(f), [f]);
  const input = (k, label) => <label className="block"><span className={labelCls}>{label}</span><input className={inputCls} value={f[k]} onChange={(e) => set(k, e.target.value)} /></label>;
  const power = (k, label) => <div><span className={labelCls}>{label}</span><SignedPowerInput label={label} value={f[k]} onChange={(v) => set(k, v)} /></div>;
  const interval = (k, label, sameLabel) => <label className="block"><span className={labelCls}>{label}</span><IntervalSelect className={inputCls} value={f[k]} onChange={(v) => set(k, v)} label={label} sameLabel={sameLabel} /></label>;
  const save = async () => {
    if (!f.name.trim()) return notify.error("Please give the name");
    if (chart.err) return notify.error(chart.err);
    setSaving(true);
    try {
      const body = { ...f, name: f.name.trim() };
      const r = init ? await powerRangeApi.update(init.id, body) : await powerRangeApi.create(body);
      notify.success(`Power range ${r.code} saved`); onSaved();
    } catch (e) { notify.error(e.message); }
    setSaving(false);
  };
  return (
    <Modal wide title={init ? `Change ${init.code}` : "New power range"} subtitle="Give it a name people know (e.g. −6−2) and its numbers. Index, diameter and step make it a different range." onClose={onClose}
      footer={<><button type="button" className={btnSecondary + " px-4"} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary + " px-4"} disabled={saving} onClick={save}>{saving && <Loader2 size={14} className="animate-spin" />}Save</button></>}>
      <div className="grid sm:grid-cols-3 gap-3">
        {input("name", "Name *")}
        <label className="block"><span className={labelCls}>Lens type</span>
          <select className={inputCls} value={f.lens_type} onChange={(e) => set("lens_type", e.target.value)}><option value="SV">Single vision</option><option value="KT">KT / Progressive (with ADD)</option></select>
        </label>
        {input("step", "Step")}
      </div>
      <div className="grid sm:grid-cols-3 gap-3 items-end">
        {input("step_past10", "Step past ±10.00 (empty = same)")}
        <p className="sm:col-span-2 text-[12px] text-slate-500 pb-2">Not a rule: for some products Vishal keeps 0.25 steps past −10.00, for others 0.50. Decide it per product.</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{power("sph_from", "Sphere from")}{power("sph_to", "Sphere to")}{power("cyl_from", "Cylinder from")}{power("cyl_to", "Cylinder to")}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {kt && input("add_from", "ADD from (KT / Progressive)")}
        {kt && input("add_to", "ADD to")}
        {input("index", "Index (empty = any)")}{input("diameter", "Diameter mm (empty = any)")}
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        {interval("cyl_step", "CYL interval", "Same as Step")}
        {kt && interval("add_step", "ADD interval (KT / Progressive)", "Same as Step")}
        {kt && input("axis", "Axis 1–180° (KT / Progressive with CYL)")}
      </div>
      <p className={`text-[12.5px] ${chart.cross || chart.bothSigns ? "rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900" : "text-slate-500"}`}>
        {chart.cross ? CROSS_NOTE : chart.bothSigns ? BOTH_SIGNS_NOTE : "Cross (opposite-sign SPH and CYL) is detected automatically: cells where |SPH| ≥ |CYL| are excluded. ADD is always positive."}
      </p>
      <div>
        <h4 className="text-[13px] font-bold text-slate-900 mb-1.5">Matrix preview</h4>
        {chart.err ? <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">{chart.err}</div> : (
          <>
            <p className="text-[12.5px] text-slate-600 mb-1.5"><b>{chart.cells.toLocaleString("en-IN")} powers</b>: {chart.rows.length} rows × {chart.cols.length} columns · Type {chart.typeLabel}</p>
            <PowerChartTable chart={chart} max={40} maxHeight="46vh" blankTotals selectable={false} valueOf={(r, c, i, j) => (r.cells[j] ? "" : null)} note="Excluded (Cross rule: |SPH| ≥ |CYL|)" />
          </>
        )}
      </div>
    </Modal>
  );
}

export function PowerRanges() {
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(PAGE_STEP);
  const [form, setForm] = useState(null); // { init } | null
  const { confirm, confirmDialog } = useConfirm();
  const load = () => powerRangeApi.list({ q: q.trim() }).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message || "Could not load."));
  useEffect(() => { setShown(PAGE_STEP); const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = data?.list || [];
  const canEdit = !!data?.can_edit;
  const remove = async (x) => {
    if (!(await confirm(`Remove power range ${x.code} (${x.name})? No Super Master uses it.`, { title: "Remove power range", acceptLabel: "Remove", danger: true }))) return;
    try { await powerRangeApi.remove(x.id); notify.success(`${x.code} removed`); load(); } catch (e) { notify.error(e.message); }
  };

  return (
    <PurchasingShell live icon={Ruler} title="Power ranges" subtitle="A named block of powers with its numbers. Every Super Master has exactly one."
      actions={canEdit && <button type="button" className={btnPrimary + " px-4"} onClick={() => setForm({ init: null })}><Plus size={15} /> New power range</button>}>
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-[12.5px] text-blue-900">
        <Info size={15} className="mt-0.5 shrink-0" />
        <span>Index, diameter and step make different ranges, so there can be several −6−2 ranges. When a Product Master is made, only the Super Masters with the same power range as the product’s range are offered (Rajat, 28 Nov). Vishal creates its own.</span>
      </div>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      <div className="vw-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-slate-100">
          <div className="flex-1 min-w-0"><h2 className="text-[15px] font-bold text-slate-900">Power ranges</h2><p className="text-[12px] text-slate-500">{data ? `${data.total} ranges. ` : ""}{canEdit ? "You can create and change them." : "Created by reviewers and owners."}</p></div>
          <input className={inputCls + " max-w-[220px]"} placeholder="Name, index or PR code" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search power ranges" />
        </div>
        {!data && !error && <Loading />}
        {data && list.length === 0 && <Empty>{q ? "None found." : "No power ranges yet."}</Empty>}
        {list.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[900px]" style={{ borderCollapse: "collapse" }}>
              <thead style={tableHead}><tr>
                <th className={thCls}>Code</th><th className={thCls}>Name</th><th className={thCls}>Lens type</th><th className={thCls}>Sphere</th><th className={thCls}>Cylinder</th><th className={thCls}>ADD</th>
                <th className={thCls}>Index · diameter · step</th><th className={thCls + " text-right"}>Super Masters</th><th className={thCls} />
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {list.slice(0, shown).map((x) => (
                  <tr key={x.id}>
                    <td className={tdCls}><b>{x.code}</b></td>
                    <td className={tdCls}><b>{x.name}</b>{x.cross && <span className="block text-[12px] text-slate-500">cross</span>}</td>
                    <td className={tdCls + " text-[12px]"}>{x.lens_type === "KT" ? "KT / Progressive" : "Single vision"}</td>
                    <td className={tdCls + " text-[12px] tabular-nums"}>{fmtPower(x.sph_from)} to {fmtPower(x.sph_to)}</td>
                    <td className={tdCls + " text-[12px] tabular-nums"}>{fmtPower(x.cyl_from)} to {fmtPower(x.cyl_to)}{x.axis ? ` × ${x.axis}` : ""}</td>
                    <td className={tdCls + " text-[12px] tabular-nums"}>{x.lens_type === "SV" ? "—" : `${fmtPower(x.add_from)} to ${fmtPower(x.add_to)}`}</td>
                    <td className={tdCls + " text-[12px]"}>{x.index || "any index"} · {x.diameter ? `${x.diameter} mm` : "any diameter"} · {x.step_text}</td>
                    <td className={tdCls + " text-right tabular-nums"}>{x.masters}</td>
                    <td className={tdCls + " text-right whitespace-nowrap"}>
                      {canEdit && <button type="button" className={btnSecondary + " px-3 h-8"} onClick={() => setForm({ init: x })}>Change</button>}
                      {canEdit && !x.masters && <button type="button" className={btnSecondary + " px-3 h-8 ml-1.5 text-rose-700"} onClick={() => remove(x)}>Remove</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.length > 0 && <ShowMore shown={Math.min(shown, list.length)} total={list.length} onMore={() => setShown((s) => s + PAGE_STEP)} onAll={() => setShown(list.length)} noun="ranges" />}
      </div>
      {form && <RangeForm init={form.init} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
      {confirmDialog}
    </PurchasingShell>
  );
}
