import { makeRequestAuth, downloadFileAuth } from "@/config/apiClient";

// Price List Management (manual 20).
export const priceListApi = {
  overview: (entity) => makeRequestAuth("get", "/admin/price-lists", { entity }),
  unlock: (password) => makeRequestAuth("post", "/admin/price-lists/unlock", { password }),
  lock: () => makeRequestAuth("post", "/admin/price-lists/lock", {}),
  main: (params) => makeRequestAuth("get", "/admin/price-lists/main", params),
  saveMain: (data) => makeRequestAuth("post", "/admin/price-lists/main/save", data),
  mainBulk: (data) => makeRequestAuth("post", "/admin/price-lists/main/bulk", data),
  createList: (data) => makeRequestAuth("post", "/admin/price-lists/create", data),
  exportExcel: (entity) => downloadFileAuth(`/admin/price-lists/export?entity=${encodeURIComponent(entity || "")}`, "price-lists.xlsx"),
  salespeople: (entity) => makeRequestAuth("get", "/admin/price-lists/salespeople", { entity }),
  shops: (params) => makeRequestAuth("get", "/admin/price-lists/shops", params),
  ranges: (params) => makeRequestAuth("get", "/admin/price-lists/ranges", params),
  shop: (id) => makeRequestAuth("get", `/admin/price-lists/shop/${id}`),
  setSpecial: (id, data) => makeRequestAuth("post", `/admin/price-lists/shop/${id}/special`, data),
  removeSpecial: (id, productId) => makeRequestAuth("post", `/admin/price-lists/shop/${id}/special/remove`, { product_id: productId }),
  resetShop: (id) => makeRequestAuth("post", `/admin/price-lists/shop/${id}/reset`, {}),
  subBulk: (data) => makeRequestAuth("post", "/admin/price-lists/sub-bulk", data),
  byList: (params) => makeRequestAuth("get", "/admin/price-lists/report/by-list", params),
  subReport: (params) => makeRequestAuth("get", "/admin/price-lists/report/sub", params),
  productReport: (params) => makeRequestAuth("get", "/admin/price-lists/report/product", params),
  log: (params) => makeRequestAuth("get", "/admin/price-lists/log", params),
  editors: () => makeRequestAuth("get", "/admin/price-lists/editors"),
  setEditor: (id, on) => makeRequestAuth("post", `/admin/price-lists/editors/${id}`, { on }),
};
