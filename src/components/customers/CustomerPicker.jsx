import { useEffect, useRef, useState } from "react";
import { Search, Loader2, X } from "lucide-react";
import { customerService } from "@/services/customerService";
import { priceGradeLabel } from "@/lib/terms";
import { inr } from "@/lib/format";

// One "choose a shop" box for the whole admin. Only approved, active shops (a shop waiting for
// approval has nothing to order, return or pay). The list opens when the search box is clicked:
// 10 shops, then "Load more" for the next 10, and so on; typing searches on the server (name,
// company, phone, city, code). Nothing is loaded until the box is opened.
//
// value:    the chosen shop ({ _id, company_name, name, city, ... }) or null
// onChange: called with the shop, or null when "Change" is pressed
// params:   { kind: "all" | "direct" | "dist", entity, exclude: [ids] }
const PAGE = 10;
const label = (c) => c?.company_name || c?.name || "Shop";

// showTerms (New Order, manual 18): each row also shows grade, free credit and status.
const STATUS_TONE = { Credit: "bg-emerald-50 text-emerald-700 border-emerald-200", Cash: "bg-sky-50 text-sky-700 border-sky-200", Review: "bg-indigo-50 text-indigo-700 border-indigo-200", Short: "bg-amber-50 text-amber-800 border-amber-200", Hold: "bg-rose-50 text-rose-700 border-rose-200" };

// fetcher: another list to search (Tasks and Notes use one every staff login may open; no money).
export function CustomerPicker({ value, onChange, params = {}, placeholder = "Search shop by name, phone, city or code", error, autoFocus = false, disabled = false, showTerms = false, fetcher = null }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);
  const box = useRef(null);
  const key = JSON.stringify(params);

  const load = async (p, text, append) => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await (fetcher || customerService.pickShops)({ ...params, search: text.trim() || undefined, page: p, limit: PAGE });
      if (id !== reqId.current) return; // an older answer arrived late
      const d = res?.data || {};
      setList((prev) => (append ? [...prev, ...(d.list || [])] : d.list || []));
      setPage(p);
      setHasMore(!!d.hasMore);
      setTotal(d.total || 0);
    } catch {
      if (id === reqId.current && !append) { setList([]); setHasMore(false); setTotal(0); }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  };

  // Opened, or the search / filters changed: the first 10 again.
  useEffect(() => {
    if (!open || value) return undefined;
    const t = setTimeout(() => load(1, q, false), q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, q, key, !!value]);

  // Click outside closes the list.
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (value) {
    return (
      <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13px]">
        <span className="flex-1 min-w-0 truncate">
          <b className="text-slate-800">{label(value)}</b>
          <span className="text-slate-500">{value.city ? ` · ${value.city}` : ""}{value.customer_code ? ` · ${value.customer_code}` : ""}</span>
        </span>
        {!disabled && (
          <button type="button" onClick={() => { setQ(""); setOpen(false); onChange(null); }} className="text-[12px] font-semibold text-blue-600 hover:underline shrink-0">Change</button>
        )}
      </div>
    );
  }

  return (
    <div ref={box} className="relative">
      <label className={`flex items-center gap-2 h-10 px-3 rounded-lg border bg-white ${error ? "border-rose-400" : "border-slate-200"} focus-within:border-blue-500`}>
        <Search size={15} className="text-slate-400 shrink-0" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          className="flex-1 min-w-0 outline-none text-[13px] bg-transparent"
          aria-label="Find a shop"
          aria-expanded={open}
        />
        {loading ? <Loader2 size={14} className="animate-spin text-slate-400 shrink-0" /> : q ? (
          <button type="button" onClick={() => setQ("")} className="text-slate-400 hover:text-slate-600 shrink-0" aria-label="Clear"><X size={14} /></button>
        ) : null}
      </label>
      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden">
          <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {list.map((c) => (
              <li key={c._id}>
                <button type="button" onClick={() => { setOpen(false); setQ(""); onChange(c); }} className={`w-full text-left px-3 py-2 hover:bg-slate-50 text-[13px] ${showTerms ? "flex items-center gap-2" : ""}`}>
                  <span className={showTerms ? "flex-1 min-w-0" : ""}>
                    <b className="text-slate-800">{label(c)}</b>
                    {showTerms ? (
                      <span className="block text-[12px] text-slate-500">
                        {[c.city, priceGradeLabel(c.pricing_tier, ""), c.credit_limit !== undefined ? `${inr(Math.max(0, (c.credit_limit || 0) - (c.used_balance || 0) - (c.open_orders_value || 0)))} credit free` : ""].filter(Boolean).join(" · ")}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        {c.city ? ` · ${c.city}` : ""}{c.used_balance !== undefined ? ` · ${inr(Math.max(0, c.used_balance || 0))} owed` : ""}{c.company_name && c.name ? ` · ${c.name}` : ""}{c.customer_code ? ` · ${c.customer_code}` : ""}
                      </span>
                    )}
                  </span>
                  {showTerms && c.account_status && <span className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_TONE[c.account_status] || "bg-slate-50 text-slate-600 border-slate-200"}`}>{c.account_status}</span>}
                </button>
              </li>
            ))}
            {!loading && list.length === 0 && (
              <li className="px-3 py-3 text-[12px] text-slate-500">{q ? "No approved shop matches this search." : "No approved shops."}</li>
            )}
            {loading && list.length === 0 && <li className="px-3 py-3 text-[12px] text-slate-400">Loading…</li>}
          </ul>
          {list.length > 0 && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500">
              <span>Showing {list.length} of {total}</span>
              {hasMore && (
                <button type="button" disabled={loading} onClick={() => load(page + 1, q, true)} className="font-semibold text-blue-600 hover:underline disabled:opacity-60">
                  {loading ? "Loading…" : `Load ${Math.min(PAGE, total - list.length)} more`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {error && <span role="alert" className="text-[12px] text-rose-600">{error}</span>}
    </div>
  );
}
