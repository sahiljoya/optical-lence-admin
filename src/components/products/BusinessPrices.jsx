import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { priceListApi } from "@/services/priceListApi";
// Grade prices of one product for each business (client, 25 Nov 2026): Rajat's and Rahul's
// businesses keep their own four lists — 2 businesses × 4 grades = 8 prices. Every price is PER
// PAIR (half a pair = one lens = half the price). A blank box means "Price on request": the shop
// sees that instead of a price; nothing is guessed from another grade.
import { PRICE_GRADES } from "@/lib/terms";
import { businessLabel } from "@/lib/roles";

export const BUSINESSES = ["Arsh Optical", "Sunshine Optical"];
const GRADE_KEYS = ["courier", "stock_a", "stock_a_plus", "stock_platinum"];

// The product's business_prices, or its older shared tier_prices for both businesses.
export const initialBusinessPrices = (product) => {
  const out = {};
  BUSINESSES.forEach((b) => {
    const src = product?.business_prices?.[b] || product?.tier_prices || {};
    out[b] = Object.fromEntries(GRADE_KEYS.map((k) => [k, Number(src[k]) > 0 ? Number(src[k]) : ""]));
  });
  return out;
};

// What the save sends: numbers, blank → null; tier_prices follows the first business (older reports).
export const pricesPayload = (bp) => {
  const business_prices = Object.fromEntries(BUSINESSES.map((b) => [b, Object.fromEntries(GRADE_KEYS.map((k) => [k, Number(bp?.[b]?.[k]) > 0 ? Number(bp[b][k]) : null]))]));
  return { business_prices, tier_prices: business_prices[BUSINESSES[0]] };
};

const label = (k) => PRICE_GRADES.find((g) => g.value === k)?.label || k;

export function BusinessPrices({ value, onChange }) {
  // Manual 20: main prices change only for owners and "Edit the main price list", after unlocking
  // on the Main Price List page. Everyone else sees them read-only (the server checks it too).
  const [editable, setEditable] = useState(null);
  useEffect(() => {
    priceListApi.overview().then((r) => setEditable(!!r.data?.can_edit_main && !!r.data?.unlocked_until && new Date(r.data.unlocked_until) > new Date())).catch(() => setEditable(false));
  }, []);
  const ro = editable !== true;
  const set = (b, k, v) => { if (!ro) onChange({ ...value, [b]: { ...value[b], [k]: v.replace(/[^\d.]/g, "") } }); };
  const copyFirst = () => onChange({ ...value, [BUSINESSES[1]]: { ...value[BUSINESSES[0]] } });
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-[11px] sm:text-xs font-bold text-slate-700 uppercase tracking-wider">Grade prices (per pair ₹)</span>
        {!ro && <button type="button" onClick={copyFirst} className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer">Copy {BUSINESSES[0]} prices to {BUSINESSES[1]}</button>}
      </div>
      <p className="text-[11px] text-slate-500 mb-3">Each business has its own lists. Half a pair (one lens) costs half. Leave a box empty for "Price on request".</p>
      {ro && editable !== null && <p className="text-[12px] text-amber-800 bg-amber-50 rounded-lg px-3 py-2 mb-3">Read-only. Main prices are changed by owners and people given “Edit the main price list”, after unlocking on <Link to="/price-lists" search={{ page: "main" }} className="font-semibold underline">Price List Management › Main Price List</Link>. A new product saved now gets no prices (Price on request).</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[12px]" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr className="text-slate-500">
              <th className="text-left font-semibold pb-1.5 pr-2">Business</th>
              {GRADE_KEYS.map((k) => <th key={k} className="text-left font-semibold pb-1.5 px-1">{label(k)}</th>)}
            </tr>
          </thead>
          <tbody>
            {BUSINESSES.map((b) => (
              <tr key={b}>
                <td className="py-1 pr-2 font-semibold text-slate-700 whitespace-nowrap">{businessLabel(b)}</td>
                {GRADE_KEYS.map((k) => (
                  <td key={k} className="py-1 px-1">
                    <input inputMode="decimal" readOnly={ro} value={value?.[b]?.[k] ?? ""} onChange={(e) => set(b, k, e.target.value)} placeholder="On request" aria-label={`${businessLabel(b)} ${label(k)} price per pair`}
                      className="w-full h-8 sm:h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-emerald-500 placeholder:font-normal placeholder:text-slate-400" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
