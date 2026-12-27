import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { MemoryRouter } from 'react-router';

/** The console's shipped words, so what is asserted is what the operator reads. */
vi.mock('@duncit/shell', async () => {
  const { createTranslator } = await import('../../../../packages/i18n/src/translator');
  const { allFallbackEntries } = await import('../../../../packages/i18n/src/bundles');
  const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
  return { useTranslation: () => ({ t }) };
});

import ProductForm, { toProductInput, toProductValues, type SubmitAs } from '../../src/pages/products/product-editor/product-form';
import type { StoreProduct, StoreProductVariant } from '../../src/pages/products/queries';
import { useProductColumns } from '../../src/pages/products/useProductColumns';
import { DuncitTable, type DuncitColumn } from '../mocks/table';
import { renderConsole } from './harness';

const FACTS = {
  __typename: 'StoreProductFacts',
  seller: 'Seller Ltd, Test Road',
  manufacturer: 'Maker Ltd, Test Lane',
  country_of_origin: 'India',
  importer: '',
  net_quantity: '3 kg',
  best_before: '12 months from packing',
  customer_care: 'care@example.test',
  return_shipping: 'The seller pays',
};

const variant = (over: Partial<StoreProductVariant> = {}): StoreProductVariant => ({
  id: 'v1', option_label: '3 kg', sku: 'KIB-3', price: 500, mrp: 600, sale_price: 0, stock: 4, images: [], weight_kg: 0, length_cm: 0, breadth_cm: 0, height_cm: 0, ...over,
});

const product = (over: Partial<StoreProduct> = {}): StoreProduct => ({
  id: 'p1', product_name: 'Kibble', sku: 'KIB', brand_id: null, brand_name: '', image_url: '', price: 500, mrp: 600, available: 4, variant_count: 0,
  packaging_missing: [], facts_missing: [], chargeable_weight_kg: 1, status: 'DRAFT', has_warehouse: true, slug: 'kibble', title: 'Kibble', featured: false,
  sort_rank: 0, pet_type_ids: [], category_ids: [], sold_count: 0, view_count: 0, wishlist_count: 0, published_at: null, updated_at: '2026-01-01T00:00:00.000Z',
  short_description: '', description: '', images: [], stock: 4, low_stock_alert: 0, weight_kg: 1, length_cm: 1, breadth_cm: 1, height_cm: 1,
  package_type: 'BOX', hsn_code: '2309', is_fragile: false, is_liquid: false, shelf_life_days: null, warehouse_id: null, variant_option: '', variants: [],
  facet_values: [], highlights: [], specifications: [], ingredients: '', feeding_guide: '', care_instructions: '', seo_title: '', seo_description: '',
  search_keywords: [], video_url: '', cod_available: true, returnable: true, return_window_days: null, max_per_order: 0, offer_text: '', faqs: [],
  sale_price: 0, sale_starts_at: null, sale_ends_at: null, facts: FACTS, ...over,
});

const ANSWERS = {
  StoreAdminBrands: { storeAdminBrands: [] },
  StoreAdminFacets: { storeAdminFacets: [] },
  StoreAdminPetTypes: { storeAdminPetTypes: [] },
  StoreAdminCategories: { storeAdminCategories: [] },
  StoreAdminWarehouses: { storeAdminWarehouses: [] },
};

const openForm = (initial: StoreProduct | null) => {
  const onSave = vi.fn(async (_input: ReturnType<typeof toProductInput>) => null);
  const actions: { submitAs?: SubmitAs } = {};
  renderConsole(
    <ThemeProvider theme={createTheme()}><MemoryRouter>
      <ProductForm
        initial={initial}
        onSave={onSave}
        renderActions={(submitAs) => {
          actions.submitAs = submitAs;
          return null;
        }}
      />
    </MemoryRouter></ThemeProvider>,
    ANSWERS,
  );
  const save = () => act(async () => actions.submitAs?.('DRAFT'));
  return { onSave, save };
};
const box = (testId: string) => within(screen.getByTestId(testId)).getByRole('textbox');

const START = '2027-01-01T00:00:00.000Z';
const END = '2027-01-08T00:00:00.000Z';

describe('product facts in the editor', () => {
  it('says what a live product is missing, and that it stays on sale', async () => {
    openForm(product({ status: 'PUBLISHED', facts_missing: ['seller', 'net_quantity'] }));
    expect(screen.getByTestId('product-missing-facts').textContent).toBe(
      'This product is on the store, but its page does not state: Seller, Net quantity. It stays on sale; please fill these in.',
    );
  });

  it('says what a draft needs before it can be published', () => {
    openForm(product({ facts_missing: ['customer_care'] }));
    expect(screen.getByTestId('product-missing-facts').textContent).toBe('Before publishing, fill in: Customer care.');
  });

  it('says nothing for a complete product or a new one', () => {
    openForm(product());
    expect(screen.queryByTestId('product-missing-facts')).toBeNull();
  });

  it('asks for every fact of a new product and sends them as typed', async () => {
    const { onSave, save } = openForm(null);
    expect(screen.queryByTestId('product-missing-facts')).toBeNull();
    fireEvent.change(box('product-name'), { target: { value: 'Rope toy' } });
    const typed = { seller: 'S', manufacturer: 'M', country_of_origin: 'Nepal', importer: 'I', net_quantity: '1 piece', best_before: '2 years', customer_care: 'C', return_shipping: 'R' };
    for (const [key, value] of Object.entries(typed)) fireEvent.change(box(`product-fact-${key}`), { target: { value } });
    await save();
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave.mock.calls[0][0]).toMatchObject({ facts: typed, sale_price: 0, sale_starts_at: null, sale_ends_at: null });
  });

  it('refuses a fact longer than the server keeps', async () => {
    const { onSave, save } = openForm(product());
    fireEvent.change(box('product-fact-country_of_origin'), { target: { value: 'x'.repeat(61) } });
    await save();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('sends the saved facts back without the fields the input does not take, and no typed badge', () => {
    const { __typename, ...facts } = FACTS;
    const input = toProductInput(toProductValues(product()));
    expect(input.facts).toEqual(facts);
    expect(input).not.toHaveProperty('badge');
  });
});

describe('a sale price in the editor', () => {
  it('is saved with its window', async () => {
    const { onSave, save } = openForm(product({ sale_price: 400, sale_starts_at: START, sale_ends_at: END }));
    await save();
    expect(onSave.mock.calls[0][0]).toMatchObject({ sale_price: 400, sale_starts_at: START, sale_ends_at: END });
  });

  it('may start at once', async () => {
    const { onSave, save } = openForm(product({ sale_price: 400, sale_ends_at: END }));
    await save();
    expect(onSave.mock.calls[0][0]).toMatchObject({ sale_price: 400, sale_starts_at: null, sale_ends_at: END });
  });

  it('needs to say when it ends', async () => {
    const { onSave, save } = openForm(product());
    fireEvent.change(box('product-sale-price'), { target: { value: '400' } });
    await save();
    expect(await screen.findByText('Say when the sale ends')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('must end after it starts', async () => {
    const { onSave, save } = openForm(product({ sale_price: 400, sale_starts_at: END, sale_ends_at: START }));
    await save();
    expect(await screen.findByText('The sale must end after it starts')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('must be below the selling price', async () => {
    const { onSave, save } = openForm(product({ sale_price: 500, sale_ends_at: END }));
    await save();
    expect(await screen.findByText('The sale price must be below the selling price')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('is set on each variant when there are variants, sharing one window', async () => {
    const { onSave, save } = openForm(product({ variant_count: 2, variants: [variant({ sale_price: 450 }), variant({ id: 'v2', option_label: '10 kg' })], sale_ends_at: END }));
    expect(screen.queryByTestId('product-sale-price')).toBeNull();
    expect(screen.getByTestId('product-sale-by-variants')).toBeTruthy();
    const [first] = screen.getAllByTestId('product-variant-sale-price').map((field) => within(field).getByRole('textbox'));
    fireEvent.change(first, { target: { value: '500' } });
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText('The sale price must be below the selling price')).toBeTruthy();
    fireEvent.change(first, { target: { value: '425' } });
    await save();
    expect(onSave.mock.calls[0][0].variants.map((v) => v.sale_price)).toEqual([425, 0]);
  });

  it('starts blank on a variant added here', async () => {
    openForm(product());
    fireEvent.click(screen.getByRole('button', { name: 'Add variant' }));
    const added = await screen.findByTestId('product-variant-sale-price');
    expect((within(added).getByRole('textbox') as HTMLInputElement).value).toBe('');
  });
});

describe('product facts in the products table', () => {
  const rows = [product({ id: 'a', facts_missing: ['seller'] }), product({ id: 'b', facts_missing: ['seller', 'importer'] }), product({ id: 'c' })];
  const fetchRows = async () => ({ rows });

  function FactsColumn() {
    const columns = useProductColumns().filter((column) => column.field === 'facts') as unknown as DuncitColumn<{ id: string }>[];
    return <DuncitTable columns={columns} fetchRows={fetchRows} emptyText="none" />;
  }

  it('flags each incomplete product and names what is missing', async () => {
    renderConsole(<FactsColumn />, {});
    const cells = await screen.findAllByRole('cell');
    expect(cells.map((cell) => [cell.textContent, cell.dataset.value])).toEqual([
      ['1 fact missing', '1 fact missing'],
      ['2 facts missing', '2 facts missing'],
      ['Complete', 'Complete'],
    ]);
    fireEvent.mouseOver(screen.getAllByTestId('product-facts-missing')[1]);
    expect((await screen.findByRole('tooltip')).textContent).toBe('Seller, Importer');
  });
});
