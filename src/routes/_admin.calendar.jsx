import { createFileRoute } from "@tanstack/react-router";
import { MyCalendar } from "@/pages/calendar/MyCalendar";
import { requirePermission } from "@/lib/permissions";

// My Calendar (manual section 8): owners, Accounts, account managers, sales, purchase and
// customer care; not warehouse or dispatch.
export const Route = createFileRoute("/_admin/calendar")({
  beforeLoad: requirePermission("USE_CALENDAR"),
  head: () => ({ meta: [{ title: "My Calendar — VOC ERP" }] }),
  component: MyCalendar,
});
