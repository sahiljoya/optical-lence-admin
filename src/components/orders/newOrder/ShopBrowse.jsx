import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Tag, List, Search, Loader2, Grid3x3 } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { lensBreakdown, niceLabel, searchLenses } from "./lib";

// New Order: the app's other ways to shop (manual 18, 18.7). Shop by brand (brand → its lenses →
// the lens page), Shop by range (lens type → range codes in groups → the lenses of a range, with
// Parcel and Bulk, both opening the Order Entry Matrix) and Search (full product names, every word
// in any order, short forms). Each lens shows this shop's price; city exclusives of others are hidden.

const LT = [["SV", "Single vision"], ["KT", "KT"], ["PROG", "Progressive"]];
const LT_NAME = { SV: "Single vision", KT: "KT", PROG: "Progressive" };

const Seg = ({ items, value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map(([k, l]) => (
      <button key={k} type="button" onClick={() => onChange(k)} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border transition-colors ${value === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}>{l}</button>
    ))}
  </div>
);
const Thumb = ({ src, size = "w-11 h-11" }) => (src ? <img src={src} alt="" className={`${size} rounded-lg object-cover border border-slate-200 shrink-0`} /> : <span className={`${size} rounded-lg bg-slate-100 border border-slate-200 shrink-0`} />);
const Empty = ({ title, sub }) => (
  <div className="py-8 text-center">
    <div className="text-[14px] font-semibold text-slate-700">{title}</div>
    {sub && <div className="text-[12px] text-slate-500 mt-1">{sub}</div>}
  </div>
);

// One lens per row: picture, full name, breakdown, ranges, lowest price. Click opens the lens page.
export function LensRows({ lenses, seesMoney, onOpen }) {
  if (!lenses.length) return <Empty title="No lens found" sub="Try other words (a brand, KT, Progressive, Blue Cut Green, 1.56, 65 mm…), or Shop by range." />;
  return (
    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
      {lenses.map((g) => (
        <button key={g.key} type="button" onClick={() => onOpen(g.ranges[0].product_id)} className="w-full flex items-center gap-3 p-3 text-left hover:bg-slate-50">
          <Thumb src={g.brand_image} />
          <span className="min-w-0 flex-1">
            <b className="block text-[14px] text-slate-900">{g.name}</b>
            <small className="block text-[12px] text-slate-500">
              {lensBreakdown(g)}{g.rx ? " · made at the lab" : ""} · {g.ranges.length} range{g.ranges.length === 1 ? "" : "s"}: {g.ranges.slice(0, 4).map((r) => niceLabel(r.range_label)).join(", ")}{g.ranges.length > 4 ? "…" : ""}
              {seesMoney ? ` · from ${g.price_from != null ? inr(g.price_from) : "price on request"}` : ""}
            </small>
            {g.short && <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">Short status: only first-grade lenses are supplied</span>}
          </span>
          <ChevronRight size={16} className="text-slate-400 shrink-0" />
        </button>
      ))}
    </div>
  );
}

// Shop by brand: brand tiles, then the lenses of the brand.
export function ShopByBrand({ lenses, seesMoney, onOpen }) {
  const [brand, setBrand] = useState("");
  const brands = useMemo(() => {
    const m = new Map();
    (lenses || []).forEach((g) => {
      const b = g.brand || "Other";
      if (!m.has(b)) m.set(b, { brand: b, image: g.brand_image, n: 0 });
      const x = m.get(b);
      x.n++;
      if (!x.image && g.brand_image) x.image = g.brand_image;
    });
    return [...m.values()].sort((a, b) => a.brand.localeCompare(b.brand));
  }, [lenses]);
  if (!lenses) return <div className="py-6 text-center text-slate-400 text-[13px]"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading the lenses…</div>;
  if (!brand) {
    return (
      <div>
        <h4 className="font-bold text-slate-800 text-[14px] flex items-center gap-2 mb-3"><Tag size={15} className="text-blue-600" /> Shop by brand</h4>
        {!brands.length ? <Empty title="No lens for this shop" /> : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
            {brands.map((b) => (
              <button key={b.brand} type="button" onClick={() => setBrand(b.brand)} className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 text-left hover:bg-blue-50 hover:border-blue-300">
                <Thumb src={b.image} size="w-10 h-10" />
                <span className="min-w-0"><b className="block text-[13px] text-slate-900 truncate">{b.brand}</b><small className="text-[12px] text-slate-500">{b.n} lens series</small></span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-bold text-slate-800 text-[14px] flex items-center gap-2"><Tag size={15} className="text-blue-600" /> {brand}</h4>
        <button type="button" onClick={() => setBrand("")} className="text-[13px] font-semibold text-blue-600 hover:underline">All brands</button>
      </div>
      <LensRows lenses={lenses.filter((g) => (g.brand || "Other") === brand)} seesMoney={seesMoney} onOpen={onOpen} />
    </div>
  );
}

// Search (18.7): every word, any order, against the full name and its breakdown.
export function SearchView({ lenses, q, seesMoney, onOpen }) {
  const hits = useMemo(() => searchLenses(lenses, q), [lenses, q]);
  return (
    <div>
      <h4 className="font-bold text-slate-800 text-[14px] flex items-center gap-2"><Search size={15} className="text-blue-600" /> Search · “{q}”</h4>
      <p className="text-[12px] text-slate-500 mt-0.5 mb-3">Every word is matched, in any order, against the full product name from the master (brand, coating, base, lens type Single vision / KT / Progressive, index, mm and ranges); names starting with what you typed come first. Short forms work: BC blue cut, PC poly, PG photo grey, HC hard coat, V2 progressive, LRB, DC double coat.</p>
      {!lenses ? <div className="py-6 text-center text-slate-400 text-[13px]"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading the lenses…</div> : (
        <>
          <LensRows lenses={hits.slice(0, 60)} seesMoney={seesMoney} onOpen={onOpen} />
          {hits.length > 60 && <p className="text-[12px] text-slate-500 mt-2">{hits.length - 60} more: add a word to narrow the search.</p>}
        </>
      )}
    </div>
  );
}

// Shop by range: lens type → range codes in groups → the lenses of the range (Parcel / Bulk).
export function ShopByRange({ shop, seesMoney, onMatrix }) {
  const [lt, setLt] = useState("SV");
  const [codes, setCodes] = useState({});
  const [code, setCode] = useState("");
  const [lensesOf, setLensesOf] = useState({});

  useEffect(() => {
    if (codes[lt]) return;
    orderApi.newOrderRanges(shop._id, lt).then((r) => setCodes((m) => ({ ...m, [lt]: r.data }))).catch((e) => notify.error(e.message || "Could not load the ranges."));
  }, [lt, shop._id, codes]);
  const rk = `${lt}|${code}`;
  useEffect(() => {
    if (!code || lensesOf[rk]) return;
    orderApi.newOrderRange(shop._id, lt, code).then((r) => setLensesOf((m) => ({ ...m, [rk]: r.data }))).catch((e) => notify.error(e.message || "Could not load the range."));
  }, [code, lt, rk, shop._id, lensesOf]);

  const data = codes[lt];
  if (code) {
    const R = lensesOf[rk];
    return (
      <div>
        <div className="flex items-center justify-between mb-1">
          <h4 className="font-bold text-slate-800 text-[14px] flex items-center gap-2"><List size={15} className="text-blue-600" /> Range {niceLabel(code)} · {LT_NAME[lt]}</h4>
          <button type="button" onClick={() => setCode("")} className="text-[13px] font-semibold text-blue-600 hover:underline">All ranges</button>
        </div>
        {R?.read && <p className="text-[12px] text-slate-500 mb-3">{R.read} · {R.group}</p>}
        {!R ? <div className="py-6 text-center text-slate-400 text-[13px]"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading the range…</div> : !R.list.length ? <Empty title="No lens makes this range for this shop" /> : (
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
            {R.list.map((x) => (
              <div key={x.product_id} className="flex flex-col sm:flex-row sm:items-center gap-3 p-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Thumb src={x.brand_image} />
                  <div className="min-w-0">
                    <b className="block text-[14px] text-slate-900">{x.name}</b>
                    <small className="block text-[12px] text-slate-500">{x.read}{x.diameter ? ` · ${x.diameter} mm` : ""} · {x.in_stock} of {x.kept} powers in stock{seesMoney ? ` · ${x.price_per_pair != null ? `${inr(x.price_per_pair)} a pair` : "Price on request"}` : ""}</small>
                    {x.blocked && <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">{x.blocked}</span>}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => onMatrix("parcel", x.product_id, x.lt)} className="vw-btn-primary h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5"><Grid3x3 size={14} /> Parcel</button>
                  <button type="button" onClick={() => onMatrix("bulk", x.product_id, x.lt)} className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold inline-flex items-center gap-1.5"><Grid3x3 size={14} /> Bulk</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div>
      <h4 className="font-bold text-slate-800 text-[14px] flex items-center gap-2 mb-3"><List size={15} className="text-blue-600" /> Shop by range</h4>
      <Seg items={LT} value={lt} onChange={(v) => { setLt(v); setCode(""); }} />
      {!data ? <div className="py-6 text-center text-slate-400 text-[13px]"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading the ranges…</div> : !data.groups.length ? <Empty title="No range" /> : data.groups.map((g) => (
        <div key={g.name} className="mt-4">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">{g.name}</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
            {g.ranges.map((r) => (
              <button key={r.code} type="button" onClick={() => setCode(r.code)} title={r.read} className="p-2.5 rounded-xl border border-slate-200 text-left hover:bg-blue-50 hover:border-blue-300">
                <span className="block text-[11px] text-slate-500">Range</span>
                <b className="block text-[16px] font-mono text-slate-900">{niceLabel(r.code)}</b>
                <small className="text-[12px] text-slate-500">{r.lenses} lens{r.lenses === 1 ? "" : "es"}{seesMoney && r.price_from != null ? ` · from ${inr(r.price_from)}` : ""}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
