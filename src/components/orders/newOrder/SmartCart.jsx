import { Fragment, useState } from "react";
import { ShoppingCart, Trash2, AlertTriangle, CheckCircle2, Loader2, Printer } from "lucide-react";
import { inr } from "@/lib/format";
import { KIND_LABEL, isEye, miniGrid, powerText, pw, splitGroup, sumPairs, niceLabel } from "./lib";

// The Smart Cart (manual 18.4, 18.5): Parcel and Bulk (stock order) kept apart, each placed as its own
// order. Matrix lines show one row per range (Show powers, Edit grid, Save for later, Remove);
// single lines one by one (quantity, Price, short line: Order N / Save for later / Remove). View
// List / Matrix; Print cart; the shop's reference and a Note for this order. Placing never fails for
// stock: what is not in stock goes to the shop's Saved for later list (client answer Q-1).

const Seg = ({ items, value, onChange }) => (
  <div className="inline-flex rounded-full border border-slate-200 bg-white p-0.5">
    {items.map(([k, l]) => (
      <button key={k} type="button" onClick={() => onChange(k)} className={`h-7 px-3 rounded-full text-[12px] font-semibold ${value === k ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{l}</button>
    ))}
  </div>
);

export function MiniMatrix({ lines }) {
  const g = miniGrid(lines);
  return (
    <div className="overflow-auto max-h-[260px] mt-1.5">
      <table className="text-[11px] font-mono border-collapse">
        <thead><tr><th className="border border-slate-200 bg-slate-50 px-1.5 py-0.5">{g.byAdd ? "SPH \\ ADD" : "SPH \\ CYL"}</th>{g.cols.map((c) => <th key={c} className="border border-slate-200 bg-slate-50 px-1.5 py-0.5">{pw(c)}</th>)}<th className="border border-slate-200 bg-slate-50 px-1.5 py-0.5">Total</th></tr></thead>
        <tbody>
          {g.rows.map((r) => {
            let t = 0;
            return (
              <tr key={r.key}>
                <th className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-right whitespace-nowrap">{r.label}</th>
                {g.cols.map((c) => { const v = g.qty(r.key, c); t += v; return <td key={c} className={`border border-slate-200 px-1.5 py-0.5 text-right ${v ? "bg-blue-100 font-bold" : ""}`}>{v || ""}</td>; })}
                <td className="border border-slate-200 px-1.5 py-0.5 text-right font-bold">{t || ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const ShortNote = ({ l, li, onQty, onRemove, onSaveShort }) => {
  const avail = isEye(l) ? li.available : li.available / 2;
  return (
    <div className="mt-1.5 rounded-lg p-2 bg-amber-50 text-amber-900 text-[12px] flex gap-1.5 items-start">
      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
      <span>{l.matrix ? <b>{powerText(l)}: </b> : null}You entered {l.qty}; {avail} available.{" "}
        <button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => (avail > 0 ? onQty(l.key, avail) : onRemove([l.key]))}>{avail > 0 ? `Order ${avail}` : "Remove"}</button>
        {onSaveShort && <>{" · "}<button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => onSaveShort(l, avail)}>Save for later</button></>}
        {avail > 0 && <> · <button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => onRemove([l.key])}>Remove</button></>}
      </span>
    </div>
  );
};

export function SmartCart({ shop, lines, info, errors, seesMoney, view, onView, onPrint, onQty, onRemove, onEditGrid, onLater, onSaveShort, onPrice, onPlace, placing, customerRef, onRef, note, onNote, recordedAs, blocked }) {
  const [openRows, setOpenRows] = useState({});
  const total = sumPairs(lines);

  const group = (kind) => {
    const L = lines.filter((l) => l.kind === kind);
    if (!L.length) return null;
    const inf = info[kind] || {};
    const liOf = (l) => inf.byKey?.[l.key];
    const { ranges, singles } = splitGroup(L);
    const shortN = L.filter((l) => (liOf(l)?.short || 0) > 0).length;
    return (
      <div key={kind} className="border-t border-slate-100">
        <div className="flex items-center justify-between px-5 pt-3 pb-1">
          <b className="text-[13px] text-slate-800">{KIND_LABEL[kind]}</b>
          <span className="text-[12px] text-slate-500">{sumPairs(L)} pairs{seesMoney && inf.value != null ? ` · ${inr(inf.value)} + GST` : ""}</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {ranges.map((r) => {
            const rk = `${kind}|${r.product_id}`;
            const val = r.lines.reduce((a, l) => a + (liOf(l)?.line_value || 0), 0);
            const shorts = r.lines.filter((l) => (liOf(l)?.short || 0) > 0);
            return (
              <li key={rk} className="px-5 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-800">{r.name}</div>
                    <div className="text-[12px] text-slate-500">range {niceLabel(r.range_label)} · {r.lines.length} power{r.lines.length === 1 ? "" : "s"} · <b className="text-slate-700">{sumPairs(r.lines)} pairs</b>{shorts.length ? <span className="text-amber-700"> · {shorts.length} short now, below</span> : null}</div>
                  </div>
                  {seesMoney && inf.byKey && <b className="text-[12px] text-slate-800 shrink-0">{inr(val)}</b>}
                </div>
                {openRows[rk] && view !== "matrix" && <div className="text-[12px] text-slate-500 mt-1 leading-relaxed">{r.lines.map((l) => `${powerText(l)} × ${l.qty}`).join(" · ")}</div>}
                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-[12px]">
                  {view !== "matrix" && <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => setOpenRows((o) => ({ ...o, [rk]: !o[rk] }))}>{openRows[rk] ? "Hide powers" : "Show powers"}</button>}
                  <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => onEditGrid(kind, r)}>Edit grid</button>
                  {onLater && <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => onLater(kind, r)}>Save for later</button>}
                  <button type="button" className="font-semibold text-rose-600 hover:underline" onClick={() => onRemove(r.lines.map((l) => l.key))}>Remove</button>
                </div>
                {view === "matrix" && <MiniMatrix lines={r.lines} />}
                {shorts.map((l) => <ShortNote key={l.key} l={l} li={liOf(l)} onQty={onQty} onRemove={onRemove} onSaveShort={onSaveShort} />)}
              </li>
            );
          })}
          {singles.map((l) => {
            const li = liOf(l);
            return (
              <li key={l.key} className="px-5 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-800">{l.name}</div>
                    <div className="text-[12px] text-slate-500">{[niceLabel(l.range_label), powerText(l), isEye(l) ? (l.eye === "R" ? "right" : "left") : ""].filter(Boolean).join(" · ")}{l.different_power && <span className="text-amber-700"> · different power</span>}</div>
                  </div>
                  <button type="button" onClick={() => onRemove([l.key])} className="text-slate-400 hover:text-rose-600 shrink-0" aria-label="Remove line"><Trash2 size={14} /></button>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1.5">
                  <label className="flex items-center gap-1.5 text-[12px] text-slate-600">
                    <input value={l.qty} onChange={(e) => onQty(l.key, e.target.value, true)} inputMode="decimal" className="w-14 h-7 px-1.5 border border-slate-200 rounded text-center text-[13px]" aria-label="Quantity" />
                    {isEye(l) ? "lenses" : "pairs"}
                  </label>
                  {seesMoney && li && (
                    <div className="text-right text-[12px]">
                      {li.single_lens ? (
                        <>
                          <div className="text-slate-500">{li.single_lens.lenses < Number(l.qty) ? `${li.single_lens.lenses} with no partner: ` : ""}{inr(li.single_lens.half_price + li.single_lens.lens_premium)}/lens · <b className="text-slate-800">{inr(li.line_value)}</b></div>
                          <div className="text-[11px] text-slate-500" title={li.floor_why}>½ pair {inr(li.single_lens.half_price)} + premium {inr(li.single_lens.lens_premium)}</div>
                        </>
                      ) : <div className="text-slate-500">{li.price_pair < li.normal_pair && <del className="mr-1">{inr(li.normal_pair)}</del>}{inr(li.price_pair)}/pr · <b className="text-slate-800">{inr(li.line_value)}</b></div>}
                      {li.floor != null && <button type="button" onClick={() => onPrice(l, li)} className="text-[11px] font-semibold text-blue-600 hover:underline">Price</button>}
                    </div>
                  )}
                </div>
                {li && li.short > 0 && <ShortNote l={l} li={li} onQty={onQty} onRemove={onRemove} onSaveShort={onSaveShort} />}
              </li>
            );
          })}
        </ul>
        <div className="px-5 pb-3 pt-1 flex flex-col gap-2">
          {seesMoney && (inf.different_power || []).length > 0 && (
            <dl className="text-[12px] grid grid-cols-[1fr_auto] gap-y-0.5">
              {inf.different_power.map((c) => <Fragment key={`${c.name}${c.group}`}><dt className="text-slate-500">Different power charge · {c.name} · {c.pairs} pair{c.pairs === 1 ? "" : "s"} × {inr(c.charge)}</dt><dd className="font-semibold text-slate-800">{inr(c.amount)}</dd></Fragment>)}
            </dl>
          )}
          {inf.over_limit && <div className="rounded-lg p-2.5 bg-amber-50 text-amber-900 text-[12px]">Over the credit limit. The order is saved but waits for Accounts to approve the extra amount.</div>}
          {errors[kind] && <div className="rounded-lg p-2.5 bg-rose-50 text-rose-800 text-[12px]">{errors[kind]}</div>}
          <button type="button" onClick={() => onPlace(kind)} disabled={blocked || !!placing} className="vw-btn-primary w-full h-10 inline-flex items-center justify-center gap-2 text-[13px] font-semibold rounded-lg disabled:opacity-50">
            {placing === kind ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={16} />} Place {kind === "bulk" ? "stock" : "parcel"} order
          </button>
          {shortN > 0 && <p className="text-[12px] text-amber-800 -mt-1">{shortN} line{shortN === 1 ? " is" : "s are"} short now. When you place the order, what is in stock is ordered and the rest goes to the shop’s Saved for later list.</p>}
        </div>
      </div>
    );
  };

  return (
    <div className="vw-card p-0 overflow-hidden shrink-0">
      <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
        <h3 className="font-bold text-slate-800 flex items-center gap-2 min-w-0"><ShoppingCart size={16} className="text-blue-600 shrink-0" /><span className="truncate">Smart Cart{shop ? ` · ${shop.name}` : ""}</span></h3>
        <span className="text-[12px] text-slate-500 shrink-0">{total} pair{total === 1 ? "" : "s"}</span>
      </div>
      {lines.length > 0 && (
        <div className="flex items-center gap-2 px-5 py-2 border-b border-slate-100">
          <span className="text-[12px] text-slate-500">View</span>
          <Seg items={[["list", "List"], ["matrix", "Matrix"]]} value={view} onChange={onView} />
          <span className="flex-1" />
          <button type="button" onClick={onPrint} className="h-7 px-2.5 rounded-lg border border-slate-200 text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"><Printer size={13} /> Print cart</button>
        </div>
      )}
      {!lines.length ? (
        <div className="text-center text-slate-500 text-[13px] py-8 px-5">{shop ? "Nothing added yet." : <>Cart is empty.<br /><span className="text-slate-400">Choose a customer, then shop as in the app.</span></>}</div>
      ) : (
        <div className="max-h-[60vh] overflow-y-auto">{group("parcel")}{group("bulk")}</div>
      )}
      {shop && (
        <div className="px-5 py-3.5 border-t border-slate-100 flex flex-col gap-3">
          {seesMoney && shop.credit && <div className="text-[13px] flex justify-between"><span className="text-slate-500">Credit free</span><b className="text-slate-800">{inr(Math.max(0, shop.credit.free))}</b></div>}
          <label className="block">
            <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Shop’s reference (optional)</span>
            <input value={customerRef} onChange={(e) => onRef(e.target.value.slice(0, 80))} maxLength={80} placeholder="e.g. Mr Verma, job 214" className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-[13px] outline-none focus:border-blue-500" />
          </label>
          <label className="block">
            <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Note for this order (optional)</span>
            <textarea value={note} onChange={(e) => onNote(e.target.value.slice(0, 500))} rows={2} maxLength={500} placeholder="Instructions for this order only, e.g. pack the KT lenses separately" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[13px] outline-none focus:border-blue-500" />
            <small className="text-[11px] text-slate-500">Saved with the order and shown when the order is opened. Not a customer note.</small>
          </label>
          <p className="text-[12px] text-slate-500">As in the app, parcel and bulk are separate orders, each placed on its own. {recordedAs}</p>
        </div>
      )}
    </div>
  );
}
