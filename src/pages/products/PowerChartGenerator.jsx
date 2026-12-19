import { useMemo, useState } from "react";
import { AlertTriangle, FileSpreadsheet, Info, Printer } from "lucide-react";
import { BOTH_SIGNS_NOTE, CROSS_NOTE, buildPowerChart, cellKey, chartPrintRows, chartRows } from "@/lib/powerChart";
import { fileNameOf, powerChartXlsx, printTable, saveBytes, whoPrinted } from "@/lib/exporter";
import { SignedPowerInput } from "@/components/powerChart/SignedPowerInput";
import { IntervalSelect } from "@/components/powerChart/IntervalSelect";
import { PowerChartTable } from "@/components/powerChart/PowerChartTable";
import "@/styles/veriwide.css";

// Products › Power Chart Generator (manual 21.6, release 1.20). Set the lens family and the SPH, CYL,
// axis and ADD ranges; the preview follows at once and can be filled. Excel and Print · PDF.
// Nothing here is saved.
const inp = "h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] w-full focus:outline-none focus:border-blue-500";
const START = {
  family: "sv",
  sphOn: true,
  cylOn: true,
  sph: { min: "0.00", max: "-6.00", step: "0.25" },
  cyl: { min: "0.00", max: "-2.00", step: "0.25" },
  add: { min: "1.00", max: "3.00", step: "0.25" },
  axis: "",
};
const number = (v) => (String(v).trim() === "" ? NaN : Number(v));
const rangeOf = (r) => ({ min: number(r.min), max: number(r.max), step: number(r.step) });

const Card = ({ children }) => <div className="vw-card p-4 flex flex-col gap-3">{children}</div>;
const Field = ({ label, children }) => <label className="block"><span className="block text-[12px] font-semibold text-slate-600 mb-1">{label}</span>{children}</label>;
const Hint = ({ children }) => <p className="text-[12px] text-slate-500">{children}</p>;
const Interval = ({ name, value, onChange }) => (
  <div className="grid grid-cols-2 gap-3">
    <Field label="Interval"><IntervalSelect className={inp} value={value} onChange={onChange} label={`${name} interval`} /></Field>
    <Field label="Other interval"><input className={inp} inputMode="decimal" placeholder="e.g. 0.20" aria-label={`${name} other interval`} onChange={(e) => { if (Number(e.target.value) > 0) onChange(e.target.value); }} /></Field>
  </div>
);

export function PowerChartGenerator() {
  const [f, setF] = useState(START);
  const [title, setTitle] = useState(""); // "" = the suggested title
  const [q, setQ] = useState({}); // quantities typed in the preview, kept while the ranges change
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setIn = (k, part, v) => setF((x) => ({ ...x, [k]: { ...x[k], [part]: v } }));
  const prog = f.family === "prog";

  const chart = useMemo(() => buildPowerChart({
    family: f.family,
    sph: f.sphOn ? rangeOf(f.sph) : null,
    cyl: f.cylOn ? rangeOf(f.cyl) : null,
    axis: f.axis,
    add: prog ? rangeOf(f.add) : null,
    title,
  }), [f, prog, title]);
  const ok = !chart.err;

  const excel = () => {
    const bytes = powerChartXlsx({ sheet: "Power Chart", title: chart.title, sub: `Type ${chart.typeLabel} · ${whoPrinted()}`, ...chartRows(chart, q) });
    saveBytes(`${fileNameOf(chart.title)}.xlsx`, bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  };
  const print = () => {
    const { head, rows } = chartPrintRows(chartRows(chart, q));
    printTable(chart.title, `Type ${chart.typeLabel} · × = excluded (cross rule)`, head, rows, { landscape: true, boldCol0: true });
  };
  const signedRange = (k, name) => (
    <>
      <div className="grid grid-cols-2 gap-3">
        {["min", "max"].map((part) => <div key={part}><span className="block text-[12px] font-semibold text-slate-600 mb-1">{name} {part}</span><SignedPowerInput label={`${name} ${part}`} value={f[k][part]} onChange={(v) => setIn(k, part, v)} /></div>)}
      </div>
      <Interval name={name} value={f[k].step} onChange={(v) => setIn(k, "step", v)} />
    </>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3 mt-1 mb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Power Chart Generator</h1>
          <p className="text-[13px] text-slate-500 mt-1">Set the SPH, CYL, Axis and ADD ranges and get a ready-to-fill power chart. Every power chart in the admin follows these same rules.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!ok} onClick={excel} className="vw-btn-primary h-9 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><FileSpreadsheet size={15} />Download Excel (.xlsx)</button>
          <button type="button" disabled={!ok} onClick={print} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50"><Printer size={15} />Print · PDF</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] gap-4 items-start">
        <div className="flex flex-col gap-4">
          <Card>
            <h3 className="font-bold text-slate-900 text-[15px]">Lens family</h3>
            <div className="inline-flex self-start rounded-full border border-slate-200 bg-white p-0.5" role="radiogroup" aria-label="Lens family">
              {[["sv", "Single Vision"], ["prog", "Progressive-family"]].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={f.family === k} onClick={() => set("family", k)} className={`h-8 px-3.5 rounded-full text-[13px] font-semibold ${f.family === k ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-50"}`}>{l}</button>)}
            </div>
            <Hint>{prog ? "Has ADD. ADD is always the column axis; SPH/CYL is always the row axis." : "No ADD. Grid runs SPH against CYL (or SPH alone). Axis does not apply."}</Hint>
          </Card>
          <Card>
            <label className="flex items-center gap-2 text-[14px] font-bold text-slate-900"><input type="checkbox" checked={f.sphOn} onChange={(e) => set("sphOn", e.target.checked)} />Include Sphere (SPH)</label>
            {f.sphOn ? <>{signedRange("sph", "SPH")}<Hint>Tap − or + for the sign, then type the magnitude only. One fixed interval for this whole range.</Hint></>
              : <Hint>SPH is off — this chart will be built from CYL (and ADD) only, e.g. a cylinder-only Progressive chart.</Hint>}
          </Card>
          <Card>
            <label className="flex items-center gap-2 text-[14px] font-bold text-slate-900"><input type="checkbox" checked={f.cylOn} onChange={(e) => set("cylOn", e.target.checked)} />Include Cylinder (CYL)</label>
            {f.cylOn && (
              <>
                {signedRange("cyl", "CYL")}
                {prog ? <><Field label="Axis (required, 1–180°)"><input className={inp} inputMode="numeric" placeholder="e.g. 90" value={f.axis} onChange={(e) => set("axis", e.target.value.replace(/\D/g, "").slice(0, 3))} /></Field><Hint>Legacy convention: axis ≈ 90° usually pairs with minus CYL, axis ≈ 180° with plus CYL. Not enforced.</Hint></>
                  : <Hint>Single Vision has no axis — CYL alone is enough. Switch to Progressive-family to add an axis.</Hint>}
                {ok && (chart.cross || chart.bothSigns) && <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900"><AlertTriangle size={15} className="mt-0.5 shrink-0" /><span>{chart.cross ? CROSS_NOTE : BOTH_SIGNS_NOTE}</span></div>}
              </>
            )}
          </Card>
          {prog && (
            <Card>
              <h3 className="font-bold text-slate-900 text-[15px]">Addition (ADD)</h3>
              <div className="grid grid-cols-2 gap-3">{["min", "max"].map((part) => <Field key={part} label={part === "min" ? "Min" : "Max"}><input className={inp} inputMode="decimal" aria-label={`ADD ${part}`} value={f.add[part]} onChange={(e) => setIn("add", part, e.target.value)} /></Field>)}</div>
              <Field label="Interval"><IntervalSelect className={inp} value={f.add.step} onChange={(v) => setIn("add", "step", v)} label="ADD interval" /></Field>
              <Hint>ADD is always stored as positive, whatever sign you type.</Hint>
            </Card>
          )}
          <Card>
            <Field label="Chart title"><input className={inp} value={title || chart.title || ""} placeholder="Auto-suggested" onChange={(e) => setTitle(e.target.value)} /></Field>
            <Hint>Editable — used as the sheet title and the file name.</Hint>
          </Card>
        </div>

        <div className="vw-card p-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div><h3 className="font-bold text-slate-900 text-[15px]">Preview</h3>{ok && <div className="text-[13px] font-mono font-bold text-slate-700">{chart.title}</div>}</div>
            {ok && <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">Type {chart.typeLabel} · {chart.cells.toLocaleString("en-IN")} cells</span>}
          </div>
          {ok ? (
            <PowerChartTable chart={chart} blankTotals maxHeight="75vh" note="Excluded (Cross rule: |SPH| ≥ |CYL|)"
              valueOf={(r, c, i, j) => { if (!r.cells[j]) return null; const v = q[cellKey(r, c)]; return v === undefined || v === "" ? "" : Number(v); }}
              onType={(k, v) => setQ((x) => ({ ...x, [k]: v }))} />
          ) : (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[13px] text-rose-900"><Info size={15} className="mt-0.5 shrink-0" /><span>{chart.err}</span></div>
          )}
          <p className="text-[11.5px] text-slate-500 mt-3">Rules applied automatically: ADD is always the column axis and always positive · same-sign SPH+CYL is a full rectangle · opposite-sign (“Cross”) combinations are cut to cells where |SPH| &lt; |CYL| · every chart gets a TOTAL row and column with live SUM formulas · the interval you pick stays fixed across the whole range.</p>
        </div>
      </div>
    </>
  );
}
