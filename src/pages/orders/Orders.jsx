import { useEffect, useState } from "react";
import { Search, Download, RefreshCw, X, PackageOpen, ChevronRight, Plus, Printer, BarChart3 } from "lucide-react";
import { Link, useSearch } from "@tanstack/react-router";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { businessLabel, COMPANY_CODE, currentUser } from "@/lib/roles";
import { signedPower } from "@/lib/power";
import { printTable } from "@/lib/exporter";
import { DateInput } from "@/components/common/DateInput";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { inr, num } from "@/lib/format";
import "@/styles/veriwide.css";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { useExport } from "@/components/common/ExportChooser";
import { OrderView } from "./OrderPage";
import { printOrder } from "./printOrder";

// Orders (manual 17, release 1.33): every order from the app, salespeople, WhatsApp, phone and
// walk-ins in one list. Every tab is one stage; the page opens on Waiting. Type, Placed by and
// From … to filters; Excel · PDF · Print of the view; Print all open orders. Newest first, 100 at a time.
// Account managers (17.5): no boxes, no New order, and the Open & waiting by shop and date table.
// Clicking a row opens the order in a drawer over the list (simulator); Confirm, Cancel and the
// prices are on the order itself. /orders/:id still opens it as its own page.
const STEP = 100;

const TABS = [
  ["received", "Waiting"],
  ["confirmed", "Accepted"],
  ["picking", "Picking"],
  ["packed", "Packed"],
  ["delivered", "Dispatched"],
  ["cancelled", "Cancelled"],
  ["all", "All"],
];
// Old links (?tab=open / wh) still open a list.
const OLD_TABS = { open: "Open", wh: "Picking or packed" };
const PLACED = [["all", "Everyone"], ["auto", "Auto accepted (app)"], ["person", "Needed a person"]];
const TYPES = [["all", "All types"], ["parcel", "Parcel"], ["bulk", "Stock"]];

const STATUS_PILL = {
  "Waiting for Sales": "bg-amber-50 text-amber-800 border-amber-200",
  Accepted: "bg-blue-50 text-blue-700 border-blue-200",
  Picking: "bg-teal-50 text-teal-700 border-teal-200",
  Packed: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Dispatched: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Cancelled: "bg-slate-100 text-slate-600 border-slate-200",
};
const CHANNEL_PILL = {
  app: "bg-blue-50 text-blue-700",
  app_request: "bg-blue-50 text-blue-700",
  whatsapp: "bg-emerald-50 text-emerald-700",
  phone: "bg-teal-50 text-teal-700",
};

const hhmm = (t) => new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
const ago = (t) => {
  const m = Math.floor((Date.now() - new Date(t).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ago`;
  return `${new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${hhmm(t)}`;
};
const pairsTxt = (p) => (Number.isInteger(p) ? num(p) : String(p));
const powerTxt = (it) => `${it.eye ? it.eye + " " : ""}${signedPower(it.sph)}${it.cyl ? ` / ${signedPower(it.cyl)}${it.axis ? ` × ${it.axis}°` : ""}` : ""}${it.add ? ` · ADD ${signedPower(it.add)}` : ""}`;
const dmyOf = (ymd) => { const [y, m, d] = String(ymd).split("-"); return `${d}/${m}/${y}`; };

function Box({ label, value, sub, tone, active, onClick }) {
  const bar = { warn: "border-l-amber-500", good: "border-l-emerald-500", blue: "border-l-blue-500", violet: "border-l-violet-500", plain: "border-l-slate-300" }[tone];
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`text-left p-3 sm:p-3.5 rounded-xl border border-l-4 ${bar} bg-white transition-all ${onClick ? "cursor-pointer hover:border-slate-300" : ""} ${active ? "ring-2 ring-blue-500/30 border-blue-300" : "border-slate-200"}`}
    >
      <div className="text-[11px] sm:text-[12px] font-semibold text-slate-500">{label}</div>
      <div className={`text-lg sm:text-2xl font-black mt-0.5 ${tone === "warn" && Number(value) > 0 ? "text-amber-700" : tone === "good" ? "text-emerald-700" : "text-slate-800"}`}>{value}</div>
      <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate">{sub}</div>
    </Tag>
  );
}

const Pill = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={`h-8 px-3 rounded-full text-[12px] sm:text-[13px] font-semibold border whitespace-nowrap cursor-pointer ${active ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}
  >
    {children}
  </button>
);

export function Orders() {
  // Warehouse, dispatch and customer care never see money (manual section 4).
  const seesMoney = hasPermission("VIEW_PRICES");
  // ?q= fills the search (the customer page's "All orders"); ?tab= opens a tab (dashboard links).
  const route = useSearch({ strict: false }) || {};
  const [search, setSearch] = useState(route.q ? String(route.q) : "");
  const [q, setQ] = useState(route.q ? String(route.q) : "");
  const isAm = currentUser()?.role?.name === "account_manager";
  const [tab, setTab] = useState(TABS.some(([k]) => k === route.tab) || OLD_TABS[route.tab] ? route.tab : "received");
  const [type, setType] = useState("all");
  const [placed, setPlaced] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [byDate, setByDate] = useState(false);
  const [data, setData] = useState({ list: [], total: 0, counts: {}, boxes: {}, change_minutes: 60 });
  const [loading, setLoading] = useState(true);
  const pager = useShowMore([tab, type, placed, from, to, q], STEP);
  // The view now on screen: tab, type, placed by, dates and search.
  const view = () => ({ tab, type, placed, from: from || undefined, to: to || undefined, search: q || undefined });
  // ?open=<id> opens that order in the drawer (after New Order places one).
  const [openId, setOpenId] = useState(route.open ? String(route.open) : null);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = async () => {
    if (!pager.growing) setLoading(true);
    try {
      const res = await orderApi.getOrderList({ ...view(), limit: pager.limit, page: 1 });
      setData(res?.data || { list: [], total: 0, counts: {}, boxes: {} });
    } catch (err) {
      notify.error(err.message || "Could not load orders");
    } finally {
      setLoading(false);
      pager.done();
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pager.limit, tab, type, placed, from, to, q]);

  // The list does not push changes by itself: it reloads when the window comes back into view.
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pager.limit, tab, type, placed, from, to, q]);

  const counts = data.counts || {};
  const boxes = data.boxes || {};
  const rows = data.list || [];
  const bizText = data.business || "both businesses";

  // Export (manual 17, 5.9): this tab, type and search as Print, Excel or PDF (no CSV).
  const exp = useExport();
  const tabName = (TABS.find(([k]) => k === tab) || [, OLD_TABS[tab] || tab])[1];
  const viewSub = (n) => [type !== "all" && (type === "bulk" ? "Stock orders" : "Parcel orders"), placed !== "all" && (PLACED.find(([k]) => k === placed) || [])[1], (from || to) && `${from ? dmyOf(from) : "…"} to ${to ? dmyOf(to) : "…"}`, q && `Search "${q}"`, `${n} orders`].filter(Boolean).join(" · ");
  const handleExport = () => exp.start(`Orders · ${tabName}`, async () => {
    const res = await orderApi.getOrderList({ ...view(), limit: 5000, page: 1 });
    const list = res?.data?.list || [];
    if (!list.length) { notify.warning("No orders in this view to export."); return null; }
    const head = ["Order", "Date", "Time", "Customer", "Customer code", "City", "State", "Business", "Company code", "Phone", "GST number", "Placed by", "Came by", "Type", "Pairs", "Lines", "Status", "Why staff must look", "Their reference", ...(seesMoney ? ["Value before GST (INR)", "GST (INR)", "Total (INR)"] : []), "Courier", "Tracking number"];
    const rows = list.map((o) => {
      const d = new Date(o.createdAt);
      return [
        o.order_number, d.toLocaleDateString("en-GB"), hhmm(d), o.customer?.name || "", o.customer?.customer_code || "", o.customer?.city || "", o.customer?.state || "", o.customer?.entity ? businessLabel(o.customer.entity) : "", COMPANY_CODE[o.customer?.entity] || "", o.customer?.phone || "", o.customer?.gst_no || "Unregistered",
        (o.placed_by_name || "") + (o.auto_accepted ? " (auto accepted)" : ""), o.channel_label || "—", o.type_label || "", o.pairs ?? "", o.lines ?? "", o.status_label || "", o.reason || "", o.customer_ref || "",
        ...(seesMoney ? [o.subtotal ?? 0, o.gst_amount ?? 0, o.total_amount ?? 0] : []),
        o.delivery_partner || "—", o.tracking_number || "—",
      ];
    });
    return { head, rows, sub: viewSub(list.length), landscape: true, paper: "A3" };
  });

  // Print all open orders (manual 17): every order in the view that is not dispatched or
  // cancelled, line by line: order, customer, power, quantity, stage.
  const [printing, setPrinting] = useState(false);
  const printOpen = async () => {
    setPrinting(true);
    try {
      const res = await orderApi.getOrderList({ ...view(), openOnly: true, withLines: true, limit: 5000, page: 1 });
      const list = res?.data?.list || [];
      if (!list.length) { notify.warning("No open orders in this view."); return; }
      const rows = [];
      list.forEach((o) => (o.items || []).forEach((it, i) => rows.push([
        i ? "" : o.order_number, i ? "" : `${o.customer?.name || ""}${o.customer?.city ? ", " + o.customer.city : ""}`,
        `${it.product}${it.range ? " · " + it.range : ""}`, powerTxt(it),
        it.unit === "pair" ? `${pairsTxt(it.pairs)} pr` : `${num(it.pieces)} pcs`, i ? "" : o.status_label,
      ])));
      printTable(`Open orders · ${tabName}`, viewSub(list.length), ["Order", "Customer", "Product", "Power", "Qty", "Stage"], rows, { landscape: true, boldCol0: true });
    } catch (err) {
      notify.error(err.message || "Could not load the open orders");
    } finally {
      setPrinting(false);
    }
  };

  const openOrder = (o) => setOpenId(o._id);
  // Print at the end of the row (manual 17.8): the order itself, whatever its stage.
  const [printingId, setPrintingId] = useState(null);
  const printRow = async (o) => {
    setPrintingId(o._id);
    try {
      const res = await orderApi.getOrderPage(o._id);
      printOrder(res.data, { seesMoney, stage: o.status_label });
    } catch (err) {
      notify.error(err.message || "Could not load the order");
    } finally {
      setPrintingId(null);
    }
  };
  // Esc closes the drawer.
  useEffect(() => {
    if (!openId) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpenId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  return (
    <>
      {exp.dialog}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between mt-1 sm:mt-2 mb-3 sm:mb-4 gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-slate-900">Orders</h1>
          <p className="text-[12px] sm:text-[13px] text-slate-500 mt-0.5 max-w-2xl">
            Every order from the app, salespeople, WhatsApp and phone, in one list. Customers can change or cancel in the app until 5:00 PM on the day of the order (before it is packed). After that, only staff, after a phone call.
          </p>
          <BusinessScopeNote subject="orders" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={load} disabled={loading} className="flex items-center gap-1.5 vw-btn-secondary h-9 px-3 text-[12px] sm:text-[13px] rounded-xl font-medium cursor-pointer" title="Load the list again">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          {hasPermission("EXPORT_DATA") && (
            <button type="button" onClick={handleExport} disabled={exp.busy || loading} className="flex items-center gap-1.5 vw-btn-secondary h-9 px-3 text-[12px] sm:text-[13px] rounded-xl font-medium cursor-pointer" title="Print this view, or save it as Excel or PDF">
              <Download size={14} /> {exp.busy ? "Loading…" : "Print · Excel · PDF"}
            </button>
          )}
          <button type="button" onClick={printOpen} disabled={printing || loading} className="flex items-center gap-1.5 vw-btn-secondary h-9 px-3 text-[12px] sm:text-[13px] rounded-xl font-medium cursor-pointer" title="Every order in this view that is not dispatched or cancelled, line by line">
            <Printer size={14} /> {printing ? "Loading…" : "Print all open orders"}
          </button>
          {isAm && (
            <button type="button" onClick={() => setByDate((v) => !v)} className={`flex items-center gap-1.5 h-9 px-3 text-[12px] sm:text-[13px] rounded-xl font-medium cursor-pointer ${byDate ? "vw-btn-primary" : "vw-btn-secondary"}`}>
              <BarChart3 size={14} /> Open & waiting by shop and date
            </button>
          )}
          {!isAm && hasPermission("PLACE_ORDER") && (
            <Link to="/orders/new" className="flex items-center gap-1.5 vw-btn-primary h-9 px-4 text-[12px] sm:text-[13px] rounded-xl font-semibold whitespace-nowrap">
              <Plus size={15} /> New order
            </Link>
          )}
        </div>
      </div>

      {/* Top boxes (account managers have none, manual 17.5) */}
      {!isAm && (
        <div className={`grid grid-cols-2 sm:grid-cols-3 ${seesMoney ? "lg:grid-cols-6" : "lg:grid-cols-5"} gap-2.5 sm:gap-3`}>
          <Box label="Waiting for Sales" value={num(boxes.waiting || 0)} sub="accept, ask or cancel" tone="warn" active={tab === "received"} onClick={() => setTab("received")} />
          <Box label="Accepted" value={num(boxes.confirmed || 0)} sub="stock reserved, to pick" tone="blue" active={tab === "confirmed"} onClick={() => setTab("confirmed")} />
          <Box label="Picking" value={num(boxes.picking || 0)} sub="in the warehouse" tone="violet" active={tab === "picking"} onClick={() => setTab("picking")} />
          <Box label="Packed" value={num(boxes.packed || 0)} sub="ready to go out" tone="violet" active={tab === "packed"} onClick={() => setTab("packed")} />
          <Box label="Dispatched today" value={num(boxes.delivered_today || 0)} sub="handed to courier" tone="good" active={tab === "delivered"} onClick={() => setTab("delivered")} />
          {seesMoney && (
            <Box label="Ordered today" value={inr(boxes.ordered_today_value || 0)} sub={`${num(boxes.ordered_today_orders || 0)} order${boxes.ordered_today_orders === 1 ? "" : "s"} · ${bizText}`} tone="plain" />
          )}
        </div>
      )}

      {isAm && byDate && <OrdersByDate />}

      {/* List */}
      <div className={`vw-card flex flex-col ${isAm ? "mt-1" : "mt-4"} overflow-hidden`} style={{ padding: 0 }}>
        <div className="p-3 sm:p-3.5 border-b border-slate-100 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {OLD_TABS[tab] && <Pill active onClick={() => {}}>{OLD_TABS[tab]}</Pill>}
            {TABS.map(([k, l]) => (
              <Pill key={k} active={tab === k} onClick={() => setTab(k)}>
                {l}{k !== "all" && <span className={`ml-1.5 text-[11px] ${tab === k ? "text-blue-100" : "text-slate-400"}`}>{num(counts[k] || 0)}</span>}
              </Pill>
            ))}
            <span className="w-px h-6 bg-slate-200 mx-1 hidden sm:block" />
            {TYPES.map(([k, l]) => <Pill key={k} active={type === k} onClick={() => setType(k)}>{l}</Pill>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <select value={placed} onChange={(e) => setPlaced(e.target.value)} className="h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-[13px] text-slate-700" aria-label="Placed by" title="Placed by">
            {PLACED.map(([k, l]) => <option key={k} value={k}>Placed by: {l}</option>)}
          </select>
          <span className="text-[12px] text-slate-500">From</span>
          <DateInput value={from} onChange={setFrom} max={to || undefined} ariaLabel="From" className="w-[150px]" />
          <span className="text-[12px] text-slate-500">to</span>
          <DateInput value={to} onChange={setTo} min={from || undefined} ariaLabel="To" className="w-[150px]" />
          {(from || to) && <button type="button" onClick={() => { setFrom(""); setTo(""); }} className="text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer">Clear</button>}
          <label className="flex items-center gap-2 w-full sm:max-w-[300px] h-9 px-3 bg-white border border-slate-200 rounded-xl focus-within:border-blue-500">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 w-full bg-transparent outline-none text-[13px] text-slate-800 placeholder:text-slate-400" placeholder="Order, shop or reference" />
            {search && <button type="button" onClick={() => setSearch("")} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={14} /></button>}
          </label>
          </div>
        </div>

        <div className="overflow-x-auto w-full">
          <table className="w-full text-left min-w-[860px] text-[12px] sm:text-[13px]" style={{ borderCollapse: "collapse" }}>
            <thead style={{ background: "var(--soft-bg)", borderBottom: "1px solid var(--divider)" }}>
              <tr className="text-[10px] sm:text-[11px] font-bold text-slate-500 tracking-wider uppercase">
                <th className="py-2.5 px-3 sm:px-4">Order</th>
                <th className="py-2.5 px-3 sm:px-4">Customer</th>
                <th className="py-2.5 px-3 sm:px-4">Placed by</th>
                <th className="py-2.5 px-3 sm:px-4">Type</th>
                <th className="py-2.5 px-3 sm:px-4 text-right">Pairs</th>
                {seesMoney && <th className="py-2.5 px-3 sm:px-4 text-right">Value</th>}
                <th className="py-2.5 px-3 sm:px-4">Status</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o._id} onClick={() => openOrder(o)} className="border-b border-slate-100 hover:bg-slate-50/70 cursor-pointer align-top">
                  <td className="py-3 px-3 sm:px-4">
                    <Link to={`/orders/${o._id}`} onClick={(e) => { e.stopPropagation(); if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); openOrder(o); } }} className="font-bold text-slate-900 hover:text-blue-600 hover:underline">{o.order_number}</Link>
                    {COMPANY_CODE[o.customer?.entity] && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 align-middle" title={businessLabel(o.customer.entity)}>{COMPANY_CODE[o.customer.entity]}</span>}
                    <div className="text-[11px] text-slate-400 mt-0.5" title={new Date(o.createdAt).toLocaleString("en-IN")}>{ago(o.createdAt)}</div>
                  </td>
                  <td className="py-3 px-3 sm:px-4">
                    <div className="font-semibold text-slate-800">{o.customer?.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{[o.customer?.city, o.customer?.owner || (o.customer?.entity && businessLabel(o.customer.entity))].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="py-3 px-3 sm:px-4">
                    <div className="text-slate-800">{o.placed_by_name || "—"}</div>
                    {o.channel_label && <span className={`inline-flex mt-1 text-[10px] sm:text-[11px] font-semibold px-1.5 py-0.5 rounded ${CHANNEL_PILL[o.channel] || "bg-slate-100 text-slate-600"}`}>{o.channel_label}</span>}
                    {o.auto_accepted && <span className="inline-flex mt-1 ml-1 text-[10px] sm:text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">Auto accepted</span>}
                  </td>
                  <td className="py-3 px-3 sm:px-4 text-slate-700">{o.type_label}</td>
                  <td className="py-3 px-3 sm:px-4 text-right font-mono text-slate-800">{pairsTxt(o.pairs)}</td>
                  {seesMoney && <td className="py-3 px-3 sm:px-4 text-right font-mono text-slate-800">{inr(o.subtotal)}</td>}
                  <td className="py-3 px-3 sm:px-4">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_PILL[o.status_label] || STATUS_PILL.Cancelled}`}>● {o.status_label}</span>
                    {o.disputed && <span className="inline-flex items-center ml-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200" title="Picked, and held in the warehouse until Accounts moves it out">Disputed</span>}
                    {o.reason && <div className="text-[11px] text-slate-500 mt-1 max-w-[280px]">{o.reason}</div>}
                    {!o.reason && o.change_until && <div className="text-[11px] text-slate-500 mt-1">Shop can change until {hhmm(o.change_until)}</div>}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <button type="button" onClick={(e) => { e.stopPropagation(); printRow(o); }} disabled={printingId === o._id} className="inline-flex items-center gap-1 text-[12px] font-semibold text-slate-600 hover:text-blue-600 cursor-pointer mr-1" title="Print this order">
                      <Printer size={13} /> {printingId === o._id ? "…" : "Print"}
                    </button>
                    <ChevronRight size={16} className="inline text-slate-300" />
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-slate-500">
                    <PackageOpen size={34} className="mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-sm text-slate-700">{loading ? "Loading…" : "No orders here"}</p>
                    {!loading && <p className="text-xs text-slate-400 mt-1">Try another tab, type, dates or search.</p>}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {/* Newest first, 100 at a time */}
        <ShowMore shown={rows.length} total={data.total || 0} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(data.total)} noun="orders" step={STEP} />
      </div>

      {/* The order, in a drawer over the list */}
      {openId && (
        <div className="fixed inset-0 z-[55]" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setOpenId(null)} />
          <aside className="absolute top-0 right-0 bottom-0 w-full sm:w-[min(920px,100%)] bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            <OrderView id={openId} drawer onClose={() => setOpenId(null)} onChanged={load} />
          </aside>
        </div>
      )}
    </>
  );
}

// Manual 17.5: Open & waiting by shop and date (account managers). Last 7, 14 or 30 days, all
// shops or one; Orders placed, Open now (not dispatched or cancelled), Waiting for staff.
function OrdersByDate() {
  const [days, setDays] = useState(14);
  const [shop, setShop] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const exp = useExport();
  useEffect(() => {
    let live = true;
    setLoading(true);
    orderApi.getOrdersByDate({ days, customerId: shop?._id || undefined })
      .then((res) => { if (live) setRows(res?.data?.rows || []); })
      .catch((err) => notify.error(err.message || "Could not load the orders by date"))
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [days, shop?._id]);
  const shopName = shop ? shop.company_name || shop.name : "";
  const title = `Open and waiting orders by date${shopName ? " · " + shopName : ""}`;
  const doExport = () => exp.start(title, async () => ({
    head: ["Date", "Orders placed", "Open now", "Waiting for staff"],
    rows: rows.map((r) => [dmyOf(r.date), r.placed, r.open, r.waiting]),
    sub: `Last ${days} days · ${shopName || "All shops"}`,
  }));
  return (
    <div className="vw-card mb-3 overflow-hidden" style={{ padding: 0 }}>
      {exp.dialog}
      <div className="p-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
        <h3 className="font-bold text-slate-800 text-[14px] mr-auto">{title}</h3>
        <div className="w-full sm:w-72"><CustomerPicker value={shop} onChange={setShop} placeholder="All shops" /></div>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-[13px]">
          {[7, 14, 30].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
        <button type="button" onClick={doExport} disabled={exp.busy || loading || !rows.length} className="vw-btn-secondary h-9 px-3 text-[12px] rounded-xl font-medium cursor-pointer">Print · PDF · Excel</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead style={{ background: "var(--soft-bg)" }}>
            <tr className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-2 px-3 text-left">Date</th><th className="py-2 px-3 text-right">Orders placed</th><th className="py-2 px-3 text-right">Open now</th><th className="py-2 px-3 text-right">Waiting for staff</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.date} className="border-t border-slate-100">
                <td className="py-1.5 px-3 font-semibold text-slate-800">{dmyOf(r.date)}</td>
                <td className="py-1.5 px-3 text-right font-mono">{r.placed}</td>
                <td className={`py-1.5 px-3 text-right font-mono ${r.open ? "font-bold" : ""}`}>{r.open}</td>
                <td className={`py-1.5 px-3 text-right font-mono ${r.waiting ? "text-amber-700 font-bold" : ""}`}>{r.waiting}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={4} className="py-6 text-center text-slate-400">{loading ? "Loading…" : "No orders"}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="px-3 py-2 text-[11px] text-slate-400">Open = not yet dispatched or cancelled. Waiting = still waiting for staff to accept.</div>
    </div>
  );
}
