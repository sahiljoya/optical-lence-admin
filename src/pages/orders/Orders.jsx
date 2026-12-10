import { useEffect, useState } from "react";
import { Search, Download, RefreshCw, X, PackageOpen, ChevronRight, Plus } from "lucide-react";
import { Link, useSearch } from "@tanstack/react-router";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { inr, num } from "@/lib/format";
import "@/styles/veriwide.css";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { OrderView } from "./OrderPage";

// Orders (manual 17, decisions 30 Nov 2026): every order from the app, salespeople, WhatsApp,
// phone and walk-ins in one list. Top boxes, tabs, type filter, newest first, 100 at a time.
// Clicking a row opens the order in a drawer over the list (simulator); Confirm, Cancel and Give a
// discount are on the order itself. /orders/:id still opens it as its own page.
const STEP = 100;

const TABS = [
  ["open", "Open"],
  ["received", "Waiting"],
  ["confirmed", "Confirmed"],
  ["wh", "Warehouse"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
  ["all", "All"],
];
const TYPES = [["all", "All types"], ["parcel", "Parcel"], ["bulk", "Stock"]];

const STATUS_PILL = {
  "Waiting for staff": "bg-amber-50 text-amber-800 border-amber-200",
  Confirmed: "bg-blue-50 text-blue-700 border-blue-200",
  Picking: "bg-teal-50 text-teal-700 border-teal-200",
  Packed: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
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
  const [tab, setTab] = useState(TABS.some(([k]) => k === route.tab) ? route.tab : "open");
  const [type, setType] = useState("all");
  const [data, setData] = useState({ list: [], total: 0, counts: {}, boxes: {}, change_minutes: 60 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const pager = useShowMore([tab, type, q], STEP);
  // ?open=<id> opens that order in the drawer (after New Order places one).
  const [openId, setOpenId] = useState(route.open ? String(route.open) : null);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = async () => {
    if (!pager.growing) setLoading(true);
    try {
      const res = await orderApi.getOrderList({ tab, type, search: q || undefined, limit: pager.limit, page: 1 });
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
  }, [pager.limit, tab, type, q]);

  // The list does not push changes by itself: it reloads when the window comes back into view.
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pager.limit, tab, type, q]);

  const counts = data.counts || {};
  const boxes = data.boxes || {};
  const rows = data.list || [];
  const bizText = data.business || "both businesses";

  const toCsvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await orderApi.getOrderList({ tab, type, search: q || undefined, limit: 5000, page: 1 });
      const list = res?.data?.list || [];
      if (!list.length) { notify.warning("No orders in this view to export."); return; }
      const headers = ["Order", "Date", "Time", "Customer", "Customer code", "City", "State", "Business", "Phone", "GST number", "Placed by", "Came by", "Type", "Pairs", "Lines", "Status", "Why staff must look", "Their reference", ...(seesMoney ? ["Value before GST (INR)", "GST (INR)", "Total (INR)"] : []), "Courier", "Tracking number"];
      const out = [headers, ...list.map((o) => {
        const d = new Date(o.createdAt);
        return [
          o.order_number, d.toLocaleDateString("en-CA"), hhmm(d), o.customer?.name, o.customer?.customer_code, o.customer?.city, o.customer?.state, o.customer?.entity, o.customer?.phone, o.customer?.gst_no || "Unregistered",
          o.placed_by_name, o.channel_label || "—", o.type_label, o.pairs, o.lines, o.status_label, o.reason, o.customer_ref,
          ...(seesMoney ? [o.subtotal ?? 0, o.gst_amount ?? 0, o.total_amount ?? 0] : []),
          o.delivery_partner || "—", o.tracking_number || "—",
        ];
      })];
      const blob = new Blob(["﻿" + out.map((r) => r.map(toCsvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `orders-${tab}${type !== "all" ? `-${type === "bulk" ? "stock" : type}` : ""}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify.success(`Exported ${list.length} orders.`);
    } catch (err) {
      notify.error(err.message || "Could not export the orders.");
    } finally {
      setExporting(false);
    }
  };

  const openOrder = (o) => setOpenId(o._id);
  // Esc closes the drawer.
  useEffect(() => {
    if (!openId) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpenId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  return (
    <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between mt-1 sm:mt-2 mb-3 sm:mb-4 gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-slate-900">Orders</h1>
          <p className="text-[12px] sm:text-[13px] text-slate-500 mt-0.5 max-w-2xl">
            Every order from the app, salespeople, WhatsApp and phone, in one list. Customers can change or cancel for {data.change_minutes ?? 60} minutes after placing.
          </p>
          <BusinessScopeNote subject="orders" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={load} disabled={loading} className="flex items-center gap-1.5 vw-btn-secondary h-9 px-3 text-[12px] sm:text-[13px] rounded-xl font-medium cursor-pointer" title="Load the list again">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          {hasPermission("EXPORT_DATA") && (
            <button type="button" onClick={handleExport} disabled={exporting || loading} className="flex items-center gap-1.5 vw-btn-secondary h-9 px-3 text-[12px] sm:text-[13px] rounded-xl font-medium cursor-pointer" title="Export this view to CSV">
              <Download size={14} /> {exporting ? "Exporting…" : "Export"}
            </button>
          )}
          {hasPermission("PLACE_ORDER") && (
            <Link to="/orders/new" className="flex items-center gap-1.5 vw-btn-primary h-9 px-4 text-[12px] sm:text-[13px] rounded-xl font-semibold whitespace-nowrap">
              <Plus size={15} /> New order
            </Link>
          )}
        </div>
      </div>

      {/* Top boxes */}
      <div className={`grid grid-cols-2 ${seesMoney ? "md:grid-cols-5" : "md:grid-cols-4"} gap-2.5 sm:gap-3`}>
        <Box label="Waiting for staff" value={num(boxes.waiting || 0)} sub="confirm, ask or cancel" tone="warn" active={tab === "received"} onClick={() => setTab("received")} />
        <Box label="Confirmed" value={num(boxes.confirmed || 0)} sub="stock reserved, to pick" tone="blue" active={tab === "confirmed"} onClick={() => setTab("confirmed")} />
        <Box label="In the warehouse" value={num(boxes.warehouse || 0)} sub="picking or packed" tone="violet" active={tab === "wh"} onClick={() => setTab("wh")} />
        <Box label="Delivered today" value={num(boxes.delivered_today || 0)} sub="handed to courier" tone="good" active={tab === "delivered"} onClick={() => setTab("delivered")} />
        {seesMoney && (
          <Box label="Ordered today" value={inr(boxes.ordered_today_value || 0)} sub={`${num(boxes.ordered_today_orders || 0)} order${boxes.ordered_today_orders === 1 ? "" : "s"} · ${bizText}`} tone="plain" />
        )}
      </div>

      {/* List */}
      <div className="vw-card flex flex-col mt-4 overflow-hidden" style={{ padding: 0 }}>
        <div className="p-3 sm:p-3.5 border-b border-slate-100 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {TABS.map(([k, l]) => (
              <Pill key={k} active={tab === k} onClick={() => setTab(k)}>
                {l}{k !== "all" && <span className={`ml-1.5 text-[11px] ${tab === k ? "text-blue-100" : "text-slate-400"}`}>{num(counts[k] || 0)}</span>}
              </Pill>
            ))}
            <span className="w-px h-6 bg-slate-200 mx-1 hidden sm:block" />
            {TYPES.map(([k, l]) => <Pill key={k} active={type === k} onClick={() => setType(k)}>{l}</Pill>)}
          </div>
          <label className="flex items-center gap-2 w-full sm:max-w-[300px] h-9 px-3 bg-white border border-slate-200 rounded-xl focus-within:border-blue-500">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 w-full bg-transparent outline-none text-[13px] text-slate-800 placeholder:text-slate-400" placeholder="Order, shop or reference" />
            {search && <button type="button" onClick={() => setSearch("")} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={14} /></button>}
          </label>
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
                    <div className="text-[11px] text-slate-400 mt-0.5" title={new Date(o.createdAt).toLocaleString("en-IN")}>{ago(o.createdAt)}</div>
                  </td>
                  <td className="py-3 px-3 sm:px-4">
                    <div className="font-semibold text-slate-800">{o.customer?.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{[o.customer?.city, o.customer?.owner || o.customer?.entity].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="py-3 px-3 sm:px-4">
                    <div className="text-slate-800">{o.placed_by_name || "—"}</div>
                    {o.channel_label && <span className={`inline-flex mt-1 text-[10px] sm:text-[11px] font-semibold px-1.5 py-0.5 rounded ${CHANNEL_PILL[o.channel] || "bg-slate-100 text-slate-600"}`}>{o.channel_label}</span>}
                  </td>
                  <td className="py-3 px-3 sm:px-4 text-slate-700">{o.type_label}</td>
                  <td className="py-3 px-3 sm:px-4 text-right font-mono text-slate-800">{pairsTxt(o.pairs)}</td>
                  {seesMoney && <td className="py-3 px-3 sm:px-4 text-right font-mono text-slate-800">{inr(o.subtotal)}</td>}
                  <td className="py-3 px-3 sm:px-4">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_PILL[o.status_label] || STATUS_PILL.Cancelled}`}>● {o.status_label}</span>
                    {o.reason && <div className="text-[11px] text-slate-500 mt-1 max-w-[280px]">{o.reason}</div>}
                    {!o.reason && o.change_until && <div className="text-[11px] text-slate-500 mt-1">Shop can change until {hhmm(o.change_until)}</div>}
                  </td>
                  <td className="py-3 pr-3 text-slate-300"><ChevronRight size={16} /></td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-slate-500">
                    <PackageOpen size={34} className="mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-sm text-slate-700">{loading ? "Loading…" : "No orders here"}</p>
                    {!loading && <p className="text-xs text-slate-400 mt-1">Try another tab, type or search.</p>}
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
