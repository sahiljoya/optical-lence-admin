import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Plus, Search, X } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import "@/styles/veriwide.css";

// Customers › City Exclusives (manual 14): one shop gets a product for its whole city; every other
// shop there (both businesses) sees it as "City-exclusive to another shop" and cannot order it.
// Owners and Accounts give and remove; everyone who sees customers can look.
const fmt = (ms) => (ms ? new Date(ms).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "");
const th = "py-2.5 px-3 text-left text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 font-semibold";
const td = "py-2.5 px-3 align-top";
const btn = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap";
const label = "block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1";

// Products not yet exclusive in the city: opens on click, 10 at a time, server search.
function ProductChooser({ city, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState({ list: [], hasMore: false, page: 1 });
  const [loading, setLoading] = useState(false);
  const req = useRef(0);
  const load = async (page, text, append) => {
    const id = ++req.current;
    setLoading(true);
    try {
      const r = await customerService.getExclusiveProducts({ city, q: text.trim() || undefined, page });
      if (id !== req.current) return;
      setData((prev) => ({ ...r.data, list: append ? [...prev.list, ...r.data.list] : r.data.list }));
    } catch { if (id === req.current) setData({ list: [], hasMore: false, page: 1 }); }
    finally { if (id === req.current) setLoading(false); }
  };
  useEffect(() => {
    if (!open || value) return undefined;
    const t = setTimeout(() => load(1, q, false), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [open, q, city, !!value]); // eslint-disable-line react-hooks/exhaustive-deps
  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13px]">
        <span className="truncate"><b>{value.name}</b>{value.code ? <span className="text-slate-400"> · {value.code}</span> : null}</span>
        <button type="button" onClick={() => onChange(null)} className="text-[12px] font-semibold text-blue-600 hover:underline shrink-0">Change</button>
      </div>
    );
  }
  return (
    <div className="relative">
      <Search size={14} className="absolute left-3 top-3 text-slate-400" />
      <input value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} placeholder="Search product by brand, name or code"
        className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500" />
      {open && (
        <div className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {data.list.map((p) => (
            <button key={p._id} type="button" onClick={() => { onChange(p); setOpen(false); }} className="w-full text-left px-3 py-2 text-[13px] hover:bg-slate-50 border-b border-slate-50">
              <b className="text-slate-800">{p.name}</b><span className="text-slate-400 text-[12px]">{[p.code, p.type, p.range].filter(Boolean).map((x) => ` · ${x}`).join("")}</span>
            </button>
          ))}
          {loading && <div className="px-3 py-2 text-[12px] text-slate-400"><Loader2 size={13} className="inline animate-spin mr-1" />Loading…</div>}
          {!loading && !data.list.length && <div className="px-3 py-2 text-[12px] text-slate-500">No product found (products already exclusive in this city are not offered).</div>}
          {data.hasMore && !loading && <button type="button" onClick={() => load(data.page + 1, q, true)} className="w-full px-3 py-2 text-[12px] font-semibold text-blue-600 hover:bg-slate-50">Load more</button>}
        </div>
      )}
    </div>
  );
}

function GiveWindow({ onClose, onDone }) {
  const [cities, setCities] = useState(null);
  const [city, setCity] = useState("");
  const [shop, setShop] = useState(null);
  const [product, setProduct] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { customerService.getExclusiveCities().then((r) => setCities(r.data?.list || [])).catch(() => setCities([])); }, []);
  useEffect(() => {
    setPreview(null);
    if (!shop) return;
    customerService.previewExclusive(shop._id).then((r) => setPreview(r.data)).catch((e) => notify.error(e.message || "Could not check the city."));
  }, [shop]);
  const give = async () => {
    if (!city) return notify.warning("Choose the city.");
    if (!shop) return notify.warning("Choose the shop.");
    if (!product) return notify.warning("Choose the product.");
    setBusy(true);
    try { const r = await customerService.giveExclusive({ city, shop_id: shop._id, product_id: product._id }); notify.success(r.message || "Exclusive given"); onDone(); }
    catch (e) { notify.error(e.message || "Could not give the exclusive."); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div><h3 className="font-bold text-slate-900">Give an exclusive</h3><p className="text-[12px] text-slate-500">The shop gets the product for its whole city.</p></div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-4 space-y-3 overflow-y-auto">
          <div>
            <span className={label}>City *</span>
            <select value={city} onChange={(e) => { setCity(e.target.value); setShop(null); setProduct(null); }} className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px]">
              <option value="">{cities ? "Choose the city" : "Loading…"}</option>
              {(cities || []).map((c) => <option key={c.city} value={c.city}>{c.city} ({c.shops} shop{c.shops === 1 ? "" : "s"})</option>)}
            </select>
          </div>
          {city && (
            <div>
              <span className={label}>Shop *</span>
              <CustomerPicker value={shop} onChange={(s) => { setShop(s); setProduct(null); }} params={{ kind: "direct", city }} placeholder={`Search shops in ${city}`} />
            </div>
          )}
          {shop && (
            <div>
              <span className={label}>Product *</span>
              <ProductChooser city={city} value={product} onChange={setProduct} />
            </div>
          )}
          {preview && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-900">
              {preview.shops_blocked === 0 ? `No other shop in ${preview.city} today; new shops there will not be able to order it.`
                : `${preview.shops_blocked} other shop${preview.shops_blocked === 1 ? "" : "s"} in ${preview.city} will no longer be able to order ${product ? "it" : "the product"}${preview.other_business ? ` (${preview.other_business} of the other business)` : ""}.`}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">
          <button className={btn} onClick={onClose}>Cancel</button>
          <button disabled={busy} onClick={give} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60">{busy && <Loader2 size={13} className="animate-spin" />}Give exclusive</button>
        </div>
      </div>
    </div>
  );
}

export function CityExclusives() {
  const [show, setShow] = useState("active");
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [giving, setGiving] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async (page = 1, append = false, s = show, text = q) => {
    setLoading(true);
    try {
      const r = await customerService.getCityExclusives({ show: s, q: text || undefined, page });
      setData((prev) => (append && prev ? { ...r.data, list: [...prev.list, ...r.data.list] } : r.data));
    } catch (e) { notify.error(e.message || "Could not load city exclusives."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(1, false, show); }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async () => {
    if (!reason.trim()) return notify.warning("Write why it is removed.");
    setBusy(true);
    try { const r = await customerService.removeExclusive(removing._id, reason.trim()); notify.success(r.message || "Removed"); setRemoving(null); load(); }
    catch (e) { notify.error(e.message || "Could not remove."); }
    finally { setBusy(false); }
  };

  const can = !!data?.can_manage;
  const list = data?.list || [];
  const removed = show === "removed";

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mt-1 sm:mt-2 mb-4">
        <div className="min-w-0">
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">City Exclusives</h1>
          <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Give one shop a product for its whole city. Every other shop in that city cannot order it: it shows as “City-exclusive to another shop” in New Order and in their app.</p>
          <BusinessScopeNote subject="exclusives" />
        </div>
        {can && <button onClick={() => setGiving(true)} className="vw-btn-primary h-10 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 shrink-0"><Plus size={15} /> Give an exclusive</button>}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex gap-2">
          {[["active", "Active", data?.counts?.active], ["removed", "Removed", data?.counts?.removed]].map(([k, l, n]) => (
            <button key={k} onClick={() => setShow(k)} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border ${show === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>
              {l}{n !== undefined && <span className={`ml-1.5 ${show === k ? "text-blue-100" : "text-slate-400"}`}>{n}</span>}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); load(1, false); }} className="relative sm:w-72">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search city, product or shop" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" />
        </form>
      </div>

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        {loading && !data ? <div className="py-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[12px] sm:text-[13px]">
              <thead style={{ background: "var(--soft-bg)" }}>
                <tr><th className={th}>City</th><th className={th}>Product</th><th className={th}>Exclusive shop</th>{!removed && <th className={`${th} text-right`}>Shops blocked</th>}<th className={th}>Given</th>{removed && <th className={th}>Removed</th>}<th className={th} /></tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x._id} className="border-t border-slate-100">
                    <td className={td}><b className="text-slate-800">{x.city}</b></td>
                    <td className={td}>{x.product?.name || "—"}<div className="text-[11px] text-slate-400">{[x.product?.code, x.product?.type, x.product?.range].filter(Boolean).join(" · ")}</div></td>
                    <td className={td}>{x.shop ? <Link to={`/customer/${x.shop._id}`} className="font-semibold text-blue-600 hover:underline">{x.shop.name}</Link> : "—"}</td>
                    {!removed && <td className={`${td} text-right font-semibold`}>{x.shops_blocked}</td>}
                    <td className={`${td} whitespace-nowrap`}>{x.before_erp ? <span className="text-slate-500">Before the ERP</span> : <>{x.given?.by}<div className="text-[11px] text-slate-400">{fmt(x.given?.at)}</div></>}</td>
                    {removed && <td className={td}>{x.removed.by} · {fmt(x.removed.at)}<div className="text-[11px] text-slate-500">{x.removed.reason}</div></td>}
                    <td className={`${td} text-right`}>{!removed && can && <button className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50" onClick={() => { setRemoving(x); setReason(""); }}>Remove</button>}</td>
                  </tr>
                ))}
                {!list.length && <tr><td colSpan={6} className="py-10 text-center text-slate-500">{removed ? "Nothing removed yet." : "No exclusives."}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {data?.hasMore && (
          <div className="px-4 py-2.5 border-t border-slate-100 text-[12px] text-slate-500 flex justify-between">
            <span>Showing {list.length} of {data.total}</span>
            <button disabled={loading} onClick={() => load(data.page + 1, true)} className="font-semibold text-blue-600 hover:underline disabled:opacity-60">Show 50 more</button>
          </div>
        )}
      </div>

      {giving && <GiveWindow onClose={() => setGiving(false)} onDone={() => { setGiving(false); setShow("active"); load(1, false, "active"); }} />}

      {removing && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <div><h3 className="font-bold text-slate-900">Remove the exclusive</h3><p className="text-[12px] text-slate-500">{removing.product?.name} · {removing.shop?.name} · {removing.city}</p></div>
              <button onClick={() => setRemoving(null)} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 space-y-2">
              <span className={label}>Why *</span>
              <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. Shop stopped buying this lens" className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500" />
              <p className="text-[11px] text-slate-500">Every shop in {removing.city} can order it again at once. The record stays under Removed.</p>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">
              <button className={btn} onClick={() => setRemoving(null)}>Cancel</button>
              <button disabled={busy} onClick={remove} className="h-8 px-4 rounded-lg bg-rose-600 text-white text-[12px] font-semibold hover:bg-rose-700 disabled:opacity-60">Remove</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
