import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, BarChart3, Box, CheckCircle2, ChevronRight, Clock, FileText, Glasses, Grid3x3, IndianRupee, Loader2, Lock, Pencil, ShoppingCart, Star, Tag, Truck, Users } from "lucide-react";
import { productApi } from "@/services/productApi";
import { IS_MOCK } from "@/services/purchaseApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { lensTypeLabel } from "@/lib/terms";
import { canOpenInventory } from "@/lib/roles";
import { BarsChart, ComboChart, Donut, LinesChart } from "@/pages/dashboard/components/Charts";
import { CardHead, dmy } from "@/pages/dashboard/parts";
import { Modal, btnPrimary, btnSecondary, inputCls, labelCls } from "@/pages/purchasing/shared";

// Products › a product › Overview & statistics (manual 21.3), one range, in the simulator's order:
// header, Sales, Stock, Purchasing, Master. Purchase data and money come only when the server sends
// them (owners and purchase; people who see prices).
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const month = (k) => { const [y, m] = k.split("-"); return `${MON[Number(m) - 1]} ${y.slice(2)}`; };
// Month labels of a chart; the last month is this month so far (*).
const months = (list) => list.map((x, i) => ({ ...x, label: month(x.month) + (i === list.length - 1 ? "*" : "") }));
const n = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("en-IN"));
const change = (v) => (v === null || v === undefined ? "—" : `${v >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(v))}%`);
const signed = (v) => (Number(v) === 0 ? "0.00" : `${Number(v) > 0 ? "+" : "−"}${Math.abs(Number(v)).toFixed(2)}`);
const STAGE = { held: "Hold", waiting_approval: "Waiting for approval", sent: "Sent", pi_received: "Proforma received", packing_list: "Packing list", shipped: "Shipped", received: "Received" };
const STAGE_TONE = { held: "orange", waiting_approval: "pink", sent: "blue", pi_received: "purple", packing_list: "teal", shipped: "green" };
const STATUS_PILL = { Growing: "bg-emerald-50 text-emerald-700", Stable: "bg-blue-50 text-blue-700", New: "bg-violet-50 text-violet-700", Risky: "bg-amber-50 text-amber-700", Stopped: "bg-rose-50 text-rose-700" };
const KIND = { sph: ["Spherical", "blue"], cyl: ["Cylinder", "purple"], comp: ["Compound", "orange"] };
const th = "py-2 pr-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap";

const powersText = ({ sph, cyl, add }) => [
  `SPH ${signed(sph[1])} to ${signed(sph[0])}`,
  (cyl[0] || cyl[1]) && `CYL ${signed(cyl[1])} to ${signed(cyl[0])}`,
  add && `ADD ${signed(add[0])} to ${signed(add[1])}`,
].filter(Boolean).join(" · ");

const Pill = ({ className, children }) => <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${className}`}>{children}</span>;
const Section = ({ icon: Icon, tone, title, note, children }) => (
  <section className="vw-card p-4 sm:p-5 flex flex-col gap-4">
    <div className="flex items-center gap-2.5">
      <span className="grid place-items-center w-9 h-9 rounded-xl shrink-0" style={{ background: `var(--t-${tone}-bg)`, color: `var(--t-${tone}-ic)` }}><Icon size={18} /></span>
      <div><h2 className="text-[17px] font-bold text-slate-900 leading-tight">{title}</h2>{note && <p className="text-[12px] text-slate-500">{note}</p>}</div>
    </div>
    {children}
  </section>
);
const Panel = ({ children, className = "" }) => <div className={`rounded-xl border border-slate-200 bg-white p-4 min-w-0 ${className}`}>{children}</div>;
const Tile = ({ icon: Icon, tone, label, value, sub, subTone = "text-slate-500" }) => (
  <div className="rounded-xl border border-slate-200 p-3.5 min-w-0" style={{ background: `var(--t-${tone}-bg)` }}>
    <div className="flex items-start gap-2.5">
      <span className="grid place-items-center w-8 h-8 rounded-lg bg-white/80 shrink-0" style={{ color: `var(--t-${tone}-ic)` }}><Icon size={16} /></span>
      <div className="min-w-0"><div className="text-[12px] text-slate-600">{label}</div><div className="text-[19px] font-bold text-slate-900 leading-tight break-words">{value}</div></div>
    </div>
    {sub && <div className={`text-[11.5px] mt-1.5 ${subTone}`}>{sub}</div>}
  </div>
);
const Facts = ({ rows }) => <dl className="divide-y divide-slate-100 text-[13px]">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1.5"><dt className="text-slate-500">{k}</dt><dd className="font-semibold text-slate-800 text-right">{v}</dd></div>)}</dl>;
const Nothing = ({ children }) => <div className="py-6 text-center text-[13px] text-slate-500">{children}</div>;

// The coloured buttons under Stock and Master: { title, text, tone, to, params, search } or onClick.
const Shortcuts = ({ items }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
    {items.map(({ title, text, tone, onClick, ...link }) => {
      const cls = "flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-left hover:shadow-md transition-shadow";
      const style = { background: `var(--qa-${tone}-bg)`, color: `var(--qa-${tone})` };
      const body = <><span><b className="block text-[14px]">{title}</b><span className="block text-[11.5px] opacity-80">{text}</span></span><ChevronRight size={18} className="shrink-0" /></>;
      return onClick ? <button key={title} type="button" onClick={onClick} className={cls} style={style}>{body}</button> : <Link key={title} {...link} className={cls} style={style}>{body}</Link>;
    })}
  </div>
);

function AverageWindow({ id, title, master, count, onClose, onDone }) {
  const average = master.averages[count];
  const [keep, setKeep] = useState(String(average ? Math.max(1, Math.round((master.pairs / average) * 2) / 2) : 6));
  const [busy, setBusy] = useState(false);
  const total = Math.round(average * (Number(keep) || 0));
  const save = async () => {
    setBusy(true);
    try {
      const r = await productApi.setMasterToAverage(id, count, Number(keep));
      notify.success(`Master set to ${n(r.data.total_pairs)} pairs`);
      onDone();
    } catch (e) { notify.error(e.message); setBusy(false); }
  };
  return (
    <Modal title={`Set the master to the ${count}-month average`} subtitle={title} onClose={onClose}
      footer={<><button type="button" className={`${btnSecondary} px-4`} onClick={onClose}>Cancel</button><button type="button" className={`${btnPrimary} px-4`} disabled={busy || !(total > 0)} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save as the new master</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-[12px] text-slate-500">{count}-month average</div><div className="text-xl font-bold">{n(average)}</div><div className="text-[11px] text-slate-500">pairs a month</div></div>
        <div className="rounded-xl bg-slate-50 p-3"><div className="text-[12px] text-slate-500">Master now</div><div className="text-xl font-bold">{n(master.pairs)}</div><div className="text-[11px] text-slate-500">{average ? `${(master.pairs / average).toFixed(1)} months` : ""}</div></div>
      </div>
      <label className="block"><span className={labelCls}>Months of sales to keep</span><input className={inputCls} inputMode="decimal" value={keep} onChange={(e) => setKeep(e.target.value.replace(/[^\d.]/g, ""))} /></label>
      {average ? <p className="text-[13px] text-slate-700">New master: <b>{n(total)}</b> pairs. The shape (which powers get more) stays the same.</p> : <p className="text-[13px] text-amber-700">No sales in the last {count} months, so there is no average to use.</p>}
    </Modal>
  );
}

function DescriptionWindow({ id, title, text, onClose, onDone }) {
  const [value, setValue] = useState(text);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await productApi.setRangeDescription(id, value); notify.success("Description saved"); onDone(); }
    catch (e) { notify.error(e.message); setBusy(false); }
  };
  return (
    <Modal title="Description" subtitle={title} onClose={onClose}
      footer={<><button type="button" className={`${btnSecondary} px-4`} onClick={onClose}>Cancel</button><button type="button" className={`${btnPrimary} px-4`} disabled={busy} onClick={save}>Save</button></>}>
      <textarea rows={4} aria-label="Description" className="w-full px-3 py-2 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500" value={value} onChange={(e) => setValue(e.target.value.slice(0, 1000))} />
    </Modal>
  );
}

const EditButton = ({ onClick }) => <button type="button" onClick={onClick} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"><Pencil size={13} />Edit</button>;

function Header({ d, onEdit }) {
  const h = d.header, P = d.purchase, M = d.money;
  const facts = [
    ["Product code", h.product_code || "—"],
    ["Range ID", [h.item_code, h.range_code].filter(Boolean).join(" · ") || "—"],
    ...(P ? [["Supplier", P.supplier?.name || "—"]] : []),
    ["Index · diameter", `${h.index ?? "—"} · ${h.diameter ? `${h.diameter} mm` : "—"}`],
    ["Powers", powersText(h.powers)],
    ...(M ? [["Price list", M.list_price_pair ? `${inr(M.list_price_pair)} a pair` : "Price on request"]] : []),
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4">
      <div className="vw-card p-4">
        <div className="flex items-center gap-3 mb-4">
          {h.image ? <img src={h.image} alt="" className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0" /> : <span className="grid place-items-center w-16 h-16 rounded-xl bg-blue-50 text-blue-600 shrink-0"><Glasses size={26} /></span>}
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-slate-900">{h.name} {h.range}</h2>
            <div className="flex flex-wrap gap-1.5 mt-1"><Pill className="bg-blue-50 text-blue-700">{lensTypeLabel(h.lens_type)}</Pill><Pill className={STATUS_PILL[h.status] || STATUS_PILL.Stable}>{h.status}</Pill></div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3">{facts.map(([k, v]) => <div key={k}><div className="text-[11px] text-slate-500">{k}</div><div className="text-[13px] font-semibold text-slate-800 break-words">{v}</div></div>)}</div>
      </div>
      <div className="vw-card p-4 flex flex-col gap-3">
        <CardHead icon={Tag} tone="blue" title={`${h.brand} › ${lensTypeLabel(h.lens_type)}`} right={onEdit && <EditButton onClick={onEdit} />} />
        <div><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Special description</div><p className="text-[13px] text-slate-700 mt-0.5">{h.special || "—"}</p></div>
        <div><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Grade · Returns</div><p className="text-[13px] text-slate-700 mt-0.5">{h.stock_grade || "—"} · {h.return_rule}</p></div>
      </div>
    </div>
  );
}

function Sales({ d }) {
  const { sales: S, stock, purchase: P, money: M } = d;
  const D = P?.demand;
  const forecast = D && [...months(D.actual).map((x) => ({ label: x.label, value: x.pairs })), ...D.forecast.map((x) => ({ label: `${month(x.month)} ↗`, value: x.pairs, dim: true }))];
  return (
    <Section icon={BarChart3} tone="blue" title="Sales" note={`${S.fy_label} and last 6 months`}>
      <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3">
        {P && <Tile icon={ShoppingCart} tone="green" label="Purchased (since FY start)" value={`${n(P.purchased_fy_pairs)} pairs`} sub={P.purchased_fy_value ? `≈ ${inr(P.purchased_fy_value)} at the purchase price` : "received from suppliers"} />}
        <Tile icon={IndianRupee} tone="blue" label="Sales (since FY start)" value={M ? inr(M.sales_fy_value) : `${n(S.fy_pairs)} pairs`} sub={`${n(S.fy_pairs)} pairs · ${change(S.change_pct)} vs last year`} />
        <Tile icon={Box} tone="purple" label="Stock value" value={M?.stock_value != null ? inr(M.stock_value) : `${n(stock.total)} pairs`} sub={M ? `${n(stock.total)} pairs at price list` : "running and reserve"} />
        <Tile icon={Users} tone="orange" label="Unique parties" value={n(S.parties_90)} sub={`last 90 days · ${n(S.parties_30)} in 30 days (${change(S.parties_30_change_pct)})`} />
        <Tile icon={CheckCircle2} tone="teal" label="Order fulfilment" value={S.fulfilment_pct === null ? "—" : `${S.fulfilment_pct}%`} sub="pairs not cancelled · 90 days" />
        <Tile icon={Glasses} tone="pink" label="Total pairs sold" value={n(S.sold_6m_pairs)} sub={`last 6 months · ${change(S.sold_6m_change_pct)} vs 6 before`} />
      </div>
      {(D || M) && (
        <div className={`grid grid-cols-1 gap-4 ${D && M ? "xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}`}>
          {D && (
            <Panel>
              <CardHead icon={BarChart3} tone="green" title="Sales: forecast & demand" note={`for the next purchase cycle (${D.cycle_months} months: ${P.supplier ? `${P.supplier.name}’s` : "the supplier’s"} lead time + 1)`} />
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-3">
                {[
                  ["Sales velocity", `${n(D.velocity)} pairs/mo`, "average of the last 6 full months"],
                  ["Sales growth", `${change(D.growth_mom_pct)} MoM`, `${change(D.growth_yoy_pct)} vs same month last year`],
                  ["Projected demand", `${n(D.projected_pairs)} pairs`, `next ${D.cycle_months} months`],
                  ["Best-selling power", D.best_power ? D.best_power.power : "—", D.best_power ? `${n(D.best_power.pairs)} pairs in 90 days` : ""],
                  ["Return rate", D.return_rate_pct === null ? "—" : `${D.return_rate_pct}%`, `${n(D.returned_pairs)} pairs returned · 90 days`],
                ].map(([k, v, sub]) => <div key={k} className="rounded-xl border border-slate-100 px-3 py-2.5 min-w-0"><span className="block text-[11.5px] text-slate-500">{k}</span><b className="block text-[15px] text-slate-900 break-words">{v}</b><small className="block text-[11px] text-slate-400">{sub}</small></div>)}
              </div>
              <BarsChart data={forecast} fmt={(v) => `${n(v)} pairs`} short={n} height={230} splitBefore={forecast[D.actual.length]?.label} />
              <p className="text-[11px] text-slate-500 mt-1">Lighter bars after the dashed line are the forecast: the last 6 full months’ trend with the season taken out, then the season put back. * this month so far.</p>
            </Panel>
          )}
          {M && (
            <Panel>
              <CardHead icon={Tag} tone="purple" title="Prices sold range" note="pairs · 90 days" />
              {M.prices_sold.pairs ? <Donut parts={M.prices_sold.bands.map((b) => ({ name: b.label, value: b.pairs }))} center={n(M.prices_sold.pairs)} sub="pairs" /> : <Nothing>No sales in 90 days</Nothing>}
            </Panel>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel>
          <CardHead icon={Users} tone="orange" title="Parties by quantity per order" note="90 days" />
          {S.order_sizes.orders ? <Donut parts={Object.entries(S.order_sizes.buckets).map(([k, v]) => ({ name: `${k} pairs`, value: v }))} center={n(S.order_sizes.avg_pairs)} sub="avg pairs" /> : <Nothing>No orders in 90 days</Nothing>}
        </Panel>
        <Panel>
          <CardHead icon={Users} tone="purple" title="Unique parties each month" />
          <BarsChart data={months(S.parties_monthly).map((x) => ({ label: x.label, value: x.parties }))} fmt={(v) => `${n(v)} parties`} short={n} height={190} />
        </Panel>
        <Panel>
          <CardHead icon={Star} tone="pink" title="Top shops for this range" note="90 days" />
          {S.top_shops.length ? (
            <ol className="divide-y divide-slate-100">{S.top_shops.map((s, i) => (
              <li key={s._id}><Link to={`/customer/${s._id}`} className="flex items-center gap-2.5 py-1.5 text-[13px] hover:text-blue-600"><span className="grid place-items-center w-5 h-5 rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 shrink-0">{i + 1}</span><span className="min-w-0 flex-1"><b className="block truncate">{s.name}</b><span className="block text-[11px] text-slate-400">{s.city}</span></span><span className="font-semibold tabular-nums whitespace-nowrap">{n(s.pairs)} pairs</span></Link></li>
            ))}</ol>
          ) : <Nothing>No sales in 90 days</Nothing>}
        </Panel>
      </div>
    </Section>
  );
}

function Stock({ d, id }) {
  const { stock, purchase: P } = d;
  const master = P?.master;
  const parts = [
    ...(P ? [["In transit (shipped)", P.pipeline.in_transit, "#fbbf24"], ["In production (proforma / packing)", P.pipeline.in_production, "#8b5cf6"], ["Ordered (sent)", P.pipeline.ordered, "#f43f5e"]] : []),
    ["Running stock", stock.running, "#34c38f"],
    ["Reserve stock (godowns)", stock.reserve, "#3b82f6"],
  ];
  const total = parts.reduce((a, x) => a + x[1], 0);
  const rows = months(stock.months);
  return (
    <Section icon={Box} tone="green" title="Stock" note="this range">
      <div className={`grid grid-cols-2 gap-3 ${P ? "lg:grid-cols-4" : ""}`}>
        <Tile icon={Box} tone="green" label="Running stock" value={`${n(stock.running)} pairs`} sub="on the floors, for orders" />
        <Tile icon={Lock} tone="purple" label="Reserve stock" value={`${n(stock.reserve)} pairs`} sub="Godown 1 and 2" />
        {P && <Tile icon={AlertTriangle} tone="pink" label="Shortage" value={master?.shortage_pct != null ? `${master.shortage_pct}%` : "—"} sub={master?.shortage_pairs != null ? `${n(master.shortage_pairs)} pairs below the Product Master · ${n(master.zero_powers)} powers at 0` : "no Product Master yet"} />}
        {P && <Tile icon={Truck} tone="blue" label="Min. order qty (MOQ)" value={P.moq_pairs ? `${n(P.moq_pairs)} pairs` : "Not set"} sub={P.supplier ? `per order to ${P.supplier.name}` : "no supplier chosen"} />}
      </div>
      <Panel>
        <div className="flex justify-between text-[14px] mb-2"><b>Total stock, all of it</b><b className="tabular-nums">{n(total)} pairs</b></div>
        <div className="flex h-[22px] rounded-lg overflow-hidden bg-slate-100" role="img" aria-label={parts.map(([t, v]) => `${t}: ${n(v)} pairs`).join(", ")}>{parts.filter((x) => x[1] > 0).map(([t, v, c]) => <span key={t} style={{ width: `${(v / total) * 100}%`, background: c }} title={`${t}: ${n(v)}`} />)}</div>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2.5 text-[12.5px]">{parts.map(([t, v, c]) => <span key={t} className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full" style={{ background: c }} />{t}: <b>{n(v)}</b></span>)}</div>
      </Panel>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel><CardHead icon={BarChart3} tone="green" title="Stock at month end" note="pairs" /><BarsChart data={rows.map((x) => ({ label: x.label, value: x.stock }))} fmt={(v) => `${n(v)} pairs`} short={n} /></Panel>
        <Panel><CardHead icon={BarChart3} tone="blue" title="Sales vs total stock" note="pairs" /><ComboChart data={rows.map((x) => ({ label: x.label, value: x.sales, before: x.stock }))} fmt={(v) => `${n(v)} pairs`} short={n} barName="Sales (pairs a month)" lineName="Stock at month end" /></Panel>
      </div>
      <p className="text-[11px] text-slate-500">* The last bar is today’s stock. Earlier month ends are worked out from the stock movements.</p>
      <Shortcuts items={[
        { title: "Live stock", text: "Running and reserve, power by power", tone: "blue", to: "/products/$id", params: { id }, search: { view: "mx" } },
        ...(canOpenInventory() ? [{ title: "Reserve stock", text: "Godown stock and refills", tone: "purple", to: "/replenishment" }] : []),
        ...(P ? [
          { title: "Product Master", text: "The quantity to keep, power by power", tone: "green", ...masterLink(id, master) },
          { title: "Shortage check", text: "Powers below the Product Master", tone: "orange", to: "/purchasing/alerts" },
        ] : []),
      ]} />
    </Section>
  );
}

// Purchasing is still a design preview (no real orders or masters there yet): open its lists then.
const masterLink = (id, master) => (IS_MOCK || !master ? { to: "/purchasing/product-masters" } : { to: "/purchasing/product-masters/$id", params: { id } });

function Purchasing({ P }) {
  const navigate = useNavigate();
  return (
    <Section icon={Truck} tone="teal" title="Purchasing" note="this range">
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3">{P.stages.map((s) => <Tile key={s.stage} icon={Truck} tone={STAGE_TONE[s.stage]} label={STAGE[s.stage]} value={n(s.orders)} sub={`${n(s.pairs)} pairs`} />)}</div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
        <Panel>
          <CardHead title="Purchase orders of this range" right={<span className="text-[12px] text-slate-500">{n(P.open)} open · {n(P.closed)} closed</span>} />
          <div className="overflow-auto max-h-[360px]">
            <table className="w-full text-[12.5px]"><thead><tr className="border-b border-slate-100"><th className={th}>Date</th><th className={th}>PO</th><th className={th}>Supplier</th><th className={`${th} !text-right`}>Pairs</th><th className={th}>Status</th><th className={th}>Received</th></tr></thead>
              <tbody className="divide-y divide-slate-50">
                {P.orders.map((o) => (
                  <tr key={o._id} onClick={IS_MOCK ? undefined : () => navigate({ to: "/purchasing/orders/$id", params: { id: String(o._id) } })} className={IS_MOCK ? "" : "cursor-pointer hover:bg-slate-50"}>
                    <td className="py-2 pr-3 whitespace-nowrap">{dmy(o.date)}</td><td className="pr-3 font-bold whitespace-nowrap">{o.po_number}</td><td className="pr-3">{o.supplier}</td><td className="pr-3 text-right tabular-nums">{n(o.pairs)}</td>
                    <td className="pr-3"><Pill className={o.stage === "received" ? "bg-emerald-50 text-emerald-700" : o.stage === "held" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}>{STAGE[o.stage] || o.stage}</Pill></td><td className="whitespace-nowrap">{o.received_at ? dmy(o.received_at) : "—"}</td>
                  </tr>
                ))}
              </tbody></table>
            {!P.orders.length && <Nothing>No purchase orders yet</Nothing>}
          </div>
        </Panel>
        <div className="flex flex-col gap-4 min-w-0">
          <Panel><CardHead icon={BarChart3} tone="blue" title="Orders placed vs sales" note="pairs · last 12 months" /><LinesChart data={months(P.ordered_vs_sales)} fmt={(v) => `${n(v)} pairs`} short={n} series={[{ key: "ordered", name: "Ordered from suppliers", tone: "c-d4" }, { key: "sales", name: "Sold to shops", tone: "c-d1" }]} /></Panel>
          <Panel>
            <CardHead icon={Clock} tone="orange" title="Supplier lead time" note="last 3 received" />
            {P.lead_times.length ? <table className="w-full text-[12.5px]"><thead><tr className="border-b border-slate-100"><th className={th}>PO</th><th className={th}>Ordered</th><th className={th}>Received</th><th className={`${th} !text-right`}>Days</th></tr></thead><tbody className="divide-y divide-slate-50">{P.lead_times.map((l) => <tr key={l.po_number}><td className="py-1.5 font-bold">{l.po_number}</td><td>{dmy(l.ordered_at)}</td><td>{dmy(l.received_at)}</td><td className="text-right font-bold pr-3">{l.days}</td></tr>)}</tbody></table> : <Nothing>Nothing received yet</Nothing>}
            <p className="text-[11.5px] text-slate-500 mt-2">{P.supplier ? `${P.supplier.name} · usual lead time ${n(P.supplier.lead_time_months)} months` : "No supplier chosen"} · MOQ {P.moq_pairs ? `${n(P.moq_pairs)} pairs` : "not set"}</p>
          </Panel>
        </div>
      </div>
    </Section>
  );
}

function Master({ d, id, title, reload }) {
  const h = d.header, m = d.purchase.master;
  const [average, setAverage] = useState(null); // 3 or 6
  const [describing, setDescribing] = useState(false);
  const description = h.description || [powersText(h.powers), h.special, `Index ${h.index ?? "—"}${h.diameter ? `, ${h.diameter} mm` : ""}`].filter(Boolean).join(". ");
  const edit = m?.last_edit, sm = m?.super_master;
  return (
    <Section icon={Lock} tone="purple" title="Master" note="the most stock to keep for this range">
      {!m ? <Nothing>This range has no Product Master yet.</Nothing> : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <Tile icon={Lock} tone="green" label="Product Master quantity" value={`${n(m.pairs)} pairs`} sub={[m.months_covered !== null && `≈ ${m.months_covered} months of sales`, m.how].filter(Boolean).join(" · ")} />
            {m.split.map((x) => {
              const gap = x.master_pct === null || x.sales_pct === null ? null : x.sales_pct - x.master_pct;
              return <Tile key={x.kind} icon={Grid3x3} tone={KIND[x.kind][1]} label={KIND[x.kind][0]}
                value={<>{x.master_pct ?? "—"}{x.master_pct !== null && "%"} <small className="text-[12px] font-medium text-slate-500">master</small> · {x.sales_pct ?? "—"}{x.sales_pct !== null && "%"} <small className="text-[12px] font-medium text-slate-500">sales</small></>}
                sub={gap !== null ? `Sales ${gap >= 0 ? "+" : "−"}${Math.abs(gap)} pts vs master` : x.master_pct === null ? "the master is by SPH and ADD, without cylinder" : "no sales in 90 days"}
                subTone={gap === null ? "text-slate-500" : Math.abs(gap) > 5 ? "text-rose-600 font-semibold" : "text-emerald-700 font-semibold"} />;
            })}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel><CardHead icon={Pencil} tone="pink" title="Last master quantity edit" /><Facts rows={edit ? [["Edited on", dmy(edit.at)], ["Edited by", edit.by || "—"], ...(edit.what ? [["What", edit.what]] : []), ["Previous quantity", `${n(edit.previous_pairs)} pairs`], ["New quantity", `${n(edit.new_pairs)} pairs`]] : [["No edits yet", `Made ${dmy(m.created.at)}${m.created.by ? ` by ${m.created.by}` : ""}`]]} /></Panel>
            <Panel><CardHead icon={Lock} tone="purple" title="Super Master detail" /><Facts rows={sm ? [["Copied from", [sm.code, sm.title].filter(Boolean).join(" · ")], ["Super Master", [sm.updated_at && dmy(sm.updated_at), sm.updated_by].filter(Boolean).join(" · ") || "—"], ["Copied to this master", sm.copied_at ? dmy(sm.copied_at) : "—"], ["Version running", `v${sm.version_used}${sm.latest_version > sm.version_used ? ` (newest is v${sm.latest_version})` : ""}`]] : [["Made from", "—"]]} /></Panel>
          </div>
          <Panel><CardHead icon={BarChart3} tone="green" title="Master trend" note="last 6 months" /><LinesChart data={months(m.trend)} fmt={(v) => `${n(v)} pairs`} short={n} series={[{ key: "master", name: "Product Master (pairs)", tone: "c-d2" }, { key: "sales", name: "Sales (pairs a month)", tone: "c-d1", dash: true }]} /></Panel>
        </>
      )}
      <Panel>
        <CardHead icon={FileText} tone="green" title="Description" right={d.can.edit && <EditButton onClick={() => setDescribing(true)} />} />
        <p className="text-[13px] text-slate-700 whitespace-pre-line">{description}</p>
      </Panel>
      <Shortcuts items={[
        { title: "Open master", text: "The Product Master, power by power", tone: "blue", ...masterLink(id, m) },
        ...(m && d.can.set_master ? [3, 6].map((count) => ({ title: `Set to ${count}-month average`, text: `Master = ${count}-month average × months to keep`, tone: count === 3 ? "green" : "purple", onClick: () => setAverage(count) })) : []),
      ]} />
      {average && <AverageWindow id={id} title={title} master={m} count={average} onClose={() => setAverage(null)} onDone={() => { setAverage(null); reload(); }} />}
      {describing && <DescriptionWindow id={id} title={title} text={h.description} onClose={() => setDescribing(false)} onDone={() => { setDescribing(false); reload(); }} />}
    </Section>
  );
}

// onEdit: opens Edit product details (only for people who may edit).
export function RangeOverview({ id, onEdit }) {
  const [d, setD] = useState(null);
  const load = () => productApi.rangeOverview(id).then((r) => setD(r.data)).catch((e) => notify.error(e.message || "Could not load the overview."));
  useEffect(() => { setD(null); load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="vw-card p-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>;
  const h = d.header, M = d.money;

  if (d.rx) {
    return (
      <div className="flex flex-col gap-4">
        <Header d={d} onEdit={onEdit} />
        <div className="vw-card p-4 flex flex-col gap-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-[13px] text-blue-900">RX lenses are made at the lab for each order, so there is no stock to keep. Orders go: confirmed → sent to lab → received from lab → repackaged → picked.</div>
          <Facts rows={[["Range", powersText(h.powers)], ...(M ? [["Price file", M.list_price_pair ? `${inr(M.list_price_pair)} a pair` : "Price on request"]] : [])]} />
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Header d={d} onEdit={onEdit} />
      <Sales d={d} />
      <Stock d={d} id={id} />
      {d.purchase && <Purchasing P={d.purchase} />}
      {d.purchase && <Master d={d} id={id} title={`${h.name} ${h.range}`} reload={load} />}
    </div>
  );
}
