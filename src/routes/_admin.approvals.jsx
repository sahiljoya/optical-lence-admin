import { createFileRoute, redirect } from "@tanstack/react-router";
import { Approvals } from "@/pages/approvals/Approvals";
import { hasPermission } from "@/lib/permissions";

// Customers › Approvals (manual 12). Open to people who decide requests and to those who ask
// (they see their own requests and who must decide them).
const OPEN = ["APPROVE_CUSTOMER", "APPROVE_CREDIT_LIMIT", "APPROVE_DISCOUNT", "REQUEST_CREDIT_LIMIT", "REQUEST_DISCOUNT", "VIEW_PURCHASING", "MANAGE_SUPER_MASTER"];

export const Route = createFileRoute("/_admin/approvals")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    if (!hasPermission(OPEN)) throw redirect({ to: "/" });
  },
  validateSearch: (s) => ({ tab: ["shop", "credit", "over", "sm", "prm", "done"].includes(s?.tab) ? s.tab : undefined }),
  head: () => ({ meta: [{ title: "Approvals — VOC ERP" }] }),
  component: Approvals,
});
