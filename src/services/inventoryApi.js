import { makeRequestAuth } from "@/config/apiClient";

const d = (p) => p.then((r) => r?.data);

export const inventoryApi = {
  // Inventory Management (manual 23): each call returns the server's `data`.
  home: () => d(makeRequestAuth("get", "/admin/inventory/home")),
  running: (params) => d(makeRequestAuth("get", "/admin/inventory/running", params)),
  movements: (params) => d(makeRequestAuth("get", "/admin/inventory/movements", params)),
  locations: (params) => d(makeRequestAuth("get", "/admin/inventory/locations", params)),
  placements: (params) => d(makeRequestAuth("get", "/admin/inventory/placements", params)),
  savePlacement: (id, body) => d(makeRequestAuth("put", `/admin/inventory/placements/${id}`, body)),
  // Rack view (manual 23.7, 23.47). Calls without `d` give the whole answer: its message is shown.
  racks: (params) => d(makeRequestAuth("get", "/admin/inventory/racks", params)),
  findBoxes: (q) => d(makeRequestAuth("get", "/admin/inventory/racks/find", { q })),
  rackLenses: () => d(makeRequestAuth("get", "/admin/inventory/racks/lenses")),
  rackPowers: (product_id) => d(makeRequestAuth("get", "/admin/inventory/racks/powers", { product_id })),
  rackBox: (at) => d(makeRequestAuth("get", "/admin/inventory/racks/box", at)),
  saveBox: (body) => makeRequestAuth("put", "/admin/inventory/racks/box", body),
  emptyBox: (at) => makeRequestAuth("post", "/admin/inventory/racks/box/empty", at),
  resetBox: (at) => makeRequestAuth("post", "/admin/inventory/racks/box/reset", at),
  swapBoxes: (body) => makeRequestAuth("post", "/admin/inventory/racks/box/swap", body),
  changeRack: (body) => makeRequestAuth("put", "/admin/inventory/racks", body),
  // Rack Master Builder (manual 23.46)
  builderRange: (params) => d(makeRequestAuth("get", "/admin/inventory/rack-builder/range", params)),
  builderChart: (params) => d(makeRequestAuth("get", "/admin/inventory/rack-builder/chart", params)),
  checkPlan: (form) => d(makeRequestAuth("post", "/admin/inventory/rack-builder/check", form, true)),
  savePlan: (form) => makeRequestAuth("post", "/admin/inventory/rack-builder/save", form, true),
  plans: () => d(makeRequestAuth("get", "/admin/inventory/rack-builder/plans")),
  removePlan: (body) => makeRequestAuth("post", "/admin/inventory/rack-builder/remove", body),
  rackSettings: () => d(makeRequestAuth("get", "/admin/inventory/rack-settings")),
  saveRackSettings: (body) => makeRequestAuth("put", "/admin/inventory/rack-settings", body),
  // Rack Masters (manual 23.18, 23.45, 23.58)
  rackMasters: (params) => d(makeRequestAuth("get", "/admin/inventory/rack-masters", params)),
  rackMaster: (id) => d(makeRequestAuth("get", `/admin/inventory/rack-masters/${id}`)),
  reviewRackMaster: (id) => d(makeRequestAuth("get", `/admin/inventory/rack-masters/${id}/review`)),
  saveRackMaster: (id, body) => makeRequestAuth("put", `/admin/inventory/rack-masters/${id}`, body),
  rackMasterMethod: (id, method) => makeRequestAuth("put", `/admin/inventory/rack-masters/${id}/method`, { method }),
  readPairs: (id, form) => d(makeRequestAuth("post", `/admin/inventory/rack-masters/${id}/read`, form, true)),
  // Stock kinds & boxes (manual 23.8)
  stockKinds: (params) => d(makeRequestAuth("get", "/admin/inventory/stock-kinds", params)),
  saveStockKind: (id, body) => makeRequestAuth("put", `/admin/inventory/stock-kinds/${id}`, body),
  getLowStockAlerts: () => makeRequestAuth("get", "/admin/inventory/low-stock-alerts"),
  receiveStock: (data) => makeRequestAuth("post", "/admin/inventory/receive-stock", data),
  bulkReceiveStock: (data) => makeRequestAuth("post", "/admin/inventory/bulk-receive-stock", data),
  refillStock: (data) => makeRequestAuth("post", "/admin/inventory/refill-stock", data),
  freezeForCount: (data) => makeRequestAuth("post", "/admin/inventory/freeze-count", data),
  submitCount: (data) => makeRequestAuth("post", "/admin/inventory/submit-count", data),
};
