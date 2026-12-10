// Account manager: Business Dashboard (manual 6.5 and 6.6, release 1.14 / 1.18 / 1.24). The account
// manager has no "My work" page: this opens straight after signing in, path My Business › Business
// Dashboard. Built for collecting money: every sale figure has the payment figure next to it.
// No New Order button, and no Total orders, Average order value, Top lens type, Sales by lens type
// or Monthly order count here. Quick actions = Add payment only.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRightLeft, ChevronRight, ListChecks, Loader2, PlayCircle, Receipt, Truck, Wallet, BarChart3 } from "lucide-react";
import { salesIntelService } from "@/services/salesIntelService";
import { inr, inrShort, num } from "@/lib/format";
import { roleLabel, businessLabel, currentUser } from "@/lib/roles";
import { notify } from "@/lib/notify";
import { DateInput, todayISO } from "@/components/common/DateInput";
import { GroupBars } from "./components/Charts";
import { OrderBadge, CardHead, timeAgo } from "./parts";

const segBtn = (on) =>
  `h-8 px-3 rounded-lg text-[12px] font-semibold border transition-colors ${on ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`;

export function BusinessDashboard() {
  const user = currentUser();
  const navigate = useNavigate();
  const [period, setPeriod] = useState("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [olderThan, setOlderThan] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const custom = period === "custom";
  useEffect(() => {
    if (custom && (!from || !to)) return;
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      salesIntelService
        .business({ period, from: custom ? from : undefined, to: custom ? to : undefined, olderThan: olderThan || undefined, overN: olderThan || 120 })
        .then((r) => { if (alive) setData(r.data || null); })
        .catch((e) => { if (alive) notify.error(e.message || "Could not load the business dashboard."); })
        .finally(() => { if (alive) setLoading(false); });
    }, olderThan ? 300 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [period, from, to, olderThan, custom]);

  // A bucket opens Due & Aging with only those parties (manual 6.5 step 5).
  const openBucket = (bucket, days) => navigate({ to: "/billing", search: { tab: "dues", bucket, ...(days ? { days } : {}) } });

  if (!data) {
    return (
      <div className="vw-card p-10 flex items-center justify-center gap-2 text-slate-500 text-[13px]">
        {loading ? <><Loader2 size={16} className="animate-spin" /> Loading the business dashboard…</> : "Could not load the business dashboard."}
      </div>
    );
  }

  const P = data.period;
  const o = data.outstanding;
  const pipeMax = Math.max(1, ...data.pipeline.map((p) => p.n));

  return (
    <div className="flex flex-col gap-4">
      {/* Header and period */}
      <div className="vw-card p-4 sm:p-6 flex flex-col gap-4">
        <div className="text-[12px] text-slate-400">My Business › Business Dashboard</div>
        <div className="flex items-center gap-4 min-w-0">
          <span className="grid place-items-center rounded-full shrink-0 w-14 h-14 text-xl font-bold" style={{ background: "var(--primary-gradient)", color: "var(--on-primary)", boxShadow: "var(--glow)" }}>VO</span>
          <div className="min-w-0">
            <h1 className="text-[20px] lg:text-[24px] font-bold text-slate-900 tracking-tight">Business dashboard</h1>
            <p className="text-[13px] text-slate-500">
              {user?.name} · {roleLabel(user?.role?.name)} · {businessLabel(user?.entity)}
              <br />{P.label === "Custom (from – to)" ? "Custom" : P.label} · {P.text}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Period">
          {data.periods.map((p) => (
            <button key={p.key} type="button" className={segBtn(period === p.key)} onClick={() => { setPeriod(p.key); if (p.key === "custom" && !from) { setTo(todayISO()); } }}>{p.label}</button>
          ))}
          {custom && (
            <span className="inline-flex items-center gap-2">
              <DateInput value={from} onChange={setFrom} noFuture ariaLabel="From" />
              <span className="text-[12px] text-slate-400">to</span>
              <DateInput value={to} onChange={setTo} noFuture min={from || undefined} ariaLabel="To" />
            </span>
          )}
          {loading && <Loader2 size={14} className="animate-spin text-slate-400" />}
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        {/* Total sale and payment received (1.18: stacked inside the card) */}
        <div className="vw-card p-4 sm:p-5 lg:col-span-1">
          <CardHead icon={Receipt} title="Total sale and payment received" note={P.label === "Custom (from – to)" ? "Custom" : P.label} />
          <div className="rounded-xl p-3 mb-2" style={{ background: "var(--t-blue-bg)" }}>
            <div className="text-[12px] text-slate-500">Total sale (goods sent)</div>
            <div className="text-[22px] font-bold text-slate-900">{inr(data.sale)}</div>
          </div>
          <div className="rounded-xl p-3" style={{ background: "var(--t-green-bg)" }}>
            <div className="text-[12px] text-slate-500">Received payment</div>
            <div className="text-[22px] font-bold text-slate-900">{inr(data.paid)}</div>
          </div>
          <div className="text-[12px] text-slate-500 mt-2">
            {data.receivedPct === null ? "No sale in this period" : `Received = ${data.receivedPct}% of the sale in this period`} · difference {inr(Math.abs(data.difference))}
          </div>
        </div>

        {/* Outstanding */}
        <div className="vw-card p-4 sm:p-5 lg:col-span-2">
          <CardHead icon={Wallet} tone="pink" title="Outstanding" right={<Link to="/billing" search={{ tab: "dues" }} className="text-[12px] font-semibold text-blue-600 hover:underline">Due &amp; Aging ›</Link>} />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div><div className="text-[12px] text-slate-400">Total outstanding</div><div className="text-[17px] font-bold text-slate-800">{inr(o.total)}</div></div>
            <div><div className="text-[12px] text-slate-400">Overdue 60 days+</div><div className="text-[17px] font-bold" style={{ color: "var(--down)" }}>{inr(o.over60)}</div></div>
            <div><div className="text-[12px] text-slate-400">Overdue 90 days+</div><div className="text-[17px] font-bold" style={{ color: "var(--down)" }}>{inr(o.over90)}</div></div>
            <div>
              <label className="text-[12px] text-slate-400 flex items-center gap-1.5">
                Older than
                <input
                  value={olderThan}
                  onChange={(e) => setOlderThan(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  inputMode="numeric"
                  className="w-14 h-7 rounded-md border border-slate-200 px-1.5 text-[12px] text-slate-700"
                  aria-label="Older than how many days"
                  placeholder="120"
                />
                days:
              </label>
              <div className="text-[17px] font-bold text-slate-800">{inr(o.olderAmount)}</div>
              {o.olderThan ? (
                <button type="button" onClick={() => openBucket("over", o.olderThan)} className="text-[12px] font-semibold text-blue-600 hover:underline">{num(o.olderParties)} parties ›</button>
              ) : <span className="text-[12px] text-slate-400">parties ›</span>}
            </div>
          </div>

          <div className="mt-4 text-[13px] font-semibold text-slate-700">Aging buckets <span className="font-normal text-[11px] text-slate-400">click a bucket for its parties</span></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2 mt-2">
            {[...data.aging.buckets, data.aging.older].map((b) => (
              <button key={b.key} type="button" onClick={() => openBucket(b.key, b.days)} className="text-left rounded-xl border border-slate-100 bg-slate-50 hover:bg-slate-100 p-2.5">
                <div className="text-[11px] text-slate-500">{b.label}</div>
                <div className="text-[14px] font-bold text-slate-800">{inr(b.amount)}</div>
                <div className="text-[11px] font-semibold text-blue-600">{num(b.parties)} parties ›</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[1fr_260px]">
        <PayTrend />
        <Link to="/dispatch" className="vw-card p-4 sm:p-5 hover:shadow-md transition-shadow flex flex-col">
          <CardHead icon={Truck} tone="orange" title="Pending dispatch" right={<ChevronRight size={16} className="text-slate-400" />} />
          <div className="text-[34px] font-bold text-slate-800 leading-none">{num(data.pendingDispatch)}</div>
          <div className="text-[12px] text-slate-500 mt-1">waiting to go out</div>
        </Link>
      </div>

      <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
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

        <div className="vw-card p-4">
          <CardHead icon={ListChecks} tone="green" title="Recent orders" right={<Link to="/orders" className="text-[12px] font-semibold text-blue-600 hover:underline">View all</Link>} />
          {data.recentOrders.length === 0 ? (
            <div className="text-[13px] text-slate-400 text-center py-6">No orders yet.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentOrders.map((r) => (
                <li key={r._id}>
                  <Link to="/orders/$id" params={{ id: String(r._id) }} className="flex items-center gap-2 py-2 hover:bg-slate-50 rounded-lg px-1">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-slate-800 truncate">{r.order_number} <span className="font-normal text-slate-500">· {r.shop}</span></div>
                      <div className="text-[11px] text-slate-400">{timeAgo(r.createdAt)}</div>
                    </div>
                    <span className="text-[12px] font-semibold text-slate-700 shrink-0">{inr(r.total_amount)}</span>
                    <OrderBadge status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="vw-card p-4">
          <CardHead icon={PlayCircle} tone="purple" title="Quick actions" />
          <Link to="/billing" search={{ tab: "dues" }} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50">
            <span className="grid place-items-center w-8 h-8 rounded-lg" style={{ background: "var(--t-blue-bg)", color: "var(--t-blue-ic)" }}><Receipt size={16} /></span>
            <span className="flex-1 text-[13px] font-semibold text-slate-700">Add payment</span>
            <ChevronRight size={15} className="text-slate-400" />
          </Link>
        </div>
      </div>
    </div>
  );
}

// Payment and sale trend (6.6, release 1.24): one graph, sale (blue) and payment received (green)
// side by side for each week (1M, 2M) or month (6M, 1Y). Its own period.
export function PayTrend() {
  const [range, setRange] = useState("6M");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [d, setD] = useState(null);
  const custom = range === "custom";
  useEffect(() => {
    if (custom && (!from || !to)) return;
    let alive = true;
    salesIntelService
      .payTrend({ range, from: custom ? from : undefined, to: custom ? to : undefined })
      .then((r) => { if (alive) setD(r.data || null); })
      .catch((e) => notify.error(e.message || "Could not load the trend."));
    return () => { alive = false; };
  }, [range, from, to, custom]);

  return (
    <div className="vw-card p-4 sm:p-5">
      <CardHead
        icon={BarChart3}
        title="Payment and sale trend"
        note={d?.text}
        right={
          <>
            <Link to="/billing" search={{ tab: "dues" }} className="text-[12px] font-semibold text-blue-600 hover:underline">Payments ›</Link>
            <Link to="/reports" className="text-[12px] font-semibold text-blue-600 hover:underline">Sales report ›</Link>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 mb-2" role="group" aria-label="Trend period">
        {[["1M", "1M"], ["2M", "2M"], ["6M", "6M"], ["1Y", "1Y"], ["custom", "Custom"]].map(([k, l]) => (
          <button key={k} type="button" className={segBtn(range === k)} onClick={() => setRange(k)}>{l}</button>
        ))}
        {custom && (
          <span className="inline-flex items-center gap-2">
            <DateInput value={from} onChange={setFrom} noFuture ariaLabel="From" />
            <span className="text-[12px] text-slate-400">to</span>
            <DateInput value={to} onChange={setTo} noFuture min={from || undefined} ariaLabel="To" />
          </span>
        )}
      </div>
      {!d ? (
        <div className="h-[240px] grid place-items-center text-[13px] text-slate-400">{custom && (!from || !to) ? "Choose the two dates." : "Loading…"}</div>
      ) : (
        <>
          <GroupBars
            data={d.bars}
            series={[{ key: "sale", name: "Sale (invoiced)", tone: "c-d1" }, { key: "pay", name: "Payment received", tone: "c-d2" }]}
            fmt={(v) => inr(v)}
            short={(v) => inrShort(v)}
          />
          <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-[13px]">
            <span className="text-slate-500">Sale <b className="text-slate-800">{inr(d.sale)}</b></span>
            <span className="text-slate-500">Payment received <b className="text-slate-800">{inr(d.pay)}</b></span>
            <span className="text-slate-500">Payment ÷ sale <b className="text-slate-800">{d.ratio === null ? "—" : `${d.ratio}%`}</b></span>
            <span className="text-slate-500">
              {d.difference >= 0 ? "Sold more than received" : "Received more than sold"}: <b style={{ color: d.difference > 0 ? "var(--down)" : "var(--up)" }}>{inr(Math.abs(d.difference))}</b>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
