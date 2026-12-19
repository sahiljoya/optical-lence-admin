import { createFileRoute } from "@tanstack/react-router";
import { RackMasterBuilder } from "../pages/inventory/RackMasterBuilder.jsx";
import { requireAccess } from "@/lib/permissions";
import { canOpenInventory } from "@/lib/roles";

export const Route = createFileRoute("/_admin/inventory/rack-builder")({
  beforeLoad: requireAccess(canOpenInventory),
  component: RackMasterBuilder,
});
