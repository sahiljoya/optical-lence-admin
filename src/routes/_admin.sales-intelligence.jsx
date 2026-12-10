import { createFileRoute, redirect } from "@tanstack/react-router";
import { SalesIntel } from "@/pages/dashboard/SalesIntel";
import { canOpenSalesIntel } from "@/lib/roles";
import { notify } from "@/lib/notify";

// Dashboard › Sales Intelligence (manual 6.3): owners, sales reviewers, salespeople and account
// managers. The Purchase ID and other staff do not open it.
export const Route = createFileRoute("/_admin/sales-intelligence")({
  beforeLoad: () => {
    if (!canOpenSalesIntel()) {
      notify.error("Only owners, sales reviewers, salespeople and account managers open Sales Intelligence.");
      throw redirect({ to: "/" });
    }
  },
  component: SalesIntel,
});
