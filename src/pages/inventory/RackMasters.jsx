import { useState } from "react";
import { Loader2 } from "lucide-react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { useExport } from "@/components/common/ExportChooser";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { btnSm, dayOf, EmptyRow, ErrorNote, ExportBtn, inputCls, Kpi, PageHead, Pages, plural, SearchBox, show, Tabs, tdCls, thCls, useFilters, useList } from "./shared";
import { RackMasterPage } from "./RackMasterPage";

// Rack Masters (manual 23.18, 23.45, 23.58): how many pairs of each power should sit on the running
// rack. Three lists and the search card, laid out as in the simulator; ?id= opens one Rack Master.
const KEYS = ["id", "tab", "q", "days", "page", "text", "brand", "index", "coating", "base", "range"];
const FIND = ["text", "brand", "index", "coating", "base", "range"];
const DAYS = [["30", "1M"], ["90", "3M"], ["180", "6M"], ["365", "1Y"]];
const r8 = "text-right tabular-nums";

const Status = ({ master }) => {
  const [text, cls] = !master ? ["Not set", "bg-slate-100 text-slate-600"] : master.changed ? ["Super Master changed", "bg-amber-50 text-amber-800"] : ["Set", "bg-emerald-50 text-emerald-700"];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap ${cls}`}>{text}</span>;
};
const Lens = ({ r }) => <><b className="text-slate-900">{r.name}</b><small className="block text-[12px] text-slate-500">{r.range}</small></>;

function Table({ heads, right = [], children, scroll = false }) {
  return (
    <div className={`overflow-auto ${scroll ? "max-h-[62vh]" : ""}`}>
      <table className="w-full text-left">
        <thead className={`border-b border-slate-100 bg-slate-50 ${scroll ? "sticky top-0 z-[1]" : ""}`}><tr>{heads.map((h, i) => <th key={i} className={`${thCls} ${right.includes(i) ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

function SearchCard({ f, set, options, onOpen }) {
  const on = FIND.some((k) => f[k]);
  const asked = Object.fromEntries(FIND.map((k) => [k, f[k]]));
  const { data, loading, error } = useList(() => (on ? inventoryApi.rackMasters({ find: true, ...asked }) : Promise.resolve(null)), FIND.map((k) => f[k]));
  const select = (k, label, list) => (
    <select aria-label={label} className={`${inputCls} max-w-[200px]`} value={f[k]} onChange={(e) => set({ [k]: e.target.value })}><option value="">{label}</option>{(list || []).map((o) => <option key={o} value={o}>{o}</option>)}</select>
  );
  // The two long lists: type to search, as in the simulator.
  const search = (k, label, list) => (
    <SearchSelect ariaLabel={label} className="w-[170px]" inputClassName={`${inputCls} w-full`} value={f[k]} onChange={(v) => set({ [k]: v })} options={[{ value: "", label }, ...(list || []).map((o) => ({ value: o, label: o }))]} />
  );
  return (
    <div className="vw-card p-4 mb-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[14px] text-slate-900">Search Rack Masters</b>
        <SearchBox value={f.text} onChange={(text) => set({ text })} placeholder="Product name or details, e.g. Opal 1.61 LRB" className="flex-1 min-w-[240px]" />
        {search("brand", "Brand", options?.brands)}{select("index", "Index", options?.indexes)}{select("coating", "Coating", options?.coatings)}{select("base", "Base", options?.bases)}{search("range", "Range", options?.ranges)}
        {on && <button type="button" className={btnSm} onClick={() => set(Object.fromEntries(FIND.map((k) => [k, ""])))}>Clear</button>}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {on && data && (
        <>
          <div className={`max-h-[40vh] overflow-auto border border-slate-100 rounded-lg ${loading ? "opacity-60" : ""}`}>
            <Table heads={["Product · range", "Rack / shelf (placement)", "Rack Master pairs", "Method", ""]} right={[2]}>
              {data.rows.map((r) => (
                <tr key={r._id}><td className={`${tdCls} !py-2`}><b className="text-slate-900">{r.name}</b> · {r.range}</td><td className={`${tdCls} !py-2`}>{r.placement}</td><td className={`${tdCls} !py-2 ${r8}`}>{num(r.total)}</td><td className={`${tdCls} !py-2 whitespace-nowrap`}>{r.method === "power" ? "Per power" : "Box-based"}</td><td className={`${tdCls} !py-2 text-right whitespace-nowrap`}><button type="button" className={btnSm} onClick={() => onOpen(r._id)}>Open{data.can_edit ? " · change" : ""}</button></td></tr>
              ))}
              {!data.rows.length && <EmptyRow cols={5} title="No Rack Master matches" />}
            </Table>
          </div>
          <p className="text-[12.5px] text-slate-500">{plural(data.count, "Rack Master")} found{data.count > data.rows.length ? ` · the first ${data.rows.length} are shown` : ""}</p>
        </>
      )}
    </div>
  );
}

function Lists({ f, put }) {
  const exp = useExport();
  const tab = f.tab === "all" || f.tab === "slow" ? f.tab : "list";
  const days = DAYS.some(([d]) => d === f.days) ? f.days : "90";
  const query = { tab, ...(tab === "all" && f.q ? { q: f.q } : {}), ...(tab === "slow" ? { days } : {}) };
  const { data: got, loading, error } = useList(() => inventoryApi.rackMasters({ ...query, ...(f.page ? { page: f.page } : {}) }), [tab, f.q, days, f.page]);
  // The choices of the search card come with the first list.
  const base = useList(() => inventoryApi.rackMasters({ tab: "list" }), []);
  const data = got?.tab === tab ? got : null;
  const total = (got || base.data)?.total;
  const open = (id) => put({ id: String(id) });
  const set = (patch) => put({ page: "", ...patch });
  const rowProps = (r) => ({ tabIndex: 0, className: "hover:bg-slate-50 cursor-pointer", onClick: () => open(r._id), onKeyDown: (e) => { if (e.key === "Enter") open(r._id); } });

  const load = async () => {
    const all = await inventoryApi.rackMasters({ ...query, all: true });
    if (tab === "slow") return { head: ["Product", "Range", "Power", "Rack Master", "Sold", "Months the rack lasts", "Placement"], rows: all.rows.map((r) => [r.name, r.range, r.power, r.rack_master, r.sold, r.months === null ? "never sold" : r.months, r.placement]) };
    if (tab === "all") return { head: ["Lens", "Range", "Placement", "Rack Master pairs", "Made by", "Status"], rows: all.rows.map((r) => [r.name, r.range, r.placement, r.master ? r.master.total : "", r.master ? `${r.master.detail || r.master.kind} · ${r.master.by}` : "", r.master ? (r.master.changed ? "Super Master changed" : "Set") : "Not set"]) };
    return { head: ["Product", "Range", "Set up by", "How", "Powers", "Total", "Last change"], rows: all.rows.map((r) => [r.name, r.range, r.master.kind, r.master.detail || r.master.kind, r.master.powers, r.master.total, `${dayOf(r.master.at)} · ${r.master.by}`]) };
  };
  const title = tab === "slow" ? `Slow-moving Rack Master powers · ${days} days` : tab === "all" ? "Rack Masters · all ranges" : "Rack Masters";
  const none = (cols, text) => <EmptyRow cols={cols} title={loading ? <><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</> : text} />;
  const rows = data?.rows || [];

  return (
    <>
      <PageHead title="Rack Masters" subtitle={tab === "slow" ? "Slow-moving powers: Rack Master quantity compared with what sold in the period." : "How many pairs of each power should sit on the running rack. Refill demand and Short Powers are worked out from it."} />
      <SearchCard f={f} set={put} options={base.data?.options} onOpen={open} />
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Tabs label="Lists" value={tab} onChange={(t) => set({ tab: t === "list" ? "" : t })} items={[["list", "Products with a Rack Master", total], ["all", "All ranges"], ["slow", "Slow-moving powers"]]} />
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {tab === "slow" && <Tabs label="Period" value={days} onChange={(d) => set({ days: d === "90" ? "" : d })} items={DAYS} />}
          <ExportBtn exp={exp} title={title} load={load} disabled={!rows.length} />
        </span>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {tab === "slow" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
          <Kpi label="Not sold at all" value={data ? num(data.kpis.never) : "…"} hint="powers in a Rack Master" accent="red" tone="bad" />
          <Kpi label="Slow (over 6 months on the rack)" value={data ? num(data.kpis.slow) : "…"} hint="at this period’s selling speed" accent="orange" tone="warn" />
          <Kpi label="Powers checked" value={data ? num(data.kpis.checked) : "…"} hint={data ? `${num(data.kpis.ranges)} ranges` : ""} accent="purple" />
        </div>
      )}
      <div className={`vw-card overflow-hidden ${loading && data ? "opacity-60" : ""}`} style={{ padding: 0 }}>
        {tab === "list" && (
          <Table heads={["Product and range", "Set up by", "Powers", "Rack Master total", "Last change", "Status"]} right={[2, 3]}>
            {rows.map((r) => (
              <tr key={r._id} {...rowProps(r)}>
                <td className={tdCls}><Lens r={r} /></td>
                <td className={tdCls}>{r.master.kind}{r.master.detail && r.master.detail !== r.master.kind && <small className="block text-[12px] text-slate-500">{r.master.detail}</small>}</td>
                <td className={`${tdCls} ${r8}`}>{num(r.master.powers)}</td><td className={`${tdCls} ${r8} font-semibold text-slate-900`}>{num(r.master.total)}</td>
                <td className={`${tdCls} whitespace-nowrap`}>{dayOf(r.master.at)} · {r.master.by}</td><td className={tdCls}><Status master={r.master} /></td>
              </tr>
            ))}
            {!rows.length && none(6, "No Rack Masters yet")}
          </Table>
        )}
        {tab === "all" && (
          <>
            <div className="p-4 flex flex-wrap items-center gap-2 border-b border-slate-100"><SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Lens or range" className="w-[260px]" /><span className="ml-auto text-[12.5px] text-slate-500">{total !== undefined && `${num(total)} ranges have a Rack Master`}</span></div>
            <Table heads={["Lens and range", "Placement", "Rack Master pairs", "Made by", "Status"]} right={[2]}>
              {rows.map((r) => (
                <tr key={r._id} {...rowProps(r)}>
                  <td className={tdCls}><Lens r={r} /></td><td className={tdCls}>{r.placement}</td><td className={`${tdCls} ${r8}`}>{show(r.master?.total)}</td>
                  <td className={tdCls}>{r.master ? <>{r.master.detail || r.master.kind}<small className="block text-[12px] text-slate-500">{r.master.by} · {dayOf(r.master.at)}</small></> : "—"}</td><td className={tdCls}><Status master={r.master} /></td>
                </tr>
              ))}
              {!rows.length && none(5, "Nothing here")}
            </Table>
          </>
        )}
        {tab === "slow" && (
          <Table scroll heads={["Product and range", "Power", "Rack Master", `Sold in ${days} days`, "Months the rack lasts", "Placement"]} right={[2, 3, 4]}>
            {rows.map((r) => (
              <tr key={r._id}>
                <td className={`${tdCls} !py-2`}>{r.name} · {r.range}</td><td className={`${tdCls} !py-2 whitespace-nowrap`}>{r.power}</td><td className={`${tdCls} !py-2 ${r8}`}>{num(r.rack_master)}</td>
                <td className={`${tdCls} !py-2 ${r8}`}>{r.sold ? num(r.sold) : <b className="text-rose-600">0</b>}</td><td className={`${tdCls} !py-2 ${r8} font-semibold`}>{r.months === null ? "never sold" : num(r.months)}</td><td className={`${tdCls} !py-2`}>{r.placement}</td>
              </tr>
            ))}
            {!rows.length && none(6, "No slow powers")}
          </Table>
        )}
        {tab !== "slow" && rows.length > 0 && <Pages data={data} loading={loading} noun="range" onPage={(p) => put({ page: p > 1 ? String(p) : "" })} />}
        {tab === "slow" && data && data.count > rows.length && <p className="px-4 py-2.5 border-t border-slate-100 text-[12.5px] text-slate-500">The first {num(rows.length)} of {num(data.count)} slow powers are shown; the Excel file has all of them.</p>}
      </div>
      {exp.dialog}
    </>
  );
}

export function RackMasters() {
  const [f, put] = useFilters("/inventory/rack-masters", KEYS);
  return f.id ? <RackMasterPage key={f.id} id={f.id} onBack={() => put({ id: "" })} /> : <Lists f={f} put={put} />;
}
