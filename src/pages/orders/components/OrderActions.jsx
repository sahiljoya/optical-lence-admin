import { useState } from "react";
import { Eye, RefreshCw, Truck, ZapOff, XCircle, Package } from "lucide-react";
import "@/styles/veriwide.css";

import { Link } from "@tanstack/react-router";
import { orderApi } from "@/services/orderApi";
import { DispatchOrderModal } from "@/components/orders/DispatchOrderModal";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/hooks/useConfirm";
import { hasPermission } from "@/lib/permissions";
import { CancelOrderModal } from "@/components/orders/OrderModals";

export function OrderActions({ order, onUpdate, hideView = false, size = "sm" }) {
  const { confirm, confirmDialog } = useConfirm();
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const orderId = order.dbId || order.id || order._id;
  const canConfirm = hasPermission("ACCEPT_ORDER"); // manual 17.1 (1.23): sales accepts, not account managers
  // Over the credit limit (manual 12.1): no confirming until Accounts approves.
  const creditBlocked = order.creditApproval === "PENDING" || order.creditApproval === "DECLINED";

  const run = async (fn, successMsg) => {
    setBusy(true);
    try {
      await fn();
      notify.success(successMsg);
      onUpdate && onUpdate();
    } catch (err) {
      notify.error(err.message || "Action failed");
    } finally {
      setBusy(false);
    }
  };

  // Step 2 (manual 16): confirming reserves the stock and tells the warehouse. A line still short
  // is cancelled ("Short, cancelled"): there are no back-orders.
  const handleConfirm = async () => {
    setBusy(true);
    try {
      const res = await orderApi.confirmOrder(orderId);
      notify.success(res?.message || `Order ${order.id} confirmed`);
      onUpdate && onUpdate();
    } catch (err) {
      notify.error(err.message || "Could not confirm");
    } finally {
      setBusy(false);
    }
  };

  const handleStartPicking = () => run(async () => {
    await orderApi.advanceStatus(orderId, "PICKING");
  }, `Order ${order.id}: picking started`);

  const handleRemoveUrgent = async () => {
    if (!(await confirm(`The urgent surcharge on order ${order.id} is refunded.`, { title: "Remove urgent status?", acceptLabel: "Remove urgent", danger: true }))) return;
    run(async () => {
      await orderApi.removeUrgent(orderId);
    }, `Order ${order.id} downgraded to normal — urgent charge refunded`);
  };

  const [cancelling, setCancelling] = useState(false);
  const handleCancel = () => setCancelling(true);

  const canCancel = !["DISPATCHED", "DELIVERED", "CANCELLED"].includes(order.status) && hasPermission("CANCEL_ORDER");

  const btnClass = size === "md"
    ? "vw-btn-primary h-9 sm:h-10 px-3.5 sm:px-4 text-xs sm:text-[13px] rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 shadow-xs shrink-0 whitespace-nowrap cursor-pointer"
    : "vw-btn-primary h-7 sm:h-8 px-2 sm:px-2.5 text-[10px] sm:text-[11px] rounded-lg flex items-center justify-center gap-1 shrink-0 whitespace-nowrap cursor-pointer shadow-xs font-semibold";

  const iconBtnClass = "p-1.5 sm:p-2 shrink-0 rounded-lg transition-colors disabled:opacity-60 cursor-pointer";

  const iconSize = size === "md" ? 15 : 12;

  return (
    <div className="flex items-center justify-end gap-1 flex-nowrap">
      {!hideView && (
        <Link
          to={`/orders/${orderId}`}
          className={`${iconBtnClass} text-slate-400 hover:text-blue-600 hover:bg-blue-50`}
          title="View Order"
        >
          <Eye size={15} />
        </Link>
      )}

      {/* Dynamic 1-Click Quick Action Buttons */}
      {(order.status === "PLACED" || order.status === "AWAITING_STOCK") && creditBlocked && (
        <Link
          to="/approvals"
          search={{ tab: "over" }}
          title={order.creditApproval === "PENDING" ? "This order is over the credit limit. Accounts must approve it before it can be confirmed." : `Accounts declined the over-limit amount${order.creditReason ? `: ${order.creditReason}` : ""}. Take a payment or cancel the order.`}
          className={`${btnClass} bg-slate-100 hover:bg-slate-200 border-slate-300 !text-slate-600`}
        >
          {order.creditApproval === "PENDING" ? "Waiting for Accounts" : "Over limit · declined"}
        </Link>
      )}

      {(order.status === "PLACED" || order.status === "AWAITING_STOCK") && !creditBlocked && canConfirm && (
        <button
          onClick={handleConfirm}
          disabled={busy}
          title="Reserve the stock and tell the warehouse. Lines still short are cancelled."
          className={`${btnClass} bg-amber-500 hover:bg-amber-600 border-amber-600 disabled:opacity-60`}
        >
          <RefreshCw size={iconSize} className={busy ? "animate-spin" : ""} /> Confirm
        </button>
      )}

      {order.status === "CONFIRMED" && (
        <button
          onClick={handleStartPicking}
          disabled={busy}
          className={`${btnClass} bg-amber-500 hover:bg-amber-600 border-amber-600 disabled:opacity-60`}
        >
          <RefreshCw size={iconSize} className={busy ? "animate-spin" : ""} /> Start Picking
        </button>
      )}

      {(order.status === "PICKING" || order.status === "PACKING") && (
        <button
          onClick={() => setModalOpen(true)}
          disabled={busy}
          className={`${btnClass} bg-purple-600 hover:bg-purple-700 border-purple-700 disabled:opacity-60`}
        >
          <Truck size={iconSize} /> Dispatch
        </button>
      )}


      {canCancel && <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />}

      {order.isUrgent && canCancel && (
        <button
          onClick={handleRemoveUrgent}
          disabled={busy}
          title="We can't expedite this — remove urgent status and refund its surcharge"
          className={`${iconBtnClass} text-rose-400 hover:text-rose-600 hover:bg-rose-50`}
        >
          <ZapOff size={15} />
        </button>
      )}

      {canCancel && (
        <button
          onClick={handleCancel}
          disabled={busy}
          title="Cancel order"
          className={`${iconBtnClass} text-slate-400 hover:text-rose-600 hover:bg-rose-50`}
        >
          <XCircle size={15} />
        </button>
      )}

      {/* Unified Dispatch Modal */}
      <DispatchOrderModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        order={order}
        onSuccess={() => {
          onUpdate && onUpdate();
        }}
      />

      {/* Stock Shortage Modal — partial fulfillment needs the customer's explicit approval */}
      {cancelling && <CancelOrderModal order={{ dbId: orderId, order_number: order.id }} onClose={() => setCancelling(false)} onDone={() => onUpdate && onUpdate()} />}
      {confirmDialog}
    </div>
  );
}
