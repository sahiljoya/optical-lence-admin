import { createFileRoute, redirect } from "@tanstack/react-router";

// The old Pending Approvals page is now Customers › Approvals (manual 12, decision 7A).
export const Route = createFileRoute("/_admin/pending-accounts")({
  beforeLoad: () => {
    throw redirect({ to: "/approvals", search: { tab: "shop" } });
  },
});
