import { Loader2 } from "lucide-react";
import { useExport } from "@/components/common/ExportChooser";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { formatPower } from "@/lib/power";
import { BaseFilter, BrandFilter, btnSm, CoatingFilter, EmptyRow, ErrorNote, ExportBtn, IndexFilter, Kpi, PageHead, RangeFilter, SearchBox, show, Tabs, tdCls, thCls, useFilters, useList } from "./shared";

// Running Stock (manual 23.4): the stock on the picking racks, floors 1–3. Ranges with the most empty
// powers come first. Warehouse staff and everyone but an owner see the powers and their places, not
// the pairs on the racks or in the godowns (the server does not send them).
const KEYS = ["tab", "floor", "range", "coating", "index", "base", "brand", "q", "page"];
const FLOORS = [["", "All floors"], ["1", "Floor 1"], ["2", "Floor 2"], ["3", "Floor 3"]];
const FILE = { ranges: "Running stock by range", prod: "Product total stock", low: "Low on floor · powers", empty: "Empty on floor · powers", short: "Short powers · powers" };

// The columns of each tab: [heading, value for the table and the file, number?, owner only?].
// "gone" columns are left out for everyone else; "dash" columns stay, with "—".
const columns = (tab, owner) => {
  const only = owner ? "" : " (owner only)";
  const lens = (r) => r.name;
  if (tab === "ranges") {
    return [
      { head: "Lens and range", cell: (r) => <><b className="text-slate-900">{r.name}</b><small className="block text-[12px] text-slate-500">{[r.item_code, r.range, r.coating, r.index].filter(Boolean).join(" · ")}</small></>, file: [["Lens", lens], ["Item code", (r) => r.item_code], ["Range", (r) => r.range]] },
      { head: "Placement (range)", value: (r) => r.placement },
      owner && { head: "Running pairs", value: (r) => r.running, n: true },
      { head: "Powers kept", value: (r) => r.kept, n: true },
      { head: "Empty on floor", value: (r) => r.empty, n: true },
      { head: "Low on floor", value: (r) => r.low, n: true },
      { head: `In reserve${only}`, value: (r) => r.reserve, n: true },
    ].filter(Boolean);
  }
  if (tab === "prod") {
    return [
      { head: "Product", cell: (r) => <><b className="text-slate-900">{r.name}</b><small className="block text-[12px] text-slate-500">{r.item_code}</small></>, file: [["Product", lens], ["Item code", (r) => r.item_code]] },
      { head: "Ranges", value: (r) => r.ranges, n: true },
      owner && { head: "Running", value: (r) => r.running, n: true },
      { head: "Reserve", value: (r) => r.reserve, n: true },
      owner && { head: "Total", value: (r) => r.total, n: true, bold: true },
      { head: "In transit (separate)", value: (r) => r.in_transit || null, n: true },
    ].filter(Boolean);
  }
  return [
    { head: "Product", value: lens, bold: true },
    { head: "Range", value: (r) => r.range, nowrap: true },
    { head: "Power", value: (r) => formatPower(r.power), nowrap: true },
    { head: "Placement (range)", value: (r) => r.placement, nowrap: true },
    { head: "Location (power)", value: (r) => r.location || "Not mapped" },
    owner && { head: "On the rack", value: (r) => r.running, n: true },
    { head: "Rack Master", value: (r) => r.rack_master, n: true },
    { head: `Godown 1${only}`, value: (r) => r.godown1, n: true },
    { head: `Godown 2${only}`, value: (r) => r.godown2, n: true },
  ].filter(Boolean);
};

export function RunningStock() {
  const [f, put] = useFilters("/inventory/running", KEYS);
  const exp = useExport();
  const tab = FILE[f.tab] ? f.tab : "ranges";
  const { page, ...filters } = { ...f, tab };
  const { data, loading, error } = useList(() => inventoryApi.running({ ...filters, ...(page ? { page } : {}) }), KEYS.map((k) => f[k]));
  // A changed filter starts again from page 1.
  const set = (patch) => put({ page: "", ...patch });
  const setTab = (t) => set({ tab: t === "ranges" ? "" : t });
  const owner = !!data?.owner;
  const totals = data?.totals;
  const ready = data && data.tab === tab;
  const cols = columns(tab, owner);
  const rows = ready ? data.list : [];

  const load = async () => {
    const all = await inventoryApi.running({ ...filters, all: true });
    const parts = columns(tab, all.owner).flatMap((c) => c.file || [[c.head, c.value]]);
    const chosen = [f.floor && `Floor ${f.floor}`, f.range, f.coating, f.index, f.base, f.brand, f.q && `"${f.q}"`].filter(Boolean).join(" · ");
    return { head: parts.map((p) => p[0]), rows: all.list.map((r) => parts.map((p) => p[1](r) ?? "—")), sub: chosen };
  };
  const top = (k, label, accent, tone, hint) => <Kpi label={`${label} ›`} value={totals ? num(totals[k]) : "…"} hint={hint} accent={accent} tone={tone} on={tab === k} onClick={() => setTab(k)} />;

  return (
    <>
      <PageHead title="Running Stock" subtitle="The stock on the picking racks, floors 1–3. Orders are picked from here and refilled from reserve. Top boxes count powers; click one for its list."
        actions={<ExportBtn exp={exp} title={FILE[tab]} load={load} disabled={!ready || !data.count} />} />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 mb-4">
        {owner && <Kpi label="Pairs on the racks" value={num(totals.running)} hint="owner only" accent="blue" />}
        {top("low", "Low on Floor", "orange", "warn", `${data?.low_at ?? 5} pairs or fewer`)}
        {top("empty", "Empty on Floor", "red", "bad", "pairs only in reserve")}
        {top("short", "Short Powers", "red", "bad", `below the refill % of the product (each product), or ${data?.short_fixed ?? 2} pairs`)}
      </div>

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="p-4 flex flex-wrap items-center gap-2 border-b border-slate-100">
          <Tabs label="Lists" value={tab} onChange={setTab} items={[["ranges", "By range"], ["prod", "Product total stock"], ["low", "Low", totals?.low], ["empty", "Empty", totals?.empty], ["short", "Short", totals?.short]]} />
          <Tabs label="Floors" value={f.floor} onChange={(floor) => set({ floor })} items={FLOORS} />
          <RangeFilter f={f} set={set} options={data?.options} />
          <CoatingFilter f={f} set={set} options={data?.options} />
          <IndexFilter f={f} set={set} options={data?.options} />
          <BaseFilter f={f} set={set} options={data?.options} />
          <BrandFilter f={f} set={set} options={data?.options} />
          <SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Lens, item code or range" className="w-56" />
        </div>
        <div className={`overflow-x-auto ${loading && ready ? "opacity-60" : ""}`}>
          <table className="w-full text-left">
            <thead className="border-b border-slate-100 bg-slate-50/60"><tr>{cols.map((c) => <th key={c.head} className={`${thCls} ${c.n ? "text-right" : ""}`}>{c.head}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r._id} className="hover:bg-slate-50">
                  {cols.map((c) => <td key={c.head} className={`${tdCls} ${c.n ? "text-right tabular-nums" : ""} ${c.nowrap ? "whitespace-nowrap" : ""} ${c.bold ? "font-semibold text-slate-900" : ""}`}>{c.cell ? c.cell(r) : c.n ? show(c.value(r)) : c.value(r)}</td>)}
                </tr>
              ))}
              {!rows.length && (loading ? <EmptyRow cols={cols.length} title={<><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</>} /> : <EmptyRow cols={cols.length} title="Nothing here" />)}
            </tbody>
          </table>
        </div>
        {ready && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-100">
            <span className="text-[12.5px] text-slate-500">{num(data.count)} rows</span>
            <span className="flex items-center gap-2.5">
              <button type="button" className={btnSm} disabled={loading || data.page <= 1} onClick={() => put({ page: data.page > 2 ? String(data.page - 1) : "" })}>Previous</button>
              <span className="text-[12.5px] text-slate-700">Page {num(data.page)} of {num(data.pages)}</span>
              <button type="button" className={btnSm} disabled={loading || data.page >= data.pages} onClick={() => put({ page: String(data.page + 1) })}>Next</button>
            </span>
          </div>
        )}
        {ready && tab === "prod" && !owner && <p className="px-4 pb-3 text-[12.5px] text-slate-500">Pairs on the racks and the total are shown to owners only.</p>}
      </div>
      {exp.dialog}
    </>
  );
}
