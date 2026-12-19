import { createFileRoute } from "@tanstack/react-router";
import { StockMovements } from "../pages/inventory/StockMovements.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/movements")({
  beforeLoad: requireAccess(canOpenInventory),
  component: StockMovements,
});
