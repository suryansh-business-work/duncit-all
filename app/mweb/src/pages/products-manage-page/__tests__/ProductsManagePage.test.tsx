import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ProductsManagePage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

vi.mock('../../../hooks/useFeatureFlag', () => ({ useFeatureFlag: () => true }));

const product = (id: string, product_name: string, available_count: number | null, unit_cost: number | null) => ({
  __typename: 'InventoryProduct',
  id,
  product_name,
  available_count,
  unit_cost,
});

const renderDashboard = (products: unknown[]) =>
  renderBrandPage(<ProductsManagePage />, {
    path: '/products/manage',
    route: '/products/manage',
    answers: { EcommDashboardProducts: { availablePodProducts: products } },
  });

describe('ProductsManagePage', () => {
  it('charts stock by product with each full name, beside the catalogue totals', async () => {
    renderDashboard([product('1', 'Reflective dog collar', 8, 300), product('2', 'Cat bowl', null, null)]);
    const chart = await screen.findByTestId('bar-chart');
    expect(chart).toHaveAttribute('aria-label', 'Reflective dog collar 8, Cat bowl 0');
    expect(screen.getByTestId('bar-chart-Reflective dog collar')).toHaveTextContent('Reflective dog collar8');
    expect(screen.getByTestId('products-manage-page-stock-title')).toHaveTextContent('Stock by product');
    expect(screen.getByTestId('products-manage-page-stat-Avg price')).toHaveTextContent('₹150');
  });

  it('says the catalogue is empty', async () => {
    renderDashboard([]);
    expect(await screen.findByTestId('products-manage-page-stock-empty')).toHaveTextContent('No products in the catalogue yet.');
  });
});
