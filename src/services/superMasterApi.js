import { makeRequestAuth, downloadFileAuth } from "@/config/apiClient";

// Manual 22 Super Masters and Power ranges: the real backend (the rest of Purchasing stays on the
// mock in purchaseApi.js until its own section). Every call returns the server's `data`.
const d = (p) => p.then((r) => r?.data);

const form = (fields, file) => {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => {
    if (v !== undefined && v !== null) f.append(k, typeof v === "boolean" ? String(v) : v);
  });
  if (file) f.append("file", file);
  return f;
};

export const superMasterApi = {
  list: (tab, q) => d(makeRequestAuth("get", "/admin/super-masters", { tab, q })),
  nextCode: () => d(makeRequestAuth("get", "/admin/super-masters/next-code")),
  copyOptions: (kind) => d(makeRequestAuth("get", "/admin/super-masters/copy-options", { kind })),
  readFile: (file, kind) =>
    d(makeRequestAuth("post", "/admin/super-masters/read-file", form({ kind }, file), true)),
  create: (fields, file) =>
    d(makeRequestAuth("post", "/admin/super-masters", file ? form(fields, file) : fields, !!file)),
  detail: (id) => d(makeRequestAuth("get", `/admin/super-masters/${id}`)),
  compare: (id) => d(makeRequestAuth("get", `/admin/super-masters/${id}/compare`)),
  save: (id, cells, note) =>
    d(makeRequestAuth("post", `/admin/super-masters/${id}/save`, { cells, note })),
  setNa: (id, keys) => d(makeRequestAuth("post", `/admin/super-masters/${id}/na`, { keys })),
  setPowerRange: (id, powerRangeId) =>
    d(
      makeRequestAuth("post", `/admin/super-masters/${id}/power-range`, {
        power_range_id: powerRangeId,
      }),
    ),
  setInUse: (id, inUse) =>
    d(makeRequestAuth("post", `/admin/super-masters/${id}/in-use`, { in_use: inUse })),
  remove: (id, reason) =>
    d(makeRequestAuth("post", `/admin/super-masters/${id}/remove`, { reason })),
  restore: (id) => d(makeRequestAuth("post", `/admin/super-masters/${id}/restore`)),
  suggest: (id, text) => d(makeRequestAuth("post", `/admin/super-masters/${id}/suggest`, { text })),
  follow: (id, apply) => d(makeRequestAuth("post", `/admin/super-masters/${id}/follow`, { apply })),
  exportList: (format) =>
    downloadFileAuth(`/admin/super-masters/export?format=${format}`, `Super-Masters.${format}`),
  exportMaster: (id, format) =>
    downloadFileAuth(
      `/admin/super-masters/${id}/export?format=${format}`,
      `Super-Master.${format}`,
    ),
  template: (kind) =>
    downloadFileAuth(`/admin/super-masters/template?kind=${kind}`, "Super-Master-template.xlsx"),
  // Access (owners)
  people: () => d(makeRequestAuth("get", "/admin/super-masters/people")),
  setNaPerson: (userId) =>
    d(makeRequestAuth("post", "/admin/super-masters/people/na-person", { userId })),
  setReviewer: (userId, on) =>
    d(makeRequestAuth("post", "/admin/super-masters/people/reviewer", { userId, on })),
  setPurchaseOwner: (userId) =>
    d(makeRequestAuth("post", "/admin/super-masters/people/purchase-owner", { userId })),
};

export const powerRangeApi = {
  list: (params = {}) => d(makeRequestAuth("get", "/admin/power-ranges", params)),
  create: (body) => d(makeRequestAuth("post", "/admin/power-ranges", body)),
  update: (id, body) => d(makeRequestAuth("put", `/admin/power-ranges/${id}`, body)),
  remove: (id) => d(makeRequestAuth("delete", `/admin/power-ranges/${id}`)),
};
