import { createFileRoute } from "@tanstack/react-router";
import { StockKinds } from "../pages/inventory/StockKinds.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/stock-kinds")({
  beforeLoad: requireAccess(canOpenInventory),
  component: StockKinds,
});
