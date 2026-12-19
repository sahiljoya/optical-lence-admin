import { createFileRoute } from "@tanstack/react-router";
import { InventoryHome } from "../pages/inventory/InventoryHome.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/")({
  beforeLoad: requireAccess(canOpenInventory),
  component: InventoryHome,
});
