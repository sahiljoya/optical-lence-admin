import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { notify } from "@/lib/notify";
import { btnPrimary, EmptyRow, ErrorNote, How, inputCls, Kpi, linkCls, Note, PageHead, Pages, plural, SaveNumber, SearchBox, Tabs, tdCls, thCls, useFilters, useList } from "./shared";

// Stock kinds & boxes (manual 23.8): how each range is kept on the running racks. Layout as in the
// simulator. Its tabs Left / right place and Space recommendations come with Part 6 of section 23.
const KEYS = ["tab", "show", "q", "page"];
const KIND = { fast: "Fast moving", slow: "Slow moving" };
const SHOW = [["all", "All ranges"], ["fast", "Fast moving"], ["slow", "Slow moving"], ["measured", "With measured boxes"]];

function Ranges({ data, reload }) {
  const edit = data.can_edit;
  const save = async (id, body) => {
    try { const r = await inventoryApi.saveStockKind(id, body); notify.success(r.message); await reload(); return true; } catch (e) { notify.error(e.message); return false; }
  };
  const number = (id, field, max, noun) => (text) => {
    const n = Number(text);
    if (!(n >= 1 && n <= max)) { notify.warning(`1 to ${max} ${noun}`); return false; }
    return save(id, { [field]: n });
  };
  return (
    <table className="w-full text-left">
      <thead className="border-b border-slate-100 bg-slate-50/60"><tr>{["Lens and range", "Place", "Kind", "Pieces per box", "Boxes per power", "Refill at", "Measured boxes"].map((h, i) => <th key={h} className={`${thCls} ${i >= 3 && i <= 5 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">
        {data.rows.map((r) => (
          <tr key={r._id} className="hover:bg-slate-50">
            <td className={tdCls}><b className="text-slate-900">{r.name}</b><small className="block text-[12px] text-slate-500">{r.range}</small></td>
            <td className={tdCls}>{r.place || "Not placed"}</td>
            <td className={tdCls}>{edit ? <select aria-label={`Kind of ${r.name} ${r.range}`} className={inputCls} value={r.kind} onChange={(e) => save(r._id, { kind: e.target.value })}><option value="fast">Fast moving</option><option value="slow">Slow moving</option></select> : KIND[r.kind]}</td>
            <td className={`${tdCls} text-right tabular-nums`}>{edit ? <SaveNumber value={r.pieces} aria-label="Pieces per box" className="w-16 text-right" onSave={number(r._id, "pieces_per_box", 500, "pieces")} /> : r.pieces}<small className="block text-[11.5px] text-slate-500">{r.kind === "fast" ? "estimate" : "exact"}</small></td>
            <td className={`${tdCls} text-right tabular-nums`}>{edit ? <SaveNumber value={r.boxes} aria-label="Boxes per power" className="w-14 text-right" onSave={number(r._id, "boxes_per_power", 50, "boxes")} /> : r.boxes}</td>
            <td className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{num(r.refill_at)} pcs<small className="block text-[11.5px] text-slate-500">of {num(r.full)}</small></td>
            <td className={tdCls}>{r.measured ? <>{plural(r.measured, "box", "boxes")} · average <b>{r.average.toFixed(1)}</b>{edit && Math.round(r.average) !== r.pieces && <> <button type="button" className={linkCls} onClick={() => save(r._id, { use_average: true })}>Use {Math.round(r.average)}</button></>}</> : <span className="text-slate-400">—</span>}</td>
          </tr>
        ))}
        {!data.rows.length && <EmptyRow cols={7} title="No range found" />}
      </tbody>
    </table>
  );
}

function Plan({ data }) {
  return (
    <table className="w-full text-left">
      <thead className="border-b border-slate-100 bg-slate-50/60"><tr>{["Lens and power", "Type", "Place", "Allocated", "Full", "Refill at", "On the rack"].map((h, i) => <th key={h} className={`${thCls} ${i >= 4 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">
        {data.rows.map((r) => (
          <tr key={r._id} className="hover:bg-slate-50">
            <td className={tdCls}><b className="text-slate-900">{r.name}</b><small className="block text-[12px] text-slate-500">{r.range} · {r.power}</small></td>
            <td className={tdCls}>{r.type}</td><td className={tdCls}>{r.place}</td><td className={`${tdCls} whitespace-nowrap`}>Boxes: {plural(r.boxes, "box", "boxes")} × {num(r.pieces)} pcs</td>
            {[r.full, r.refill_at, r.running].map((n, i) => <td key={i} className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{num(n)} pcs</td>)}
          </tr>
        ))}
        {!data.rows.length && <EmptyRow cols={7} title={<><b className="block text-slate-700">No box plan yet</b>Make one in the Rack Master Builder.</>} />}
      </tbody>
    </table>
  );
}

export function StockKinds() {
  const [f, put] = useFilters("/inventory/stock-kinds", KEYS);
  const tab = f.tab === "plan" ? "plan" : "ranges";
  const show = SHOW.some(([k]) => k === f.show) ? f.show : "all";
  const { data: got, loading, error, reload } = useList(() => inventoryApi.stockKinds({ tab, ...(f.page ? { page: f.page } : {}), ...(tab === "ranges" ? { show, ...(f.q ? { q: f.q } : {}) } : {}) }), [tab, show, f.q, f.page]);
  const data = got?.tab === tab ? got : null;
  const set = (patch) => put({ page: "", ...patch });
  const n = (v) => (data ? num(v) : "…");
  const area = got?.area || "…", floor = got?.area_floor, pct = got?.refill_pct ?? 30;
  return (
    <>
      <PageHead back={false} title="Stock kinds & boxes" subtitle={tab === "plan" ? "How each range is kept on the running racks: fast moving, slow moving, the box plan of every power, and the left/right place for single progressive lenses." : "How each range is kept on the running racks: fast moving, slow moving, and where progressive left/right lenses are kept."} />
      {tab === "ranges" && (
        <How title="The three kinds of stock">
          <li><b>Fast moving:</b> large volume. Boxes come straight from reserve to the rack and are thrown away when empty. How many pieces a box holds is an estimate (for example 30, when it really holds about 33). Every time a picker presses “Box emptied”, the system learns what that box really held, and the average gets more exact over time.</li>
          <li><b>Slow moving:</b> fixed, labelled boxes that stay on the rack. When a box runs low, lenses from reserve are put back into the same box, so the count is exact.</li>
          <li><b>Progressive left / right:</b> single right or left progressive lenses are kept apart, at {area}{floor ? ` (floor ${floor})` : ""}. Right-only and left-only lines are picked there and get their own slip.</li>
          <li>A refill slip prints when a power on the rack falls to {pct}% of full: pieces per box × boxes per power. Example: 10 boxes × 30 = 300 pieces, so the slip prints at {Math.floor(3 * pct)}.</li>
        </How>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mb-3"><Tabs label="Stock kinds & boxes" value={tab} onChange={(t) => put({ tab: t === "plan" ? t : "", show: "", q: "", page: "" })} items={[["ranges", "Ranges"], ["plan", "Box plan by power", got?.plan_powers]]} /></div>
      {tab === "ranges" ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            <Kpi label="Fast moving" value={n(data?.kpis.fast)} hint="ranges · estimated counts" accent="blue" /><Kpi label="Slow moving" value={n(data?.kpis.slow)} hint="ranges · exact counts" accent="green" />
            <Kpi label="Boxes measured" value={n(data?.kpis.measured)} hint="emptied boxes recorded" accent="purple" /><Kpi label="Left / right progressive" value={<span className="text-[16px]">{area}</span>} hint={floor ? `floor ${floor}` : ""} accent="orange" />
          </div>
          <div className="flex flex-wrap gap-2 mb-3"><Tabs label="Show" value={show} onChange={(v) => set({ show: v === "all" ? "" : v })} items={SHOW} /><SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Lens, range or place (A2-SH52)" className="w-[260px]" /></div>
        </>
      ) : (
        <div className="space-y-3 mb-3">
          <Note>Rahul’s team decides, power by power, what is kept on the running rack: a number of <b>boxes</b> (for example Air Smart −6/−2, power −1.00 / −0.50: 16 boxes, while a shelf holds 32), and the place. That power’s refill slip then prints at its refill %, and slips show its own place.<br /><b>Left / right is asked only for progressive (V2) lenses.</b> Single vision and KT lenses are the same for both eyes.</Note>
          <div className="flex flex-wrap items-center gap-3"><Link to="/inventory/rack-builder" className={`${btnPrimary} !h-10`}>Open the Rack Master Builder</Link><span className="text-[12.5px] text-slate-500">{data && `${plural(data.plan_powers, "power")} with a plan`}</span></div>
        </div>
      )}
      <div className={`vw-card overflow-hidden ${loading && data ? "opacity-60" : ""}`} style={{ padding: 0 }}>
        {data ? <><div className="overflow-x-auto">{tab === "plan" ? <Plan data={data} /> : <Ranges data={data} reload={reload} />}</div><Pages data={data} loading={loading} noun={tab === "plan" ? "power" : "range"} onPage={(p) => put({ page: p > 1 ? String(p) : "" })} /></>
          : <p className="py-12 text-center text-[13px] text-slate-500">{!error && <><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</>}</p>}
      </div>
    </>
  );
}
