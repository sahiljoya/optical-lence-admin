import { useEffect, useMemo, useState } from "react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { CheckCircle2, ChevronRight, Download, Info, Loader2, Lock, Plus, Search } from "lucide-react";
import { productApi, brandApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { lensTypeLabel } from "@/lib/terms";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { NewProduct } from "./NewProduct";
import "@/styles/veriwide.css";

// Products (manual 21.1, decisions 30 Nov 2026): every lens Vishal sells. One row per product
// (its permanent item code IT…), with its ranges (Range IDs RG…), pairs free and how many powers
// are ok, low, sold out and N/A over all its ranges. Brand cards show how many lens series each has.
// Click a row: the product page on its first range. Stock itself is under Inventory.
// The Removed tab (simulator) shows the products taken off, with who removed them and why.
const TYPES = [["", "All"], ["SV", "Single vision"], ["KT", "KT"], ["PROG", "Progressive"], ["RX", "RX"]];
const PROD_WHO = "Owners, the purchase reviewer and the sales reviewer create and edit product details (Create product details · Edit product details).";
const dmy = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "");
const STATUS_TONE = { New: "text-blue-700", Stable: "text-slate-700", Growing: "text-emerald-700", Risky: "text-amber-700", Stopped: "text-rose-600" };
const RETURN_LABEL = { "Can Take": "Can take", "Do Not Take": "Do not take", Review: "Review" };
const pill = (cls, txt) => <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${cls}`}>{txt}</span>;

export function ProductsList() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) || {};
  const brand = search.brand || "";
  const type = search.ty || "";
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [brands, setBrands] = useState(null);
  const [images, setImages] = useState({});
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(!!search.new);
  const pager = useShowMore([brand, type, q]);
  const canAdd = hasPermission("MANAGE_PRODUCTS");
  const canExport = hasPermission(["VIEW_PRODUCTS", "VIEW_INVENTORY"]);

  useEffect(() => {
    productApi.productBrands().then((r) => setBrands(r.data)).catch(() => setBrands({ all: 0, list: [] }));
    brandApi.getBrands().then((r) => setImages(Object.fromEntries((r.data || []).map((b) => [String(b.name || "").trim().toLowerCase(), b.image || ""])))).catch(() => {});
  }, []);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => productApi.listProducts({ brand: brand || undefined, type: type && type !== "off" ? type : undefined, show: type === "off" ? "removed" : undefined, q: q.trim() || undefined, limit: pager.limit })
      .then((r) => setData(r.data)).catch((e) => notify.error(e.message || "Could not load products."))
      .finally(() => { setLoading(false); pager.done(); }), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [brand, type, q, pager.limit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (search.new) { setAdding(true); } }, [search.new]);
  // Closing the window also takes ?new=1 out of the address.
  const closeNew = () => { setAdding(false); if (search.new) { navigate({ to: "/products", search: {}, replace: true }); } };
  const go = (b, t) => navigate({ to: "/products", search: { ...(b ? { brand: b } : {}), ...(t ? { ty: t } : {}) } });
  const setBrand = (b) => go(b, type);
  const setType = (t) => go(brand, t);
  // "Removed" shows only when a product was removed (simulator).
  const tabs = data?.counts?.removed > 0 || type === "off" ? [...TYPES, ["off", "Removed"]] : TYPES;
  const lowAt = data?.low_at_pairs ?? 5;
  const rows = data?.list || [];
  const brandList = useMemo(() => brands?.list || [], [brands]);

  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Products</h1>
          <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">{brands ? `${brands.all} products` : "…"}{data ? ` · ${data.ranges} price lines (Range IDs) shown` : ""}. The list is Vishal’s: add or remove products as the range changes. Stock is under Inventory.</p>
        </div>
        <div className="flex gap-2 shrink-0">
          {canAdd && <button type="button" onClick={() => setAdding(true)} className="vw-btn-primary h-10 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5"><Plus size={15} />Create product details</button>}
          {canExport && <button type="button" onClick={() => productApi.exportStock({ brand, type: type === "off" ? "" : type }).catch((e) => notify.error(e.message))} className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"><Download size={15} />Export stock</button>}
        </div>
      </div>

      <div className="rounded-xl px-4 py-2.5 mb-4 text-[13px] flex items-start gap-2" style={canAdd ? { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" } : { background: "var(--soft-bg)", color: "#475569" }}>
        {canAdd ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> : <Lock size={16} className="shrink-0 mt-0.5" />}
        <span>{canAdd ? <b>You can create and edit product details. </b> : <b>View only. </b>}{PROD_WHO}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-4">
        <button type="button" onClick={() => setBrand("")} className={`vw-card p-3 text-left min-h-[96px] ${!brand ? "ring-2 ring-blue-500" : ""}`}>
          <div className="font-bold text-slate-900">All brands</div>
          <div className="text-[12px] text-slate-500">{brands?.all ?? "…"} lens series</div>
        </button>
        {brandList.map((b) => {
          const img = images[b.name.trim().toLowerCase()];
          return (
            <button key={b.name} type="button" onClick={() => setBrand(b.name)} className={`vw-card p-2.5 text-left ${brand.toLowerCase() === b.name.toLowerCase() ? "ring-2 ring-blue-500" : ""}`}>
              {img ? <img src={img} alt="" className="w-full h-14 object-cover rounded-lg mb-1.5" loading="lazy" /> : <div className="w-full h-14 rounded-lg mb-1.5 bg-slate-100" />}
              <div className="font-bold text-slate-900 text-[14px] truncate">{b.name}</div>
              <div className="text-[12px] text-slate-500">{b.series} lens series</div>
            </button>
          );
        })}
      </div>

      <details className="vw-card mb-4 px-4 py-3 text-[13px] text-slate-600">
        <summary className="cursor-pointer font-semibold text-slate-700 inline-flex items-center gap-1.5"><Info size={15} /> How stock is kept</summary>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Stock is held <b>per power</b> of each range, in three places: <b>running</b> stock on floors 1–3 (picked from), <b>Godown 1</b> on the 4th floor and <b>Godown 2</b> on the ground floor (reserve).</li>
          <li><b>N/A</b> means Vishal does not keep that power at all; <b>sold out</b> means it is kept but none is left. The app shows them differently.</li>
          <li>Available = running + godowns − reserved for confirmed orders. Low stock is {lowAt} pairs or fewer (Settings).</li>
          <li>Stock changes only through a movement with a reason: picking, refill, receiving a shipment, a return, a count, or a correction. Each movement is in the movement log.</li>
        </ul>
      </details>

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="p-3 flex flex-col md:flex-row md:items-center gap-2 border-b border-slate-100">
          <div className="flex gap-1.5 overflow-x-auto">
            {tabs.map(([k, l]) => (
              <button key={k || "all"} type="button" onClick={() => setType(k)} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border whitespace-nowrap ${type === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>
                {l}{data?.counts ? <span className={`ml-1.5 ${type === k ? "text-blue-100" : "text-slate-400"}`}>{data.counts[k === "off" ? "removed" : k || "all"]}</span> : null}
              </button>
            ))}
          </div>
          <span className="w-52"><SearchSelect value={brand} onChange={(v) => setBrand(v)} ariaLabel="Brand"
            options={[{ value: "", label: "All brands" }, ...brandList.map((b) => ({ value: b.name, label: b.name }))]} /></span>
          <span className="flex-1" />
          <div className="relative md:w-72"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lens, item code or range" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-2.5">Lens</th><th className="px-3 py-2.5">Type</th><th className="px-3 py-2.5">Ranges</th><th className="px-3 py-2.5 text-right">Pairs free</th><th className="px-3 py-2.5">Powers</th><th className="px-3 py-2.5">Product status</th><th className="px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {rows.map((r) => (
                <tr key={r.key} className="hover:bg-slate-50 cursor-pointer" onClick={() => navigate({ to: "/products/$id", params: { id: String(r.first_range_id) } })}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {r.image ? <img src={r.image} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" loading="lazy" /> : <div className="w-10 h-10 rounded-lg bg-slate-100 shrink-0" />}
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">{r.name}</div>
                        <div className="text-[11px] text-slate-500">{[r.item_code || "No item code yet", r.stock_grade ? `stock grade ${r.stock_grade}` : "", r.index_group].filter(Boolean).join(" · ")}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{lensTypeLabel(r.lens_type)}</td>
                  <td className="px-3 py-3 text-[12px] text-slate-700">{r.ranges.map((x) => <div key={x._id} className="whitespace-nowrap">{x.label}</div>)}</td>
                  <td className="px-3 py-3 text-right font-semibold whitespace-nowrap">{r.made_to_order ? "—" : (r.pairs_free ?? 0).toLocaleString("en-IN")}</td>
                  <td className="px-3 py-3">
                    {r.made_to_order ? <span className="text-[12px] text-slate-500">Made to order at the lab</span> : (
                      <div className="flex flex-wrap gap-1 max-w-[230px]">
                        {pill("bg-emerald-50 text-emerald-700", `${r.powers.ok} ok`)}
                        {r.powers.low > 0 && pill("bg-amber-50 text-amber-700", `${r.powers.low} low`)}
                        {r.powers.sold_out > 0 && pill("bg-rose-50 text-rose-600", `${r.powers.sold_out} sold out`)}
                        {r.powers.na > 0 && pill("bg-slate-100 text-slate-600", `${r.powers.na} N/A`)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[12px] whitespace-nowrap"><div className={`font-semibold ${STATUS_TONE[r.status] || ""}`}>{r.status}</div>{r.purchase_details_missing && <div>{pill("bg-amber-50 text-amber-700", "Purchase details missing")}</div>}<div className="text-slate-500">Return: {RETURN_LABEL[r.return_rule] || r.return_rule}</div>{!r.is_active && <div className="text-rose-600 whitespace-normal max-w-[200px]">Removed{r.removed?.at ? ` ${dmy(r.removed.at)}` : ""}{r.removed?.by_name ? ` by ${r.removed.by_name}` : ""}{r.removed?.reason ? `: ${r.removed.reason}` : ""}</div>}</td>
                  <td className="px-2 py-3 text-slate-400"><ChevronRight size={16} /></td>
                </tr>
              ))}
              {!loading && !rows.length && <tr><td colSpan={7} className="py-12 text-center text-slate-500">No products match.</td></tr>}
              {loading && !data && <tr><td colSpan={7} className="py-12 text-center text-slate-400"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</td></tr>}
            </tbody>
          </table>
        </div>
        {data && <ShowMore shown={rows.length} total={data.total || 0} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(data.total)} noun="products" />}
      </div>
      {adding && canAdd && <NewProduct onClose={closeNew} />}
    </>
  );
}
