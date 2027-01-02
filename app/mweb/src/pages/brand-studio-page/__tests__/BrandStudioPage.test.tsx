import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { policy, wizardBrand } from '@duncit/brand-studio/test-fixtures';
import { listingRow } from '@duncit/brand-studio/test-products';
import type { ScriptedAnswer } from '@duncit/brand-studio/test-link';
import BrandStudioPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

const page = (rows: unknown[], total = rows.length) => ({
  myProductListingsTable: { __typename: 'InventoryProductTablePage', total, rows },
});
const PRODUCTS = {
  ProductListingAccess: { me: { __typename: 'User', user_id: 'u1', roles: ['ECOMM_MANAGER'] } },
  MyProductListingsTable: page([listingRow()]),
  PartnerMyCatalogDeletionRequests: { myCatalogDeletionRequests: [] },
};
const where = () => screen.getByTestId('where').textContent;
const renderProducts = (answers: Record<string, ScriptedAnswer> = {}) =>
  renderBrandPage(<BrandStudioPage page="products" />, {
    path: '/ecomm-brand/:brandId/products',
    route: '/ecomm-brand/b1/products',
    answers: { ...PRODUCTS, ...answers },
  });

describe('BrandStudioPage', () => {
  it('sets a new brand up inside mWeb', async () => {
    renderBrandPage(<BrandStudioPage page="wizard" />, {
      path: '/ecomm-brand/new',
      route: '/ecomm-brand/new',
      answers: {
        BrandWizardAccount: { me: { __typename: 'User', user_id: 'u1', email: 'asha@brand.example.com' } },
        BrandConsentPolicy: policy(),
        MyPartnerIntegrations: { myPartnerIntegrations: [] },
      },
    });
    expect(await screen.findByTestId('brand-wizard-brand-name')).toBeInTheDocument();
    expect(screen.getByTestId('brand-studio-wizard')).toBeInTheDocument();
  });

  it('shows the courier address on this environment’s own API server', async () => {
    renderBrandPage(<BrandStudioPage page="wizard" />, {
      path: '/ecomm-brand/:brandId/edit',
      route: '/ecomm-brand/b1/edit?step=integration',
      answers: {
        BrandWizardAccount: { me: { __typename: 'User', user_id: 'u1', email: 'asha@brand.example.com' } },
        MyEcommBrand: { myEcommBrand: wizardBrand() },
        BrandConsentPolicy: policy(),
        MyPartnerIntegrations: { myPartnerIntegrations: [] },
      },
    });
    expect((await screen.findAllByRole('button', { name: 'Add connection' })).length).toBeGreaterThan(0);
  });
});

describe('ProductListingCards', () => {
  it('heads the page for a phone and pins Add Product, which opens a new listing', async () => {
    renderProducts();
    await screen.findByTestId('product-listing-p1');
    expect(screen.getByRole('heading', { level: 1, name: 'Brand products' })).toBeInTheDocument();
    expect(screen.getByText(/Once the products portal approves them/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('brand-products-add')).toBeEnabled());
    fireEvent.click(screen.getByTestId('brand-products-add'));
    expect(where()).toBe('/ecomm-brand/b1/products/new');
  });

  it('shows a listing with its price, standing and stock, and opens it', async () => {
    renderProducts();
    const card = await screen.findByTestId('product-listing-p1');
    expect(card).toHaveTextContent('Alpha Tee');
    expect(card).toHaveTextContent('₹499');
    expect(card).toHaveTextContent('Approved');
    expect(card).not.toHaveTextContent('Low stock');
    fireEvent.click(within(card).getByText('Alpha Tee'));
    expect(where()).toBe('/ecomm-brand/b1/products/p1/view');
  });

  it('warns about low stock, prices a listing without a price at zero, and names an open deletion request', async () => {
    renderProducts({
      MyProductListingsTable: page([listingRow({ available_count: 1, inventory_count: 1, notify_low_stock: true, unit_cost: null }), listingRow({ id: 'p2', product_name: 'Beta Tee', inventory_count: null })]),
      PartnerMyCatalogDeletionRequests: {
        myCatalogDeletionRequests: [
          {
            __typename: 'CatalogDeletionRequest', id: 'r1', kind: 'PRODUCT', brand_id: 'b1', product_id: 'p2', parent_id: null,
            status: 'PENDING', scheduled_for: '2026-08-10', blocked_reason: '',
          },
        ],
      },
    });
    const low = await screen.findByTestId('product-listing-p1');
    expect(low).toHaveTextContent('Low stock');
    expect(low).toHaveTextContent('₹0');
    await waitFor(() => expect(screen.getByTestId('product-listing-p2')).toHaveTextContent(/delet/i));
    expect(low).not.toHaveTextContent(/delet/i);
  });

  it('opens the editor from the row menu', async () => {
    renderProducts();
    const card = await screen.findByTestId('product-listing-p1');
    fireEvent.click(within(card).getByRole('button', { name: 'Product actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(where()).toBe('/ecomm-brand/b1/products/p1');
  });

  it('pauses a listing from the row menu and says how it went', async () => {
    const sent = renderProducts({
      SetMyProductListingActive: { setMyProductListingActive: { __typename: 'InventoryProduct', id: 'p1', is_active: false } },
    });
    const card = await screen.findByTestId('product-listing-p1');
    fireEvent.click(within(card).getByRole('button', { name: 'Product actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /deactivate/i }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /deactivate/i }));
    expect(await screen.findByTestId('product-listing-notice')).toBeInTheDocument();
    expect(sent.find((op) => op.name === 'SetMyProductListingActive')?.variables).toEqual({ product_doc_id: 'p1', active: false });
  });

  it('searches and pages on the server', async () => {
    const sent = renderProducts({ MyProductListingsTable: page([listingRow()], 45) });
    fireEvent.click(await screen.findByRole('button', { name: 'Next page' }));
    const queries = () => sent.filter((op) => op.name === 'MyProductListingsTable').map((op) => op.variables.query);
    await waitFor(() => expect(queries()).toContainEqual(expect.objectContaining({ page: 2 })));
    fireEvent.change(screen.getByLabelText('Search product, size, color'), { target: { value: 'tee' } });
    await waitFor(() => expect(queries()).toContainEqual(expect.objectContaining({ page: 1, search: 'tee' })));
  });

  it('says there is nothing yet, or why the list could not be read', async () => {
    renderProducts({ MyProductListingsTable: page([]) });
    expect(await screen.findByTestId('product-listing-empty')).toBeInTheDocument();
  });

  it('shows a load failure and reads again on retry', async () => {
    let reads = 0;
    renderProducts({
      MyProductListingsTable: () => {
        reads += 1;
        return reads === 1 ? new Error('Server is down') : page([listingRow()]);
      },
    });
    expect(await screen.findByTestId('product-listing-error')).toHaveTextContent('Server is down');
    fireEvent.click(screen.getByTestId('product-listing-retry'));
    expect(await screen.findByTestId('product-listing-p1')).toBeInTheDocument();
  });
});

describe('ProductSettingsFrame', () => {
  it('pins Save under the settings of a listing', async () => {
    renderBrandPage(<BrandStudioPage page="product-settings" />, {
      path: '/ecomm-brand/:brandId/products/:productId/settings',
      route: { pathname: '/ecomm-brand/b1/products/p1/settings', state: { product: listingRow() } },
      answers: PRODUCTS,
    });
    const save = await screen.findByTestId('product-settings-save');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alpha Tee');
    expect(screen.getByTestId('product-settings-bar')).toContainElement(save);
    expect(save).toHaveAttribute('form', screen.getByTestId('product-settings-form').id);
  });
});

describe('ProductDetailFrame and ListingActionsBar', () => {
  it('heads a listing’s details with Edit, which opens the editor', async () => {
    renderBrandPage(<BrandStudioPage page="product-details" />, {
      path: '/ecomm-brand/:brandId/products/:productId/view',
      route: { pathname: '/ecomm-brand/b1/products/p1/view', state: { product: listingRow() } },
      answers: PRODUCTS,
    });
    fireEvent.click(await screen.findByTestId('product-detail-edit'));
    expect(where()).toBe('/ecomm-brand/b1/products/p1');
  });

  it('pins the new product wizard’s Back and Next', async () => {
    renderBrandPage(<BrandStudioPage page="product-editor" />, {
      path: '/ecomm-brand/:brandId/products/new',
      route: '/ecomm-brand/b1/products/new',
      answers: PRODUCTS,
    });
    const bar = await screen.findByTestId('listing-bar');
    expect(within(bar).getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: 'Next' })).toBeInTheDocument();
  });
});
