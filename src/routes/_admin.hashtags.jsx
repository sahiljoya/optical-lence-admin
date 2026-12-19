import { createFileRoute } from "@tanstack/react-router";
import { Hashtags } from "@/pages/tasks/Hashtags";

// Interaction › Hashtag Library (manual 7.6, 7.9). Every staff role; delete: owners only.
export const Route = createFileRoute("/_admin/hashtags")({
  head: () => ({ meta: [{ title: "Hashtag Library — VOC ERP" }] }),
  component: Hashtags,
});
