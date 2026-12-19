import { createFileRoute } from "@tanstack/react-router";
import { Followups } from "@/pages/followups/Followups";
import { requirePermission } from "@/lib/permissions";

// Interaction › Follow-ups & calls (manual 13.4, 5.1).
export const Route = createFileRoute("/_admin/followups")({
  beforeLoad: requirePermission("VIEW_CUSTOMERS"),
  validateSearch: (s) => ({ tab: ["due", "up", "ptp", "griev", "set", "log"].includes(s?.tab) ? s.tab : undefined }),
  head: () => ({ meta: [{ title: "Follow-ups & calls — VOC ERP" }] }),
  component: Followups,
});
