import { createFileRoute, redirect } from "@tanstack/react-router";
import { Insight } from "@/pages/dashboard/Insight";
import { hasPermission } from "@/lib/permissions";
import { PERIOD_KEYS } from "@/pages/dashboard/parts";

// Detail page behind a dashboard widget (manual 6.1): /dashboard/orders | aov | dispatch.
const KINDS = ["orders", "aov", "dispatch"];

export const Route = createFileRoute("/_admin/dashboard/$kind")({
  validateSearch: (s) => ({
    period: PERIOD_KEYS.includes(s.period) ? s.period : undefined,
    type: s.type === "parcel" || s.type === "bulk" ? s.type : undefined,
  }),
  beforeLoad: ({ params }) => {
    if (typeof window === "undefined") return;
    if (!KINDS.includes(params.kind)) throw redirect({ to: "/" });
    if (params.kind === "aov" && !hasPermission("VIEW_REPORTS")) throw redirect({ to: "/" });
    if (!hasPermission(["VIEW_ORDERS", "MANAGE_DISPATCH", "PICK_ORDERS"])) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Dashboard detail — VOC ERP" }] }),
  component: InsightRoute,
});

function InsightRoute() {
  const { kind } = Route.useParams();
  const { period, type } = Route.useSearch();
  return <Insight kind={kind} period={period || "month"} type={type || ""} />;
}
