import { useEffect, useRef, useState } from "react";
import { Printer, FileSpreadsheet, FileText } from "lucide-react";
import { superMasterApi } from "@/services/superMasterApi";
import { notify } from "@/lib/notify";
import { runExport } from "@/lib/exporter";
import { Loading, btnSecondary, inputCls, fmtDate, fmtDateTime, fmtPower } from "./shared";
import { gridRows } from "@/lib/powerChart";
import { cellKey, outOfChart } from "./SuperMasterMatrix";

// Manual 22.4 "Compare two versions" and 30.27: any two versions of one master. A changed box shows
// old → new (% change): the first version in blue, the second in red. Print, Excel and PDF give the
// same comparison.

/** One box: what each version has, and whether it changed. */
function boxOf(d, r, c) {
  const k = cellKey(r, c);
  const side = (v) => (v.na.includes(k) ? "N/A" : v.cells[k] || 0);
  const a = side(d.a), b = side(d.b);
  if (a === b) return { text: a === 0 ? "" : String(a), same: true };
  const pct = typeof a === "number" && typeof b === "number" && a > 0 ? Math.round(((b - a) / a) * 100) : null;
  return { a: String(a), b: String(b), pct: pct === null ? "" : ` (${pct > 0 ? "+" : ""}${pct}%)`, same: false };
}
const textOf = (x) => (x.out ? "×" : x.same ? x.text : `${x.a} → ${x.b}${x.pct}`);

export function SuperMasterCompare({ master, a, b, onChange, onClose }) {
  const [d, setD] = useState(null);
  const card = useRef(null);
  useEffect(() => { card.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, []); // it opens below the chart
  useEffect(() => {
    let live = true;
    superMasterApi.compare(master.id, a, b).then((x) => live && setD(x)).catch((e) => { notify.error(e.message); onClose(); });
    return () => { live = false; };
  }, [master.id, a, b]); // eslint-disable-line react-hooks/exhaustive-deps

  const side = gridRows(d?.rows, d?.col_axis);
  const isOut = d ? outOfChart(d.rows, d.cols, d.col_axis, { ...d.a.cells, ...d.b.cells }) : null; // beige boxes
  const grid = d ? d.rows.map((r) => ({ r, boxes: d.cols.map((c) => { const x = boxOf(d, r, c); return { ...x, out: x.same && !x.text && isOut(r, c) }; }) })) : [];
  const changed = grid.reduce((n, row) => n + row.boxes.filter((x) => !x.same).length, 0);
  const isAdd = d?.col_axis === "add";
  const colLabel = (c) => (isAdd ? `ADD ${fmtPower(c)}` : fmtPower(c));
  const corner = side.corner;
  const what = `${changed} power${changed === 1 ? "" : "s"} changed`;

  const out = (kind) => {
    const sub = `${what} · version ${d.b.version}: ${d.b.by}, ${fmtDateTime(d.b.at)}, ${d.b.where}: ${d.b.why} · Blue (first number) = version ${d.a.version}, red (second number) = version ${d.b.version}`;
    runExport(kind, `Super Master ${master.code} · version ${d.a.version} compared with version ${d.b.version}`, [corner, ...d.cols.map(colLabel)], grid.map((x) => [side.label(x.r), ...x.boxes.map(textOf)]), { sub, boldCol0: true, oldNew: true });
  };
  const pick = (label, value, set) => (
    <select className={inputCls + " !w-auto"} value={value} onChange={(e) => set(Number(e.target.value))} aria-label={label}>
      {master.versions.map((v) => <option key={v.version} value={v.version}>Version {v.version} · {fmtDate(v.at)}</option>)}
    </select>
  );

  return (
    <div className="vw-card p-4 mb-3 scroll-mt-20" ref={card}>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <div className="flex-1 min-w-[240px]">
          <h2 className="text-[15px] font-bold text-slate-900">Compare versions</h2>
          {d && <p className="text-[12.5px] text-slate-500">{what}. <b className="text-blue-700">Blue = version {d.a.version} ({fmtDate(d.a.at)})</b> · <b className="text-red-700">Red = version {d.b.version} ({fmtDate(d.b.at)})</b>; boxes that changed show both.</p>}
        </div>
        {pick("First version", a, (v) => onChange(v, b))}
        <span className="text-[13px] text-slate-600">with</span>
        {pick("Second version", b, (v) => onChange(a, v))}
        <button type="button" className={btnSecondary + " px-3"} disabled={!d} onClick={() => out("print")}><Printer size={14} /> Print</button>
        <button type="button" className={btnSecondary + " px-3"} disabled={!d} onClick={() => out("xlsx")}><FileSpreadsheet size={14} /> Excel</button>
        <button type="button" className={btnSecondary + " px-3"} disabled={!d} onClick={() => out("pdf")}><FileText size={14} /> PDF</button>
        <button type="button" className={btnSecondary + " px-3"} onClick={onClose}>Close</button>
      </div>
      {!d ? <Loading /> : (
        <>
          <p className="text-[12.5px] text-slate-600 mb-2">Version {d.b.version}: {d.b.by} · {fmtDateTime(d.b.at)} · {d.b.where} · {d.b.why}</p>
          <div className="overflow-auto custom-scrollbar rounded-xl border border-slate-200 bg-white" style={{ maxHeight: "60vh" }}>
            <table className="w-full min-w-max tabular-nums text-center" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
              <thead><tr>
                <th className="sticky left-0 top-0 z-30 bg-white px-3 py-2 text-[11px] font-bold text-slate-500 whitespace-nowrap border-b border-r border-slate-200">{corner}</th>
                {d.cols.map((c) => <th key={c} className="sticky top-0 z-20 bg-white px-2 py-2 text-[12px] font-bold text-slate-600 whitespace-nowrap border-b border-slate-200">{colLabel(c)}</th>)}
              </tr></thead>
              <tbody>
                {grid.map((row) => (
                  <tr key={row.r}>
                    <th className="sticky left-0 z-10 bg-white px-3 py-1.5 text-[12.5px] font-bold text-slate-700 whitespace-nowrap border-r border-slate-200">{side.label(row.r)}</th>
                    {row.boxes.map((x, j) => (
                      <td key={d.cols[j]} className={`px-2 py-1.5 text-[12.5px] whitespace-nowrap ${x.out ? "bg-[#f2e2c4]" : x.same ? "text-slate-600" : "bg-amber-50"}`}>
                        {x.same ? x.text : <><b className="text-blue-700">{x.a}</b> → <b className="text-red-700">{x.b}</b><span className="text-slate-500">{x.pct}</span></>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
