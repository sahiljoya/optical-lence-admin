// Staff home "My work" (manual 6.2): Good morning with the person's name, big tiles for the work
// waiting now, shortcuts to start something, Needs you, and the latest orders.
// Tile numbers are the same counts as the red numbers in the menu (GET /admin/nav-counts).
// Tiles for screens not built yet (Purchase triggers, Running stock) are added with their sections.
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2, MessageSquare, PhoneCall, BellRing, MonitorSmartphone, ListTodo, ListChecks, Truck, RefreshCw, Undo2, ShieldCheck, Headphones, Plus, Search, ClipboardList, Users, BarChart3, Loader2, ChevronRight,
} from "lucide-react";
import { dashboardService } from "@/services/dashboardService";
import { navService } from "@/services/navService";
import { hasPermission } from "@/lib/permissions";
import { inr, num } from "@/lib/format";
import { roleLabel, businessLabel, currentUser, canOpenBusinessDashboard, canOpenPaymentReminders } from "@/lib/roles";
import { NeedsYou } from "./Dashboard";
import { OrderBadge, CardHead, greeting, dmy, timeAgo } from "./parts";

const TONES = ["blue", "green", "purple", "orange", "teal", "pink"];

// [count key, icon, title, what it is, link, right needed]
const WORK = [
  ["orders", CheckCircle2, "Confirm orders", "Orders waiting for you to confirm", { to: "/orders" }, "ACCEPT_ORDER"],
  ["pick", ListChecks, "Pick lenses", "Orders ready to pick from the racks", { to: "/pick-list" }, ["PICK_ORDERS", "MANAGE_DISPATCH"]],
  ["dispatch", Truck, "Pack and hand over", "Picked orders to box and give to the courier", { to: "/dispatch" }, "MANAGE_DISPATCH"],
  ["refill", RefreshCw, "Refill the racks", "Powers to bring up from the reserve godown", { to: "/replenishment" }, "MANAGE_INVENTORY"],
  ["returns", Undo2, "Check returns", "Lenses that came back from shops", { to: "/returns" }, "VIEW_RETURNS"],
  ["followups", PhoneCall, "Call shops", "Shops that have not ordered for a while", { to: "/followups" }, "VIEW_CUSTOMERS"],
  ["reminders", BellRing, "Collect payments", "Payments due today", { to: "/payment-reminders" }, "@reminders"],
  ["devices", MonitorSmartphone, "Approve new devices", "Shops waiting to use a new phone or computer", { to: "/devices" }, "MANAGE_CUSTOMER_DEVICES"],
  ["requests", MessageSquare, "Answer shop requests", "Shops asking for a lens or a price", { to: "/shop-requests" }, "PLACE_ORDER"],
  ["approvals", ShieldCheck, "Approvals", "Requests you can decide", { to: "/approvals" }, ["APPROVE_CUSTOMER", "APPROVE_CREDIT_LIMIT", "APPROVE_DISCOUNT", "VIEW_PURCHASING"]],
  ["support", Headphones, "Support tickets", "Complaints from shops to answer", { to: "/support" }, "MANAGE_SUPPORT"],
  ["tasks", ListTodo, "My tasks", "Work given to you", { to: "/tasks" }, null],
];
const START = [
  [Plus, "Take a new order", "For a shop on WhatsApp, phone or a visit", { to: "/orders/new" }, "PLACE_ORDER"],
  [Search, "Find a lens", "Check stock and where it is kept", { to: "/find-my-lens" }, ["VIEW_INVENTORY", "FIND_LENS"]],
  [ClipboardList, "See all orders", "Search any order and its status", { to: "/orders" }, "VIEW_ORDERS"],
  [Users, "Customers", "Look up a shop", { to: "/customers" }, "VIEW_CUSTOMERS"],
];

function WorkTile({ icon: Icon, title, sub, n, link, tone, big }) {
  return (
    <Link to={link.to} search={link.search} className={`vw-tile hover:shadow-md ${big ? "" : "min-h-0"}`} style={{ background: `var(--t-${tone}-bg)` }}>
      <div className="flex items-start gap-3">
        <span className="grid place-items-center shrink-0 w-11 h-11 rounded-xl" style={{ background: `var(--t-${tone}-ic)`, color: "var(--on-primary)" }}><Icon size={20} /></span>
        <div className="min-w-0 flex-1">
          {big && <div className="text-[28px] font-bold text-slate-800 leading-none mb-1">{num(n)}</div>}
          <div className="text-[14px] font-semibold text-slate-800">{title}</div>
          <div className="text-[12px] text-slate-500">{sub}</div>
        </div>
        <ChevronRight size={16} className="text-slate-400 shrink-0" />
      </div>
    </Link>
  );
}

export function MyWork() {
  const user = currentUser();
  const [counts, setCounts] = useState(null);
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    navService.getCounts().then((r) => { if (alive) setCounts(r.data || {}); }).catch(() => { if (alive) setCounts({}); });
    dashboardService.getMyWork().then((r) => { if (alive) setData(r.data || null); }).catch(() => { if (alive) setData({ needs: [], recentOrders: [] }); });
    return () => { alive = false; };
  }, []);

  // "@reminders": Payment reminders are only for owners, Accounts and account managers (manual 4.1).
  const allowedTile = (need) => !need || (need === "@reminders" ? canOpenPaymentReminders() : hasPermission(need));
  const work = WORK.filter((w) => allowedTile(w[5])).map(([key, icon, title, sub, link]) => ({ key, icon, title, sub, link, n: counts?.[key] || 0 }));
  const todo = work.filter((w) => w.n > 0).sort((a, b) => b.n - a.n);
  const idle = work.filter((w) => w.n <= 0);
  const start = START.filter((s) => hasPermission(s[4])).map(([icon, title, sub, link]) => ({ icon, title, sub, link }));
  const waiting = todo.reduce((s, w) => s + w.n, 0);
  const firstName = (user?.name || "").split(" ")[0];
  const seesPrices = hasPermission("VIEW_PRICES");

  return (
    <div className="flex flex-col gap-5">
      <div className="vw-card p-4 sm:p-6 flex flex-col md:flex-row md:items-center gap-4">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <span className="grid place-items-center rounded-full shrink-0 w-14 h-14 text-xl font-bold" style={{ background: "var(--primary-gradient)", color: "var(--on-primary)", boxShadow: "var(--glow)" }}>
            {(user?.name || "?").charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-[24px] font-bold text-slate-900">{greeting()}, {firstName}</h1>
            <p className="text-[13px] text-slate-500">{roleLabel(user?.role?.name)} · {businessLabel(user?.entity)} · {dmy(Date.now())}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission("PLACE_ORDER") && (
            <Link to="/orders/new" className="vw-btn-primary h-10 px-4 inline-flex items-center gap-1.5 text-[13px]"><Plus size={16} /> New Order</Link>
          )}
          {canOpenBusinessDashboard() && (
            <Link to="/" search={{ view: "business" }} className="h-10 px-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
              <BarChart3 size={16} /> Business dashboard
            </Link>
          )}
        </div>
      </div>

      <section>
        <h2 className="text-[16px] font-bold text-slate-800 mb-2.5 flex items-center gap-2">
          To do now {waiting > 0 && <span className="text-[12px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">{num(waiting)} waiting</span>}
        </h2>
        {!counts ? (
          <div className="vw-card p-6 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>
        ) : todo.length === 0 ? (
          <div className="vw-card p-6 text-center">
            <div className="text-[15px] font-semibold text-slate-700">Nothing is waiting for you</div>
            <div className="text-[12px] text-slate-400">New work shows here as soon as it comes in.</div>
          </div>
        ) : (
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {todo.map((w, i) => <WorkTile key={w.key} {...w} tone={TONES[i % TONES.length]} big />)}
          </div>
        )}
      </section>

      {(start.length > 0 || idle.length > 0) && (
        <section>
          <h2 className="text-[16px] font-bold text-slate-800 mb-2.5">Start something</h2>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {[...start, ...idle].map((w, i) => <WorkTile key={w.title} {...w} tone={TONES[(i + 2) % TONES.length]} />)}
          </div>
        </section>
      )}

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        {data ? <NeedsYou items={data.needs} /> : <div className="vw-card p-6 text-[13px] text-slate-400">Loading…</div>}
        <div className="vw-card p-4">
          <CardHead icon={ClipboardList} tone="green" title="Latest orders" right={hasPermission("VIEW_ORDERS") && <Link to="/orders" className="text-[12px] font-semibold text-blue-600 hover:underline">View all</Link>} />
          {!data ? null : data.recentOrders.length === 0 ? (
            <div className="text-[13px] text-slate-400 text-center py-6">No orders yet.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentOrders.map((o) => (
                <li key={o._id}>
                  <Link to="/orders/$id" params={{ id: String(o._id) }} className="flex items-center gap-2 py-2 px-1 rounded-lg hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-slate-800 truncate">{o.order_number} <span className="font-normal text-slate-500">· {o.shop}</span></div>
                      <div className="text-[11px] text-slate-400">{timeAgo(o.createdAt)} · {o.order_type === "parcel" ? "Parcel" : "Stock"}</div>
                    </div>
                    {seesPrices && o.total_amount !== undefined && <span className="text-[12px] font-semibold text-slate-700">{inr(o.total_amount)}</span>}
                    <OrderBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
