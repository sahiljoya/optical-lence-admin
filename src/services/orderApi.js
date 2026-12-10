import { makeRequestAuth } from "@/config/apiClient";

export const orderApi = {
  // RX (made at the lab)
  findRx: (params) => makeRequestAuth("get", "/admin/rx/find", params),
  rxLabStep: (orderId, data) => makeRequestAuth("post", `/admin/order/${orderId}/rx-lab`, data),
  getRxRequests: (params = {}) => makeRequestAuth("get", "/admin/rx-requests", params),
  quoteRxRequest: (id, data) => makeRequestAuth("post", `/admin/rx-requests/${id}/quote`, data),
  closeRxRequest: (id, reason) => makeRequestAuth("post", `/admin/rx-requests/${id}/close`, { reason }),
  orderRxRequest: (id, data) => makeRequestAuth("post", `/admin/rx-requests/${id}/order`, data),
  // Orders › Shop Requests (manual 19)
  getShopRequests: (params = {}) => makeRequestAuth("get", "/admin/shop-requests", params),
  getShopRequest: (id) => makeRequestAuth("get", `/admin/shop-requests/${id}`),
  declineShopRequest: (id, reason) => makeRequestAuth("post", `/admin/shop-requests/${id}/decline`, { reason }),
  getPickQueue: () => makeRequestAuth("get", "/admin/order/pick-queue"),
  getDispatchQueue: () => makeRequestAuth("get", "/admin/order/dispatch-queue"),
  getPickList: (id) => makeRequestAuth("get", `/admin/order/${id}/pick-list`),
  advanceStatus: (id, status, trackingNumber, deliveryPartner, dispatchMeta = {}) =>
    makeRequestAuth("post", `/admin/order/${id}/advance-status`, {
      status,
      ...(trackingNumber ? { tracking_number: trackingNumber } : {}),
      ...(deliveryPartner ? { delivery_partner: deliveryPartner } : {}),
      ...(dispatchMeta.cartons_count !== undefined ? { cartons_count: dispatchMeta.cartons_count } : {}),
      ...(dispatchMeta.cartage_charge !== undefined ? { cartage_charge: dispatchMeta.cartage_charge } : {}),
      ...(dispatchMeta.is_cartage_free !== undefined ? { is_cartage_free: dispatchMeta.is_cartage_free } : {}),
      ...(dispatchMeta.cartage_rate_per_carton !== undefined ? { cartage_rate_per_carton: dispatchMeta.cartage_rate_per_carton } : {}),
      ...(dispatchMeta.shipped_weight_kg !== undefined ? { shipped_weight_kg: dispatchMeta.shipped_weight_kg } : {}),
      ...(dispatchMeta.receipt_image_url !== undefined ? { receipt_image_url: dispatchMeta.receipt_image_url } : {}),
    }),
  confirmOrder: (orderId, allowPartial) => makeRequestAuth("post", "/admin/order/confirm", { orderId, allowPartial }),
  holdOrder: (orderId) => makeRequestAuth("post", "/admin/order/hold", { orderId }),
  cancelOrder: (orderId, reason, note) => makeRequestAuth("post", "/admin/order/cancel", { orderId, reason, note }),
  // Order page (manual 17.1)
  getOrderPage: (id) => makeRequestAuth("get", `/admin/order/${id}/page`),
  reduceLine: (id, itemId, keep) => makeRequestAuth("post", `/admin/order/${id}/line`, { item_id: itemId, keep }),
  shortAtPick: (id, itemId, short) => makeRequestAuth("post", `/admin/order/${id}/short-at-pick`, { item_id: itemId, short }),
  giveDiscount: (id, data) => makeRequestAuth("post", `/admin/order/${id}/discount`, data),
  decideDiscount: (id, decision, note) => makeRequestAuth("post", `/admin/order/${id}/discount/decide`, { decision, note }),
  setItemStockNote: (orderId, payload) => makeRequestAuth("post", `/admin/order/${orderId}/item-stock-note`, payload),
  removeUrgent: (orderId) => makeRequestAuth("post", "/admin/order/remove-urgent", { orderId }),
  createOrder: (data) => makeRequestAuth("post", "/admin/order/create", data),
  // New Order (manual 18): the server finds lenses, prices the cart and places the order.
  newOrderShop: (customerId) => makeRequestAuth("get", "/admin/new-order/shop", { customerId }),
  newOrderLenses: (data) => makeRequestAuth("post", "/admin/new-order/lenses", data),
  newOrderStockLenses: (customerId) => makeRequestAuth("get", "/admin/new-order/stock-lenses", { customerId }),
  newOrderGrid: (customerId, productId) => makeRequestAuth("get", "/admin/new-order/grid", { customerId, productId }),
  newOrderCheck: (data) => makeRequestAuth("post", "/admin/new-order/check", data),
  getRecentOrders: () => makeRequestAuth("get", "/admin/dashboard/recent-orders"),
  getOrderList: (params = {}) => makeRequestAuth("post", "/admin/order/list", params),
};
