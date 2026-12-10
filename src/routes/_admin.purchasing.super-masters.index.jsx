import { createFileRoute } from "@tanstack/react-router";
import { SuperMasters } from "../pages/purchasing/SuperMasters.jsx";
import { requirePermission } from "@/lib/permissions";

// Manual 22: owners, reviewers, the Super Masters & N/A person and the purchase team.
export const Route = createFileRoute("/_admin/purchasing/super-masters/")({
  beforeLoad: requirePermission(["VIEW_PURCHASING", "PURCHASE_REVIEW", "MARK_NA"]),
  component: SuperMasters,
});
