import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import CombosPage from '../../src/pages/combos/CombosPage';
import { makeComboSchema, toComboInput, toComboValues } from '../../src/pages/combos/combo-form';
import type { StoreCombo } from '../../src/queries/combos';
import { renderConsole } from './harness';

const item = (product_id: string, over = {}) => ({ product_id, variant_id: '', name: product_id, variant_label: '', image_url: '', unit_price: 100, quantity: 1, __typename: 'StoreCartLine', ...over });
const combo = (over: Partial<StoreCombo> = {}): StoreCombo & { __typename: string } => ({
  id: 'c1', name: 'Puppy starter', slug: 'puppy-starter', description: '', image_url: '', offer_type: 'PERCENT', offer_value: 10, allow_coupon: false,
  items: [item('food'), item('bowl')], items_total: 200, price: 180, saving: 20, available: true, starts_at: null, ends_at: null, is_active: true, sort_order: 0, __typename: 'StoreCombo', ...over,
});
const FOUND = { id: 'wand', product_name: 'Wand', title: '', sku: 'W', brand_name: '', image_url: '', price: 199, status: 'PUBLISHED', __typename: 'StoreAdminProductRow' };
const WAND = { id: 'wand', product_name: 'Wand', title: '', image_url: '', price: 199, variant_option: '', variants: [{ id: 'pink', option_label: 'Pink', price: 210, __typename: 'V' }], __typename: 'StoreAdminProduct' };

const open = (rows: unknown[], product: object = WAND) =>
  renderConsole(<CombosPage />, {
    StoreAdminCombos: { storeAdminCombos: rows },
    StoreSaveCombo: { storeSaveCombo: combo() },
    StorePickerSearch: { storeAdminProductsTable: { total: 1, rows: [FOUND], __typename: 'T' } },
    StoreComboProduct: { storeAdminProduct: product },
  });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('the combos page', () => {
  it('lists each set with its price, and says when it cannot be sold', async () => {
    open([combo(), combo({ id: 'c2', name: 'Cat set', slug: 'cat-set', available: false, is_active: false })]);
    const [first, second] = await screen.findAllByRole('listitem');
    expect(within(first).getByText('/puppy-starter')).toBeTruthy();
    expect(within(first).queryByText('ecommPortal.combos.notAvailable')).toBeNull();
    expect(within(second).getByText('ecommPortal.combos.notAvailable')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toMatch(/\/combos$/);
  });

  it('builds a set: finds a product, asks which size, and saves it', async () => {
    const { asked } = open([]);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.combos.add' }));
    type(/shell\.common\.name/, 'Two wands');
    save();
    expect(await screen.findByText('ecommPortal.combos.itemsMin')).toBeTruthy();
    type(/ecommPortal\.picker\.search/, 'wand');
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.picker.addNamed' }, { timeout: 3000 }));
    save();
    expect(await screen.findByText('ecommPortal.combos.itemsMin')).toBeTruthy();
    const variant = await screen.findByRole('combobox', { name: /ecommPortal\.combos\.variant/ });
    type(/ecommPortal\.combos\.qty/, '2');
    type(/ecommPortal\.coupons\.discount/, '15');
    save();
    expect(await screen.findByText('ecommPortal.combos.chooseVariant')).toBeTruthy();
    expect(asked('StoreSaveCombo')).toEqual([]);
    fireEvent.mouseDown(variant);
    fireEvent.click(await screen.findByRole('option', { name: 'Pink' }));
    save();
    await waitFor(() => expect(asked('StoreSaveCombo')).toHaveLength(1));
    expect(asked('StoreSaveCombo')[0]).toEqual({
      id: null,
      input: { name: 'Two wands', slug: '', description: '', image_url: '', offer_type: 'PERCENT', offer_value: 15, allow_coupon: false, items: [{ product_id: 'wand', variant_id: 'pink', qty: 2 }], starts_at: null, ends_at: null, is_active: true },
    });
  });

  it('edits a set: names its size field, drops a product, and asks a rupee price for a fixed offer', async () => {
    open([combo({ offer_type: 'FIXED_PRICE', offer_value: 150, items: [item('wand', { variant_id: 'pink' })] })], { ...WAND, title: 'Feather wand', variant_option: 'Colour' });
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    expect(await screen.findByRole('combobox', { name: /Colour/ })).toBeTruthy();
    expect(screen.getByLabelText(/ecommPortal\.combos\.setPrice/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'shell.a11y.removeNamed' }));
    expect(screen.queryByText('Feather wand')).toBeNull();
  });
});

describe('the combo rules', () => {
  const schema = makeComboSchema((key) => key);
  const good = { ...toComboValues(combo()), offer_value: '10' };
  const messages = (over: object) => schema.safeParse({ ...good, ...over }).error?.issues.map((issue) => issue.message) ?? [];
  const row = (qty: string) => ({ product_id: 'a', variant_id: '', needs_variant: false, qty });

  it('takes a good set, and sends its dates', () => {
    expect(messages({})).toEqual([]);
    expect(toComboInput({ ...good, starts_at: '2027-01-01', ends_at: '2027-02-01' })).toMatchObject({ starts_at: '2027-01-01', ends_at: '2027-02-01', offer_value: 10 });
  });

  it.each([
    [{ offer_value: '0' }, 'ecommPortal.combos.offerRequired'],
    [{ offer_value: '95' }, 'ecommPortal.combos.percentMax'],
    [{ items: [row('1')] }, 'ecommPortal.combos.itemsMin'],
    [{ items: [row('11')] }, 'ecommPortal.combos.qtyRange'],
    [{ starts_at: '2027-02-01', ends_at: '2027-01-01' }, 'ecommPortal.homePage.endsAfterStart'],
  ])('refuses %j', (over, message) => {
    expect(messages(over)).toContain(message);
  });

  it('lets a fixed price be above 90', () => {
    expect(messages({ offer_type: 'FIXED_PRICE', offer_value: '499' })).toEqual([]);
  });
});
