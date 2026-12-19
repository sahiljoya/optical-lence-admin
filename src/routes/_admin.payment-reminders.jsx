import { createFileRoute, redirect } from "@tanstack/react-router";
import { PaymentRemindersPage } from "@/pages/billing/PaymentRemindersPage";
import { canOpenPaymentReminders } from "@/lib/roles";

// Interaction › Payment reminders (manual 29.8; moved here from Billing on 4 Dec, 4.1):
// account managers, Accounts reviewers and owners only.
export const Route = createFileRoute("/_admin/payment-reminders")({
  beforeLoad: () => {
    if (!canOpenPaymentReminders()) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Payment reminders — VOC ERP" }] }),
  component: PaymentRemindersPage,
});
