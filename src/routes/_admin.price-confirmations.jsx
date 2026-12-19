import { createFileRoute } from "@tanstack/react-router";
import { PriceConfirmations } from "@/pages/orders/PriceConfirmations";
import { requirePermission } from "@/lib/permissions";

// Orders › Stock Price Confirmations (manual 17.6). It is all prices: only logins that see prices.
export const Route = createFileRoute("/_admin/price-confirmations")({
  beforeLoad: requirePermission("VIEW_PRICES"),
  head: () => ({ meta: [{ title: "Stock Price Confirmations — VOC ERP" }] }),
  component: PriceConfirmations,
});
