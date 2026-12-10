import { createFileRoute } from "@tanstack/react-router";
import { PowerRanges } from "../pages/purchasing/PowerRanges.jsx";
import { requirePermission } from "@/lib/permissions";

// Manual 22.1 / 30.14: owners, reviewers, the Super Masters & N/A person and the purchase team.
export const Route = createFileRoute("/_admin/purchasing/power-ranges")({
  beforeLoad: requirePermission(["VIEW_PURCHASING", "PURCHASE_REVIEW", "MARK_NA"]),
  component: PowerRanges,
});
