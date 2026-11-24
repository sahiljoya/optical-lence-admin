import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/pages/dashboard/Dashboard";
import { MyWork } from "@/pages/dashboard/MyWork";
import { isWorkHomeUser, canOpenBusinessDashboard } from "@/lib/roles";
import { PERIOD_KEYS } from "@/pages/dashboard/parts";

// Home (manual section 6). The Owner and Accounts open the business dashboard; other staff open
// "My work" (6.2). ?view=work opens My work for anyone; ?view=business opens the dashboard for
// staff allowed to see it.
export const Route = createFileRoute("/_admin/")({
  validateSearch: (s) => ({
    view: s.view === "work" || s.view === "business" ? s.view : undefined,
    period: PERIOD_KEYS.includes(s.period) ? s.period : undefined,
  }),
  component: Home,
});

function Home() {
  const { view, period } = Route.useSearch();
  const work = isWorkHomeUser();
  const showWork = view === "work" || (work && !(view === "business" && canOpenBusinessDashboard()));
  return showWork ? <MyWork /> : <Dashboard initialPeriod={period || "month"} />;
}
