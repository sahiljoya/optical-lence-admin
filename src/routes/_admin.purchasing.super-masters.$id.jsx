import { createFileRoute } from "@tanstack/react-router";
import { SuperMasterView } from "../pages/purchasing/SuperMasterView.jsx";
import { requirePermission } from "@/lib/permissions";

export const Route = createFileRoute("/_admin/purchasing/super-masters/$id")({
  beforeLoad: requirePermission("VIEW_PURCHASING"),
  // ?edit=1 opens a new master (Start empty) straight in edit mode; ?a=1&b=2 opens Compare versions
  // (the link in the message to the purchase team).
  validateSearch: (s) => {
    if (s && s.edit) return { edit: 1 };
    const a = Number(s?.a), b = Number(s?.b);
    return a > 0 && b > 0 ? { a, b } : {};
  },
  component: SuperMasterView,
});
