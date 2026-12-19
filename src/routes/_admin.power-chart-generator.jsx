import { createFileRoute } from "@tanstack/react-router";
import { PowerChartGenerator } from "../pages/products/PowerChartGenerator.jsx";
import { requirePermission } from "@/lib/permissions";

// Manual 21.6 / simulator NAV: Products › Power Chart Generator, for everyone who sees products.
export const Route = createFileRoute("/_admin/power-chart-generator")({
  beforeLoad: requirePermission("VIEW_PRODUCTS"),
  component: PowerChartGenerator,
});
