import { makeRequestAuth } from "@/config/apiClient";

export const settingsService = {
  getPlatformSettings: () => makeRequestAuth("get", "/admin/settings/platform"),
  updatePlatformSettings: (data) => makeRequestAuth("post", "/admin/settings/platform", data),
  // Stock grades in order (first = the grade a shop on Short status gets). Any staff can read it.
  getStockGrades: () => makeRequestAuth("get", "/admin/settings/stock-grades"),
};
