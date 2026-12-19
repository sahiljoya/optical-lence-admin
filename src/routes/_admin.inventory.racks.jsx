import { createFileRoute } from "@tanstack/react-router";
import { RackView } from "../pages/inventory/RackView.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/racks")({
  beforeLoad: requireAccess(canOpenInventory),
  component: RackView,
});
