import { createFileRoute } from "@tanstack/react-router";
import { CustomerDevices } from "@/pages/customers/CustomerDevices";
import { requirePermission } from "@/lib/permissions";

// Customers › Customer devices (manual 15).
export const Route = createFileRoute("/_admin/devices")({
  beforeLoad: requirePermission("VIEW_CUSTOMERS"),
  head: () => ({ meta: [{ title: "Customer devices — VOC ERP" }] }),
  component: CustomerDevices,
});
