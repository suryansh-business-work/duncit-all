import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import FiltersPage from '../../src/pages/filters/FiltersPage';
import { renderConsole } from './harness';

const facet = (over = {}) => ({ id: 'f1', name: 'Age', slug: 'age', options: [{ label: 'Puppy', slug: 'puppy', __typename: 'StoreFacetOption' }], source: 'OPTIONS', blank_suits_all: false, pet_type_ids: [], sort_order: 0, is_active: true, __typename: 'StoreFacet', ...over });
const open = (rows: unknown[]) =>
  renderConsole(<FiltersPage />, { StoreAdminFacets: { storeAdminFacets: rows }, StoreSaveFacet: { storeSaveFacet: facet() }, StoreAdminPetTypes: { storeAdminPetTypes: [] }, StoreAdminCategories: { storeAdminCategories: [] } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
const pick = async (name: string) => {
  fireEvent.mouseDown(within(screen.getByTestId('facet-source')).getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name }));
};

describe('the filters page', () => {
  it('will not save a typed filter without an option', async () => {
    const { asked } = open([]);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.filters.add' }));
    fireEvent.change(screen.getByLabelText(/shell\.common\.name/), { target: { value: 'Age' } });
    fireEvent.click(screen.getByRole('button', { name: 'shell.a11y.removeNamed' }));
    save();
    expect(await screen.findByText('ecommPortal.filters.optionsRequired')).toBeTruthy();
    expect(asked('StoreSaveFacet')).toEqual([]);
  });

  it('takes a filter’s options from the breeds instead, and sends none of its own', async () => {
    const { asked } = open([facet()]);
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    expect(screen.getByText('ecommPortal.filters.options')).toBeTruthy();
    await pick('ecommPortal.filters.sourceBreeds');
    await waitFor(() => expect(screen.queryByText('ecommPortal.filters.options')).toBeNull());
    fireEvent.click(screen.getByRole('switch', { name: /blankSuitsAll/ }));
    save();
    await waitFor(() => expect(asked('StoreSaveFacet')).toHaveLength(1));
    expect(asked('StoreSaveFacet')[0]).toEqual({ id: 'f1', input: { name: 'Age', slug: 'age', is_active: true, source: 'BREEDS', blank_suits_all: true, pet_type_ids: [], options: [] } });
  });

  it('sends the typed options as they stand', async () => {
    const { asked } = open([facet()]);
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    save();
    await waitFor(() => expect(asked('StoreSaveFacet')).toHaveLength(1));
    expect(asked('StoreSaveFacet')[0]).toMatchObject({ input: { source: 'OPTIONS', options: [{ label: 'Puppy', slug: 'puppy' }] } });
  });
});
