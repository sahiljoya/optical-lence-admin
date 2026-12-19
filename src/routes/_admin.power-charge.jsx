import { createFileRoute } from "@tanstack/react-router";
import { PowerChargePage } from "@/pages/prices/PriceLists";
import { requirePermission } from "@/lib/permissions";

// Different power charge (simulator: Price List Management › Different power charge).
export const Route = createFileRoute("/_admin/power-charge")({
  beforeLoad: requirePermission("VIEW_PRICES"),
  head: () => ({ meta: [{ title: "Different power charge — VOC ERP" }] }),
  component: PowerChargePage,
});
