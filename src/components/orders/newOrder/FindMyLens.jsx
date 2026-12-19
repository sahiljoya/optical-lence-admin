import { useState } from "react";
import { Search, AlertTriangle, Loader2, Minus, Plus } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { lensTypeLabel } from "@/lib/terms";
import { signedPower, formatPower } from "@/lib/power";
import { newKey } from "./lib";

// Parcel order › "Or find one power across all lenses" (manual 18): lens type, then SPH, CYL, and for
// KT and progressive AXIS and ADD; Search Lenses; type the pairs and press Add. Stock is shown in
// pairs (decision Q2.1 A); salespeople without stock rights see only what is available.
// On a lens page (fixedLens: { lt, productIds }) it is "Order by power" of that lens only: the lens
// type is fixed and only the ranges of that lens are searched.

const range = (from, to, step) => { const out = []; for (let v = from; v <= to + 1e-9; v += step) out.push(Math.round(v * 100) / 100); return out; };
const SPHS = range(-20, 20, 0.25);
const CYLS = range(-6, 0, 0.25).reverse();
const ADDS = range(1, 3, 0.25);
const AXES = { KT: [45, 90, 135, 180], PROG: range(5, 180, 5), RX: range(10, 180, 10) };
const LENS_KINDS = [["SV", "Single vision"], ["KT", "KT"], ["PROG", "Progressive"], ["RX", "RX (made at the lab)"]];
const STOCK_TONE = { available: "bg-emerald-50 text-emerald-700 border-emerald-200", low: "bg-amber-50 text-amber-800 border-amber-200", sold_out: "bg-rose-50 text-rose-700 border-rose-200", na: "bg-slate-100 text-slate-500 border-slate-200", made_to_order: "bg-purple-50 text-purple-700 border-purple-200" };
const SOURCE_LABEL = { sub: "Sub price list", grade: "Grade price list" };
const fmt = (v) => (Number(v) === 0 ? "0.00" : signedPower(v));
const pr = (pcs) => Math.floor(Number(pcs) || 0) / 2;

const Seg = ({ items, value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map(([k, l]) => (
      <button key={k} type="button" onClick={() => onChange(k)} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border transition-colors ${value === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}>{l}</button>
    ))}
  </div>
);
const Lbl = ({ children }) => <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">{children}</span>;
const Sel = ({ value, onChange, options, label }) => (
  <label className="block"><Lbl>{label}</Lbl>
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px] font-mono">
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  </label>
);

export function FindMyLens({ shop, seesMoney, onAdd, fixedLens = null }) {
  const [kind, setKind] = useState(fixedLens ? fixedLens.lt : "SV");
  const [eye, setEye] = useState("P");
  const [pw, setPw] = useState({ sph: 0, cyl: 0, axis: 90, add: 2 });
  const [found, setFound] = useState(null);
  const [searching, setSearching] = useState(false);
  const [qty, setQty] = useState({});
  const oneEye = (kind === "PROG" || kind === "RX") && eye !== "P";

  const search = async () => {
    setSearching(true);
    try {
      const body = { customerId: shop._id, lens_type: kind, sph: pw.sph, cyl: pw.cyl, ...(kind !== "SV" ? { add: pw.add, axis: pw.cyl ? pw.axis : null } : {}), ...(fixedLens ? { productIds: fixedLens.productIds } : {}) };
      const r = await orderApi.newOrderLenses(body);
      setFound(r.data);
      setQty({});
    } catch (e) {
      notify.error(e.message || "Lens search failed");
    } finally {
      setSearching(false);
    }
  };

  const add = (r, i) => {
    const q = Number(qty[i] ?? 1);
    const ok = oneEye ? Number.isInteger(q) && q > 0 : q > 0 && Number.isInteger(q * 2);
    if (!ok) return notify.warning(oneEye ? "Type whole lenses for one eye." : "Pairs can be 0.5, 1, 1.5… (0.5 = one lens).");
    onAdd({ key: newKey("p"), kind: "parcel", product_id: String(r.product_id), name: r.name, range_label: r.range_label, lens_type: r.lens_type, sph: r.power.sph, cyl: r.power.cyl ?? 0, axis: r.power.axis ?? null, add: r.power.add ?? null, eye: oneEye ? eye : null, qty: q, matrix: false, price_pair: null, different_power: !!r.different_power });
    notify.success(`Added ${q} ${oneEye ? "lens" : "pair"}${q === 1 ? "" : "s"} · ${r.name}`);
  };

  const stockText = (s) => (s.running !== undefined
    ? `${pr(s.free)} pairs free · running ${pr(s.running)}${s.godown1 ? ` · Godown 1 ${pr(s.godown1)}` : ""}${s.godown2 ? ` · Godown 2 ${pr(s.godown2)}` : ""}`
    : `${pr(s.free)} pairs available`);

  return (
    <div>
      {!fixedLens && <Seg items={LENS_KINDS} value={kind} onChange={(k) => { setKind(k); setFound(null); if (k === "KT") setPw((p) => ({ ...p, axis: 90 })); if (k !== "PROG" && k !== "RX") setEye("P"); }} />}
      {(kind === "PROG" || kind === "RX") && <div className="mt-2.5"><Seg items={[["P", "Pair"], ["R", "Right eye only"], ["L", "Left eye only"]]} value={eye} onChange={setEye} /></div>}
      <div className={`grid gap-3 mt-4 ${kind === "SV" ? "grid-cols-2 max-w-md" : "grid-cols-2 sm:grid-cols-4"}`}>
        <Sel label="SPH" value={pw.sph} onChange={(v) => { setPw((p) => ({ ...p, sph: v })); setFound(null); }} options={SPHS.map((v) => [v, fmt(v)])} />
        <Sel label="CYL" value={pw.cyl} onChange={(v) => { setPw((p) => ({ ...p, cyl: v, axis: p.axis || 90 })); setFound(null); }} options={CYLS.map((v) => [v, fmt(v)])} />
        {kind !== "SV" && (pw.cyl ? (
          <Sel label="AXIS" value={(AXES[kind] || AXES.PROG).includes(pw.axis) ? pw.axis : 90} onChange={(v) => { setPw((p) => ({ ...p, axis: v })); setFound(null); }} options={(AXES[kind] || AXES.PROG).map((v) => [v, `${v}°`])} />
        ) : <div><Lbl>AXIS</Lbl><div className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 text-[13px] flex items-center">No CYL</div></div>)}
        {kind !== "SV" && <Sel label="ADD" value={pw.add} onChange={(v) => { setPw((p) => ({ ...p, add: v })); setFound(null); }} options={ADDS.map((v) => [v, fmt(v)])} />}
      </div>
      <p className="text-[12px] text-slate-500 mt-3">Powers move in 0.25 steps. KT is stocked at 45°, 90°, 135° and 180°; progressive in 5° steps; RX in 10° steps.</p>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-3">
        <button type="button" onClick={search} disabled={searching} className="vw-btn-primary h-10 px-6 min-w-[200px] inline-flex items-center justify-center gap-2 text-[13px] font-semibold rounded-lg">
          {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} {fixedLens ? "Find this power" : "Search Lenses"}
        </button>
        <span className="text-[12px] text-slate-500">{fixedLens ? "The range of this lens that makes the power, with this shop’s price." : "Every lens that makes this exact power, with this shop’s price and stock."}</span>
      </div>
      {found && (found.list.length === 0 ? (
        <div className="mt-4 rounded-lg p-3 bg-amber-50 text-amber-900 text-[13px] flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" />
          {fixedLens ? "This lens does not make this power. Try Parcel order to see other lenses that do." : found.lens_type === "RX" ? "No RX lens in the price list makes this power. It goes as an RX request: the shop sends it from the app, and staff quote it in Orders › RX requests." : "No lens in the catalogue makes this power. Try the RX lens type, or send it as an RX request to the lab."}
        </div>
      ) : (
        <div className="mt-4 border border-slate-200 rounded-xl divide-y divide-slate-100">
          {found.near && <div className="px-3 py-2 text-[12px] bg-amber-50 text-amber-900">No lens makes this exact power. These are 0.25 or 0.50 away in sphere: check with the shop before adding.</div>}
          {found.list.map((r, i) => (
            <div key={`${r.product_id}-${i}`} className="flex flex-col sm:flex-row sm:items-start gap-3 p-3">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                {r.brand_image ? <img src={r.brand_image} alt="" className="w-11 h-11 rounded-md object-cover border border-slate-200 shrink-0" /> : <span className="w-11 h-11 rounded-md bg-slate-100 border border-slate-200 shrink-0" />}
                <div className="min-w-0">
                  <div className="font-semibold text-[14px] text-slate-900">{r.name}</div>
                  <div className="text-[12px] text-slate-500">
                    {[lensTypeLabel(r.lens_type, ""), r.range_label ? `range ${r.range_label}` : "", r.stock_grade ? `stock grade ${r.stock_grade}` : ""].filter(Boolean).join(" · ")}
                    {r.different_power && <span className="text-amber-700 font-semibold"> · Different power: {formatPower(r.power)}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STOCK_TONE[r.status]}`}>● {r.status_label}</span>
                    {r.stock && r.status !== "na" && <span className="text-[12px] text-slate-500">{stockText(r.stock)}</span>}
                    {r.blocked && r.status !== "sold_out" && r.status !== "na" && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">{r.blocked}</span>}
                  </div>
                </div>
              </div>
              <div className="sm:text-right shrink-0">
                {seesMoney && r.price_per_pair != null && <><div className="font-bold text-slate-900">{inr(r.price_per_pair)}<span className="text-[11px] font-normal text-slate-500">/pair</span></div><div className="text-[11px] text-slate-500">{SOURCE_LABEL[r.price_source] || ""}</div></>}
                <div className="flex items-center gap-2 mt-1.5 sm:justify-end">
                  <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
                    <button type="button" className="w-8 h-8 flex items-center justify-center hover:bg-slate-50" aria-label="Less" onClick={() => setQty((q) => ({ ...q, [i]: Math.max(oneEye ? 1 : 0.5, Number(q[i] ?? 1) - (oneEye ? 1 : 0.5)) }))}><Minus size={13} /></button>
                    <input value={qty[i] ?? 1} onChange={(e) => setQty((q) => ({ ...q, [i]: e.target.value }))} inputMode="decimal" className="w-12 h-8 text-center text-[13px] border-x border-slate-200 outline-none" aria-label="Quantity" />
                    <button type="button" className="w-8 h-8 flex items-center justify-center hover:bg-slate-50" aria-label="More" onClick={() => setQty((q) => ({ ...q, [i]: Number(q[i] ?? 1) + (oneEye ? 1 : 0.5) }))}><Plus size={13} /></button>
                  </div>
                  <button type="button" disabled={!r.can_add} title={r.blocked} onClick={() => add(r, i)} className="vw-btn-primary h-8 px-3.5 text-[12px] font-semibold rounded-lg disabled:opacity-45 disabled:cursor-not-allowed">Add</button>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{oneEye ? `${eye === "R" ? "right" : "left"} lenses` : "pairs · 0.5 = one lens"}</div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
