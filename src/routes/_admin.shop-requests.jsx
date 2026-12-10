import { createFileRoute } from "@tanstack/react-router";
import { ShopRequests } from "@/pages/orders/ShopRequests";
import { requirePermission } from "@/lib/permissions";

// Orders › Shop Requests (manual 19): carts sent as requests instead of orders.
export const Route = createFileRoute("/_admin/shop-requests")({
  beforeLoad: requirePermission("VIEW_ORDERS"),
  head: () => ({ meta: [{ title: "Shop Requests — VOC ERP" }] }),
  component: ShopRequests,
});
