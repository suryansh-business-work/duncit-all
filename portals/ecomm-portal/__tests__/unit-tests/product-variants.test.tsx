import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';

/** The console's shipped words, so what is asserted is what the operator reads. */
vi.mock('@duncit/shell', async () => {
  const { createTranslator } = await import('../../../../packages/i18n/src/translator');
  const { allFallbackEntries } = await import('../../../../packages/i18n/src/bundles');
  const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
  return { useTranslation: () => ({ t }) };
});

import ProductForm, { type SubmitAs, type toProductInput } from '../../src/pages/products/product-editor/product-form';
import { axesFrom, missingVariants, optionNameOf, toAxes, toVariantGridValues } from '../../src/pages/products/product-editor/product-form/variant-grid';
import { blankVariant } from '../../src/pages/products/product-editor/product-form/product.types';
import { renderConsole } from './harness';

const facet = (over: Record<string, unknown>) => ({ id: 'f', name: 'Age', slug: 'age', options: [], source: 'OPTIONS', blank_suits_all: false, pet_type_ids: [], sort_order: 0, is_active: true, __typename: 'StoreFacet', ...over });
const option = (label: string) => ({ label, slug: label.toLowerCase(), __typename: 'StoreFacetOption' });
const FACETS = [
  facet({ id: 'age', name: 'Age', options: [option('Puppy')] }),
  facet({ id: 'breed', name: 'Breed', source: 'BREEDS', blank_suits_all: true, options: [option('Pug')] }),
  facet({ id: 'weight', name: 'Breed size', blank_suits_all: true, options: [option('Small')] }),
  facet({ id: 'colour', name: 'Colour', source: 'VARIANTS', options: [option('Red')] }),
];

function openForm() {
  const onSave = vi.fn(async (_input: ReturnType<typeof toProductInput>) => null);
  const actions: { submitAs?: SubmitAs } = {};
  renderConsole(
    <ThemeProvider theme={createTheme()}>
      <ProductForm
        initial={null}
        onSave={onSave}
        renderActions={(submitAs) => {
          actions.submitAs = submitAs;
          return null;
        }}
      />
    </ThemeProvider>,
    {
      StoreAdminBrands: { storeAdminBrands: [] },
      StoreAdminFacets: { storeAdminFacets: FACETS },
      StoreAdminPetTypes: { storeAdminPetTypes: [] },
      StoreAdminCategories: { storeAdminCategories: [] },
      StoreAdminWarehouses: { storeAdminWarehouses: [] },
    },
  );
  return { onSave, save: () => act(async () => actions.submitAs?.('DRAFT')) };
}

const REQUIRED = 'This field is required';
const chips = (testId: string, ...values: string[]) => {
  const input = within(screen.getByTestId(testId)).getByRole('combobox');
  for (const value of values) {
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: 'Enter' });
  }
};
const build = () => act(async () => fireEvent.click(screen.getByTestId('variant-grid-build')));
const labels = () => screen.queryAllByTestId('product-variant-label').map((field) => (within(field).getByRole('textbox') as HTMLInputElement).value);

describe('colours and sizes', () => {
  it('adds every pairing at the product’s price, and only the missing ones next time', async () => {
    const { onSave, save } = openForm();
    fireEvent.change(within(screen.getByTestId('product-name')).getByRole('textbox'), { target: { value: 'Raincoat' } });
    fireEvent.change(within(screen.getByTestId('product-price')).getByRole('textbox'), { target: { value: '649' } });
    await build();
    expect(await screen.findByText(REQUIRED)).toBeTruthy();
    chips('variant-grid-first_values', 'Red', 'Blue');
    chips('variant-grid-second_values', 'S', 'M');
    await build();
    await waitFor(() => expect(labels()).toEqual(['Red / S', 'Red / M', 'Blue / S', 'Blue / M']));
    chips('variant-grid-second_values', 'L');
    await build();
    await waitFor(() => expect(labels()).toEqual(['Red / S', 'Red / M', 'Blue / S', 'Blue / M', 'Red / L', 'Blue / L']));
    const [age] = await screen.findAllByTestId('product-facet');
    fireEvent.change(within(age).getByRole('combobox'), { target: { value: 'Junior' } });
    fireEvent.keyDown(within(age).getByRole('combobox'), { key: 'Enter' });
    await save();
    const [sent] = onSave.mock.calls[0];
    expect(sent.variant_option).toBe('Colour / Size');
    // The filters nobody touched are not sent, and stop nothing.
    expect(sent.facet_values).toEqual([{ facet_id: 'age', values: ['Junior'] }]);
    expect(sent.variants).toHaveLength(6);
    expect(sent.variants[5]).toMatchObject({ option_label: 'Blue / L', price: 649, stock: 0 });
  }, 30_000);

  it('will not take a slash inside a value, or values with no name', async () => {
    openForm();
    chips('variant-grid-first_values', 'Red/Blue');
    chips('variant-grid-second_values', 'S');
    fireEvent.change(within(screen.getByTestId('variant-grid-second_name')).getByRole('textbox'), { target: { value: '' } });
    await build();
    expect(await screen.findByText(REQUIRED)).toBeTruthy();
    expect(labels()).toEqual([]);
  });

  it('asks for everything but colour and size among the filters, and says what blank means', async () => {
    openForm();
    const fields = await screen.findAllByTestId('product-facet');
    expect(fields.map((field) => within(field).getByRole('combobox').getAttribute('aria-describedby') !== null)).toEqual([true, true, true]);
    expect(within(fields[0]).getByText(/press Enter to add it to this filter/)).toBeTruthy();
    expect(within(fields[1]).getByText(/suits every breed/)).toBeTruthy();
    expect(within(fields[2]).getByText('Leave blank when it suits all of them')).toBeTruthy();
  });
});

describe('the pairings', () => {
  const row = (option_label: string, over = {}) => ({ ...blankVariant(), option_label, ...over });

  it('reads one or two differences off the versions, and gives up on anything else', () => {
    expect(axesFrom('Colour / Size', [row('Red / S'), row('Red / M')])).toEqual([{ name: 'Colour', values: ['Red'] }, { name: 'Size', values: ['S', 'M'] }]);
    expect(axesFrom('Pack', [row('100 g')])).toEqual([{ name: 'Pack', values: ['100 g'] }]);
    expect(axesFrom('', [])).toEqual([]);
    expect(axesFrom('A / B / C', [])).toEqual([]);
    expect(axesFrom('Colour / Size', [row('Red')])).toEqual([]);
  });

  it('opens on what the product has, and offers colour and size to one that has nothing', () => {
    const names = { colour: 'Colour', size: 'Size' };
    expect(toVariantGridValues([], names)).toEqual({ first_name: 'Colour', first_values: [], second_name: 'Size', second_values: [] });
    expect(toVariantGridValues([{ name: 'Pack', values: ['100 g'] }], names)).toEqual({ first_name: 'Pack', first_values: ['100 g'], second_name: '', second_values: [] });
    expect(toVariantGridValues([{ name: 'A', values: ['1'] }, { name: 'B', values: ['2'] }], names)).toMatchObject({ second_name: 'B', second_values: ['2'] });
    expect(toAxes({ first_name: 'Pack', first_values: ['100 g'], second_name: 'Size', second_values: [] })).toEqual([{ name: 'Pack', values: ['100 g'] }]);
  });

  it('copies the price and parcel of the version there is, never its code, stock or photos', () => {
    const [made, ...rest] = missingVariants([{ name: 'Size', values: ['S', 'M'] }], [row('s', { id: 'v1', sku: 'A', price: '10', stock: '4', weight_kg: '1', images: ['x'] })], { price: '99', mrp: '' });
    expect(rest).toEqual([]);
    expect(made).toMatchObject({ option_label: 'M', id: '', sku: '', price: '10', stock: '', weight_kg: '1', images: [] });
    expect(optionNameOf([{ name: 'Size', values: [] }])).toBe('Size');
  });
});
