import { useState, useEffect, Fragment } from "react";
import { DateInput } from "@/components/common/DateInput";
import { useParams, Link } from "@tanstack/react-router";
import { ArrowLeft, Printer, MapPin, Phone, Package, Truck, User, AlertCircle, CheckCircle2, Clock, X } from "lucide-react";
import { OrderActions } from "./components/OrderActions";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { lensTypeLabel, priceGradeLabel } from "@/lib/terms";
import { signedPower } from "@/lib/power";
import "@/styles/veriwide.css";

// How an order moves (manual 16, 1.34): five steps; step 5 is "Dispatched" (handed to courier; older DELIVERED
// orders show as step 5 too).
const TIMELINE_STAGES = [
  { id: "received", label: "Received", icon: Package },
  { id: "confirmed", label: "Accepted", icon: CheckCircle2 },
  { id: "picked", label: "Picking", icon: Clock },
  { id: "packed", label: "Packed", icon: Package },
  { id: "handed", label: "Dispatched", icon: Truck },
];
const STAGE_INDEX = {
  PLACED: 0, RECEIVED: 0, AWAITING_STOCK: 0, AVAILABILITY_CHECKED: 0,
  CONFIRMED: 1, PICKING: 2, PACKING: 3, DISPATCHED: 4, DELIVERED: 4,
  CANCELLED: -1,
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const whenText = (v) => { const d = new Date(Number(v) || v); return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${MON[d.getMonth()]}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

// RX line (made at the lab): its lab step and the next button (people who may confirm orders).
const LAB_LABEL = { waiting: "Confirmed: send to the lab", sent: "At the lab", received: "Received from the lab", repackaged: "Repackaged" };
export function RxLabControl({ order, item, onDone }) {
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState("");
  const [asking, setAsking] = useState(false);
  const can = hasPermission("CONFIRM_ORDER") && ["CONFIRMED", "PICKING"].includes(order.status);
  const next = { waiting: ["sent", "Sent to lab"], sent: ["received", "Mark received from lab"], received: ["repackaged", "Mark repackaged"] }[item.labStatus];
  const run = async (action, expected_date) => {
    setBusy(true);
    try { const r = await orderApi.rxLabStep(order.dbId, { item_id: item.rawItemId, action, expected_date }); notify.success(r?.message || "Saved"); setAsking(false); onDone && onDone(); }
    catch (e) { notify.error(e.message || "Could not save"); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-2 flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
        RX · {item.labStatus ? LAB_LABEL[item.labStatus] : "Made to order"}{item.eye ? ` · ${item.eye === "R" ? "Right" : "Left"} eye` : ""}
      </span>
      {item.labExpected && item.labStatus === "sent" && <span className="text-[11px] text-slate-500">Expected {new Date(item.labExpected).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>}
      {can && next && !asking && (
        <button type="button" disabled={busy} onClick={() => (next[0] === "sent" ? setAsking(true) : run(next[0]))} className="h-7 px-2.5 rounded-lg border border-purple-300 bg-white text-[11px] font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-60">{next[1]}</button>
      )}
      {asking && (
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="text-[11px] text-slate-600">Expected from the lab</label>
          <DateInput value={date} onChange={setDate} ariaLabel="Expected date" inputClassName="h-7 w-full pl-2 rounded border bg-white text-[12px] focus:outline-none focus:ring-1" />
          <button type="button" disabled={busy || !date} onClick={() => run("sent", date)} className="h-7 px-2.5 rounded-lg bg-purple-600 text-white text-[11px] font-semibold disabled:opacity-60">Sent to lab</button>
          <button type="button" onClick={() => setAsking(false)} className="h-7 px-2 text-[11px] text-slate-500">Cancel</button>
        </div>
      )}
    </div>
  );
}

function formatProductRange(product) {
  if (!product) return "";
  if (product.range_label && String(product.range_label).trim()) {
    return String(product.range_label).trim();
  }
  const minSph = product.min_sph;
  const maxSph = product.max_sph;
  if (minSph !== undefined && minSph !== null && maxSph !== undefined && maxSph !== null) {
    const minCyl = product.min_cyl;
    const maxCyl = product.max_cyl;
    const sphPart = minSph === maxSph ? signedPower(minSph) : `${signedPower(minSph)} to ${signedPower(maxSph)}`;
    let cylPart = "";
    if (minCyl !== undefined && minCyl !== null && (minCyl !== 0 || (maxCyl !== undefined && maxCyl !== null && maxCyl !== 0))) {
      cylPart = minCyl === maxCyl ? ` · CYL ${signedPower(minCyl)}` : ` · CYL ${signedPower(minCyl)} to ${signedPower(maxCyl)}`;
    }
    const minAdd = product.min_add;
    const maxAdd = product.max_add;
    let addPart = "";
    if (minAdd !== undefined && minAdd !== null) {
      addPart = minAdd === maxAdd ? ` · ADD ${signedPower(minAdd)}` : ` · ADD ${signedPower(minAdd)} to ${signedPower(maxAdd)}`;
    }
    return `SPH ${sphPart}${cylPart}${addPart}`;
  }
  return "";
}

function mapOrder(raw) {
  const customer = raw.customer_id || {};
  const placedByCust = raw.placed_by;
  const isOwner = !placedByCust || String(placedByCust._id) === String(customer._id);
  const isAwaiting = raw.status === "AWAITING_STOCK";

  const items = (raw.items || []).map((it, i) => {
    const product = it.product_id || {};
    const boxLoc = Array.isArray(it.box_locations) ? it.box_locations.find(bl => bl.warehouse_location_id) : null;
    const whLoc = boxLoc?.warehouse_location_id;
    const reqQty = it.requested_quantity || 0;
    const shortQty = it.short_quantity || 0;
    const availQty = it.available_quantity != null ? it.available_quantity : (isAwaiting && shortQty > 0 ? Math.max(0, reqQty - shortQty) : reqQty);

    return {
      id: i,
      rawItemId: it._id,
      brand: product.brand || "—",
      lens_type: product.lens_type || "—",
      coating: product.coating || "—",
      index: product.index || "—",
      range: formatProductRange(product),
      // eye "R" / "L" (RX lines with different eyes); otherwise the line is for both eyes.
      powers: {
        right: it.eye === "L" ? { sph: "", cyl: "", axis: "", add: "" } : { sph: it.sph, cyl: it.cyl, axis: it.axis, add: it.add },
        left: it.eye === "R" ? { sph: "", cyl: "", axis: "", add: "" } : { sph: it.sph, cyl: it.cyl, axis: it.axis, add: it.add }
      },
      eye: it.eye || null,
      isRx: !!it.is_rx,
      labStatus: it.lab_status || null,
      labExpected: it.lab_expected_at || null,
      // requested_quantity / unit_price are always pieces / per piece; unit, unit_quantity and
      // unit_rate are what the customer ordered (older orders have none and were pieces).
      qty: reqQty,
      requestedQty: reqQty,
      availableQty: availQty,
      shortQty: shortQty,
      isBackorder: !!it.is_backorder,
      etaDate: it.eta_date || "",
      stockNote: it.stock_note || "",
      unit: it.unit || "piece",
      unitQty: it.unit_quantity ?? reqQty,
      unitPrice: it.unit_rate ?? (it.unit_price || 0),
      total: (it.unit_price || 0) * reqQty,
      location: whLoc ? { floor: whLoc.floor, rack: whLoc.rack, box: whLoc.box_no } : null
    };
  });

  return {
    id: raw.order_number || raw._id,
    dbId: raw._id,
    date: raw.createdAt ? Number(raw.createdAt) : Date.now(),
    status: raw.status,
    isUrgent: !!raw.is_urgent,
    trackingId: raw.tracking_number || "",
    stockDecision: raw.stock_decision || "NONE",
    creditApproval: raw.credit_approval?.status || null,
    creditReason: raw.credit_approval?.reason || "",
    isStockWait: !!raw.is_stock_wait,
    confirmNote: raw.confirm_note || "",
    confirmedBySystem: !!raw.confirmed_by_system,
    cancelledLines: raw.cancelled_lines || [],
    shopChanges: raw.shop_changes || [],
    items,
    placedBy: {
      name: isOwner ? (customer.company_name || customer.name || "Owner") : (placedByCust.name || "Staff"),
      role: isOwner ? "Owner" : "Staff (Sub-customer)",
      phone: isOwner ? (customer.phone || "—") : (placedByCust.phone || "—"),
    },
    customer: {
      name: customer.company_name || customer.name || "—",
      tier: priceGradeLabel(customer.pricing_tier),
      phone: customer.phone || "—",
      gst: customer.gst_no || "—",
    },
    shipping: {
      address: customer.address || "—",
      city: customer.city || "—",
      pincode: customer.pincode || "",
      transport: raw.delivery_partner || "—",
    },
    summary: {
      subtotal: raw.subtotal || 0,
      urgentSurcharge: raw.urgent_surcharge || 0,
      cartageCharge: raw.cartage_charge || 0,
      cartonsCount: raw.cartons_count || 0,
      isCartageFree: !!raw.is_cartage_free,
      gstRate: raw.gst_rate || 0,
      gstAmount: raw.gst_amount || 0,
      total: raw.total_amount || 0,
    },
  };
}

export function OrderDetails() {
  // Warehouse, dispatch and customer care never see prices or money (manual section 4).
  const seesMoney = hasPermission("VIEW_PRICES");
  const { id } = useParams({ strict: false });
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expandedItem, setExpandedItem] = useState(null);
  const [noteModalItem, setNoteModalItem] = useState(null);
  const [etaInput, setEtaInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const fetchOrder = async () => {
    setLoading(true);
    try {
      const res = await orderApi.getPickList(id);
      setOrder(mapOrder(res.data));
    } catch (err) {
      notify.error(err.message || "Could not load order");
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenNoteModal = (item) => {
    setNoteModalItem(item);
    setEtaInput(item.etaDate || "");
    setNoteInput(item.stockNote || "");
  };

  const handleSaveStockNote = async (e) => {
    e.preventDefault();
    if (!noteModalItem) return;
    setSavingNote(true);
    try {
      await orderApi.setItemStockNote(order.dbId || id, {
        itemId: noteModalItem.rawItemId,
        etaDate: etaInput,
        stockNote: noteInput,
      });
      notify.success("Availability ETA / Note updated");
      setNoteModalItem(null);
      await fetchOrder();
    } catch (err) {
      notify.error(err.message || "Failed to update stock note");
    } finally {
      setSavingNote(false);
    }
  };

  useEffect(() => { if (id) fetchOrder(); }, [id]);

  if (loading) {
    return <div className="py-24 text-center text-slate-400 text-[14px]">Loading order…</div>;
  }

  if (!order) {
    return (
      <div className="py-24 text-center">
        <p className="text-slate-500 text-[14px] mb-2">Order not found.</p>
        <Link to="/orders" className="text-blue-600 hover:underline text-[13px] font-semibold">Back to Orders</Link>
      </div>
    );
  }

  const currentStageIndex = STAGE_INDEX[order.status] ?? -1;
  const orderForActions = { 
    id: order.id, 
    dbId: id, 
    status: order.status, 
    trackingId: order.trackingId, 
    isUrgent: order.isUrgent, 
    creditApproval: order.creditApproval,
    creditReason: order.creditReason,
    deliveryPartner: (order.shipping?.transport && order.shipping.transport !== "—") ? order.shipping.transport : "DTDC" 
  };

  return (
    <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mt-2 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Link to="/orders" className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-slate-600">
              <ArrowLeft size={18} />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">{order.id}</h1>
            {order.isUrgent && <span className="bg-rose-100 text-rose-600 text-[10px] px-2 py-0.5 rounded-sm uppercase tracking-wide font-bold border border-rose-200">Urgent</span>}
          </div>
          <p className="text-[13px] text-slate-500 mt-1 sm:ml-[52px]">
            Placed on {new Date(order.date).toLocaleString("en-IN", { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <OrderActions order={orderForActions} onUpdate={fetchOrder} hideView={true} size="md" />
          <button className="flex items-center justify-center gap-2 vw-btn-secondary h-10 px-4 flex-1 sm:flex-none">
            <Printer size={16} /> Print Invoice
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-6 mt-6 items-start">

        {/* Left Column: Items & Details */}
        <div className="flex flex-col gap-6 min-w-0">

          {/* Timeline Status */}
          <div className="vw-card overflow-hidden">
            <div className="overflow-x-auto hide-scrollbar pb-2">
              <div className="flex justify-between items-center relative min-w-[500px] p-3">
                <div className="absolute top-5 left-8 right-8 h-[2px] bg-slate-100 z-0"></div>
                {TIMELINE_STAGES.map((stage, index) => {
                  const Icon = stage.icon;
                  const isCompleted = currentStageIndex >= index;
                  const isActive = currentStageIndex === index;

                  return (
                    <div key={stage.id} className="relative z-10 flex flex-col items-center gap-2 bg-white px-4">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-colors ${isActive ? "bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-200" :
                        isCompleted ? "bg-emerald-500 border-emerald-500 text-white" :
                          "bg-white border-slate-200 text-slate-400"
                        }`}>
                        <Icon size={18} />
                      </div>
                      <div className={`text-[12px] font-bold whitespace-nowrap ${isActive ? "text-blue-700" : isCompleted ? "text-emerald-600" : "text-slate-400"}`}>
                        {stage.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Why it waits for staff, or "Confirmed by the system" (manual 16). */}
          {order.confirmNote && (
            <div className="rounded-xl px-4 py-2.5 text-[13px] bg-slate-50 border border-slate-200 text-slate-600">{order.confirmNote}</div>
          )}

          {/* Changes the shop made in the app (manual 16): staff deal with them as updates. */}
          {order.shopChanges.length > 0 && (
            <div className="rounded-xl p-4 bg-blue-50 border border-blue-200 text-[13px] text-blue-900">
              <div className="font-bold mb-1">Changed by the shop in the app</div>
              <ul className="space-y-0.5">
                {order.shopChanges.map((c, i) => <li key={i}>{whenText(c.at)} · {c.what}{c.after_confirm ? " (after confirmation: check the pick list)" : ""}</li>)}
              </ul>
            </div>
          )}

          {/* Lines that left the order: short at confirmation, or removed / reduced by the shop. */}
          {order.cancelledLines.length > 0 && (
            <div className="vw-card p-4">
              <div className="font-bold text-[13px] text-slate-800 mb-2">Cancelled lines</div>
              <ul className="divide-y divide-slate-100 text-[13px]">
                {order.cancelledLines.map((l, i) => (
                  <li key={i} className="py-1.5 flex flex-wrap justify-between gap-2">
                    <span>{l.product_name || "Lens"} <span className="font-mono text-slate-500">SPH {signedPower(l.sph)}{l.cyl ? ` CYL ${signedPower(l.cyl)}` : ""}{l.add ? ` ADD ${signedPower(l.add)}` : ""}</span> · {l.quantity} pcs</span>
                    <span className="text-rose-600 font-semibold">{l.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Awaiting Stock Shortage Alert Banner (ONLY in AWAITING_STOCK) */}
          {order.status === "AWAITING_STOCK" && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertCircle className="text-amber-600 mt-0.5 shrink-0" size={20} />
                <div>
                  <div className="font-bold text-[14px]">Awaiting Stock — Lens Power Shortage</div>
                  <p className="text-[12px] text-amber-800 mt-0.5">
                    Some lens powers in this order are currently out of stock. You can add an estimated availability date (ETA) or note for the customer per unavailable power below.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-amber-200/70 text-amber-900 border border-amber-300">
                  {order.stockDecision === "WAIT" ? "Customer Waiting" : "Pending Customer Decision"}
                </span>
              </div>
            </div>
          )}

          {/* Ordered Items */}
          <div className="vw-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 text-[15px]">Order Items</h3>
              <span className="text-[12px] font-bold bg-blue-100 text-blue-700 px-2 py-1 rounded-md">{order.items.length} Products</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[750px]" style={{ fontSize: 13 }}>
                <thead className="bg-white border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4 font-bold text-slate-500 text-[11px] uppercase">Product Details</th>
                    <th className="py-3 px-4 font-bold text-slate-500 text-[11px] uppercase">Right Eye (RE)</th>
                    <th className="py-3 px-4 font-bold text-slate-500 text-[11px] uppercase">Left Eye (LE)</th>
                    {order.status === "AWAITING_STOCK" && (
                      <th className="py-3 px-4 font-bold text-amber-700 text-[11px] uppercase">Stock Status & ETA</th>
                    )}
                    <th className="py-3 px-4 font-bold text-slate-500 text-[11px] uppercase text-center">Qty</th>
                    {seesMoney && <th className="py-3 px-4 font-bold text-slate-500 text-[11px] uppercase text-right">Unit Price</th>}
                    {seesMoney && <th className="py-3 px-4 font-bold text-slate-500 text-[11px] uppercase text-right">Total</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.items.map((item, i) => (
                    <Fragment key={i}>
                      <tr
                        className={`hover:bg-slate-50/50 cursor-pointer transition-colors ${expandedItem === item.id ? "bg-slate-50/80" : ""}`}
                        onClick={() => setExpandedItem(expandedItem === item.id ? null : item.id)}
                        title="Click to view location"
                      >
                        <td className="py-4 px-4">
                          <div className="font-bold text-slate-800">{item.brand}</div>
                          <div className="text-[12px] text-slate-500">{lensTypeLabel(item.lens_type)} • {item.coating}</div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">Index: {item.index}</div>
                          {item.range && (
                            <div className="text-[11px] font-mono text-slate-600 mt-1 bg-slate-100 border border-slate-200/80 px-1.5 py-0.5 rounded inline-block">
                              Range: <span className="font-semibold text-slate-800">{item.range}</span>
                            </div>
                          )}

                          {item.isRx && <RxLabControl order={order} item={item} onDone={fetchOrder} />}

                          {item.patientName && (
                            <div className="mt-2 text-[10px] text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-sm inline-flex items-center gap-1 font-semibold uppercase tracking-wide">
                              <User size={10} /> For: {item.patientName}
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-4">
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
                            <div><span className="text-slate-400">SPH:</span> <span className="font-mono font-semibold">{item.powers.right.sph || "-"}</span></div>
                            <div><span className="text-slate-400">CYL:</span> <span className="font-mono font-semibold">{item.powers.right.cyl || "-"}</span></div>
                            <div><span className="text-slate-400">AXIS:</span> <span className="font-mono font-semibold">{item.powers.right.axis || "-"}</span></div>
                            <div><span className="text-slate-400">ADD:</span> <span className="font-mono font-semibold">{item.powers.right.add || "-"}</span></div>
                          </div>
                        </td>
                        <td className="py-4 px-4 border-l border-slate-50">
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
                            <div><span className="text-slate-400">SPH:</span> <span className="font-mono font-semibold">{item.powers.left.sph || "-"}</span></div>
                            <div><span className="text-slate-400">CYL:</span> <span className="font-mono font-semibold">{item.powers.left.cyl || "-"}</span></div>
                            <div><span className="text-slate-400">AXIS:</span> <span className="font-mono font-semibold">{item.powers.left.axis || "-"}</span></div>
                            <div><span className="text-slate-400">ADD:</span> <span className="font-mono font-semibold">{item.powers.left.add || "-"}</span></div>
                          </div>
                        </td>
                        {order.status === "AWAITING_STOCK" && (
                          <td className="py-4 px-4 border-l border-slate-50">
                            {item.shortQty > 0 || item.isBackorder ? (
                              <div className="flex flex-col gap-1 items-start">
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                  Short: {item.shortQty} pcs (In Stock: {item.availableQty} pcs)
                                </span>
                                {item.etaDate && (
                                  <div className="text-[11px] text-slate-600 mt-0.5">
                                    <span className="text-slate-400 font-normal">ETA:</span> <span className="font-semibold text-slate-800">{item.etaDate}</span>
                                  </div>
                                )}
                                {item.stockNote && (
                                  <div className="text-[11px] text-slate-600 italic bg-slate-50 border border-slate-100 px-2 py-0.5 rounded max-w-[220px]">
                                    &ldquo;{item.stockNote}&rdquo;
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenNoteModal(item);
                                  }}
                                  className="text-[11px] text-blue-600 hover:text-blue-800 hover:underline font-semibold mt-0.5"
                                >
                                  {item.etaDate || item.stockNote ? "Edit Note / ETA" : "+ Add Note / ETA"}
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                In Stock ({item.availableQty} pcs)
                              </span>
                            )}
                          </td>
                        )}
                        <td className="py-4 px-4 text-center font-bold text-slate-700">
                          {item.unitQty} {item.unit === "pair" ? (item.unitQty === 1 ? "pair" : "pairs") : "pcs"}
                          {item.unit === "pair" && <div className="text-[11px] font-normal text-slate-400">= {item.qty} pcs</div>}
                        </td>
                        {seesMoney && <td className="py-4 px-4 text-right text-slate-600 font-mono">₹{item.unitPrice}<span className="text-[11px] text-slate-400">/{item.unit === "pair" ? "pair" : "pc"}</span></td>}
                        {seesMoney && <td className="py-4 px-4 text-right font-bold text-slate-800 text-[14px]">₹{item.total.toLocaleString()}</td>}
                      </tr>
                      {expandedItem === item.id && (
                        <tr>
                          <td colSpan={order.status === "AWAITING_STOCK" ? (seesMoney ? 7 : 5) : (seesMoney ? 6 : 4)} className="bg-amber-50/50 border-t-0 border-b border-slate-100 py-3 px-4">
                            <div className="flex items-center gap-4 text-[12px]">
                              <div className="flex items-center gap-2 text-amber-800 font-bold">
                                <MapPin size={14} className="text-amber-600" />
                                Warehouse Location:
                              </div>
                              {item.location ? (
                                <div className="flex items-center gap-2">
                                  <span className="bg-white border border-amber-200 text-amber-900 px-3 py-1 rounded shadow-sm flex flex-col leading-tight">
                                    <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wide">Floor</span>
                                    <span className="font-mono font-bold text-[13px]">{item.location.floor}</span>
                                  </span>
                                  <span className="bg-white border border-amber-200 text-amber-900 px-3 py-1 rounded shadow-sm flex flex-col leading-tight">
                                    <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wide">Rack</span>
                                    <span className="font-mono font-bold text-[13px]">{item.location.rack}</span>
                                  </span>
                                  <span className="bg-white border border-amber-200 text-amber-900 px-3 py-1 rounded shadow-sm flex flex-col leading-tight">
                                    <span className="text-[9px] text-amber-600 font-bold uppercase tracking-wide">Box / Bin</span>
                                    <span className="font-mono font-bold text-[13px]">{item.location.box}</span>
                                  </span>
                                </div>
                              ) : (
                                <span className="text-amber-700 italic">Location Not Assigned</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Customer & Summary */}
        <div className="flex flex-col gap-4">

          {/* Order Summary (not shown to staff who never see money) */}
          {seesMoney && (
          <div className="vw-card bg-slate-50/50 p-3">
            <h3 className="font-bold text-slate-800 text-[15px] mb-4 flex items-center gap-2"><Receipt size={16} /> Bill Summary</h3>
            <div className="flex flex-col gap-3 text-[13px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="font-bold text-slate-700">₹{order.summary.subtotal.toLocaleString()}</span>
              </div>
              {order.isUrgent && (
                <div className="flex justify-between">
                  <span className="text-rose-500 flex items-center gap-1"><AlertCircle size={12} /> Urgent Surcharge</span>
                  <span className="font-bold text-rose-600">+ ₹{order.summary.urgentSurcharge}</span>
                </div>
              )}
              {(order.summary.cartageCharge > 0 || order.summary.cartonsCount > 0) && (
                <div className="flex justify-between">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Package size={12} /> Packaging (Cartez{order.summary.cartonsCount > 0 ? ` - ${order.summary.cartonsCount} Cartons` : ""})
                  </span>
                  <span className={`font-bold ${order.summary.isCartageFree ? "text-emerald-600" : "text-slate-700"}`}>
                    {order.summary.isCartageFree ? "FREE (₹0)" : `+ ₹${order.summary.cartageCharge}`}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">GST ({order.summary.gstRate}%)</span>
                <span className="font-bold text-slate-700">₹{order.summary.gstAmount}</span>
              </div>

              <div className="border-t border-slate-200 my-1"></div>

              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-800">Total Amount</span>
                <span className="font-bold text-blue-700 text-[18px]">₹{order.summary.total.toLocaleString()}</span>
              </div>
              <p className="text-[10px] text-slate-400 text-right mt-[-4px]">Deducted from Credit Limit</p>
            </div>
          </div>
          )}

          {/* Placed By Info */}
          <div className="vw-card p-3">
            <h3 className="font-bold text-slate-800 text-[13px] uppercase tracking-wide text-slate-400 mb-4 flex items-center gap-2">
              <User size={14} /> Placed By
            </h3>
            <div className="bg-blue-50 border border-blue-100 p-3 rounded-lg flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-blue-200 flex items-center justify-center text-blue-700 font-bold shrink-0">
                {order.placedBy.name.charAt(0)}
              </div>
              <div>
                <div className="font-bold text-blue-900 text-[14px]">{order.placedBy.name}</div>
                <div className="text-[12px] text-blue-700/80 font-medium">{order.placedBy.role}</div>
                <div className="text-[11px] text-blue-600/70 mt-1 flex items-center gap-1"><Phone size={10} /> {order.placedBy.phone}</div>
              </div>
            </div>
          </div>

          {/* Customer / Shop Details */}
          <div className="vw-card p-3">
            <h3 className="font-bold text-slate-800 text-[13px] uppercase tracking-wide text-slate-400 mb-4">Shop Details</h3>
            <div className="flex flex-col gap-3">
              <div>
                <div className="font-bold text-slate-800">{order.customer.name}</div>
                <div className="text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded inline-block mt-1 font-semibold">{order.customer.tier}</div>
              </div>
              <div className="flex items-center gap-2 text-[12px] text-slate-600"><Phone size={14} className="text-slate-400" /> {order.customer.phone}</div>
              <div className="flex items-start gap-2 text-[12px] text-slate-600"><MapPin size={14} className="text-slate-400 shrink-0 mt-0.5" /> {order.shipping.address}, {order.shipping.city}, {order.shipping.pincode}</div>
              <div className="flex items-center gap-2 text-[12px] text-purple-700 bg-purple-50 px-2 py-1.5 rounded-md border border-purple-100 font-medium mt-1">
                <Truck size={14} className="text-purple-500" />
                Transport: {order.shipping.transport}
              </div>
              <div className="text-[11px] text-slate-500 font-mono mt-1">GSTIN: {order.customer.gst}</div>
            </div>
          </div>

        </div>
      </div>

      {/* Stock Shortage ETA & Note Modal */}
      {noteModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-slate-200 relative animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Set Stock ETA & Availability Note</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {noteModalItem.brand} • SPH: {noteModalItem.powers.right.sph || "-"}, CYL: {noteModalItem.powers.right.cyl || "-"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoteModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveStockNote} className="mt-4 flex flex-col gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expected Availability Date (ETA)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 28 Nov 2026 or Next Friday"
                  value={etaInput}
                  onChange={(e) => setEtaInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Availability Note for Customer
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Shipment dispatched from factory, expected in 2 days."
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setNoteModalItem(null)}
                  className="vw-btn-secondary px-4 py-2 text-xs font-semibold"
                  disabled={savingNote}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="vw-btn-primary px-4 py-2 text-xs font-semibold flex items-center gap-1.5"
                  disabled={savingNote}
                >
                  {savingNote ? "Saving..." : "Save Note / ETA"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

// Added Receipt icon since it wasn't imported from lucide-react initially.
function Receipt(props) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
      <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
      <path d="M12 17.5v-11" />
    </svg>
  );
}
