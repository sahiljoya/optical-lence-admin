// Detail page behind a dashboard widget (manual 6.1): Total orders, Avg order value or Pending
// dispatch. At the top Parcel and Stock (bulk) sit side by side with their own numbers; clicking
// one shows only those orders on the whole page, clicking it again shows all.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Package, Truck, Tag, Loader2, ArrowLeft, Clock, BarChart3, Users, Ship } from "lucide-react";
import { dashboardService } from "@/services/dashboardService";
import { inr, num } from "@/lib/format";
import { businessLabel, currentUser } from "@/lib/roles";
import { notify } from "@/lib/notify";
import { TrendChart, BarsChart, BarList } from "./components/Charts";
import { PERIOD_OPTIONS, TYPE_OPTIONS, TYPE_LABEL, OrderBadge, Badge, Delta, CardHead, dmy, timeAgo } from "./parts";
import { hasPermission } from "@/lib/permissions";

const TITLES = { orders: "Orders", aov: "Average order value", dispatch: "Pending dispatch" };
const selectCls = "h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer";

function Kpi({ tone, icon: Icon, label, value, delta, sub }) {
  return (
    <div className="vw-tile" style={{ background: `var(--t-${tone}-bg)` }}>
      <div className="flex gap-3">
        <span className="grid place-items-center shrink-0 w-10 h-10 rounded-xl" style={{ background: `var(--t-${tone}-ic)`, color: "var(--on-primary)" }}><Icon size={18} /></span>
        <div className="min-w-0">
          <div className="text-[12px] text-slate-500 font-medium">{label}</div>
          <div className="text-[20px] font-bold text-slate-800 leading-tight">{value}</div>
        </div>
      </div>
      <div className="mt-2 text-[11px] text-slate-500">{delta}{delta && sub ? " " : ""}{sub}</div>
    </div>
  );
}

export function Insight({ kind, period = "month", type = "" }) {
  const navigate = useNavigate();
  const [loaded, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const user = currentUser();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    dashboardService
      .getInsight(kind, period, type)
      .then((res) => { if (alive) setData(res.data ? { ...res.data, _kind: kind } : null); })
      .catch((err) => { if (alive) { setData(null); notify.error(err.message || "Could not load this page."); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [kind, period, type]);

  const go = (patch) => navigate({ to: "/dashboard/$kind", params: { kind: patch.kind || kind }, search: { period: patch.period ?? period, type: (patch.type ?? type) || undefined } });
  // Moving from one detail tab to another: the last tab's figures have other fields, so they are
  // not shown under the new tab (that crashed the page) until its own figures arrive.
  const data = loaded && loaded._kind === kind ? loaded : null;
  const P = data?.period;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col md:flex-row md:items-end gap-3 mt-1">
        <div className="flex-1 min-w-0">
          <div className="text-[12px] text-slate-400"><Link to="/" className="hover:underline">Dashboard</Link> › {TITLES[kind]}</div>
          <h1 className="text-[22px] font-bold text-slate-900">{TITLES[kind]}</h1>
          <p className="text-[13px] text-slate-500">
            {P ? `${P.label} · ${dmy(P.a)} to ${dmy(P.b)} · ` : ""}{businessLabel(user?.entity)}{type ? ` · ${TYPE_LABEL[type]} only` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/" className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50"><ArrowLeft size={15} /> Dashboard</Link>
          <select value={type} onChange={(e) => go({ type: e.target.value })} className={selectCls} aria-label="Order type">
            {TYPE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {kind !== "dispatch" && (
            <select value={period} onChange={(e) => go({ period: e.target.value })} className={selectCls} aria-label="Period">
              {PERIOD_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
        </div>
      </div>

      {/* Other detail pages */}
      <div className="flex gap-1.5 flex-wrap">
        {Object.entries(TITLES).filter(([k]) => k !== "aov" || hasPermission("VIEW_REPORTS")).map(([k, l]) => (
          <button key={k} type="button" onClick={() => go({ kind: k })} className={`h-8 px-3 rounded-full text-[12px] font-semibold border cursor-pointer ${k === kind ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{l}</button>
        ))}
      </div>

      {!data ? (
        <div className="vw-card p-10 flex items-center justify-center gap-2 text-slate-500 text-[13px]">
          {loading ? <><Loader2 size={16} className="animate-spin" /> Loading…</> : "Could not load this page."}
        </div>
      ) : (
        <>
          {/* Parcel and Stock side by side */}
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            {data.split.map((s) => {
              const on = type === s.type;
              const Icon = s.type === "parcel" ? Package : Ship;
              return (
                <button key={s.type} type="button" aria-pressed={on} onClick={() => go({ type: on ? "" : s.type })}
                  className={`vw-card p-4 text-left flex gap-3 items-start cursor-pointer transition-shadow hover:shadow-md ${on ? "ring-2 ring-blue-500" : ""}`}>
                  <span className="grid place-items-center w-10 h-10 rounded-xl shrink-0" style={{ background: s.type === "parcel" ? "var(--t-green-bg)" : "var(--t-orange-bg)", color: s.type === "parcel" ? "var(--t-green-ic)" : "var(--t-orange-ic)" }}><Icon size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] text-slate-500">{TYPE_LABEL[s.type]}{on ? " · showing only these" : ""}</div>
                    {kind === "dispatch" ? (
                      <>
                        <div className="text-[22px] font-bold text-slate-800">{num(s.count)} <span className="text-[13px] font-normal text-slate-500">orders waiting to go out</span></div>
                        <div className="text-[12px]">
                          {s.late ? <b style={{ color: "var(--down)" }}>{s.late} late</b> : <b style={{ color: "var(--up)" }}>None late</b>} · {s.type === "parcel" ? "Parcel orders must go out the same day they are placed." : "Stock (bulk) orders can go out within 1 to 2 days."}
                        </div>
                        <div className="text-[11px] text-slate-400">{s.packed} packed{s.waiting ? ` · ${s.waiting} new orders not confirmed yet` : ""}</div>
                      </>
                    ) : kind === "aov" ? (
                      <>
                        <div className="text-[22px] font-bold text-slate-800">{inr(s.aov)}</div>
                        <div className="text-[12px]"><Delta value={s.aovDelta} /> <span className="text-slate-500">vs {P.cmp}</span></div>
                        <div className="text-[11px] text-slate-400">{num(s.orders)} orders · {s.orders ? (s.pieces / 2 / s.orders).toFixed(1) : 0} pairs an order on average</div>
                      </>
                    ) : (
                      <>
                        <div className="text-[22px] font-bold text-slate-800">{num(s.orders)}</div>
                        <div className="text-[12px]"><Delta value={s.ordersDelta} /> <span className="text-slate-500">vs {P.cmp}</span></div>
                        <div className="text-[11px] text-slate-400">{s.share}% of all orders · {num(s.pieces / 2)} pairs</div>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {kind === "orders" && (
            <>
              <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <Kpi tone="green" icon={Package} label="Orders" value={num(data.kpis.orders)} delta={<Delta value={data.kpis.ordersDelta} />} sub={`vs ${P.cmp}`} />
                <Kpi tone="blue" icon={BarChart3} label="Pairs ordered" value={num(data.kpis.pieces / 2)} delta={<Delta value={data.kpis.piecesDelta} />} />
                <Kpi tone="teal" icon={Users} label="Customers who ordered" value={num(data.kpis.customers)} delta={<Delta value={data.kpis.customersDelta} />} />
                <Kpi tone="orange" icon={Clock} label="Urgent orders" value={num(data.kpis.urgent)} sub="in this period" />
              </div>
              <div className="vw-card p-4">
                <CardHead icon={BarChart3} tone="green" title="Orders" note="over the period" />
                <TrendChart data={data.series} fmt={(v) => `${num(Math.round(v))} orders`} short={(v) => num(Math.round(v))} height={260} />
              </div>
              <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                <div className="vw-card p-4">
                  <CardHead icon={Clock} tone="orange" title="Time of day" note="orders placed (IST)" />
                  <BarsChart data={data.byHour.map((h) => ({ label: h.label, value: h.n }))} fmt={(v) => `${num(v)} orders`} short={num} showValues={false} />
                </div>
                <div className="vw-card p-4">
                  <CardHead icon={Tag} tone="purple" title="By price grade" />
                  <BarList rows={data.byTier.map((t) => ({ name: t.name, value: t.orders }))} fmt={(v) => `${num(v)} orders`} />
                </div>
              </div>
            </>
          )}

          {kind === "aov" && (
            <>
              <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <Kpi tone="purple" icon={Tag} label="Avg order value" value={inr(data.kpis.aov)} delta={<Delta value={data.kpis.aovDelta} />} sub={`vs ${P.cmp}`} />
                <Kpi tone="blue" icon={BarChart3} label="Median order" value={inr(data.kpis.median)} sub="half the orders are below this" />
                <Kpi tone="green" icon={Package} label="Pairs per order" value={(data.kpis.piecesPerOrder / 2).toFixed(1)} />
                <Kpi tone="orange" icon={Tag} label="Largest order" value={inr(data.kpis.largest)} />
              </div>
              <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                <div className="vw-card p-4">
                  <CardHead icon={BarChart3} tone="purple" title="Average order value" note="over the period" />
                  <TrendChart data={data.series} fmt={(v) => inr(v)} short={(v) => inr(v)} />
                </div>
                <div className="vw-card p-4">
                  <CardHead icon={Package} tone="blue" title="Orders by size" />
                  <BarsChart data={data.bySize.map((b) => ({ label: b.label, value: b.n }))} fmt={(v) => `${num(v)} orders`} short={num} />
                </div>
              </div>
              <div className="vw-card p-4">
                <CardHead icon={Users} tone="green" title="Average order by price grade" />
                <BarList rows={data.byTier.map((t) => ({ name: t.name, value: t.aov, sub: `${num(t.orders)} orders` }))} fmt={inr} />
              </div>
            </>
          )}

          {kind === "dispatch" && (
            <>
              <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <Kpi tone="blue" icon={Package} label="Confirmed" value={num(data.kpis.confirmed)} sub="stock kept aside, to pick" />
                <Kpi tone="teal" icon={Package} label="Picking" value={num(data.kpis.picking)} />
                <Kpi tone="purple" icon={Truck} label="Packed" value={num(data.kpis.packed)} sub="waiting for the courier" />
                <Kpi tone="pink" icon={Clock} label="Late" value={num(data.kpis.late)} sub={`${num(data.kpis.older6h)} older than 6 hours`} />
              </div>
              <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
                <div className="vw-card p-4">
                  <CardHead icon={Truck} tone="orange" title="Packed, by courier" />
                  <BarList rows={data.byCourier.map((c) => ({ name: c.name, value: c.n }))} fmt={(v) => `${num(v)} orders`} />
                </div>
                <div className="vw-card p-4">
                  <CardHead icon={Clock} tone="pink" title="Oldest open orders" right={<Link to="/orders" className="text-[12px] font-semibold text-blue-600 hover:underline">Orders</Link>} />
                  {data.oldest.length === 0 ? (
                    <div className="text-[13px] text-slate-400 text-center py-6">Nothing is waiting to go out.</div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {data.oldest.map((o) => (
                        <li key={o._id}>
                          <Link to="/orders/$id" params={{ id: String(o._id) }} className="flex items-center gap-2 py-2 px-1 rounded-lg hover:bg-slate-50">
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-semibold text-slate-800 truncate">{o.order_number} <span className="font-normal text-slate-500">· {o.shop}</span></div>
                              <div className="text-[11px] text-slate-400">{timeAgo(o.createdAt)} · {o.order_type === "parcel" ? "Parcel" : "Stock"}{o.is_urgent ? " · Urgent" : ""}</div>
                            </div>
                            {o.late && <Badge tone="bad">Late</Badge>}
                            <OrderBadge status={o.status} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
