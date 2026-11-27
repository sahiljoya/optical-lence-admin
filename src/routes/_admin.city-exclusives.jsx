import { createFileRoute } from "@tanstack/react-router";
import { CityExclusives } from "@/pages/customers/CityExclusives";
import { requirePermission } from "@/lib/permissions";

// Customers › City Exclusives (manual 14).
export const Route = createFileRoute("/_admin/city-exclusives")({
  beforeLoad: requirePermission("VIEW_CUSTOMERS"),
  head: () => ({ meta: [{ title: "City Exclusives — VOC ERP" }] }),
  component: CityExclusives,
});
