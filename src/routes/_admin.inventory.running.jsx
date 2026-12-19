import { createFileRoute } from "@tanstack/react-router";
import { RunningStock } from "../pages/inventory/RunningStock.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/running")({
  beforeLoad: requireAccess(canOpenInventory),
  component: RunningStock,
});
