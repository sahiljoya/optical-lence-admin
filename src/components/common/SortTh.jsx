import { useMemo, useState } from "react";

// Sort any table (manual 5.3), as in the simulator: click a column heading to sort by it (A to Z,
// low to high, old to new); click it again for the other way. ▲ or ▼ shows the order. The table stays
// sorted when you come back to the page (kept for this browser tab). Sorting works on the rows shown;
// press Show all first to sort every row. Total rows stay at the bottom.
//
//   const { sorted, sortProps } = useSort(rows, "customers", {
//     name: (r) => r.company_name, outstanding: (r) => r.outstanding, last: (r) => r.last_order_at });
//   <thead><tr><SortTh {...sortProps("name")}>Shop</SortTh><SortTh {...sortProps("outstanding")} align="right">Outstanding</SortTh></tr></thead>
//   <tbody>{sorted.map(...)}</tbody>

const store = typeof window !== "undefined" ? window.sessionStorage : null;
const read = (key) => { try { return JSON.parse(store?.getItem("sort:" + key) || "null"); } catch { return null; } };
const write = (key, v) => { try { v ? store?.setItem("sort:" + key, JSON.stringify(v)) : store?.removeItem("sort:" + key); } catch { /* storage full or blocked */ } };

// Numbers (₹1,20,000 · 12 pairs · −3.5%) as numbers, dates as dates, the rest A to Z with 2 before 10.
const keyOf = (v) => {
  if (v == null || v === "") return { e: 1 };
  if (typeof v === "number") return { n: v };
  if (v instanceof Date) return { n: v.getTime() };
  const s = String(v).trim();
  const num = s.replace(/[₹,\s]|pairs?|pcs|pr\b/g, "").replace("−", "-");
  if (/^-?[\d.]+%?$/.test(num) && num !== "") return { n: parseFloat(num) };
  if (/^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{1,2} [A-Z][a-z]{2}( \d{4})?/.test(s)) { const d = Date.parse(s); if (!isNaN(d)) return { n: d }; }
  return { s: s.toLowerCase() };
};
const cmp = (a, b) => {
  if (a.e || b.e) return (a.e ? 1 : 0) - (b.e ? 1 : 0); // empty last
  if (a.n != null && b.n != null) return a.n - b.n;
  return String(a.s ?? a.n).localeCompare(String(b.s ?? b.n), "en", { numeric: true });
};

// rows: the rows on screen. tableKey: a name unique on the page ("customers"). getters: column → value.
// isTotal(row): rows kept at the bottom (total rows).
export function useSort(rows, tableKey, getters = {}, { isTotal } = {}) {
  const key = (typeof window !== "undefined" ? window.location.pathname : "") + ":" + tableKey;
  const [s, setS] = useState(() => read(key)); // { col, dir: 1 | -1 }

  const sorted = useMemo(() => {
    if (!s || !getters[s.col] || !Array.isArray(rows)) return rows;
    const body = isTotal ? rows.filter((r) => !isTotal(r)) : rows.slice();
    const tail = isTotal ? rows.filter(isTotal) : [];
    const get = getters[s.col];
    const withKey = body.map((r, i) => [r, keyOf(get(r)), i]);
    withKey.sort((a, b) => {
      // empty values stay last in both directions
      if (a[1].e || b[1].e) return cmp(a[1], b[1]) || a[2] - b[2];
      return cmp(a[1], b[1]) * s.dir || a[2] - b[2];
    });
    return [...withKey.map((x) => x[0]), ...tail];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, s]);

  const toggle = (col) => {
    const next = s && s.col === col ? { col, dir: -s.dir } : { col, dir: 1 };
    setS(next);
    write(key, next);
  };

  const sortProps = (col) => ({ col, active: s?.col === col ? s.dir : 0, onSort: toggle });
  return { sorted, sort: s, sortProps };
}

export function SortTh({ col, active = 0, onSort, children, align = "left", className = "", ...rest }) {
  const label = typeof children === "string" ? children : col;
  return (
    <th
      {...rest}
      scope="col"
      aria-sort={active === 1 ? "ascending" : active === -1 ? "descending" : "none"}
      className={`${className} cursor-pointer select-none ${align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"}`}
      onClick={() => onSort?.(col)}
      title={`Sort by ${label}`}
    >
      {children}
      {active ? <span className="text-[9px] ml-0.5" aria-hidden="true">{active === 1 ? "▲" : "▼"}</span> : null}
    </th>
  );
}
