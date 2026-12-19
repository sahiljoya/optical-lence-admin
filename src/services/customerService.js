import { makeRequestAuth } from "@/config/apiClient";

export const customerService = {
  getCustomers: (params = {}) => makeRequestAuth("post", "/admin/customer/list", params),

  // Approved, active shops only, 10 at a time with server search (components/customers/CustomerPicker).
  pickShops: (params = {}) => makeRequestAuth("post", "/admin/customer/picker", params),

  getCustomerById: (id) => makeRequestAuth("get", `/admin/customer/detail/${id}`),

  getPendingCustomers: (params = {}) => makeRequestAuth("post", "/admin/customer/pending-list", params),

  getReviewQueue: () => makeRequestAuth("get", "/admin/dashboard/approvals-queue"),

  createCustomer: (data) => makeRequestAuth("post", "/admin/customer/direct-onboard", data),

  generateInvite: (data) => makeRequestAuth("post", "/admin/customer/generate-invite", data),

  approveAccounts: (data) => makeRequestAuth("post", "/admin/customer/approve-accounts", data),

  approveOwner: (customerId) => makeRequestAuth("post", "/admin/customer/approve-owner", { customerId }),

  rejectCustomer: (data) => makeRequestAuth("post", "/admin/customer/reject", data),

  // Customer devices (manual 15)
  getDevices: (params = {}) => makeRequestAuth("get", "/admin/devices", params),
  approveDevice: (id, code) => makeRequestAuth("post", `/admin/devices/${id}/approve`, { code }),
  refuseDevice: (id, why) => makeRequestAuth("post", `/admin/devices/${id}/refuse`, { why }),
  signOutDevice: (id) => makeRequestAuth("post", `/admin/devices/${id}/sign-out`, {}),
  removeDevice: (id) => makeRequestAuth("post", `/admin/devices/${id}/remove`, {}),
  setDeviceLimit: (loginId, limit) => makeRequestAuth("post", `/admin/login/${loginId}/device-limit`, { limit }),
  setDeviceRules: (data) => makeRequestAuth("post", "/admin/devices/rules", data),
  getShopDevices: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/devices`),

  // City Exclusives (manual 14)
  getCityExclusives: (params = {}) => makeRequestAuth("get", "/admin/city-exclusives", params),
  getExclusiveCities: () => makeRequestAuth("get", "/admin/city-exclusives/cities"),
  getExclusiveProducts: (params = {}) => makeRequestAuth("get", "/admin/city-exclusives/products", params),
  exclusiveCityShops: (city, productId) => makeRequestAuth("get", "/admin/city-exclusives/shops", { city, product_id: productId }),
  saveExclusive: (data) => makeRequestAuth("post", "/admin/city-exclusives", data),
  setExclusiveActive: (id, active) => makeRequestAuth("post", `/admin/city-exclusives/${id}/active`, { active }),
  removeExclusive: (id, reason = "") => makeRequestAuth("post", `/admin/city-exclusives/${id}/remove`, { reason }),
  getShopHiddenProducts: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/hidden-products`),
  getShopExclusives: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/exclusives`),

  // Calls and follow-ups (manual 13)
  getFollowups: (params = {}) => makeRequestAuth("get", `/admin/followups?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString()}`),
  getCallContext: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/call-context`),
  logCall: (customerId, data) => makeRequestAuth("post", `/admin/customer/${customerId}/calls`, data),
  // Settings › Interaction Settings · Call Outcomes (manual 13.7, owners).
  getCallOutcomes: () => makeRequestAuth("get", "/admin/settings/call-outcomes"),
  saveCallOutcome: (data) => makeRequestAuth("post", "/admin/settings/call-outcomes", data),
  toggleCallOutcome: (k) => makeRequestAuth("post", `/admin/settings/call-outcomes/${encodeURIComponent(k)}/toggle`),
  resolveGrievance: (callId, note) => makeRequestAuth("post", `/admin/calls/${callId}/resolve`, { note }),
  setFollowDays: (customerId, days) => makeRequestAuth("post", `/admin/customer/${customerId}/follow-days`, { days }),
  bulkFollowDays: (data) => makeRequestAuth("post", "/admin/followups/bulk", data),
  getCaseNotes: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/case-notes`),

  // Customers › Approvals (manual 12)
  getApprovals: (params = {}) => makeRequestAuth("get", `/admin/approvals?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString()}`),
  decideOverLimit: (orderId, action, reason) => makeRequestAuth("post", `/admin/approvals/over-limit/${orderId}/decide`, { action, reason }),
  decideProductRemoval: (requestId, data) => makeRequestAuth("post", `/admin/approvals/product-removal/${requestId}/decide`, data),
  decideSuperMasterChange: (changeId, action, reason) => makeRequestAuth("post", `/admin/approvals/super-master/${changeId}/decide`, { action, reason }),

  getRejectedCustomers: (params = {}) => makeRequestAuth("post", "/admin/customer/rejected-list", params),

  toggleCustomerStatus: (customerId, is_active) =>
    makeRequestAuth("post", "/admin/customer/toggle-status", { customerId, is_active }),

  updateCustomerProfile: (customerId, data) =>
    makeRequestAuth("post", "/admin/customer/update-profile", { customerId, ...data }),

  updateCustomerGstRate: (customerId, negotiated_gst_rate) =>
    makeRequestAuth("post", "/admin/customer/update-gst-rate", { customerId, negotiated_gst_rate }),

  // Payment type (manual 9.4): "Cash" or "Credit".
  setPaymentType: (customerId, payment_type) =>
    makeRequestAuth("post", `/admin/customer/${customerId}/payment-type`, { payment_type }),

  // A status is chosen with a reason (manual 11).
  updateAccountStatus: (customerId, account_status, reason) =>
    makeRequestAuth("post", "/admin/customer/update-account-status", { customerId, account_status, reason }),

  resetDevice: (customerId, platform, deviceId) => makeRequestAuth("post", "/admin/customer/reset-device", { customerId, platform, deviceId }),

  toggleMultiDevice: (customerId, allow_multi_device) => makeRequestAuth("post", "/admin/customer/toggle-multi-device", { customerId, allow_multi_device }),

  // changeType: "INCREASE" (default) or "DECREASE"; requestedAmount is always the positive change.
  requestLimitIncrease: (customerId, requestedAmount, reason, changeType = "INCREASE") =>
    makeRequestAuth("post", "/admin/customer/limit/request", { customerId, requestedAmount, reason, changeType }),

  getLimitIncreaseQueue: () => makeRequestAuth("get", "/admin/customer/limit/queue"),

  actionLimitIncrease: (data) => makeRequestAuth("post", "/admin/customer/limit/action", data),

  createSubCustomer: (parentCustomerId, data) =>
    makeRequestAuth("post", "/admin/customer/create-subcustomer", { parentCustomerId, ...data }),

  updateSubCustomer: (subCustomerId, data) =>
    makeRequestAuth("post", "/admin/customer/update-subcustomer", { subCustomerId, ...data }),

  updateSubCustomerPermissions: (subCustomerId, permissions) =>
    makeRequestAuth("post", "/admin/customer/update-subcustomer-permissions", { subCustomerId, permissions }),

  getSubCustomers: (parentCustomerId) =>
    makeRequestAuth("post", "/admin/customer/list-subcustomers", { parentCustomerId }),

  getCustomerLedger: (customerId, filters = {}) =>
    makeRequestAuth("get", `/admin/ledger/${customerId}`, filters),

  // params: page, limit (max 100). Items come with product details (brand, index, coating…).
  getRecentOrders: (customerId, params = {}) => makeRequestAuth("get", `/admin/customer/${customerId}/orders`, params),

  getOrderVolume: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/order-volume`),

  // What the shop pays for these products (sub price → business + grade list → on request), per pair.
  getPrices: (customerId, productIds) => makeRequestAuth("post", `/admin/customer/${customerId}/prices`, { productIds }),

  // The customer detail panel (manual section 11).
  revealAadhaar: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/aadhaar`),
  setSwitches: (customerId, data) => makeRequestAuth("post", `/admin/customer/${customerId}/switches`, data),
  setDistributor: (customerId, on) => makeRequestAuth("post", `/admin/customer/${customerId}/distributor`, { on }),
  moveRetailer: (customerId, distributorId) => makeRequestAuth("post", `/admin/customer/${customerId}/move-retailer`, { distributorId }),
  getRetailers: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/retailers`),
  getActivity: (customerId, params = {}) => makeRequestAuth("get", `/admin/customer/${customerId}/activity`, params),

  // The customer page (manual section 10): everything for the overview in one call.
  getOverview: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/overview`),
  // Customer page (manual 10): order mode (10.7), credit time & GST billing (10.1), City Exclusives of the shop's city (10.10).
  setOrderMode: (customerId, order_mode, reason = "") => makeRequestAuth("post", `/admin/customer/${customerId}/order-mode`, { order_mode, reason }),
  getCreditTime: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/credit-time`),
  setCreditTime: (customerId, data) => makeRequestAuth("post", `/admin/customer/${customerId}/credit-time`, data),
  cityExclusivesOf: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/city-exclusives`),
  // Customer Intelligence Dashboard tabs (manual 10.2): q = { per, cmp, from, to }.
  dashNumber: (customerId, q) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/number`, q),
  dashNumberDetail: (customerId, kind, q) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/number/${kind}`, q),
  dashProduct: (customerId, q) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/product`, q),
  dashOrders: (customerId, q) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/orders`, q),
  dashOrdersOfType: (customerId, type, q) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/orders/${type}`, q),
  dashCredit: (customerId, q) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/credit`, q),
  dashAm: (customerId, q) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/am`, q),
  dashInteractions: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/dash/interactions`),
  // k: staff (Notes box) | remark (the shop's own remark)
  deleteIxNote: (customerId, k, id) => makeRequestAuth("post", `/admin/customer/${customerId}/notes/delete`, { k, id }),
  // Products to push and the sales pitch (manual 10.4).
  setPush: (customerId, data) => makeRequestAuth("post", `/admin/customer/${customerId}/push`, data),

  getCart: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/cart`),
  getCustomerNegotiatedPrices: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/negotiated-prices`),
  setNegotiatedPrice: (customerId, productId, negotiatedPrice) => makeRequestAuth("post", "/admin/product/set-negotiated-price", { customerId, productId, negotiatedPrice }),
  deleteNegotiatedPrice: (customerId, productId) => makeRequestAuth("post", "/admin/product/delete-negotiated-price", { customerId, productId }),

  getCustomerLimitRequests: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/limit-requests`),
  getCustomerDiscountRequests: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/discount-requests`),
  getDiscountRequestsQueue: (params = {}) => makeRequestAuth("post", "/admin/discount-request/list", params),
  createDiscountRequest: (data) => makeRequestAuth("post", "/admin/discount-request/create", data),
  actionDiscountRequest: (data) => makeRequestAuth("post", "/admin/discount-request/action", data),

  getCustomerNotes: (customerId) => makeRequestAuth("get", `/admin/customer/${customerId}/notes`),
  createCustomerNote: (customerId, data) => makeRequestAuth("post", "/admin/customer/notes/create", { customerId, ...data }),
};
