import { makeRequestAuth } from "@/config/apiClient";

// Interaction (manual section 7): Tasks, Notes, Hashtag Library, Team Overview.
export const taskService = {
  // q: { view: all|given|assigned|self, tag, closed: 1, gv: 1 (the completed ones I gave) }
  list: (q = {}) => makeRequestAuth("get", "/admin/tasks", q),
  get: (id) => makeRequestAuth("get", `/admin/tasks/${id}`),
  people: () => makeRequestAuth("get", "/admin/tasks/people"),
  products: (q) => makeRequestAuth("get", "/admin/tasks/products", { q }),
  couriers: () => makeRequestAuth("get", "/admin/tasks/couriers"),
  // The shop box in task and note forms (every staff login; names only).
  shops: (params = {}) => makeRequestAuth("post", "/admin/tasks/shops", params),
  // data: { title, detail, urgency, deadline (YYYY-MM-DD), assignees [ids] | to_all, customer_id, product_ids, hashtags }
  create: (data) => makeRequestAuth("post", "/admin/tasks", data),
  update: (id, data) => makeRequestAuth("post", `/admin/tasks/${id}`, data),
  // v: pending | progress | done | dispute (why needed for dispute)
  work: (id, v, why) => makeRequestAuth("post", `/admin/tasks/${id}/work`, { v, why }),
  close: (id) => makeRequestAuth("post", `/admin/tasks/${id}/close`),
  hashtags: () => makeRequestAuth("get", "/admin/hashtags"),
  createHashtag: (name, department) => makeRequestAuth("post", "/admin/hashtags", { name, department }),
  deleteHashtag: (id, password) => makeRequestAuth("post", `/admin/hashtags/${id}/delete`, { password }),
  notes: (q = {}) => makeRequestAuth("get", "/admin/notes", q),
  note: (id) => makeRequestAuth("get", `/admin/notes/${id}`),
  createNote: (data) => makeRequestAuth("post", "/admin/notes", data),
  updateNote: (id, data) => makeRequestAuth("post", `/admin/notes/${id}`, data),
  team: () => makeRequestAuth("get", "/admin/team-overview"),
};
