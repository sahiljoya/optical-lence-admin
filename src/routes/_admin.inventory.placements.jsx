import { createFileRoute } from "@tanstack/react-router";
import { Placements } from "../pages/inventory/Placements.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/placements")({
  beforeLoad: requireAccess(canOpenInventory),
  component: Placements,
});
