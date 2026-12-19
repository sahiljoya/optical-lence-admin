import { useState } from "react";
import { X } from "lucide-react";
import { cellKey, onScreen } from "@/lib/powerChart";

// One power chart on screen (manual 21.6), the same everywhere: the corner, the columns, a TOTAL
// column and row, and excluded powers in beige. Click row or column headings to see their total.
// chart: { corner, rows: [{ key, label }], cols: [{ key, label }] }
// valueOf(row, col, i, j) → a number, "" (nothing typed), text ("N/A") or null (not part of the chart)
// cellProps(row, col) → { className, title, onClick } of one box. onType(key, text) makes boxes to fill.
const num = (v) => (typeof v === "number" ? v : 0);
const show = (v) => v.toLocaleString("en-IN", { maximumFractionDigits: 1 });
const NONE = { r: new Set(), c: new Set() };
const head = "bg-slate-100 font-bold text-slate-700 border border-slate-200 whitespace-nowrap";

export function PowerChartTable({ chart, valueOf, cellProps, onType, unit = "", max = 300, maxHeight = "70vh", blankTotals = false, selectable = true, note = "Excluded: not part of this chart (SPH and CYL of opposite signs where |SPH| ≥ |CYL|, or outside the range)" }) {
  const [sel, setSel] = useState(NONE);
  const rows = chart.rows.slice(0, max), cols = chart.cols;
  const grid = rows.map((r, i) => cols.map((c, j) => valueOf(r, c, i, j)));
  const rowTotals = grid.map((g) => g.reduce((a, v) => a + num(v), 0));
  const colTotals = cols.map((_, j) => grid.reduce((a, g) => a + num(g[j]), 0));
  const total = rowTotals.reduce((a, v) => a + v, 0);
  const counted = grid.flat().filter((v) => v !== null).length;
  const hasOut = grid.some((g) => g.includes(null));
  const any = !blankTotals || grid.some((g) => g.some((v) => typeof v === "number"));
  const text = (v) => (any ? show(v) : "");

  const both = sel.r.size && sel.c.size;
  const inside = (i, j) => (both ? sel.r.has(i) && sel.c.has(j) : sel.r.has(i) || sel.c.has(j));
  const toggle = (axis, i) => {
    const next = { r: new Set(sel.r), c: new Set(sel.c) };
    if (next[axis].has(i)) next[axis].delete(i); else next[axis].add(i);
    setSel(next);
  };
  const list = (set, items, word) => {
    const idx = [...set].filter((i) => items[i]).sort((a, b) => a - b);
    return idx.length ? `${idx.length} ${word}${idx.length === 1 ? "" : "s"} (${idx.slice(0, 4).map((i) => onScreen(items[i].label)).join(", ")}${idx.length > 4 ? " …" : ""})` : "";
  };
  const picked = [list(sel.r, rows, "row"), list(sel.c, cols, "column")].filter(Boolean);
  const area = grid.flatMap((g, i) => g.filter((v, j) => v !== null && inside(i, j)));
  const headCell = (axis, i, label) => (selectable
    ? <button type="button" onClick={() => toggle(axis, i)} title={`Click to select this ${axis === "r" ? "row" : "column"}`} className={`w-full px-2 py-1.5 ${axis === "r" ? "text-left" : ""} ${sel[axis].has(i) ? "bg-blue-600 text-white" : "hover:bg-slate-200"}`}>{onScreen(label)}</button>
    : <span className="block px-2 py-1.5">{onScreen(label)}</span>);

  return (
    <div>
      <div className="overflow-auto rounded-xl border border-slate-200" style={{ maxHeight }}>
        <table className="text-[12px] font-mono tabular-nums min-w-full" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
          <thead>
            <tr>
              <th className={`${head} sticky left-0 top-0 z-20 px-2 py-1.5`}>{chart.corner}</th>
              {cols.map((c, j) => <th key={c.key} className={`${head} sticky top-0 z-10 p-0`}>{headCell("c", j, c.label)}</th>)}
              <th className={`${head} sticky top-0 z-10 px-2 py-1.5`}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                <th className={`${head} sticky left-0 z-[5] p-0 text-left`}>{headCell("r", i, r.label)}</th>
                {cols.map((c, j) => {
                  const v = grid[i][j];
                  if (v === null) return <td key={c.key} className="border border-[#e6d2a8] bg-[#f2e2c4]" title="Excluded: not part of this chart" />;
                  const p = cellProps ? cellProps(r, c) : {};
                  const marked = inside(i, j) ? "outline outline-2 -outline-offset-2 outline-blue-400" : "";
                  if (onType) {
                    return <td key={c.key} className={`border border-slate-200 p-0 ${marked}`}><input value={v} onChange={(e) => onType(cellKey(r, c), e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" aria-label={`${r.label} ${c.label}`} className="w-full min-w-[54px] h-8 text-center bg-transparent outline-none focus:bg-blue-50" /></td>;
                  }
                  return <td key={c.key} onClick={p.onClick} title={p.title} className={`border border-slate-200 text-center px-2 h-8 min-w-[54px] ${p.onClick ? "cursor-pointer hover:ring-2 hover:ring-inset hover:ring-blue-300" : ""} ${p.className || ""} ${marked}`}>{typeof v === "number" ? show(v) : v}</td>;
                })}
                <td className={`${head} text-center px-2`}>{text(rowTotals[i])}</td>
              </tr>
            ))}
            <tr>
              <th className={`${head} sticky left-0 bottom-0 z-20 text-left px-2 py-1.5`}>TOTAL</th>
              {colTotals.map((v, j) => <td key={cols[j].key} className={`${head} sticky bottom-0 z-10 text-center px-2`}>{text(v)}</td>)}
              <td className={`${head} sticky bottom-0 z-10 text-center px-2 text-blue-700`}>{text(total)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {chart.rows.length > max && <div className="text-[12px] text-slate-500 mt-1">First {max} of {chart.rows.length} rows shown; the totals are of these rows.</div>}
      {selectable && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-[13px]" aria-live="polite">
          <span><b>Total {show(total)}</b>{unit && ` ${unit}`} · {show(counted)} powers</span>
          {picked.length ? <><span>Selected {picked.join(" and ")}{both ? ", where they cross" : ""}: <b className="text-blue-700">{show(area.reduce((a, v) => a + num(v), 0))}</b> in {area.length} powers</span><button type="button" onClick={() => setSel(NONE)} className="inline-flex items-center gap-1 text-blue-600 font-semibold"><X size={12} />Clear</button></>
            : <span className="text-slate-500">Click row or column headings to select them and see their total.</span>}
        </div>
      )}
      {hasOut && <div className="flex items-center gap-1.5 mt-1.5 text-[11.5px] text-slate-500"><i className="w-3 h-3 rounded-[3px] inline-block bg-[#f2e2c4] border border-[#e6d2a8]" />{note}</div>}
    </div>
  );
}
