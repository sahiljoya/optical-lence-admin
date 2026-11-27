import { createFileRoute } from "@tanstack/react-router";
import { Followups } from "@/pages/followups/Followups";
import { requirePermission } from "@/lib/permissions";

// Customers › Order follow-ups (manual 13.4).
export const Route = createFileRoute("/_admin/followups")({
  beforeLoad: requirePermission("VIEW_CUSTOMERS"),
  validateSearch: (s) => ({ tab: ["due", "up", "ptp", "griev", "set", "log"].includes(s?.tab) ? s.tab : undefined }),
  head: () => ({ meta: [{ title: "Order follow-ups — VOC ERP" }] }),
  component: Followups,
});
