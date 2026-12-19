// Interaction › Payment reminders (manual 29.8, 4.1): payment plans agreed with shops and Vishal's
// own reminders to collect. The list itself is the PaymentReminders component.
import { PaymentReminders } from "./PaymentReminders";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";

export function PaymentRemindersPage() {
  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4">
        <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Payment reminders</h1>
        <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Instalment plans agreed with shops and Vishal's own reminders to collect. Accounts is alerted on each due date.</p>
        <BusinessScopeNote subject="shops' payment plans and reminders" />
      </div>
      <PaymentReminders />
    </>
  );
}
