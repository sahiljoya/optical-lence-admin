import { fmtPower, fmtNum } from "./shared";

// Manual 22.4: the chart of one Super Master. Sphere down the side, cylinder (or ADD) across.
// - Total: each row's total on the right, each column's at the bottom, the grand total at the
//   bottom right in blue. N/A powers are left out of the totals.
// - Click a row heading (SPH) or a column heading (CYL / ADD) to select it; click again to take it
//   off. The line under the chart gives the total of what is selected.
// - mode "edit": every box is an input; totals change as you type.
// - mode "na": click boxes to mark N/A (click again to undo).
// - mode "compare": changed boxes show old → new.

export const cellKey = (r, c) => `${Math.round(Number(r) * 100) / 100}|${Math.round(Number(c) * 100) / 100}`;
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** The value shown in a box: the draft while editing, else the saved ratio. */
export const boxValue = (cells, draft, k) => (draft && k in draft ? draft[k] : cells[k] ?? "");

/** "Selected 2 rows (−4.50, −4.75) and 2 columns (0.00, −0.50), where they cross: 113 in 4 powers" */
export function selectionText({ rows, cols, colAxis, sel, valueOf, na }) {
  const R = [...sel.r].sort((a, b) => a - b); const C = [...sel.c].sort((a, b) => a - b);
  if (!R.length && !C.length) return "";
  let total = 0; let n = 0;
  rows.forEach((r, i) => cols.forEach((c, j) => {
    const inside = R.length && C.length ? sel.r.has(i) && sel.c.has(j) : sel.r.has(i) || sel.c.has(j);
    const k = cellKey(r, c);
    if (!inside || na?.has(k)) return;
    total += num(valueOf(k)); n += 1;
  }));
  const list = (idx, vals) => idx.slice(0, 4).map((i) => fmtPower(vals[i])).join(", ") + (idx.length > 4 ? " …" : "");
  const word = colAxis === "add" ? "ADD" : "column";
  const parts = [];
  if (R.length) parts.push(`${R.length} row${R.length === 1 ? "" : "s"} (${list(R, rows)})`);
  if (C.length) parts.push(`${C.length} ${word}${C.length === 1 || word === "ADD" ? "" : "s"} (${list(C, cols)})`);
  const where = R.length && C.length ? ", where they cross" : "";
  return `Selected ${parts.join(" and ")}${where}: ${fmtNum(Math.round(total * 100) / 100)} in ${n} power${n === 1 ? "" : "s"}`;
}

/** Keys inside the selection (rows only, columns only, or where they cross). */
export function selectedKeys(rows, cols, sel) {
  const both = sel.r.size && sel.c.size;
  const out = [];
  rows.forEach((r, i) => cols.forEach((c, j) => {
    const inside = both ? sel.r.has(i) && sel.c.has(j) : sel.r.has(i) || sel.c.has(j);
    if (inside) out.push(cellKey(r, c));
  }));
  return out;
}

export function SuperMasterMatrix({ rows, cols, colAxis, cells, na, mode = "view", draft, onCell, naDraft, onToggleNa, prev, sel, onSel, maxHeight = "66vh" }) {
  const isNa = (k) => (mode === "na" ? !!naDraft?.has(k) : !!na?.has(k));
  const valueOf = (k) => (mode === "edit" ? boxValue(cells, draft, k) : cells[k] ?? 0);
  const counted = (k) => (isNa(k) ? 0 : num(valueOf(k)));
  const rowTotals = rows.map((r) => cols.reduce((s, c) => s + counted(cellKey(r, c)), 0));
  const colTotals = cols.map((c) => rows.reduce((s, r) => s + counted(cellKey(r, c)), 0));
  const grand = rowTotals.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...rows.flatMap((r) => cols.map((c) => counted(cellKey(r, c)))));
  const shade = (v) => (v ? `rgba(37,99,235,${(0.08 + 0.5 * (v / max)).toFixed(3)})` : undefined);
  const r2 = (v) => fmtNum(Math.round(v * 100) / 100);
  const toggle = (axis, i) => {
    if (!onSel) return;
    const next = { r: new Set(sel.r), c: new Set(sel.c) };
    if (next[axis].has(i)) next[axis].delete(i); else next[axis].add(i);
    onSel(next);
  };
  const headBtn = (on) => `w-full rounded-md px-1.5 py-1 cursor-pointer transition-colors ${on ? "bg-blue-600 text-white" : "hover:bg-slate-100"}`;

  return (
    <div className="w-full max-w-full overflow-auto custom-scrollbar rounded-xl border border-slate-200 bg-white" style={{ maxHeight, scrollbarGutter: "stable" }}>
      <table className="w-full min-w-max tabular-nums" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-30 bg-white px-3 py-2 text-[11px] font-bold text-slate-500 text-center whitespace-nowrap min-w-[96px] border-b border-r border-slate-200">
              {colAxis === "add" ? "SPH / ADD" : "SPH \\ CYL"}
            </th>
            {cols.map((c, j) => (
              <th key={c} className="sticky top-0 z-20 bg-white px-1 py-1.5 text-[11px] xl:text-[12px] font-bold text-slate-600 text-center whitespace-nowrap border-b border-slate-200 min-w-[58px]">
                <button type="button" className={headBtn(sel?.c.has(j))} onClick={() => toggle("c", j)} aria-pressed={!!sel?.c.has(j)} title="Select this column">
                  {colAxis === "add" ? `ADD ${fmtPower(c)}` : fmtPower(c)}
                </button>
              </th>
            ))}
            <th className="sticky top-0 z-20 bg-white px-3 py-2 text-[11px] xl:text-[12px] font-bold text-slate-800 text-center border-b border-l border-slate-200 min-w-[64px]">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r}>
              <th className="sticky left-0 z-10 bg-white px-1 py-1 text-[12px] xl:text-[13px] font-bold text-slate-700 text-center whitespace-nowrap border-r border-slate-200">
                <button type="button" className={headBtn(sel?.r.has(i))} onClick={() => toggle("r", i)} aria-pressed={!!sel?.r.has(i)} title="Select this row">{fmtPower(r)}</button>
              </th>
              {cols.map((c) => {
                const k = cellKey(r, c);
                if (mode === "edit") {
                  return (
                    <td key={c} className="p-0.5">
                      <input
                        className="vw-purchasing-input h-8 w-[60px] px-1.5 text-right text-[12px] rounded-md border border-slate-200 focus:border-blue-500 focus:outline-none"
                        inputMode="decimal" value={valueOf(k)} aria-label={`${fmtPower(r)} ${fmtPower(c)}`}
                        onChange={(e) => onCell(k, e.target.value)}
                      />
                    </td>
                  );
                }
                if (mode === "na") {
                  const on = isNa(k);
                  return (
                    <td key={c} className="p-0.5">
                      <button type="button" onClick={() => onToggleNa(k)} aria-pressed={on}
                        className={`h-8 min-w-[56px] w-full rounded-md text-[12px] font-semibold cursor-pointer border ${on ? "bg-slate-700 text-white border-slate-700" : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"}`}>
                        {on ? "N/A" : (cells[k] || "")}
                      </button>
                    </td>
                  );
                }
                if (isNa(k)) return <td key={c} className="p-0.5"><div className="h-8 min-w-[56px] rounded-md grid place-items-center text-[11px] font-bold text-slate-500 bg-slate-100 border border-dashed border-slate-300" title="N/A: not kept">N/A</div></td>;
                const v = cells[k] || 0;
                if (mode === "compare" && prev && (prev[k] || 0) !== v) {
                  return <td key={c} className="p-0.5"><div className="h-8 min-w-[56px] px-1 rounded-md grid place-items-center text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300" title={`was ${prev[k] || 0}`}>{`${prev[k] || 0}→${v}`}</div></td>;
                }
                return (
                  <td key={c} className="p-0.5">
                    <div className={`h-8 min-w-[56px] px-1.5 rounded-md grid place-items-center text-[12px] font-semibold ${v ? "text-slate-900" : "text-slate-300"}`} style={v ? { background: shade(v) } : undefined} title={`${fmtPower(r)} / ${fmtPower(c)}: ${v}`}>
                      {v || ""}
                    </div>
                  </td>
                );
              })}
              <td className="p-0.5 pl-1.5 border-l border-slate-100"><div className="h-8 min-w-[60px] px-2 rounded-md grid place-items-center text-[12px] font-bold bg-slate-100 text-slate-900">{r2(rowTotals[i])}</div></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th className="sticky left-0 bottom-0 z-30 bg-white px-3 py-2 text-[12px] font-bold text-slate-800 text-center border-t border-r border-slate-200">Total</th>
            {colTotals.map((t, j) => (
              <td key={cols[j]} className="sticky bottom-0 z-20 bg-white p-0.5 border-t border-slate-200"><div className="h-8 min-w-[56px] px-1.5 rounded-md grid place-items-center text-[12px] font-bold bg-slate-100 text-slate-900">{r2(t)}</div></td>
            ))}
            <td className="sticky bottom-0 z-20 bg-white p-0.5 pl-1.5 border-t border-l border-slate-200">
              <div className="h-8 min-w-[68px] px-2.5 rounded-md grid place-items-center text-[13px] font-bold bg-blue-600 text-white" title="Grand total of the master">{r2(grand)}</div>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
