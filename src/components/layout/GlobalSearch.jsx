import { useEffect, useMemo, useRef, useState } from "react";
import { inr } from "@/lib/format";
import { useNavigate } from "@tanstack/react-router";
import { Search, Loader2, Users, ClipboardList, Package, X } from "lucide-react";
import { navService } from "@/services/navService";

const GROUPS = [
  { key: "customers", title: "Customers", icon: Users, to: (r) => ({ to: "/customer/$id", params: { id: r._id } }), main: (r) => r.name, sub: (r) => [r.place, r.owed != null ? `${inr(r.owed)} owed` : "", r.code, r.person, r.account_status].filter(Boolean).join(" · ") },
  { key: "orders", title: "Orders", icon: ClipboardList, to: (r) => ({ to: "/orders/$id", params: { id: r._id } }), main: (r) => r.order_number, sub: (r) => [r.shop, r.status ? r.status.charAt(0) + r.status.slice(1).toLowerCase().replace(/_/g, " ") : ""].filter(Boolean).join(" · ") },
  { key: "products", title: "Products", icon: Package, to: (r) => ({ to: "/products/$id", params: { id: r._id } }), main: (r) => r.name, sub: (r) => [r.detail, r.product_code].filter(Boolean).join(" · ") },
];

// Top-bar search (manual section 5.2): a shop name, an order number (SO-…) or a product.
// Ctrl+K (⌘K on a Mac) jumps here from anywhere. Arrow keys move, Enter opens, Esc closes.
export function GlobalSearch({ inputRef, autoFocus = false, onDone, compact = false }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [cursor, setCursor] = useState(0);
  const boxRef = useRef(null);
  const ownRef = useRef(null);
  const ref = inputRef || ownRef;

  // Ask the server a moment after typing stops.
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setResult(null); setLoading(false); return; }
    setLoading(true);
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const res = await navService.search(text);
        if (!stale) { setResult(res.data || null); setCursor(0); }
      } catch {
        if (!stale) setResult({ error: true });
      } finally {
        if (!stale) setLoading(false);
      }
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [q]);

  useEffect(() => {
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const flat = useMemo(() => {
    if (!result || result.error) return [];
    return GROUPS.flatMap((g) => (result[g.key] || []).map((r) => ({ g, r })));
  }, [result]);

  const go = (entry) => {
    if (!entry) return;
    navigate(entry.g.to(entry.r));
    setOpen(false);
    setQ("");
    ref.current?.blur();
    onDone && onDone();
  };

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(flat.length - 1, c + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); go(flat[cursor]); }
    else if (e.key === "Escape") { setOpen(false); ref.current?.blur(); onDone && onDone(); }
  };

  const showPanel = open && q.trim().length >= 2;
  let i = -1;

  return (
    <div ref={boxRef} className={`relative ${compact ? "flex-1" : "hidden sm:block flex-1 max-w-[500px] min-w-0"}`}>
      <label className={`vw-search-box flex items-center gap-2 h-10 sm:h-11 bg-[var(--search-bg)] border border-[var(--card-border)] rounded-full px-3 sm:px-4 min-w-0 shadow-xs ${compact ? "border-none shadow-none bg-transparent px-1" : ""}`}>
        <Search size={18} className="shrink-0 text-slate-400" />
        <input
          ref={ref}
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          className="vw-search-input flex-1 bg-transparent outline-none border-none text-[13px] sm:text-[14px] min-w-0 placeholder:text-slate-400"
          placeholder="Search customers, orders, products..."
          aria-label="Search customers, orders and products"
        />
        {q ? (
          <button type="button" onClick={() => { setQ(""); ref.current?.focus(); }} className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear" aria-label="Clear search">
            <X size={15} />
          </button>
        ) : (
          !compact && <kbd className="hidden md:inline text-[10px] font-semibold text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 bg-white">Ctrl K</kbd>
        )}
      </label>

      {showPanel && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white rounded-xl shadow-lg border border-slate-100 z-50 max-h-[70vh] overflow-y-auto py-1">
          {loading && !result && (
            <div className="flex items-center gap-2 px-4 py-4 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Searching…</div>
          )}
          {result?.error && <div className="px-4 py-4 text-[13px] text-rose-600">Search failed. Try again.</div>}
          {result && !result.error && flat.length === 0 && !loading && (
            <div className="px-4 py-4 text-[13px] text-slate-500">Nothing found for “{q.trim()}”. Try a shop name, an order number or a product.</div>
          )}
          {result && !result.error && GROUPS.map((g) => {
            const rows = result[g.key] || [];
            if (!rows.length) return null;
            const Icon = g.icon;
            return (
              <div key={g.key} className="py-1">
                <div className="px-4 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{g.title}</div>
                {rows.map((r) => {
                  i += 1;
                  const idx = i;
                  return (
                    <button
                      key={r._id}
                      type="button"
                      onMouseEnter={() => setCursor(idx)}
                      onClick={() => go({ g, r })}
                      className={`w-full text-left px-4 py-2 flex items-center gap-3 cursor-pointer ${cursor === idx ? "bg-blue-50" : "hover:bg-slate-50"}`}
                    >
                      <Icon size={16} className="shrink-0 text-slate-400" />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-slate-800 truncate">{g.main(r)}</span>
                        {g.sub(r) && <span className="block text-[12px] text-slate-500 truncate">{g.sub(r)}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
