import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Upload } from "lucide-react";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { notify } from "@/lib/notify";
import { Modal } from "@/pages/purchasing/shared";
import { btnCls, btnPrimary, btnSm, Card, dayOf, ErrorNote, Field, hintCls, inputCls, linkCls, Note, onlyDigits, PageHead, plural, Tabs, tdCls, thCls, useList, whenOf } from "./shared";

// One Rack Master (manual 23.18, 23.45, 23.58). Box-based: read only here, it is made in the Rack
// Master Builder. Per power: typed, boxes × quantity per box, copied from the Product Master ×
// a multiplier or read from a file; then Multiply / Scale. Nothing is saved before Save.
const sumOf = (values) => Object.values(values).reduce((a, v) => a + (Number(v) || 0), 0);
const round4 = (n) => Math.round(n * 10000) / 10000;
const factor = (text) => Number(String(text).trim().replace(",", "."));
const numbersOf = (text) => (String(text).replace(/[−–—]/g, "-").replace(/([+-])\s+/g, "$1").match(/[+-]?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number).join("|");
const foot = (onClose, label, onOk, busy) => <><button type="button" className={`${btnSm} h-9`} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary} disabled={busy} onClick={onOk}>{busy && <Loader2 size={14} className="animate-spin" />}{label}</button></>;

const Cell = memo(function Cell({ id, value, label, onType }) {
  return <input inputMode="numeric" maxLength={6} aria-label={label} title={label} value={value ?? ""} onChange={(e) => onType(id, onlyDigits(e.target.value))} className="w-[58px] h-8 px-1.5 rounded-md border border-slate-200 bg-white text-[13px] tabular-nums focus:outline-none focus:border-blue-500" />;
});

// The chart of the range. Impossible powers stay blank, N/A powers say so. edit: cells can be typed.
function Chart({ grid, values, onType, edit, rows: withTotal = true, height = "max-h-[56vh]" }) {
  const label = (c) => (grid.by_add ? `ADD ${c.label}` : c.label);
  return (
    <div className={`overflow-auto ${height}`}>
      <table className="w-full text-center border-collapse">
        <thead className="sticky top-0 z-[2] bg-slate-50"><tr><th className={`${thCls} sticky left-0 bg-slate-50 z-[1]`}>{grid.corner}</th>{grid.cols.map((c) => <th key={c.key} className={thCls}>{label(c)}</th>)}{withTotal && <th className={thCls}>Row</th>}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {grid.rows.map((r) => {
            let total = 0;
            const cells = grid.cols.map((c) => {
              const cell = grid.cells[`${r.key}|${c.key}`];
              if (!cell) return <td key={c.key} />;
              if (cell.na) return <td key={c.key} className="text-[12px] text-slate-400">N/A</td>;
              total += Number(values[cell.key]) || 0;
              return <td key={c.key} className="px-2 py-1.5 text-[13px] tabular-nums text-slate-800">{edit ? <Cell id={cell.key} value={values[cell.key]} label={cell.power} onType={onType} /> : values[cell.key] ?? ""}</td>;
            });
            return <tr key={r.key}><th className="px-3 py-1.5 text-[12px] font-bold text-slate-600 whitespace-nowrap bg-slate-50 sticky left-0">{r.label}</th>{cells}{withTotal && <td className="px-3 font-bold tabular-nums text-[13px] text-slate-900">{total}</td>}</tr>;
          })}
        </tbody>
      </table>
    </div>
  );
}

// Boxes × quantity per box, power by power.
function BoxesModal({ cells, values, boxes, onClose, onUse }) {
  const [v, setV] = useState(() => Object.fromEntries(cells.map((c) => {
    const b = boxes[c.key];
    return [c.key, b ? [String(b[0]), String(b[1])] : Number(values[c.key]) ? ["1", String(values[c.key])] : ["", ""]];
  })));
  const [all, setAll] = useState(["", ""]);
  const put = (key, i, t) => setV((s) => ({ ...s, [key]: s[key].map((x, j) => (j === i ? onlyDigits(t) : x)) }));
  const of = (key) => (Number(v[key][0]) || 0) * (Number(v[key][1]) || 0);
  const use = () => {
    const full = cells.filter((c) => of(c.key) > 0);
    if (!full.length) return notify.warning("Type boxes and quantity per box");
    onUse(Object.fromEntries(full.map((c) => [c.key, of(c.key)])), Object.fromEntries(full.map((c) => [c.key, v[c.key].map(Number)])));
  };
  const small = `${inputCls} !h-8 !px-2 tabular-nums text-right`;
  return (
    <Modal wide title="Boxes × quantity per box · power by power" subtitle="Each power can have its own number of boxes and quantity per box. Total for a power = boxes × qty per box. Fill one value for all with the top row, then change single powers." onClose={onClose} footer={foot(onClose, "Use these quantities", use)}>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Boxes (all)" className="w-[120px]"><input inputMode="numeric" maxLength={4} className={`${inputCls} w-full`} value={all[0]} onChange={(e) => setAll([onlyDigits(e.target.value), all[1]])} /></Field>
        <Field label="Qty per box (all)" className="w-[140px]"><input inputMode="numeric" maxLength={4} className={`${inputCls} w-full`} value={all[1]} onChange={(e) => setAll([all[0], onlyDigits(e.target.value)])} /></Field>
        <button type="button" className={`${btnSm} !h-10`} onClick={() => setV((s) => Object.fromEntries(Object.entries(s).map(([k, x]) => [k, [all[0] || x[0], all[1] || x[1]]])))}>Fill every power</button>
      </div>
      <div className="max-h-[52vh] overflow-auto border border-slate-100 rounded-lg">
        <table className="w-full text-left">
          <thead className="bg-slate-50 sticky top-0"><tr>{["Power", "Boxes", "Qty per box", "Total"].map((h, i) => <th key={h} className={`${thCls} ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{cells.map((c) => (
            <tr key={c.key}><td className={`${tdCls} !py-1.5 whitespace-nowrap`}>{c.power}</td>
              {[0, 1].map((i) => <td key={i} className="px-4 py-1.5 text-right"><input inputMode="numeric" maxLength={4} aria-label={`${i ? "Quantity per box" : "Boxes"} of ${c.power}`} className={`${small} ${i ? "w-20" : "w-[70px]"}`} value={v[c.key][i]} onChange={(e) => put(c.key, i, e.target.value)} /></td>)}
              <td className={`${tdCls} !py-1.5 text-right tabular-nums`}>{of(c.key) || ""}</td></tr>
          ))}</tbody>
          <tfoot className="bg-slate-50 sticky bottom-0"><tr><td className={`${tdCls} !py-2 font-bold`}>Product total</td><td /><td /><td className={`${tdCls} !py-2 text-right font-bold tabular-nums`}>{num(cells.reduce((a, c) => a + of(c.key), 0))}</td></tr></tfoot>
        </table>
      </div>
    </Modal>
  );
}

const timesMaster = (cells, m) => Object.fromEntries(cells.filter((c) => c.product_master !== null).map((c) => [c.key, Math.round(c.product_master * (m || 0))]));

function CopyModal({ cells, onClose, onCopy }) {
  const [text, setText] = useState("0.5");
  const m = factor(text);
  const total = Math.round(cells.reduce((a, c) => a + (c.product_master || 0), 0));
  const ok = () => (m > 0 && m <= 100 ? onCopy(timesMaster(cells, m), m) : notify.warning("Type a multiplier above 0 (for example 0.5)"));
  return (
    <Modal title="Copy the Product Master × multiplier" onClose={onClose} footer={foot(onClose, "Copy and multiply", ok)}
      subtitle={`Product Master total for this range: ${num(total)} pairs. Every power is multiplied by the number you type (for example 0.5 halves each power). The Product Master itself is not changed.`}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Multiplier *"><input autoFocus inputMode="decimal" maxLength={8} className={`${inputCls} w-full`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ok(); }} /></Field>
        <div><span className="block text-[12px] font-semibold text-slate-600 mb-1">Rack Master total after copying</span><b className="block text-[20px] text-slate-900 tabular-nums">{num(sumOf(timesMaster(cells, m)))}</b><span className={hintCls}>each power rounded to whole pairs</span></div>
      </div>
    </Modal>
  );
}

// "Enter pairs per power (manual · Excel · Product Master × n)": one window, saved with a reason.
function PerPowerModal({ id, data, cells, onClose, onSaved }) {
  const [v, setV] = useState(() => Object.fromEntries(cells.filter((c) => c.pairs !== null).map((c) => [c.key, String(c.pairs)])));
  const [times, setTimes] = useState("1");
  const [source, setSource] = useState({ source: "typed" });
  const [errors, setErrors] = useState([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const type = useCallback((key, text) => setV((s) => ({ ...s, [key]: text })), []);
  const copy = () => {
    const m = factor(times);
    if (!(m > 0 && m <= 100)) return notify.warning("Type a multiplier above 0");
    if (!cells.some((c) => c.product_master)) return notify.warning("The Product Master of this range has no quantities yet");
    setV(timesMaster(cells, m));
    setSource({ source: "product_master", multiplier: m });
    notify.success(`Copied: Product Master × ${m} (pairs, not boxes)`);
  };
  const upload = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy("file");
    try {
      const form = new FormData();
      form.append("file", new File([await f.arrayBuffer()], f.name));
      const read = await inventoryApi.readPairs(id, form);
      setV((s) => ({ ...s, ...Object.fromEntries(read.pairs.map((p) => [p.key, String(p.pairs)])) }));
      setErrors(read.errors);
      setSource({ source: "upload", file: f.name });
      notify.success(`${plural(read.pairs.length, "power")} read${read.errors.length ? ` · ${read.errors.length} to correct` : ""}`);
    } catch (x) { notify.error(x.message); }
    setBusy("");
  };
  const fix = (i) => {
    const e = errors[i], cell = cells.find((c) => numbersOf(c.power) === numbersOf(e.power));
    if (!cell) return notify.warning("Power not found in this range");
    if (!/^\d+$/.test(String(e.pairs).trim())) return notify.warning("Pairs must be a whole number");
    type(cell.key, String(Number(e.pairs)));
    setErrors((s) => s.filter((_, j) => j !== i));
  };
  const edit = (i, patch) => setErrors((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const save = async () => {
    if (!reason.trim()) return notify.warning("Write the reason");
    const pairs = Object.entries(v).filter(([, x]) => Number(x) > 0).map(([key, x]) => ({ key, pairs: Number(x) }));
    if (!pairs.length) return notify.warning("The grid is empty");
    setBusy("save");
    try {
      const r = await inventoryApi.saveRackMaster(id, { pairs, ...source, reason: reason.trim() });
      notify.success(`Rack Master saved · ${num(r.data.total)} pairs`);
      onSaved();
    } catch (x) { notify.error(x.message); setBusy(""); }
  };
  return (
    <Modal wide title={`Per-power Rack Master · ${data.name}`} subtitle="Pairs per power, never boxes. Check each power, then save." onClose={onClose} footer={foot(onClose, "Save the Rack Master", save, busy === "save")}>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Product Master ×" className="w-[160px]"><input inputMode="decimal" maxLength={8} className={`${inputCls} w-full`} value={times} onChange={(e) => setTimes(e.target.value)} /></Field>
        <button type="button" className={`${btnSm} !h-10`} onClick={copy}>Copy the Product Master × multiplier</button>
        <label className={`${btnSm} !h-10 inline-flex items-center gap-1.5 focus-within:ring-2 focus-within:ring-blue-500`}>{busy === "file" ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}Upload Excel / CSV<input type="file" accept=".csv,.txt,.xlsx" className="sr-only" disabled={!!busy} onChange={upload} /></label>
        <span className={hintCls}>Columns: Power (as shown), Pairs</span>
      </div>
      {errors.length > 0 && (
        <Note tone="warn"><b>{plural(errors.length, "line")} not read — correct them below or in the matrix:</b>
          <div className="mt-2 space-y-1.5 max-h-40 overflow-auto">{errors.map((e, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">{e.text}<input aria-label="Power" className={`${inputCls} !h-8 w-[150px]`} value={e.power} onChange={(x) => edit(i, { power: x.target.value })} /><input aria-label="Pairs" className={`${inputCls} !h-8 w-[70px]`} value={e.pairs} onChange={(x) => edit(i, { pairs: x.target.value })} /><button type="button" className={linkCls} onClick={() => fix(i)}>use</button></div>
          ))}</div>
        </Note>
      )}
      <div className="border border-slate-100 rounded-lg overflow-hidden"><Chart grid={data.grid} values={v} onType={type} edit rows={false} height="max-h-[42vh]" /></div>
      <p className="text-[13px] text-slate-700">Total <b>{num(sumOf(v))}</b> pairs · {plural(Object.values(v).filter((x) => Number(x) > 0).length, "power")} with pairs · before: {num(data.total)}</p>
      <Field label="Reason *"><input maxLength={300} className={`${inputCls} w-full`} placeholder="e.g. per-power stock for this range" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  );
}

function ReviewModal({ id, name, onClose }) {
  const { data, error } = useList(() => inventoryApi.reviewRackMaster(id), [id]);
  return (
    <Modal wide title={`Review power by power · ${name}`} subtitle={data ? `Method: ${data.method === "power" ? "per power (pairs)" : "box-based (Builder)"} · ${num(data.total)} pairs` : ""} onClose={onClose} footer={<button type="button" className={`${btnSm} h-9`} onClick={onClose}>Close</button>}>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!data && !error && <p className={hintCls}><Loader2 size={14} className="inline animate-spin mr-1.5" />Loading…</p>}
      {data && (
        <div className="max-h-[60vh] overflow-auto border border-slate-100 rounded-lg"><table className="w-full text-left">
          <thead className="bg-slate-50 sticky top-0"><tr>{["Power", "Rack Master pairs", "Running now", "Location (rack · shelf)"].map((h, i) => <th key={h} className={`${thCls} ${i === 1 || i === 2 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{data.rows.map((r) => <tr key={r.key}><td className={`${tdCls} !py-1.5 whitespace-nowrap`}>{r.power}</td><td className={`${tdCls} !py-1.5 text-right tabular-nums font-semibold text-slate-900`}>{num(r.rack_master)}</td><td className={`${tdCls} !py-1.5 text-right tabular-nums`}>{num(r.running)}</td><td className={`${tdCls} !py-1.5`}>{r.location || "Not mapped"}</td></tr>)}</tbody>
        </table></div>
      )}
    </Modal>
  );
}

export function RackMasterPage({ id, onBack }) {
  const { data, error, reload } = useList(() => inventoryApi.rackMaster(id), [id]);
  const [v, setV] = useState({});
  const [how, setHow] = useState({ source: "keep" }); // what was used to fill the grid
  const [boxes, setBoxes] = useState({});
  const [scale, setScale] = useState(null); // { values, total, how, steps: [0.5, 2] }
  const [times, setTimes] = useState("");
  const [open, setOpen] = useState("");
  const [busy, setBusy] = useState(false);
  const cells = useMemo(() => {
    if (!data) return [];
    const { rows, cols, cells: at } = data.grid;
    return rows.flatMap((r) => cols.map((c) => at[`${r.key}|${c.key}`])).filter((c) => c && !c.na);
  }, [data]);
  useEffect(() => {
    if (!data) return;
    setV(Object.fromEntries(cells.filter((c) => c.pairs !== null).map((c) => [c.key, c.pairs])));
    setBoxes(Object.fromEntries(cells.filter((c) => c.boxes).map((c) => [c.key, [c.boxes, c.per_box]])));
    setHow({ source: "keep" });
    setScale(null);
  }, [data, cells]);
  const type = useCallback((key, text) => {
    setV((s) => ({ ...s, [key]: text }));
    setHow((h) => (h.source === "keep" ? { source: "typed" } : h));
  }, []);
  const back = { label: "Rack Masters", onClick: onBack };
  if (!data) return <><PageHead back={back} title="Rack Master" subtitle={error ? "" : "Loading…"} />{error && <ErrorNote>{error}</ErrorNote>}</>;

  const edit = data.can_edit && data.method === "power";
  const total = sumOf(v);
  const effective = scale ? scale.steps.reduce((a, b) => a * b, 1) : 1;
  const fill = (values, source, newBoxes = {}) => { setV(values); setHow(source); setBoxes(newBoxes); setScale(null); setOpen(""); };
  const apply = () => {
    const m = factor(times);
    if (!(m > 0) || m > 20) return notify.warning("Type a multiplier above 0 (for example 0.5 or 2)");
    const from = scale || { values: v, total, how: { typed: "Typed by hand", boxes: "Boxes × quantity per box", product_master: `Product Master × ${how.multiplier}` }[how.source] || data.made?.how || "Typed by hand", steps: [] };
    const steps = [...from.steps, m], all = steps.reduce((a, b) => a * b, 1);
    setScale({ ...from, steps });
    // Half pairs are rounded up.
    setV(Object.fromEntries(Object.entries(from.values).map(([k, x]) => [k, x === "" || x === null ? x : Math.floor(Number(x) * all + 0.5)])));
    setTimes("");
  };
  const save = async () => {
    const pairs = Object.entries(v).filter(([, x]) => x !== "" && x !== null && x !== undefined).map(([key, x]) => ({ key, pairs: Number(x), ...(boxes[key] ? { boxes: boxes[key][0], per_box: boxes[key][1] } : {}) }));
    if (!pairs.length) return notify.warning("The grid is empty");
    setBusy(true);
    try {
      await inventoryApi.saveRackMaster(id, { pairs, ...how, ...(scale ? { scales: scale.steps, base_total: scale.total } : {}) });
      notify.success("Rack Master saved");
      await reload();
    } catch (e) { notify.error(e.message); }
    setBusy(false);
  };
  const method = async () => {
    setBusy(true);
    try { await inventoryApi.rackMasterMethod(id, open === "to-power" ? "power" : "box"); setOpen(""); await reload(); } catch (e) { notify.error(e.message); }
    setBusy(false);
  };
  const copy = () => (cells.some((c) => c.product_master) ? setOpen("copy") : notify.warning("The Product Master of this range has no quantities yet"));
  const saved = () => { setOpen(""); reload(); };

  return (
    <>
      <PageHead back={back} title={`Rack Master · ${data.name}`} subtitle={`${data.placement} · ${data.made ? `made ${dayOf(data.made.at)} by ${data.made.by} · ${data.made.how}` : "not set yet"}`}
        actions={edit && <button type="button" className={`${btnPrimary} !h-10`} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save Rack Master · {num(total)} pairs</button>} />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="space-y-3">
        <Card>
          <div className="flex flex-wrap items-center gap-2.5">
            <b className="text-[14px] text-slate-900">Rack Master method</b>
            <Tabs label="Rack Master method" value={data.method} items={[["box", "Box-based (Rack Master Builder)"], ["power", "Per power (pairs)"]]} onChange={(m) => { if (m === data.method) return; if (!data.can_edit) return notify.warning("Not allowed"); if (m === "box" && !data.has_plan) return notify.warning("This range has no Rack Master Builder plan yet. Make it in the Rack Master Builder."); setOpen(`to-${m}`); }} />
            <span className="sm:ml-auto flex flex-wrap gap-2">
              {edit && <button type="button" className={`${btnPrimary} !h-auto min-h-8 py-1 !text-[12.5px]`} onClick={() => setOpen("enter")}>Enter pairs per power (manual · Excel · Product Master × n)</button>}
              <button type="button" className={btnSm} onClick={() => setOpen("review")}>Review power by power</button>
            </span>
          </div>
          <p className={hintCls}>{data.method === "power" ? "Per power: the Rack Master is the pairs of each power. The Location Chart gives the rack and shelf of each power. Pairs are never turned into boxes." : "Box-based: made in the Rack Master Builder from boxes."}</p>
        </Card>
        {data.changed && (
          <Note tone="warn"><b>The linked Super Master has been modified</b> ({data.changed.code} is now version {data.changed.now}; this Rack Master was made from version {data.changed.then}). The values were not changed. {edit ? <><button type="button" className={linkCls} onClick={copy}>Re-copy the new ratios</button> or keep the current values.</> : ""}</Note>
        )}
        {data.method === "box" && (
          <Note><b>This Rack Master is made by the Rack Master Builder.</b> To change it, make the plan again in the Rack Master Builder, or add and remove boxes in the Rack view. A change here would not move the boxes, so it is closed.
            <div className="flex flex-wrap gap-2 mt-2"><Link to="/inventory/rack-builder" className={`${btnPrimary} !h-8`}>Open the Rack Master Builder</Link><Link to="/inventory/racks" className={`${btnSm} inline-flex items-center`}>Open the Rack view</Link></div>
          </Note>
        )}
        {edit && (
          <>
            <Card title="Create or change">
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnCls} onClick={() => { setHow({ source: "typed" }); setBoxes({}); notify.info("Type the pairs per power in the grid, then Save"); }}>Manual: type the pairs per power below</button>
                <button type="button" className={btnCls} onClick={() => setOpen("boxes")}>Boxes × quantity per box (per power)</button>
                <button type="button" className={btnCls} onClick={copy}>Copy Product Master × multiplier</button>
              </div>
              <p className={hintCls}>Values stay editable after any method. How the Rack Master was made is recorded.</p>
            </Card>
            <Card>
              <div className="flex flex-wrap justify-between gap-2"><h2 className="text-[14.5px] font-bold text-slate-900">Multiply / Scale</h2><span className={hintCls}>Works after any of the three methods. The method and its inputs are kept.</span></div>
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Multiplier" className="w-[120px]"><input inputMode="decimal" maxLength={8} placeholder="e.g. 0.5, 1.5, 2" className={`${inputCls} w-full`} value={times} onChange={(e) => setTimes(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") apply(); }} /></Field>
                {["0.5", "1.5", "2"].map((m) => <button key={m} type="button" className={`${btnSm} !rounded-full`} onClick={() => setTimes(m)}>× {m}</button>)}
                <button type="button" className={`${btnPrimary} !h-10`} onClick={apply}>Apply to every power</button>
                {scale && <button type="button" className={btnCls} onClick={() => { setV(scale.values); setScale(null); notify.info("Back to the unscaled grid"); }}>Reset to the unscaled grid</button>}
              </div>
              {scale
                ? <p className="text-[13px] text-slate-700">Unscaled total <b>{num(scale.total)}</b> ({scale.how}) · multipliers applied: <b>{scale.steps.map((m) => `× ${m}`).join(" then ")}</b> = effective <b>× {round4(effective)}</b> · now <b>{num(total)}</b> pairs. Whole pairs (rounded half up).</p>
                : <p className={hintCls}>Type a multiplier and apply it: every power is multiplied and rounded to whole pairs; the total updates before you save.</p>}
            </Card>
          </>
        )}
        <div className="vw-card overflow-hidden" style={{ padding: 0 }}>{cells.length || data.grid.rows.length ? <Chart grid={data.grid} values={v} onType={type} edit={edit} /> : <p className={`${hintCls} p-5`}>This range has no powers yet.</p>}</div>
        {data.history.length > 0 && (
          <Card title="History"><div className="space-y-1 text-[13px] text-slate-700">{data.history.map((h, i) => <p key={i}>{whenOf(h.at)} · {h.by} · {h.how} · {num(h.total)} pairs{h.powers_changed ? ` · ${plural(h.powers_changed, "power")} changed` : ""}{h.reason ? ` · ${h.reason}` : ""}</p>)}</div></Card>
        )}
      </div>
      {(open === "to-power" || open === "to-box") && (
        <Modal title={`Use the ${open === "to-power" ? "per-power" : "box-based"} method for ${data.name}?`} onClose={() => setOpen("")} footer={foot(() => setOpen(""), "Confirm", method, busy)}>
          <p className="text-[13px] text-slate-600">{open === "to-power" ? "You then type the pairs of each power (or upload them, or copy the Product Master × a multiplier). The boxes in the Rack view do not change." : "The Rack Master Builder plan is used again."}</p>
        </Modal>
      )}
      {open === "boxes" && <BoxesModal cells={cells} values={v} boxes={boxes} onClose={() => setOpen("")} onUse={(values, b) => fill(values, { source: "boxes" }, b)} />}
      {open === "copy" && <CopyModal cells={cells} onClose={() => setOpen("")} onCopy={(values, m) => { fill(values, { source: "product_master", multiplier: m }); notify.success("Copied and multiplied · check and Save"); }} />}
      {open === "enter" && <PerPowerModal id={id} data={data} cells={cells} onClose={() => setOpen("")} onSaved={saved} />}
      {open === "review" && <ReviewModal id={id} name={data.name} onClose={() => setOpen("")} />}
    </>
  );
}
