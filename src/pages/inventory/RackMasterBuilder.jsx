import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileText, Loader2, Plus, Upload } from "lucide-react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { inventoryApi } from "@/services/inventoryApi";
import { saveBytes, xlsxBytes } from "@/lib/exporter";
import { num } from "@/lib/format";
import { notify } from "@/lib/notify";
import { Modal } from "@/pages/purchasing/shared";
import { btnCls, btnPrimary, btnSm, Card, EmptyRow, ErrorNote, Field, hintCls, How, inputCls, Kpi, linkCls, Note, onlyDigits, PageHead, plural, SaveNumber, Tabs, tdCls, thCls, useFilters, useList } from "./shared";

// Rack Master Builder (manual 23.46): the fixed quantity and the fixed place of each power on the
// running racks, from two Excel charts. Layout, steps and messages as in the simulator. The files are
// checked on the server, and checked again when saving.
const KEYS = ["tab", "item", "range", "plan"];
const TYPE = { "Single Vision": "Single vision", KT: "KT", Progressive: "Progressive" };
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PLAN_TEXT = { P: "Pairs", R: "Right lenses (pieces)", L: "Left lenses (pieces)" };

function UploadBox({ title, file, onFile, onRemove }) {
  const choose = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) return notify.warning("Choose the .xlsx file of the chart");
    // Read now: the same file saved again in Excel can then be chosen again.
    try { onFile(new File([await f.arrayBuffer()], f.name, { type: XLSX })); } catch { notify.error("Could not read the file"); }
  };
  return (
    <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 flex-1 min-w-[240px]">
      <b className="block text-[14px] text-slate-900">{title}</b>
      {file ? <p className="text-[13px] text-slate-700 break-all">✔ {file.name} <button type="button" className={linkCls} onClick={onRemove}>Remove</button></p> : <p className={hintCls}>No file yet</p>}
      <label className={`${btnCls} w-full !justify-start focus-within:ring-2 focus-within:ring-blue-500`}><Upload size={15} />Choose the file (.xlsx)<input type="file" accept=".xlsx" className="sr-only" aria-label={title} onChange={choose} /></label>
    </div>
  );
}

function Result({ result, canSave, unit, busy, onSave, onClear }) {
  const { errors, warnings } = result;
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label="Powers kept" value={num(result.powers)} accent="blue" />
        <Kpi label="Boxes" value={num(result.boxes)} accent="green" />
        <Kpi label={`Max ${unit}`} value={num(result.quantity)} accent="purple" />
        <Kpi label="Shelves" value={num(result.shelves)} accent="orange" />
        <Kpi label="Problems" value={<span className="text-[18px]">{plural(errors, "error")} · {plural(warnings, "warning")}</span>} accent="teal" tone={errors ? "bad" : "good"} />
      </div>
      {result.issues.length ? (
        <div className="max-h-[260px] overflow-auto border-y border-slate-100">
          <table className="w-full text-left"><tbody className="divide-y divide-slate-100">
            {result.issues.map((x, i) => (
              <tr key={i}><td className={`${tdCls} !py-2 w-24 font-bold ${x.level === "error" ? "text-rose-600" : "text-amber-600"}`}>{x.level === "error" ? "ERROR" : "Warning"}</td><td className={`${tdCls} !py-2`}>{x.text}</td></tr>
            ))}
          </tbody></table>
        </div>
      ) : <p className="text-[13px] text-emerald-700">✔ The two charts agree. No problem found.</p>}
      {errors + warnings > result.issues.length && <p className={hintCls}>The first {result.issues.length} of {num(errors + warnings)} are shown, errors first.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={`${btnPrimary} !h-10 disabled:cursor-not-allowed`} disabled={busy || errors > 0 || !canSave || !result.powers} onClick={onSave}>{busy && <Loader2 size={14} className="animate-spin" />}Save as the Rack Master</button>
        <button type="button" className={btnCls} disabled={busy} onClick={onClear}>Start again</button>
        <span className={`text-[12.5px] ${errors || !canSave ? "text-rose-600" : "text-slate-500"}`}>
          {!canSave ? "Only the owner, or a person the owner gave this right, can save." : errors ? "Correct the errors in the Excel files and upload them again." : "The boxes go on the racks, and the quantity of each power and its place become the Rack Master."}
        </span>
      </div>
    </>
  );
}

function Build({ f, set, lenses, onSaved }) {
  const item = lenses.find((l) => l.item_code === f.item);
  const range = item?.ranges.find((r) => String(r._id) === f.range);
  const progressive = item?.lens_type === "Progressive";
  const plan = progressive && (f.plan === "R" || f.plan === "L") ? f.plan : "P";
  const unit = plan === "P" ? "pairs" : "pieces";
  const Unit = plan === "P" ? "Pairs" : "Pieces";
  // Until a number is typed, a cell with only boxes means 30 pairs or 40 pieces in a box.
  const [typed, setTyped] = useState({});
  const perBox = typed[plan] ?? (plan === "P" ? "30" : "40");
  const [fill, setFill] = useState(true);
  const [files, setFiles] = useState({}); // "P:location" → File
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState("");
  const turn = useRef(0);
  const { data: info, error, reload } = useList(() => (range ? inventoryApi.builderRange({ product_id: range._id, plan }) : Promise.resolve(null)), [f.range, plan, !!range]);
  const location = files[`${plan}:location`], boxes = files[`${plan}:boxes`];

  const form = () => {
    const body = new FormData();
    body.append("product_id", range._id);
    body.append("plan", plan);
    if (Number(perBox) > 0) body.append("per_box", perBox);
    body.append("location", location, location.name);
    body.append("boxes", boxes, boxes.name);
    return body;
  };
  useEffect(() => {
    const mine = ++turn.current;
    setResult(null);
    if (!range || !location || !boxes) { setChecking(false); return undefined; }
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const data = await inventoryApi.checkPlan(form());
        if (mine === turn.current) setResult(data);
      } catch (e) {
        if (mine === turn.current) notify.error(e.message);
      }
      if (mine === turn.current) setChecking(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [f.range, !!range, plan, location, boxes, perBox]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (patch) => { setFiles({}); setResult(null); set(patch); };
  const putFile = (kind, file) => setFiles((s) => ({ ...s, [`${plan}:${kind}`]: file }));
  const download = async (kind) => {
    setBusy(kind);
    try {
      const chart = await inventoryApi.builderChart({ product_id: range._id, plan, kind, fill });
      saveBytes(chart.file, xlsxBytes(chart.sheet, chart.rows), XLSX);
    } catch (e) { notify.error(e.message); }
    setBusy("");
  };
  const save = async () => {
    setBusy("save");
    try {
      const r = await inventoryApi.savePlan(form());
      notify.success(r.message);
      setFiles((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith(`${plan}:`))));
      setResult(null);
      reload();
      onSaved();
    } catch (e) { notify.error(e.message); }
    setBusy("");
  };

  return (
    <div className="space-y-4">
      <Card title="1 · Choose the product and the range">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Product" className="flex-1 min-w-[260px]">
            <SearchSelect ariaLabel="Product" value={f.item} inputClassName={`${inputCls} w-full`} options={[{ value: "", label: "Choose…" }, ...lenses.map((l) => ({ value: l.item_code, label: `${l.name} · ${TYPE[l.lens_type] || l.lens_type}` }))]}
              onChange={(code) => { const next = lenses.find((l) => l.item_code === code); choose({ item: code, range: next?.ranges.length === 1 ? String(next.ranges[0]._id) : "", plan: "" }); }} />
          </Field>
          <Field label="Range" className="flex-1 min-w-[200px]">
            <select className={`${inputCls} w-full`} disabled={!item} value={range ? f.range : ""} onChange={(e) => choose({ range: e.target.value })}>
              <option value="">Choose…</option>
              {(item?.ranges || []).map((r) => <option key={r._id} value={r._id}>{r.range}</option>)}
            </select>
          </Field>
          {progressive && (
            <Field label="Which plan of this progressive lens?" className="flex-1 min-w-[240px]">
              <select className={`${inputCls} w-full`} value={plan} onChange={(e) => set({ plan: e.target.value === "P" ? "" : e.target.value })}>
                <option value="P">Pairs place (numbers are pairs)</option>
                <option value="R">R/L area: right lenses (pieces)</option>
                <option value="L">R/L area: left lenses (pieces)</option>
              </select>
            </Field>
          )}
          <Field label={`${Unit} in a box when a cell has only boxes`} className="w-[200px]">
            <input inputMode="numeric" maxLength={4} className={`${inputCls} w-full tabular-nums`} value={perBox} onChange={(e) => setTyped((s) => ({ ...s, [plan]: onlyDigits(e.target.value) }))} onBlur={() => { if (!Number(perBox)) setTyped((s) => ({ ...s, [plan]: undefined })); }} />
          </Field>
        </div>
        {range && info && <p className={hintCls}>{info.name} · {info.range} · {info.rows} rows × {info.cols} columns · {num(info.powers)} real powers. Refill at {info.refill_pct}%.</p>}
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>
      {range && (
        <>
          <Card title="2 · Download the two charts and fill them">
            <label className="flex items-start gap-2 text-[13px] text-slate-700 cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={fill} onChange={(e) => setFill(e.target.checked)} />
              <span><b>Fill the charts with the present plan</b> of this range ({info?.present ? `${plural(info.present, "power")} with boxes now` : "no plan yet"}). Change only the cells you want, then upload. Untick to download empty charts.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {[["loc", "LOCATION chart"], ["box", "BOXES chart"]].map(([kind, text]) => (
                <button key={kind} type="button" className={`${btnPrimary} !h-10`} disabled={!!busy} onClick={() => download(kind)}>{busy === kind ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}{text}{plan !== "P" && ` · ${plan}`}</button>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-3 text-[13px] text-slate-600">
              <p><b>Location chart.</b> In each cell write the shelf: <code>E1-21</code> (rack E, floor 1, shelf 21). Two or more shelves: each shelf with its boxes, <code>E1-42:32, E1-43:32, E1-44:8</code>.</p>
              <p><b>Boxes chart.</b> In each cell write {unit} in one box, x, boxes: <code>30x4</code> = 30 {unit} × 4 boxes = 120 {unit}. Leave a cell empty if the power is not kept on the running racks.</p>
            </div>
          </Card>
          <Card title="3 · Upload the two filled charts">
            <div className="flex flex-wrap gap-3">
              <UploadBox title="Location chart" file={location} onFile={(x) => putFile("location", x)} onRemove={() => putFile("location", undefined)} />
              <UploadBox title="Boxes chart" file={boxes} onFile={(x) => putFile("boxes", x)} onRemove={() => putFile("boxes", undefined)} />
            </div>
          </Card>
          <Card title="4 · Check, then save">
            {result ? <Result result={result} unit={unit} canSave={!!info?.can_save} busy={busy === "save"} onSave={save} onClear={() => { setFiles({}); setResult(null); }} />
              : <p className={hintCls}>{checking ? <><Loader2 size={14} className="inline animate-spin mr-1.5" />Checking the two charts…</> : "Upload the location chart and the boxes chart."}</p>}
          </Card>
        </>
      )}
    </div>
  );
}

function Plans({ data, reload }) {
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      const r = await inventoryApi.removePlan({ product_id: ask.product_id, plan: ask.plan });
      notify.success(r.message);
      setAsk(null);
      reload();
    } catch (e) { notify.error(e.message); }
    setBusy(false);
  };
  return (
    <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="border-b border-slate-100 bg-slate-50/60"><tr>{["Product and range", "Plan", "Powers", "Boxes", "Max", ""].map((h, i) => <th key={i} className={`${thCls} ${i > 1 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.list.map((p) => (
              <tr key={`${p.product_id}|${p.plan}`} className="hover:bg-slate-50">
                <td className={`${tdCls} !py-2`}><b className="text-slate-900">{p.name}</b><small className="block text-[12px] text-slate-500">{p.range}</small></td>
                <td className={`${tdCls} !py-2`}>{PLAN_TEXT[p.plan]}</td>
                <td className={`${tdCls} !py-2 text-right tabular-nums`}>{num(p.powers)}</td>
                <td className={`${tdCls} !py-2 text-right tabular-nums`}>{num(p.boxes)}</td>
                <td className={`${tdCls} !py-2 text-right tabular-nums whitespace-nowrap`}>{num(p.quantity)} {p.plan === "P" ? "pairs" : "pcs"}</td>
                <td className={`${tdCls} !py-2 text-right whitespace-nowrap`}>
                  <Link to="/inventory/racks" className={`${btnSm} inline-flex items-center`}>Racks view</Link>
                  {data.can_save && <button type="button" className={`${btnSm} ml-1.5`} onClick={() => setAsk(p)}>Remove</button>}
                </td>
              </tr>
            ))}
            {!data.list.length && <EmptyRow cols={6} title={<><b className="block text-slate-700">No plan yet</b>Make the first one in “Build a plan”.</>} />}
          </tbody>
        </table>
      </div>
      {ask && (
        <Modal title="Remove this plan?" onClose={() => setAsk(null)} subtitle={`${ask.name} · ${ask.range}${ask.plan === "P" ? "" : ` · ${ask.plan} only`}`}
          footer={<><button type="button" className={`${btnSm} h-9`} onClick={() => setAsk(null)}>Cancel</button><button type="button" className={btnPrimary} disabled={busy} onClick={remove}>{busy && <Loader2 size={14} className="animate-spin" />}Remove the plan</button></>}>
          <p className="text-[13px] text-slate-600">All its Builder boxes leave the racks, and its Rack Master numbers are removed.</p>
        </Modal>
      )}
    </div>
  );
}

function Settings() {
  const { data, error, reload } = useList(() => inventoryApi.rackSettings(), []);
  const [q, setQ] = useState("");
  const [area, setArea] = useState([]);
  useEffect(() => { if (data) setArea(data.area); }, [data]);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Card><p className={hintCls}><Loader2 size={14} className="inline animate-spin mr-1.5" />Loading…</p></Card>;
  const off = !data.can_edit;
  const save = async (body) => {
    try { await inventoryApi.saveRackSettings(body); await reload(); return true; } catch (e) { notify.error(e.message); return false; }
  };
  const savePct = (body) => (text) => {
    const pct = Number(text);
    if (text === "" && body.item_code) return save({ ...body, pct: null });
    if (!(pct >= 5 && pct <= 90)) { notify.warning("Refill % must be between 5 and 90"); return false; }
    return save({ ...body, pct });
  };
  // A part is saved when both its shelves are written.
  const saveArea = async (parts) => {
    const full = parts.filter((p) => p.from.trim() && p.to.trim());
    if (JSON.stringify(full) === JSON.stringify(data.area)) return;
    if (!(await save({ area: full }))) setArea(data.area);
  };
  const put = (i, k, v) => setArea((s) => s.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const found = data.products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const own = data.mode === "product";
  return (
    <div className="space-y-4">
      <Card title="Refill %">
        <p className={hintCls}>When the running stock of a power falls to this % of its Rack Master, a refill from reserve starts. Short Powers uses the same %.</p>
        <div className="divide-y divide-slate-100 border-y border-slate-100">
          {[["all", "One % for all products"], ["product", "A different % for each product"]].map(([mode, text]) => (
            <label key={mode} className={`flex items-center gap-2.5 px-3 py-3 text-[14px] text-slate-800 ${off ? "" : "cursor-pointer"}`}><input type="radio" name="refill-mode" disabled={off} checked={data.mode === mode} onChange={() => save({ mode })} /><b>{text}</b></label>
          ))}
        </div>
        <Field label={own ? "Refill % where a product has none of its own" : "Refill % for all products"} className="w-[240px] max-w-full"><SaveNumber value={data.pct} disabled={off} onSave={savePct({})} className="w-full" /></Field>
        {own && (
          <>
            <input type="search" aria-label="Search a product" placeholder="Search a product" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls} w-[280px] max-w-full`} />
            <div className="max-h-[340px] overflow-auto border border-slate-100 rounded-lg">
              <table className="w-full text-left">
                <thead className="bg-slate-50 sticky top-0 z-[1]"><tr><th className={thCls}>Product</th><th className={thCls}>Refill %</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {found.slice(0, 80).map((p) => (
                    <tr key={p.item_code}><td className={`${tdCls} !py-2`}>{p.name}<small className="block text-[12px] text-slate-500">{TYPE[p.lens_type] || p.lens_type}</small></td>
                      <td className={`${tdCls} !py-2`}><SaveNumber value={p.pct ?? ""} placeholder={String(data.pct)} aria-label={`Refill % of ${p.name}`} disabled={off} onSave={savePct({ item_code: p.item_code })} className="w-[90px]" /></td></tr>
                  ))}
                  {!found.length && <EmptyRow cols={2} title="No product found" />}
                </tbody>
              </table>
            </div>
            {found.length > 80 && <p className={hintCls}>The first 80 of {num(found.length)} products are shown. Type a name to find the others.</p>}
          </>
        )}
      </Card>
      <Card title="Progressive R/L area">
        <p className={hintCls}>The shelves where single right and left progressive lenses are kept, in small quantities. From shelf … to shelf … includes every shelf between them (order: rack, floor, shelf). Add a part to make the area bigger; change or remove a part to make it smaller. Now: <b className="text-slate-700">{data.area_text}</b></p>
        {area.map((part, i) => (
          <div key={i} className="flex flex-wrap items-end gap-2">
            {[["from", "From shelf", "U2-SH1"], ["to", "To shelf", "U2-SH20"]].map(([k, text, eg]) => (
              <Field key={k} label={text} className="w-[140px]"><input className={`${inputCls} w-full uppercase placeholder:normal-case`} maxLength={20} placeholder={eg} disabled={off} value={part[k]} onChange={(e) => put(i, k, e.target.value)} onBlur={() => saveArea(area)} onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} /></Field>
            ))}
            <button type="button" className={`${btnSm} !h-10`} disabled={off} onClick={() => { const rest = area.filter((_, j) => j !== i); setArea(rest); saveArea(rest); }}>Remove</button>
          </div>
        ))}
        {!area.length && <p className="text-[13px] text-slate-700">No area is set. The system does not check where single right and left lenses are kept.</p>}
        <button type="button" className={`${btnSm} inline-flex items-center gap-1.5`} disabled={off} onClick={() => setArea((s) => [...s, { from: "", to: "" }])}><Plus size={14} />Add a part of the area</button>
        {data.rl_boxes > 0 && data.area.length > 0 && (data.rl_outside
          ? <p className="text-[13px] text-rose-600">{num(data.rl_outside)} R/L boxes are outside the area now. Make the area bigger, or move these boxes in the Racks view.</p>
          : <p className="text-[13px] text-emerald-700">All R/L boxes are inside the area.</p>)}
      </Card>
      {off && <Note>Only the owner, or a person the owner gave the right “Change the refill % and the progressive R/L area”, can change these settings.</Note>}
    </div>
  );
}

export function RackMasterBuilder() {
  const [f, set] = useFilters("/inventory/rack-builder", KEYS);
  const tab = f.tab === "plans" || f.tab === "settings" ? f.tab : "build";
  const lenses = useList(() => inventoryApi.rackLenses(), []);
  const plans = useList(() => inventoryApi.plans(), []);
  const error = lenses.error || plans.error;
  return (
    <>
      <PageHead title="Rack Master Builder" subtitle="Set the fixed quantity and the fixed place of each power on the limited running-stock racks. The result is the Rack Master: orders show where a lens is, and a refill starts when the stock falls to the refill %." />
      <How title="How the Rack Master Builder works">
        <li>The running racks have limited space. A product that sells more gets more space. The Rack Master fixes the quantity of each power (boxes × pairs in a box) and its place (rack, shelf, slot).</li>
        <li>Download the location chart and the boxes chart of one range, fill them, upload them, and save. The boxes go on the racks, in this order: slot 1 is the bottom-left corner, up the column, then the next column to the right. Each power continues from the next free slot.</li>
        <li>Progressive lenses have two plans: a pairs place (plan in pairs, like single vision and KT) and the R/L area (single right and left lenses, plan in pieces).</li>
        <li>To change a little, open the Racks view: remove a box or put a new box of a power. The Rack Master changes at once. Only the owner, or a person the owner gave the right, can save a plan or change boxes.</li>
        <li>Every save is in the activity log.</li>
      </How>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mb-3"><Tabs label="Rack Master Builder" value={tab} onChange={(t) => set({ tab: t === "build" ? "" : t })} items={[["build", "Build a plan"], ["plans", "Saved plans", plans.data?.list.length], ["settings", "Settings"]]} /></div>
      {tab === "settings" && <Settings />}
      {tab === "plans" && plans.data && <Plans data={plans.data} reload={plans.reload} />}
      {tab === "build" && (lenses.data ? <Build f={f} set={set} lenses={lenses.data.list} onSaved={plans.reload} /> : !error && <Card><p className={hintCls}><Loader2 size={14} className="inline animate-spin mr-1.5" />Loading…</p></Card>)}
    </>
  );
}
