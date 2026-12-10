import { createFileRoute } from '@tanstack/react-router';
import { ProductsList as Products } from '../pages/products/ProductsList.jsx';
import { requirePermission } from '@/lib/permissions';

export const Route = createFileRoute('/_admin/products')({
  beforeLoad: requirePermission('VIEW_PRODUCTS'),
  component: Products,
});
