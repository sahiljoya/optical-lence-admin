import { makeRequestAuth } from "@/config/apiClient";

// Tasks (manual section 7).
export const taskService = {
  // tab: mine | given | all (all = Owner only)
  list: (tab = "mine", limit = 50) => makeRequestAuth("get", "/admin/tasks", { tab, limit }),
  people: () => makeRequestAuth("get", "/admin/tasks/people"),
  create: (data) => makeRequestAuth("post", "/admin/tasks", data),
  // done = true ticks it Done; false opens it again
  setDone: (id, done) => makeRequestAuth("post", `/admin/tasks/${id}/done`, { done }),
};
