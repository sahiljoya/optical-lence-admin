import { makeRequestAuth } from "@/config/apiClient";

// My Calendar (manual section 8). from / to are ms (IST day starts); user = whose calendar.
export const calendarService = {
  get: ({ user, from, to }) => makeRequestAuth("get", "/admin/calendar", { user: user || undefined, from, to }),
  people: () => makeRequestAuth("get", "/admin/calendar/people"),
  shops: (user, q) => makeRequestAuth("get", "/admin/calendar/shops", { user: user || undefined, q }),
  add: (data) => makeRequestAuth("post", "/admin/calendar/events", data),
  setDone: (id, done) => makeRequestAuth("post", `/admin/calendar/events/${id}/done`, { done }),
  remove: (id) => makeRequestAuth("delete", `/admin/calendar/events/${id}`),
};
