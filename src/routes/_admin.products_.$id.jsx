import { createFileRoute } from '@tanstack/react-router';
import { ProductPage as ProductMatrix } from '../pages/products/ProductPage.jsx';

export const Route = createFileRoute('/_admin/products_/$id')({
  component: ProductMatrix,
});
