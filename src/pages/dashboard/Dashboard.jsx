// Owner and Accounts dashboard (manual section 6.1): a bird's-eye view of the business. Every box
// can be clicked. All figures come from GET /admin/dashboard/stats?period= (IST, no cancelled
// orders, the user's business only; money only for those allowed to see it).
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  BarChart3, Package, Tag, Truck, Star, Wallet, CreditCard, ChevronRight, Plus, ListChecks, ArrowRightLeft, Clock,
  AlertTriangle, PlayCircle, CheckCircle2, Trophy, ShoppingCart, Receipt, UserPlus, Scale, Search, Loader2, ArrowLeft, Briefcase,
} from "lucide-react";
import { dashboardService } from "@/services/dashboardService";
import { hasPermission } from "@/lib/permissions";
import { inr, inrShort, num } from "@/lib/format";
import { roleLabel, businessLabel, currentUser, isWorkHomeUser } from "@/lib/roles";
import { notify } from "@/lib/notify";
import { TrendChart, BarsChart, Donut } from "./components/Charts";
import { PERIOD_OPTIONS, TYPE_OPTIONS, OrderBadge, Delta, Spark, CardHead, pctChange, dmy, timeAgo } from "./parts";

const selectCls = "h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer";

// One widget. `to` opens its detail; `type` adds the All / Parcel / Stock choice (kept per widget).
function Tile({ tone, icon: Icon, label, value, delta, sub, spark, to, params, search, type, onType }) {
  const navigate = useNavigate();
  const open = () => to && navigate({ to, params, search });
  return (
    <div
      role={to ? "link" : undefined}
      tabIndex={to ? 0 : undefined}
      onClick={open}
      onKeyDown={(e) => { if (to && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); } }}
      className={`vw-tile ${to ? "cursor-pointer" : ""}`}
      style={{ background: `var(--t-${tone}-bg)` }}
      aria-label={to ? `${label}: open details` : undefined}
    >
      <div className="flex gap-3">
        <span className="grid place-items-center shrink-0 w-11 h-11 rounded-xl" style={{ background: `var(--t-${tone}-ic)`, color: "var(--on-primary)" }}>
          <Icon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-slate-500 font-medium truncate">{label}</div>
          <div className={`font-bold tracking-tight text-slate-800 leading-tight truncate ${String(value).length > 9 ? "text-[17px]" : "text-[22px]"}`} title={String(value)}>{value}</div>
          {onType && (
            <select
              value={type}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) => onType(e.target.value)}
              className="mt-1 h-7 rounded-md border border-slate-200 bg-white/90 px-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
              aria-label={`${label}: show all orders, Parcel or Stock`}
            >
              {TYPE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
        </div>
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="min-w-0">
          {delta}
          <div className="text-[11px] text-slate-500 leading-tight">{sub}</div>
        </div>
        <Spark data={spark} color={`var(--t-${tone}-ic)`} />
      </div>
    </div>
  );
}

export function Dashboard({ initialPeriod = "month" }) {
  const user = currentUser();
  const [period, setPeriod] = useState(initialPeriod);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [types, setTypes] = useState({ orders: "", aov: "", dispatch: "" });
  const [metric, setMetric] = useState("value");

  const canOrder = hasPermission("PLACE_ORDER");
  const workUser = isWorkHomeUser();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    dashboardService
      .getStats(period)
      .then((res) => { if (alive) setData(res.data || null); })
      .catch((err) => { if (alive) notify.error(err.message || "Could not load the dashboard."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [period]);

  const money = !!data?.canSeeSales;
  const dues = data?.receivables;
  const P = data?.period;
  const vs = P ? `vs ${P.cmp}` : "";
  const setType = (k) => (v) => setTypes((t) => ({ ...t, [k]: v }));
  const detail = (kind) => ({ to: "/dashboard/$kind", params: { kind }, search: { period, type: types[kind] || undefined } });

  const months24 = useMemo(() => (data?.months || []).slice(0, 24), [data]);
  const yoy = useMemo(() => {
    if (months24.length < 24) return null;
    const key = metric === "value" && money ? "value" : "orders";
    const last12 = months24.slice(12).reduce((s, m) => s + (m[key] || 0), 0);
    const prev12 = months24.slice(0, 12).reduce((s, m) => s + (m[key] || 0), 0);
    return prev12 ? ((last12 - prev12) / prev12) * 100 : null;
  }, [months24, metric, money]);

  if (!data) {
    return (
      <div className="vw-card p-10 flex items-center justify-center gap-2 text-slate-500 text-[13px]">
        {loading ? <><Loader2 size={16} className="animate-spin" /> Loading the dashboard…</> : "Could not load the dashboard."}
      </div>
    );
  }

  const tile = (k) => data.tiles[types[k] || "all"];
  const disp = data.dispatch[types.dispatch || "all"];
  // Quantities show in pairs (manual 2.1; the server counts pieces): 2 pieces = 1 pair.
  const pairsOf = (pieces) => (Number(pieces) || 0) / 2;
  const lensTotal = data.lens.reduce((s, l) => s + (money ? l.value : pairsOf(l.pieces)), 0);
  const topLens = data.lens.slice().sort((a, b) => (money ? b.value - a.value : pairsOf(b.pieces) - pairsOf(a.pieces)))[0];
  const online = data.header.shopsOnline;

  const tiles = [
    money && (
      <Tile key="sales" tone="blue" icon={BarChart3} label="Total sales" value={inrShort(data.tiles.all.cur.value)}
        delta={<Delta value={pctChange(data.tiles.all.cur.value, data.tiles.all.prev.value)} />} sub={vs}
        spark={data.tiles.all.spark.v} to="/reports" />
    ),
    <Tile key="orders" tone="green" icon={Package} label="Total orders" value={num(tile("orders").cur.n)}
      delta={<Delta value={pctChange(tile("orders").cur.n, tile("orders").prev.n)} />} sub={vs}
      spark={tile("orders").spark.n} {...detail("orders")} type={types.orders} onType={setType("orders")} />,
    money && (
      <Tile key="aov" tone="purple" icon={Tag} label="Avg order value" value={inr(tile("aov").cur.aov)}
        delta={<Delta value={pctChange(tile("aov").cur.aov, tile("aov").prev.aov)} />} sub={vs}
        spark={tile("aov").spark.aov} {...detail("aov")} type={types.aov} onType={setType("aov")} />
    ),
    <Tile key="dispatch" tone="orange" icon={Truck} label="Pending dispatch" value={num(disp.count)}
      delta={disp.late ? <span className="text-[12px] font-semibold" style={{ color: "var(--down)" }}>{disp.late} late</span> : <span className="text-[12px] font-semibold text-slate-500">{disp.packed} packed</span>}
      sub={types.dispatch === "parcel" ? "must go out the same day" : types.dispatch === "bulk" ? "can go in 1 to 2 days" : disp.late ? "past their time" : "waiting to go out"}
      {...detail("dispatch")} type={types.dispatch} onType={setType("dispatch")} />,
    <Tile key="lens" tone="teal" icon={Star} label="Top lens type" value={topLens ? topLens.type : "—"}
      delta={<span className="text-[12px] font-semibold text-slate-500">{topLens && lensTotal ? Math.round(((money ? topLens.value : pairsOf(topLens.pieces)) / lensTotal) * 100) : 0}%</span>}
      sub={money ? "of sales" : "of pairs"} spark={data.tiles.all.spark.n} to={money ? "/reports" : undefined} />,
    dues && money && (
      <Tile key="outstanding" tone="pink" icon={Wallet} label="Outstanding" value={inrShort(dues.outstanding)}
        delta={<span className="text-[12px] font-semibold" style={{ color: dues.overdue60 ? "var(--down)" : "var(--up)" }}>{inrShort(dues.overdue60)}</span>}
        sub="over 60 days" spark={[...dues.ageing].reverse()} to="/billing" search={{ tab: "dues" }} />
    ),
  ].filter(Boolean);

  const trendData = months24.map((m) => ({ label: m.label, value: metric === "value" && money ? m.value : m.orders }));
  const fmtTrend = metric === "value" && money ? (v) => inr(v) : (v) => `${num(Math.round(v))} orders`;
  const shortTrend = metric === "value" && money ? (v) => inrShort(v) : (v) => num(Math.round(v));
  const months13 = (data.months || []).slice(-13).map((m) => ({ label: m.current ? `${m.short}*` : m.short, value: m.orders, dim: m.current }));
  const lensParts = data.lens.map((l) => ({ name: l.type, value: money ? l.value : pairsOf(l.pieces) })).filter((p) => p.value > 0);
  const pipeMax = Math.max(1, ...data.pipeline.map((p) => p.n));
  const nowMonth = (data.months || []).slice(-1)[0];

  const quick = [
    canOrder && { icon: ShoppingCart, label: "Create order", to: "/orders/new", tone: "green" },
    hasPermission("VIEW_BILLING") && { icon: Receipt, label: "Add payment", to: "/billing", search: { tab: "dues" }, tone: "blue" },
    hasPermission("CREATE_CUSTOMER") && { icon: UserPlus, label: "Add customer", to: "/customer-onboard", tone: "purple" },
    hasPermission("MANAGE_COURIER_BILLING") && { icon: Scale, label: "Courier bills", to: "/courier-reconciliation", tone: "orange" },
    hasPermission(["PICK_ORDERS", "MANAGE_DISPATCH"]) && { icon: ListChecks, label: "Pick list", to: "/pick-list", tone: "teal" },
    hasPermission(["VIEW_INVENTORY", "FIND_LENS"]) && { icon: Search, label: "Find a lens", to: "/find-my-lens", tone: "blue" },
  ].filter(Boolean).slice(0, 4);

  return (
    <div className="flex flex-col gap-4">
      {workUser && (
        <div>
          <Link to="/" search={{ view: "work" }} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
            <ArrowLeft size={15} /> Back to My work
          </Link>
        </div>
      )}

      {/* Top card and Credit & Receivables */}
      <div className={`grid gap-4 grid-cols-1 ${dues ? "lg:grid-cols-[1fr_330px]" : ""}`}>
        <div className="vw-card p-4 sm:p-6 flex flex-col gap-4">
          <div className="text-[12px] text-slate-400">Home › Dashboard</div>
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <span className="grid place-items-center rounded-full shrink-0 w-14 h-14 lg:w-16 lg:h-16 text-xl font-bold" style={{ background: "var(--primary-gradient)", color: "var(--on-primary)", boxShadow: "var(--glow)" }}>VO</span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-[20px] lg:text-[24px] font-bold text-slate-900 tracking-tight">Vishal Optical Co.</h1>
                  <span className="vw-pill" style={{ background: "var(--p-delivered-bg)", color: "var(--p-delivered)" }}>Active</span>
                </div>
                <p className="text-[13px] text-slate-500">
                  {roleLabel(user?.role?.name)} dashboard · {user?.name} · {businessLabel(user?.entity)}
                  <br />Activity from {dmy(P.a)} to {dmy(P.b)} (IST)
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-col lg:flex-row lg:items-end gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1 md:border-l md:pl-4 border-slate-100">
              <div><div className="text-[12px] text-slate-400">Period</div><div className="text-[15px] font-semibold text-slate-800">{P.label}</div></div>
              <div><div className="text-[12px] text-slate-400">Orders today</div><div className="text-[15px] font-semibold text-slate-800">{num(data.header.ordersToday)}</div></div>
              <div><div className="text-[12px] text-slate-400">Active customers</div><div className="text-[15px] font-semibold text-slate-800">{num(data.header.activeCustomers)}</div><div className="text-[11px] text-slate-400">ordered in 30 days</div></div>
              <div>
                <div className="text-[12px] text-slate-400">Shops in the apps now</div>
                <div className="text-[15px] font-semibold" style={{ color: online?.total ? "var(--up)" : undefined }}>{online ? num(online.total) : "—"}</div>
                {online && <div className="text-[11px] text-slate-400">{online.mobile} mobile · {online.web} website</div>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className={selectCls} aria-label="Period">
                {PERIOD_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {!workUser && (
                <Link to="/" search={{ view: "work" }} className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
                  <Briefcase size={15} /> My work
                </Link>
              )}
              {canOrder && (
                <Link to="/orders/new" className="vw-btn-primary h-9 px-4 inline-flex items-center gap-1.5 text-[13px]">
                  <Plus size={15} /> New Order
                </Link>
              )}
            </div>
          </div>
          {loading && <div className="text-[12px] text-slate-400 flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Updating…</div>}
        </div>

        {dues && (
          <Link to="/billing" search={{ tab: "dues" }} className="vw-card p-4 sm:p-5 flex flex-col hover:shadow-md transition-shadow">
            <CardHead icon={CreditCard} title="Credit & Receivables" right={<ChevronRight size={16} className="text-slate-400" />} />
            <dl className="flex-1 flex flex-col justify-center">
              {[
                ["Total outstanding", inr(dues.outstanding)],
                ["Overdue (60+ days)", inr(dues.overdue60), "var(--down)"],
                ["Avg payment days", dues.avgPaymentDays === null ? "—" : `${dues.avgPaymentDays} days`],
                ["Credit approvals pending", num(dues.creditPending)],
              ].map(([l, v, c], i) => (
                <div key={l} className="flex justify-between items-center py-2" style={{ borderTop: i ? "1px solid var(--divider)" : undefined }}>
                  <dt className="text-[13px] text-slate-500">{l}</dt>
                  <dd className="text-[14px] font-semibold" style={{ color: c }}>{v}</dd>
                </div>
              ))}
            </dl>
          </Link>
        )}
      </div>

      {/* Widgets */}
      <div className={`grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 ${tiles.length >= 6 ? "xl:grid-cols-6" : tiles.length === 5 ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        {tiles}
      </div>

      {/* Charts */}
      <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
        <div className="vw-card p-4">
          <CardHead icon={BarChart3} title={money ? "Sales trend" : "Order trend"} note={`Last 24 months${yoy === null ? "" : ` · ${yoy >= 0 ? "+" : ""}${yoy.toFixed(1)}% a year`}`}
            right={money && (
              <select value={metric} onChange={(e) => setMetric(e.target.value)} className={`${selectCls} h-8 text-[12px]`} aria-label="Measure">
                <option value="value">Amount (₹)</option>
                <option value="orders">Orders</option>
              </select>
            )} />
          <TrendChart data={trendData} fmt={fmtTrend} short={shortTrend} />
        </div>
        <div className="vw-card p-4">
          <CardHead icon={Package} tone="purple" title={money ? "Sales by lens type" : "Pairs by lens type"} note={P.label} />
          <Donut parts={lensParts} center={money ? inrShort(data.tiles.all.cur.value) : num(pairsOf(data.tiles.all.cur.pieces))} sub={money ? "Total sales" : "Pairs"} />
        </div>
        <Link to="/orders" className="vw-card p-4 md:col-span-2 xl:col-span-1 hover:shadow-md transition-shadow">
          <CardHead icon={BarChart3} tone="green" title="Monthly order count" note="Last 13 months" />
          <BarsChart data={months13} fmt={(v) => `${num(v)} orders`} short={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}K` : num(v))} />
          {nowMonth && <div className="text-[11px] text-slate-400 mt-1">* {nowMonth.short} to date.</div>}
        </Link>
      </div>

      {/* Pipeline, recent orders, dues, quick actions */}
      <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
        <div className="vw-card p-4">
          <CardHead icon={ArrowRightLeft} title="Order pipeline" right={<Link to="/orders" className="text-[12px] font-semibold text-blue-600 hover:underline">Details</Link>} />
          <ul className="space-y-2.5">
            {data.pipeline.map((p, i) => (
              <li key={p.key}>
                <Link to="/orders" className="block group">
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="grid place-items-center w-5 h-5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">{i + 1}</span>
                    <span className="flex-1 text-slate-600 group-hover:text-slate-900">{p.label}</span>
                    <b className="text-slate-800">{num(p.n)}</b>
                  </div>
                  <div className="h-1.5 mt-1 ml-7 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(p.n / pipeMax) * 100}%`, background: "var(--primary-gradient)" }} /></div>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="vw-card p-4 md:col-span-2 xl:col-span-1 xl:row-span-1">
          <CardHead icon={ListChecks} tone="green" title="Recent orders" right={<Link to="/orders" className="text-[12px] font-semibold text-blue-600 hover:underline">View all</Link>} />
          {data.recentOrders.length === 0 ? (
            <div className="text-[13px] text-slate-400 text-center py-6">No orders yet.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentOrders.map((o) => (
                <li key={o._id}>
                  <Link to="/orders/$id" params={{ id: String(o._id) }} className="flex items-center gap-2 py-2 hover:bg-slate-50 rounded-lg px-1">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-slate-800 truncate">{o.order_number} <span className="font-normal text-slate-500">· {o.shop}</span></div>
                      <div className="text-[11px] text-slate-400">{timeAgo(o.createdAt)} · {o.order_type === "parcel" ? "Parcel" : "Stock"}</div>
                    </div>
                    {money && o.total_amount !== undefined && <span className="text-[12px] font-semibold text-slate-700 shrink-0">{inr(o.total_amount)}</span>}
                    <OrderBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {dues ? (
          <Link to="/billing" search={{ tab: "dues" }} className="vw-card p-4 hover:shadow-md transition-shadow">
            <CardHead icon={AlertTriangle} tone="pink" title="Pending & overdue" right={<ChevronRight size={16} className="text-slate-400" />} />
            <div className="space-y-2">
              <div className="rounded-xl p-3" style={{ background: "var(--p-overdue-bg)" }}>
                <div className="text-[12px]" style={{ color: "var(--p-overdue)" }}>Total outstanding</div>
                <div className="text-[18px] font-bold text-slate-800">{inr(dues.outstanding)}</div>
                <div className="text-[11px] text-slate-500">{num(dues.shopsOwing)} shops owe</div>
              </div>
              <div className="rounded-xl p-3" style={{ background: "var(--p-pending-bg)" }}>
                <div className="text-[12px]" style={{ color: "var(--p-pending)" }}>Over 90 days</div>
                <div className="text-[16px] font-bold text-slate-800">{inr(dues.overdue90)}</div>
                <div className="text-[11px] text-slate-500">{num(dues.shops90)} shops</div>
              </div>
              <div className="grid grid-cols-4 gap-1 text-center">
                {["0–30", "30–60", "60–90", "90+"].map((l, i) => (
                  <div key={l} className="rounded-lg bg-slate-50 py-1.5">
                    <div className="text-[10px] text-slate-400">{l} days</div>
                    <div className="text-[11px] font-semibold text-slate-700">{inrShort(dues.ageing[i])}</div>
                  </div>
                ))}
              </div>
            </div>
          </Link>
        ) : (
          <div className="vw-card p-4">
            <CardHead icon={Clock} tone="orange" title="Pending dispatch" note="by type" />
            {["parcel", "bulk"].map((k) => (
              <div key={k} className="flex justify-between py-2 text-[13px] border-t first:border-t-0 border-slate-100">
                <span className="text-slate-600">{k === "parcel" ? "Parcel" : "Stock (bulk)"}</span>
                <span className="font-semibold text-slate-800">{data.dispatch[k].count}{data.dispatch[k].late ? <span style={{ color: "var(--down)" }}> · {data.dispatch[k].late} late</span> : null}</span>
              </div>
            ))}
          </div>
        )}

        <div className="vw-card p-4">
          <CardHead icon={PlayCircle} tone="purple" title="Quick actions" />
          <div className="space-y-2">
            {quick.length === 0 && <div className="text-[13px] text-slate-400">Nothing to start from here.</div>}
            {quick.map((q) => (
              <Link key={q.label} to={q.to} search={q.search} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50">
                <span className="grid place-items-center w-8 h-8 rounded-lg" style={{ background: `var(--t-${q.tone}-bg)`, color: `var(--t-${q.tone}-ic)` }}><q.icon size={16} /></span>
                <span className="flex-1 text-[13px] font-semibold text-slate-700">{q.label}</span>
                <ChevronRight size={15} className="text-slate-400" />
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Needs you and Top customers */}
      <div className={`grid gap-4 grid-cols-1 ${money ? "lg:grid-cols-2" : ""}`}>
        <NeedsYou items={data.needs} />
        {money && (
          <div className="vw-card p-4">
            <CardHead icon={Trophy} tone="teal" title="Top customers" note={P.label} right={<Link to="/reports" className="text-[12px] font-semibold text-blue-600 hover:underline">Details</Link>} />
            {data.topCustomers.length === 0 ? (
              <div className="text-[13px] text-slate-400 text-center py-6">No orders in this period.</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.topCustomers.map((c, i) => (
                  <li key={c._id}>
                    <Link to="/customer/$id" params={{ id: String(c._id) }} className="flex items-center gap-3 py-2 px-1 rounded-lg hover:bg-slate-50">
                      <span className="grid place-items-center w-6 h-6 rounded-full bg-slate-100 text-[11px] font-bold text-slate-500">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-slate-800 truncate">{c.shop}</div>
                        <div className="text-[11px] text-slate-400">{c.city} · {num(c.orders)} orders</div>
                      </div>
                      <span className="text-[13px] font-semibold text-slate-800">{inr(c.value)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// "Needs you": things waiting for this person's decision. "All clear" when nothing is waiting.
export function NeedsYou({ items }) {
  return (
    <div className="vw-card p-4">
      <CardHead icon={CheckCircle2} tone="orange" title="Needs you" note={items.length ? `${items.length} items` : ""} />
      {items.length === 0 ? (
        <div className="text-center py-6">
          <div className="text-[14px] font-semibold text-slate-700">All clear</div>
          <div className="text-[12px] text-slate-400">Nothing is waiting for you right now.</div>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((x, i) => (
            <li key={i}>
              <Link to={x.to} params={x.params} search={x.search} className="flex items-center gap-2 py-2.5 px-1 rounded-lg hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-slate-800 truncate">{x.title}</div>
                  <div className="text-[11px] text-slate-400">{[x.sub, x.when].filter(Boolean).join(" · ")}</div>
                </div>
                <ChevronRight size={15} className="text-slate-400 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
