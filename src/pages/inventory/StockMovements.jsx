import { Loader2 } from "lucide-react";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { formatPower } from "@/lib/power";
import { EmptyRow, ErrorNote, PageHead, SearchBox, tdCls, thCls, useFilters, useList } from "./shared";

// Stock Movements (manual 23.7): when, lens and power, change, why (with the order or PO) and by whom.
const DAY = 86400000;
const ist = (d, o) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", ...o }).format(d);
const clock = (d) => ist(d, { hour: "2-digit", minute: "2-digit" });

const dayOf = (d) => ist(d, { day: "numeric", month: "numeric", year: "numeric" });

// "8 h ago", "yesterday 12:44", "6 Dec, 12:24".
const when = (at) => {
  const d = new Date(at), gone = Date.now() - d.getTime();
  if (gone < 60000) return "just now";
  if (gone < 3600000) return `${Math.floor(gone / 60000)} min ago`;
  if (gone < DAY) return `${Math.floor(gone / 3600000)} h ago`;
  if (dayOf(d) === dayOf(new Date(Date.now() - DAY))) return `yesterday ${clock(d)}`;
  return `${ist(d, { day: "numeric", month: "short" })}, ${clock(d)}`;
};

export function StockMovements() {
  const [f, set] = useFilters("/inventory/movements", ["q"]);
  const pager = useShowMore([f.q]);
  const { data, loading, error } = useList(() => inventoryApi.movements({ q: f.q, limit: pager.limit }).finally(pager.done), [f.q, pager.limit]);
  const list = data?.list || [];
  return (
    <>
      <PageHead back={false} title="Stock Movements" subtitle="Every change to stock, with who, when, why and what it was before. Nothing changes stock without a line here." />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="p-4 flex flex-wrap items-center gap-3 border-b border-slate-100">
          <SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Lens, reason, order or person" className="w-72" />
          <span className="text-[12.5px] text-slate-500">{data ? `${num(data.all)} movements` : ""}</span>
        </div>
        <div className={`overflow-x-auto ${loading && data && !pager.growing ? "opacity-60" : ""}`}>
          <table className="w-full text-left">
            <thead className="border-b border-slate-100 bg-slate-50/60"><tr>{["When", "Lens and power", "Change", "Why", "By"].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((m) => (
                <tr key={m._id} className="hover:bg-slate-50">
                  <td className={`${tdCls} whitespace-nowrap`} title={`${ist(new Date(m.at), { day: "numeric", month: "short", year: "numeric" })} ${clock(new Date(m.at))}`}>{when(m.at)}</td>
                  <td className={tdCls}><span className="text-slate-900">{m.name}</span><small className="block text-[12px] text-slate-500">{[m.range, m.power ? formatPower(m.power) : ""].filter(Boolean).join(" · ")}</small></td>
                  <td className={`${tdCls} whitespace-nowrap tabular-nums`}>{m.changes.map((c, i) => <span key={i}>{i > 0 && " · "}<span className={c.pairs > 0 ? "text-emerald-700" : "text-rose-600"}>{c.place} {c.pairs > 0 ? "+" : "−"}{num(Math.abs(c.pairs))}</span></span>)}</td>
                  <td className={tdCls}>{m.why}{m.ref && <small className="block text-[12px] text-slate-500">{m.ref}</small>}</td>
                  <td className={`${tdCls} whitespace-nowrap`}>{m.by}</td>
                </tr>
              ))}
              {!list.length && <EmptyRow cols={5} title={loading ? <><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</> : "No movements"} />}
            </tbody>
          </table>
        </div>
        {list.length > 0 && <ShowMore shown={list.length} total={data.total} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(data.total)} noun="movements" />}
      </div>
    </>
  );
}
