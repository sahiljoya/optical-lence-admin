import { createFileRoute } from '@tanstack/react-router';
import { Replenishment } from '../pages/warehouse/Replenishment.jsx';
import { requireAccess } from '@/lib/permissions';
import { canOpenInventory } from '@/lib/roles';

export const Route = createFileRoute('/_admin/replenishment')({
  beforeLoad: requireAccess(canOpenInventory),
  component: Replenishment,
});
