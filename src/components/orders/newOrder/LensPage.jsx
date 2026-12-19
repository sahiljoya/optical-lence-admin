import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Grid3x3 } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { FindMyLens } from "./FindMyLens";
import { lensBreakdown, niceLabel } from "./lib";

// The lens page in New Order (as in the app, manual 18): the lens, "Order by power (parcel)" for
// this lens only, and its ranges, each with how many powers are in stock, this shop's price, and
// Parcel / Bulk (both open the Order Entry Matrix). RX lenses are made at the lab: no matrix.

export function LensPage({ shop, productId, seesMoney, onBack, onAdd, onMatrix }) {
  const [lens, setLens] = useState(null);

  useEffect(() => {
    let alive = true;
    setLens(null);
    orderApi.newOrderLens(shop._id, productId).then((r) => { if (alive) setLens(r.data); }).catch((e) => { notify.error(e.message || "Could not open the lens."); onBack(); });
    return () => { alive = false; };
  }, [shop._id, productId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lens) return <div className="py-8 text-center text-slate-400 text-[13px]"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading the lens…</div>;
  const ids = lens.ranges.filter((r) => r.can_order).map((r) => String(r.product_id));
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button type="button" onClick={onBack} className="text-[13px] font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"><ArrowLeft size={14} /> Back</button>
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{lens.rx ? "RX · made at the lab" : lensBreakdown(lens).split(" · ")[0]}</span>
      </div>
      <div className="flex items-start gap-3.5">
        {lens.brand_image ? <img src={lens.brand_image} alt="" className="w-20 h-20 rounded-xl object-cover border border-slate-200" /> : <span className="w-20 h-20 rounded-xl bg-slate-100 border border-slate-200" />}
        <div className="min-w-0">
          <h4 className="text-[16px] font-bold text-slate-900">{lens.name}</h4>
          <div className="text-[12px] text-slate-500">{lens.brand} · {lensBreakdown(lens)}</div>
          {lens.short && <span className="inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">{lens.short}</span>}
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100">
        <h4 className="font-bold text-slate-800 text-[14px] mb-3">Order by power (parcel)</h4>
        {ids.length ? (
          <FindMyLens key={lens.key} shop={shop} seesMoney={seesMoney} onAdd={onAdd} fixedLens={{ lt: lens.lt, productIds: ids }} />
        ) : (
          <div className="rounded-lg p-3 bg-amber-50 text-amber-900 text-[13px]">No range of this lens can be ordered for this shop.</div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100">
        <h4 className="font-bold text-slate-800 text-[14px] mb-3">Ranges</h4>
        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
          {lens.ranges.map((r) => (
            <div key={r.product_id} className={`flex flex-col sm:flex-row sm:items-center gap-2 p-3 ${String(r.product_id) === String(lens.selected) ? "bg-blue-50" : ""}`}>
              <div className="flex-1 min-w-0">
                <b className="block text-[14px] font-mono text-slate-900">{niceLabel(r.range_label)}</b>
                <small className="block text-[12px] text-slate-500">
                  {r.read}{r.diameter ? ` · ${r.diameter} mm` : ""}{lens.rx ? "" : ` · ${r.in_stock} of ${r.kept} powers in stock`}{seesMoney ? ` · ${r.price_per_pair != null ? `${inr(r.price_per_pair)} a pair` : "Price on request"}` : ""}
                </small>
                {r.blocked && <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">{r.blocked}</span>}
              </div>
              {!lens.rx && (
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => onMatrix("parcel", r.product_id, lens.lt)} className="vw-btn-primary h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5"><Grid3x3 size={14} /> Parcel</button>
                  <button type="button" onClick={() => onMatrix("bulk", r.product_id, lens.lt)} className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold inline-flex items-center gap-1.5"><Grid3x3 size={14} /> Bulk</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
