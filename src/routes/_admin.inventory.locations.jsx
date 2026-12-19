import { createFileRoute } from "@tanstack/react-router";
import { Locations } from "../pages/inventory/Locations.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/locations")({
  beforeLoad: requireAccess(canOpenInventory),
  component: Locations,
});
