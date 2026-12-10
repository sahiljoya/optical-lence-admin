import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Edit, Loader2, X } from "lucide-react";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/hooks/useConfirm";
import { hasPermission } from "@/lib/permissions";
import { currentUser } from "@/lib/roles";
import { lensTypeLabel } from "@/lib/terms";
import { RangeOverview } from "./RangeOverview";
import "@/styles/veriwide.css";

// Products › a product (manual 21.2 / 21.3). Views: Overview & statistics and Matrix & stock; the
// range buttons choose one range (a range is one Product document; ranges share the item code).
// Matrix & stock is view only. Stock changes only through Correct stock (warehouse, a reason, the
// movement log); N/A only by the person an owner names. Edit and Remove product live here.
const PLACES = [["all", "All locations"], ["running", "Running"], ["godown1", "Godown 1"], ["godown2", "Godown 2"], ["list", "List view"]];
const TONE = {
  ok: "bg-emerald-50 text-emerald-800 border-emerald-100",
  low: "bg-amber-50 text-amber-800 border-amber-100",
  sold_out: "bg-rose-50 text-rose-700 border-rose-100",
  na: "bg-slate-100 text-slate-400 border-slate-200",
};
const STATUS_LABEL = { ok: "Available", low: "Low", sold_out: "Sold out", na: "N/A" };
const sgn = (v) => (v === null || v === undefined || v === "" ? "" : `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(2)}`);
const powerText = (c) => [`SPH ${sgn(c.sph)}`, c.cyl ? `CYL ${sgn(c.cyl)}` : "", c.axis !== null && c.axis !== undefined ? `× ${c.axis}` : "", c.add ? `ADD ${sgn(c.add)}` : ""].filter(Boolean).join(" ");
const inp = "h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500 w-full";
const btn = "h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

function PowerPanel({ productId, cell, rights, reasons, onClose, onChanged }) {
  const [d, setD] = useState(null);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const power = { sph: cell.sph, cyl: cell.cyl ?? "", axis: cell.axis ?? "", add: cell.add ?? "" };
  const load = () => productApi.powerDetail(productId, power).then((r) => setD(r.data)).catch((e) => notify.error(e.message));
  useEffect(() => { load(); }, [cell.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setBusy(true);
    try {
      const r = await productApi.correctStock(productId, { ...power, running: f.running, godown1: f.godown1, godown2: f.godown2, reason: f.reason, note: f.note });
      notify.success(`Stock corrected: ${r.data.changed.map((c) => `${c.place} ${c.before} → ${c.after}`).join(", ")} pairs`);
      setF(null); load(); onChanged();
    } catch (e) { notify.error(e.message); }
    finally { setBusy(false); }
  };
  const toggleNA = async () => {
    const na = d.status !== "na";
    if (!(await confirm(na ? "Vishal will not keep this power. Shops see it as N/A (not kept)." : "This power becomes kept again (sold out until stock comes in).", { title: na ? "Mark this power N/A?" : "Mark this power kept?", acceptLabel: na ? "Mark N/A" : "Mark kept" }))) return;
    try { await productApi.setPowerNA(productId, { ...power, na }); notify.success(na ? "Marked N/A" : "Marked kept"); load(); onChanged(); }
    catch (e) { notify.error(e.message); }
  };
  return (
    <div className="fixed inset-0 z-[55] flex justify-end bg-slate-900/40" onClick={onClose}>
      <div className="bg-white w-full max-w-md h-full overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 sticky top-0 bg-white">
          <div><h3 className="font-bold text-slate-900">{powerText(cell)}</h3><p className="text-[12px] text-slate-500">{d ? (d.status === "na" ? "N/A · not kept" : d.status === "sold_out" ? "Sold out" : "In stock") : "…"}</p></div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        {!d ? <div className="py-10 text-center text-slate-400"><Loader2 className="inline animate-spin" size={16} /></div> : (
          <div className="p-5 flex flex-col gap-4 text-[13px]">
            <div className="grid grid-cols-3 gap-2">
              {[["Running", d.places.running], ["Godown 1", d.places.godown1], ["Godown 2", d.places.godown2]].map(([l, v]) => <div key={l} className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] text-slate-500">{l}</div><div className="text-xl font-bold">{v}</div><div className="text-[11px] text-slate-400">pairs</div></div>)}
            </div>
            {d.racks.length > 0 && <div><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Racks</div>{d.racks.map((r, i) => <div key={i} className="text-[12px]">{r.place} · {r.name}: <b>{r.pairs}</b> pairs</div>)}</div>}
            <div><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Reserved for orders</div>{d.reserved.length ? d.reserved.map((r, i) => <div key={i} className="text-[12px]">{r.order}: <b>{r.pairs}</b> pairs</div>) : <div className="text-[12px] text-slate-500">Nothing reserved.</div>}</div>
            {rights.correct && !f && <button type="button" className="vw-btn-primary h-9 rounded-lg text-[13px] font-semibold" onClick={() => setF({ running: d.places.running, godown1: d.places.godown1, godown2: d.places.godown2, reason: "", note: "" })}>Correct stock</button>}
            {f && (
              <div className="rounded-xl border border-slate-200 p-3 flex flex-col gap-2.5">
                <b>Correct stock</b>
                <p className="text-[12px] text-slate-500">Type what is physically there, in pairs (0.5 = one lens). Each difference goes to the movement log.</p>
                <div className="grid grid-cols-3 gap-2">
                  {[["running", "Running"], ["godown1", "Godown 1"], ["godown2", "Godown 2"]].map(([k, l]) => <label key={k}><span className="block text-[11px] text-slate-500 mb-0.5">{l}</span><input type="number" min="0" step="0.5" className={inp} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>)}
                </div>
                <label><span className="block text-[11px] text-slate-500 mb-0.5">Reason</span><select className={inp} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}><option value="">Choose…</option>{reasons.map((r) => <option key={r}>{r}</option>)}</select></label>
                <label><span className="block text-[11px] text-slate-500 mb-0.5">Note (optional)</span><input className={inp} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value.slice(0, 300) })} /></label>
                <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={() => setF(null)}>Cancel</button><button type="button" className="vw-btn-primary h-9 px-4 rounded-lg text-[13px] font-semibold disabled:opacity-50" disabled={busy || !f.reason} onClick={save}>Save</button></div>
              </div>
            )}
            {rights.mark_na && <button type="button" className={btn} onClick={toggleNA}>{d.status === "na" ? "Mark kept" : "Mark N/A (not kept)"}</button>}
            {d.moves.length > 0 && (
              <div><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Latest movements</div>
                {d.moves.map((m, i) => <div key={i} className="text-[12px] py-1 border-b border-slate-50">{new Date(m.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {m.type.includes("OUT") ? "−" : "+"}{m.pairs} pairs{m.place ? ` · ${m.place}` : ""}{m.reason ? ` · ${m.reason}` : ""}{m.note ? ` (${m.note})` : ""}{m.by ? ` · ${m.by}` : ""}</div>)}
              </div>
            )}
          </div>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}

export function ProductPage() {
  const { id } = useParams({ strict: false });
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) || {};
  const view = search.view || "ov"; // Overview & statistics opens first (manual 21.2)
  const [place, setPlace] = useState("all");
  const [data, setData] = useState(null);
  const [cell, setCell] = useState(null);
  const { confirm, confirmDialog } = useConfirm();
  const isOwner = currentUser()?.role?.name === "admin";
  const canManage = hasPermission("MANAGE_PRODUCTS");

  const load = () => productApi.stockMatrix(id, place === "list" ? "all" : place).then((r) => setData(r.data)).catch((e) => notify.error(e.message || "Could not load the product."));
  useEffect(() => { setData(null); load(); }, [id, place]); // eslint-disable-line react-hooks/exhaustive-deps
  const setView = (v) => navigate({ to: "/products/$id", params: { id }, search: { view: v } });

  const toggleActive = async () => {
    const off = data.product.is_active;
    if (off && !(await confirm("This range disappears from the shops' app and New Order at once. Stock and history stay.", { title: "Remove this product range?", acceptLabel: "Remove", danger: true }))) return;
    try { await productApi.updateProduct(id, { is_active: !off }); notify.success(off ? "Product removed" : "Product brought back"); load(); }
    catch (e) { notify.error(e.message || "Could not save."); }
  };

  const grid = useMemo(() => {
    if (!data) return null;
    const m = new Map(data.cells.map((c) => [`${Number(c.sph)}|${c.col}`, c]));
    return data.rows.map((sph) => ({ sph, cells: data.cols.map((col) => m.get(`${sph}|${col}`) || null) }));
  }, [data]);

  if (!data) return <div className="vw-card p-10 text-center text-slate-400 mt-2"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>;
  const p = data.product;
  const B = data.boxes;

  return (
    <>
      <div className="text-[12px] text-slate-500 mb-2 mt-1"><Link to="/products" className="hover:text-blue-600">Products</Link> › {p.name}</div>
      <div className="flex flex-wrap gap-2 mb-2">
        {[["ov", "Overview & statistics"], ["mx", "Matrix & stock"]].map(([k, l]) => <button key={k} type="button" onClick={() => setView(k)} className={`h-9 px-4 rounded-full text-[13px] font-semibold border ${view === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>{l}</button>)}
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        {data.ranges.map((r) => <button key={r._id} type="button" onClick={() => navigate({ to: "/products/$id", params: { id: String(r._id) }, search: { view } })} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border ${String(r._id) === String(id) ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"} ${r.is_active ? "" : "opacity-60"}`}>{r.label}</button>)}
      </div>

      <div className="vw-card p-4 mb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/products" className="w-9 h-9 rounded-xl flex items-center justify-center border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 shrink-0" aria-label="Back to Products"><ArrowLeft size={16} /></Link>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">{p.name} {p.range}</h1>
            <p className="text-[12px] text-slate-500">{[lensTypeLabel(p.lens_type), p.item_code || "No item code yet", p.range_code, p.code].filter(Boolean).join(" · ")}{p.is_active ? "" : " · Removed"}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && <button type="button" onClick={toggleActive} className={`h-9 px-3.5 rounded-lg border text-[13px] font-semibold bg-white ${p.is_active ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`}>{p.is_active ? "Remove product" : "Bring it back"}</button>}
          {canManage && <Link to={`/products/${id}/edit`} className={`${btn} inline-flex items-center gap-1.5`}><Edit size={14} />Edit Product Details</Link>}
        </div>
      </div>

      {view === "ov" ? (
        <RangeOverview id={id} />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
            {[["Pairs free", B.pairs_free, ""], ["Available", B.available, "text-emerald-700"], [`Low (${data.low_at} or fewer)`, B.low, "text-amber-700"], ["Sold out (kept, none left)", B.sold_out, "text-rose-600"], ["N/A (not kept)", B.na, "text-slate-500"]].map(([l, v, c]) => (
              <div key={l} className="vw-card p-4"><div className="text-[12px] text-slate-500">{l}</div><div className={`text-2xl font-bold ${c}`}>{Number(v).toLocaleString("en-IN")}</div></div>
            ))}
          </div>
          <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
            <div className="p-3 flex flex-wrap items-center gap-2 border-b border-slate-100">
              <b className="text-[13px] mr-2">Power matrix</b>
              {PLACES.map(([k, l]) => <button key={k} type="button" onClick={() => setPlace(k)} className={`h-8 px-3 rounded-full text-[12px] font-semibold border ${place === k ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>{l}</button>)}
              <span className="flex-1" />
              {isOwner && <span className="text-[12px] text-slate-500">N/A is marked by the Super Masters &amp; N/A person (set in Access)</span>}
            </div>
            <div className="px-3 pt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">{Object.entries(STATUS_LABEL).map(([k, l]) => <span key={k} className="inline-flex items-center gap-1"><span className={`w-3 h-3 rounded border ${TONE[k]}`} />{l}</span>)}<span>Click a power to see its stock in each place{data.rights.correct ? " and correct it" : ""}.</span></div>
            {place === "list" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]"><thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-3 py-2">Power</th><th className="px-3 py-2 text-right">Running</th><th className="px-3 py-2 text-right">Godown 1</th><th className="px-3 py-2 text-right">Godown 2</th><th className="px-3 py-2">Status</th></tr></thead>
                  <tbody className="divide-y divide-slate-50">{data.cells.map((c) => <tr key={c.key} className="hover:bg-slate-50 cursor-pointer" onClick={() => setCell(c)}><td className="px-3 py-2 font-mono text-[12px]">{powerText(c)}</td><td className="px-3 py-2 text-right">{c.running}</td><td className="px-3 py-2 text-right">{c.godown1}</td><td className="px-3 py-2 text-right">{c.godown2}</td><td className="px-3 py-2"><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${TONE[c.status]}`}>{STATUS_LABEL[c.status]}</span></td></tr>)}</tbody></table>
              </div>
            ) : (
              <div className="overflow-auto max-h-[70vh] p-3">
                <table className="text-[12px] border-separate" style={{ borderSpacing: 3 }}>
                  <thead><tr><th className="sticky left-0 top-0 bg-white px-2 text-slate-500 text-[11px]">SPH \ {data.axis_label}</th>{data.cols.map((c) => <th key={c} className="sticky top-0 bg-white px-1 text-slate-500 font-semibold whitespace-nowrap">{c}</th>)}<th className="sticky top-0 bg-white px-2 text-slate-500">Total</th></tr></thead>
                  <tbody>
                    {grid.map((row) => (
                      <tr key={row.sph}>
                        <th className="sticky left-0 bg-white px-2 text-right font-mono text-slate-600 whitespace-nowrap">{sgn(row.sph)}</th>
                        {row.cells.map((c, i) => c ? (
                          <td key={i} onClick={() => setCell(c)} className={`min-w-[44px] h-8 text-center rounded-md border cursor-pointer hover:ring-2 hover:ring-blue-300 ${TONE[c.status]} ${c.counting ? "outline outline-1 outline-blue-300" : ""}`} title={`${powerText(c)} · ${STATUS_LABEL[c.status]}`}>{c.status === "na" ? "N/A" : c.pairs}</td>
                        ) : <td key={i} />)}
                        <td className="px-2 text-right font-bold">{row.cells.reduce((a, c) => a + (c && c.status !== "na" ? c.pairs : 0), 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!grid.length && <div className="py-8 text-center text-slate-500">This range has no powers yet.</div>}
              </div>
            )}
          </div>
        </>
      )}
      {cell && <PowerPanel productId={id} cell={cell} rights={data.rights} reasons={data.reasons} onClose={() => setCell(null)} onChanged={load} />}
      {confirmDialog}
    </>
  );
}
