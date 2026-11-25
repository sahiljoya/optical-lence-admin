import { makeRequestAuth } from "@/config/apiClient";

export const billingService = {
  getAccounts: (params = {}) => makeRequestAuth("get", "/admin/billing/accounts", params),
  getWeeklyCollections: () => makeRequestAuth("get", "/admin/billing/weekly-collections"),
  addPayment: (data) => makeRequestAuth("post", "/admin/ledger/payment/add", data),
  exportDues: (data = {}) => makeRequestAuth("post", "/admin/billing/dues-export", data),
  // Billing › Payment reminders (manual 29.8). customerId narrows the list to one shop.
  getReminders: (params = {}) => makeRequestAuth("get", "/admin/billing/reminders", params),
  createReminder: (data) => makeRequestAuth("post", "/admin/billing/reminders", data),
  reminderReceived: (id, data) => makeRequestAuth("post", `/admin/billing/reminders/${id}/received`, data),
  reminderSend: (id, data = {}) => makeRequestAuth("post", `/admin/billing/reminders/${id}/send`, data),
  reminderStop: (id) => makeRequestAuth("post", `/admin/billing/reminders/${id}/stop`, {}),
};
