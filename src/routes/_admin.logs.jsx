import { createFileRoute } from "@tanstack/react-router";
import { Logs } from "@/pages/logs/Logs";
import { requirePermission } from "@/lib/permissions";

export const Route = createFileRoute("/_admin/logs")({
  beforeLoad: requirePermission('VIEW_AUDIT_LOG'),
  head: () => ({
    meta: [
      { title: "Activity Logs — VOC ERP" },
    ]
  }),
  component: Logs,
});
