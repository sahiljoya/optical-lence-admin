import { makeRequestAuth } from "@/config/apiClient";

export const orderApi = {
  // RX (made at the lab)
  findRx: (params) => makeRequestAuth("get", "/admin/rx/find", params),
  rxLabStep: (orderId, data) => makeRequestAuth("post", `/admin/order/${orderId}/rx-lab`, data),
  getRxRequests: (params = {}) => makeRequestAuth("get", "/admin/rx-requests", params),
  quoteRxRequest: (id, data) => makeRequestAuth("post", `/admin/rx-requests/${id}/quote`, data),
  closeRxRequest: (id, reason) =>
    makeRequestAuth("post", `/admin/rx-requests/${id}/close`, { reason }),
  orderRxRequest: (id, data) => makeRequestAuth("post", `/admin/rx-requests/${id}/order`, data),
  // Orders › Shop Requests (manual 19)
  getShopRequests: (params = {}) => makeRequestAuth("get", "/admin/shop-requests", params),
  getShopRequest: (id) => makeRequestAuth("get", `/admin/shop-requests/${id}`),
  declineShopRequest: (id, reason) =>
    makeRequestAuth("post", `/admin/shop-requests/${id}/decline`, { reason }),
  getPickQueue: () => makeRequestAuth("get", "/admin/order/pick-queue"),
  getDispatchQueue: () => makeRequestAuth("get", "/admin/order/dispatch-queue"),
  getPickList: (id) => makeRequestAuth("get", `/admin/order/${id}/pick-list`),
  advanceStatus: (id, status, trackingNumber, deliveryPartner, dispatchMeta = {}) =>
    makeRequestAuth("post", `/admin/order/${id}/advance-status`, {
      status,
      ...(trackingNumber ? { tracking_number: trackingNumber } : {}),
      ...(deliveryPartner ? { delivery_partner: deliveryPartner } : {}),
      ...(dispatchMeta.cartons_count !== undefined
        ? { cartons_count: dispatchMeta.cartons_count }
        : {}),
      ...(dispatchMeta.cartage_charge !== undefined
        ? { cartage_charge: dispatchMeta.cartage_charge }
        : {}),
      ...(dispatchMeta.is_cartage_free !== undefined
        ? { is_cartage_free: dispatchMeta.is_cartage_free }
        : {}),
      ...(dispatchMeta.cartage_rate_per_carton !== undefined
        ? { cartage_rate_per_carton: dispatchMeta.cartage_rate_per_carton }
        : {}),
      ...(dispatchMeta.shipping_charge_mode !== undefined
        ? { shipping_charge_mode: dispatchMeta.shipping_charge_mode }
        : {}),
      ...(dispatchMeta.customer_rate_per_kg !== undefined
        ? { customer_rate_per_kg: dispatchMeta.customer_rate_per_kg }
        : {}),
      ...(dispatchMeta.shipped_weight_kg !== undefined
        ? { shipped_weight_kg: dispatchMeta.shipped_weight_kg }
        : {}),
      ...(dispatchMeta.receipt_image_url !== undefined
        ? { receipt_image_url: dispatchMeta.receipt_image_url }
        : {}),
    }),
  confirmOrder: (orderId, allowPartial) =>
    makeRequestAuth("post", "/admin/order/confirm", { orderId, allowPartial }),
  holdOrder: (orderId) => makeRequestAuth("post", "/admin/order/hold", { orderId }),
  cancelOrder: (orderId, reason, note) =>
    makeRequestAuth("post", "/admin/order/cancel", { orderId, reason, note }),
  // Order page (manual 17.1)
  getOrderPage: (id) => makeRequestAuth("get", `/admin/order/${id}/page`),
  reduceLine: (id, itemId, keep) =>
    makeRequestAuth("post", `/admin/order/${id}/line`, { item_id: itemId, keep }),
  shortAtPick: (id, itemId, short) =>
    makeRequestAuth("post", `/admin/order/${id}/short-at-pick`, { item_id: itemId, short }),
  // Disputed orders (manual 17.2, 17.13) and the carton charge of Stock bills (17.3)
  getDisputedOrders: () => makeRequestAuth("get", "/admin/disputed-orders"),
  disputeOrder: (id, data) => makeRequestAuth("post", `/admin/order/${id}/dispute`, data),
  undisputeOrder: (id, how) => makeRequestAuth("post", `/admin/order/${id}/dispute/out`, { how }),
  setCartons: (id, cartons) => makeRequestAuth("post", `/admin/order/${id}/cartons`, { cartons }),
  removeCartonCharge: (id, reason) =>
    makeRequestAuth("post", `/admin/order/${id}/carton-charge/remove`, { reason }),
  // Stock order prices (manual 17.6) and Change a price (17.7)
  savePrices: (id, data) => makeRequestAuth("post", `/admin/order/${id}/prices`, data),
  skipPrices: (id, note) => makeRequestAuth("post", `/admin/order/${id}/prices/skip`, { note }),
  changePrices: (id, data) => makeRequestAuth("post", `/admin/order/${id}/change-price`, data),
  getPriceConfirmations: (params = {}) =>
    makeRequestAuth("post", "/admin/price-confirmations", params),
  setItemStockNote: (orderId, payload) =>
    makeRequestAuth("post", `/admin/order/${orderId}/item-stock-note`, payload),
  removeUrgent: (orderId) => makeRequestAuth("post", "/admin/order/remove-urgent", { orderId }),
  createOrder: (data) => makeRequestAuth("post", "/admin/order/create", data),
  // New Order (manual 18): the server finds lenses, prices the cart and places the order.
  newOrderShop: (customerId) => makeRequestAuth("get", "/admin/new-order/shop", { customerId }),
  newOrderLenses: (data) => makeRequestAuth("post", "/admin/new-order/lenses", data),
  newOrderStockLenses: (customerId, lensType) =>
    makeRequestAuth("get", "/admin/new-order/stock-lenses", {
      customerId,
      ...(lensType ? { lens_type: lensType } : {}),
    }),
  // Staff carts (manual 18.1): one per staff member and shop, on the server.
  newOrderCarts: () => makeRequestAuth("get", "/admin/new-order/carts"),
  newOrderCart: (customerId) => makeRequestAuth("get", "/admin/new-order/cart", { customerId }),
  newOrderSaveCart: (data) => makeRequestAuth("put", "/admin/new-order/cart", data),
  newOrderGrid: (customerId, productId) =>
    makeRequestAuth("get", "/admin/new-order/grid", { customerId, productId }),
  newOrderCheck: (data) => makeRequestAuth("post", "/admin/new-order/check", data),
  // Manual 18.6: the checkout window (quantity check, registered address, courier and type).
  newOrderCheckout: (data) => makeRequestAuth("post", "/admin/new-order/checkout", data),
  // Shop by range and the lens page (manual 18, Part 2).
  newOrderRanges: (customerId, lensType) =>
    makeRequestAuth("get", "/admin/new-order/ranges", { customerId, lens_type: lensType }),
  newOrderRange: (customerId, lensType, code) =>
    makeRequestAuth("get", "/admin/new-order/range", { customerId, lens_type: lensType, code }),
  newOrderLens: (customerId, productId) =>
    makeRequestAuth("get", "/admin/new-order/lens", { customerId, productId }),
  // Saved for later (manual 18.5): the shop's own list, the same one its app shows.
  newOrderSaved: (customerId) => makeRequestAuth("get", "/admin/new-order/saved", { customerId }),
  newOrderSaveForLater: (data) => makeRequestAuth("post", "/admin/new-order/saved", data),
  newOrderSavedToCart: (data) => makeRequestAuth("post", "/admin/new-order/saved/to-cart", data),
  newOrderSavedRemove: (customerId, id) =>
    makeRequestAuth(
      "delete",
      `/admin/new-order/saved/${id}?customerId=${encodeURIComponent(customerId)}`,
    ),
  getRecentOrders: () => makeRequestAuth("get", "/admin/dashboard/recent-orders"),
  getOrderList: (params = {}) => makeRequestAuth("post", "/admin/order/list", params),
  getOrdersByDate: (params = {}) => makeRequestAuth("post", "/admin/order/by-date", params),
};
