import { createFileRoute } from "@tanstack/react-router";
import { SuperMasterView } from "../pages/purchasing/SuperMasterView.jsx";
import { requirePermission } from "@/lib/permissions";

export const Route = createFileRoute("/_admin/purchasing/super-masters/$id")({
  beforeLoad: requirePermission(["VIEW_PURCHASING", "PURCHASE_REVIEW", "MARK_NA"]),
  // ?edit=1 opens a new master (Start empty) straight in edit mode.
  validateSearch: (s) => (s && s.edit ? { edit: 1 } : {}),
  component: SuperMasterView,
});
