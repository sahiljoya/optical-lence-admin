import { createFileRoute } from "@tanstack/react-router";
import { RackMasters } from "../pages/inventory/RackMasters.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/rack-masters")({
  beforeLoad: requireAccess(canOpenInventory),
  component: RackMasters,
});
