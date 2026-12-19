import { makeRequestAuth } from "@/config/apiClient";

export const settingsService = {
  getPlatformSettings: () => makeRequestAuth("get", "/admin/settings/platform"),
  updatePlatformSettings: (data) => makeRequestAuth("post", "/admin/settings/platform", data),
  // Manual 18.6: unusual parcel quantity (owners only). { warn, crit, min }
  saveQtyCheck: (data) => makeRequestAuth("post", "/admin/settings/qty-check", data),
  // Stock grades in order (first = the grade a shop on Short status gets). Any staff can read it.
  getStockGrades: () => makeRequestAuth("get", "/admin/settings/stock-grades"),
};
