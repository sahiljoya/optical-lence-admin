import { makeRequestAuth } from "@/config/apiClient";

export const returnService = {
  getReturns: (params = {}) => makeRequestAuth("get", "/admin/returns/list", params),
  getKPIs: () => makeRequestAuth("get", "/admin/returns/kpis"),
  getReturnDetail: (id) => makeRequestAuth("get", `/admin/returns/detail/${id}`),
  createReturn: (data) => makeRequestAuth("post", "/admin/returns/create", data),
  // The shop's delivered orders with what can still come back (10 at a time).
  getReturnableOrders: (params = {}) => makeRequestAuth("get", `/admin/returns/orders?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString()}`),
  approveReturn: (id, data) => makeRequestAuth("post", `/admin/returns/${id}/approve`, data),
  inspectReturn: (id, data) => makeRequestAuth("post", `/admin/returns/${id}/inspect`, data),
  issueCreditNote: (id, data) => makeRequestAuth("post", `/admin/returns/${id}/credit-note`, data),
  // Lenses at the %, their GST, and cartage when the fault was Vishal's (worked out on the server).
  previewCreditNote: (id, percent, vishalFault, refundUrgent = false) => makeRequestAuth("get", `/admin/returns/${id}/credit-preview?percent=${encodeURIComponent(percent)}&vishal_fault=${vishalFault ? "true" : "false"}&refund_urgent=${refundUrgent ? "true" : "false"}`),
};

