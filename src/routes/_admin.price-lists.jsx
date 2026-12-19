import { createFileRoute } from "@tanstack/react-router";
import { PriceLists } from "@/pages/prices/PriceLists";
import { requirePermission } from "@/lib/permissions";

// Price List Management (manual 20): ?page=main|sub|bulk|premium|bylist|report|product|logs|rules|file
export const Route = createFileRoute("/_admin/price-lists")({
  beforeLoad: requirePermission("VIEW_PRICES"),
  head: () => ({ meta: [{ title: "Price List Management — VOC ERP" }] }),
  component: PriceLists,
});
