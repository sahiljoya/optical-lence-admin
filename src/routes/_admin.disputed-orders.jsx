import { createFileRoute } from "@tanstack/react-router";
import { DisputedOrders } from "@/pages/orders/DisputedOrders";
import { requirePermission } from "@/lib/permissions";

// Orders › Disputed Orders (manual 17.13).
export const Route = createFileRoute("/_admin/disputed-orders")({
  beforeLoad: requirePermission("VIEW_ORDERS"),
  head: () => ({ meta: [{ title: "Disputed Orders — VOC ERP" }] }),
  component: DisputedOrders,
});
