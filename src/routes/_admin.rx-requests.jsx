import { createFileRoute } from "@tanstack/react-router";
import { RxRequests } from "@/pages/orders/RxRequests";
import { requirePermission } from "@/lib/permissions";

// Orders › RX requests (prescriptions no RX lens makes).
export const Route = createFileRoute("/_admin/rx-requests")({
  beforeLoad: requirePermission("VIEW_ORDERS"),
  head: () => ({ meta: [{ title: "RX requests — VOC ERP" }] }),
  component: RxRequests,
});
