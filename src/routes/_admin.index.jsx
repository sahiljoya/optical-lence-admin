import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/pages/dashboard/Dashboard";
import { MyWork } from "@/pages/dashboard/MyWork";
import { BusinessDashboard } from "@/pages/dashboard/BusinessDashboard";
import { SalesIntel } from "@/pages/dashboard/SalesIntel";
import { homeKind, canOpenBusinessDashboard } from "@/lib/roles";
import { PERIOD_KEYS } from "@/pages/dashboard/parts";

// Home (manual section 6): the owner and reviewer open the business dashboard (6.1), the account
// manager the Business Dashboard (6.6, no My work), a salesperson Sales Intelligence with a customer
// search and My target (6.4), and everyone else "My work" (6.2). ?view=work opens My work for the
// owner and reviewer; ?view=business opens the dashboard for staff allowed to see it.
export const Route = createFileRoute("/_admin/")({
  validateSearch: (s) => ({
    view: s.view === "work" || s.view === "business" ? s.view : undefined,
    period: PERIOD_KEYS.includes(s.period) ? s.period : undefined,
  }),
  component: Home,
});

function Home() {
  const { view, period } = Route.useSearch();
  const kind = homeKind();
  if (kind === "am") return <BusinessDashboard />;
  if (kind === "sales") return <SalesIntel />;
  const showWork = view === "work" || (kind === "work" && !(view === "business" && canOpenBusinessDashboard()));
  return showWork ? <MyWork /> : <Dashboard initialPeriod={period || "month"} />;
}
