import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import BreedsPage from '../../src/pages/breeds/BreedsPage';
import { renderConsole } from './harness';

const PHOTO = 'https://img.test/pug.jpg';
const breed = (over = {}) => ({ id: 'b1', name: 'Pug', slug: 'pug', pet: 'DOG', image_url: PHOTO, votes: 4, is_active: true, sort_order: 0, __typename: 'StoreBreed', ...over });
const open = (rows: unknown[], names: unknown[] = []) =>
  renderConsole(<BreedsPage />, {
    StoreAdminBreeds: { storeAdminBreeds: rows, storeAdminNamedBreeds: names },
    StoreSaveBreed: { storeSaveBreed: breed() },
    StoreDismissNamedBreed: { storeDismissNamedBreed: true },
  });
const named = (name: string, pet: string, count: number) => ({ name, pet, count, __typename: 'StoreNamedBreedCount' });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));

describe('the breeds page', () => {
  it('lists each breed with its pet and votes', async () => {
    open([breed(), breed({ id: 'b2', name: 'Siamese', slug: 'siamese', pet: 'CAT', is_active: false })]);
    const [dog, cat] = await screen.findAllByRole('listitem');
    expect(within(dog).getByText('ecommPortal.breeds.dog')).toBeTruthy();
    expect(within(dog).getByText('ecommPortal.breeds.votes')).toBeTruthy();
    expect(within(cat).getByText('ecommPortal.breeds.cat')).toBeTruthy();
    expect(within(cat).getByText('shell.common.inactive')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toMatch(/\/breeds$/);
  });

  it('will not add one without a photo', async () => {
    const { asked } = open([]);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.breeds.add' }));
    fireEvent.change(screen.getByLabelText(/shell\.common\.name/), { target: { value: 'Beagle' } });
    save();
    expect(await screen.findByText('ecommPortal.form.invalidUrl')).toBeTruthy();
    expect(asked('StoreSaveBreed')).toEqual([]);
  });

  it('edits a breed and never sends its votes', async () => {
    const { asked } = open([breed()]);
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    fireEvent.change(screen.getByLabelText(/shell\.common\.name/), { target: { value: 'Black Pug' } });
    save();
    await waitFor(() => expect(asked('StoreSaveBreed')).toHaveLength(1));
    expect(asked('StoreSaveBreed')[0]).toEqual({ id: 'b1', input: { name: 'Black Pug', pet: 'DOG', image_url: PHOTO, is_active: true } });
  });

  it('says nothing of asked-for breeds while there are none', async () => {
    open([breed()]);
    await screen.findByRole('listitem');
    expect(screen.queryByRole('region', { name: 'ecommPortal.breeds.namedTitle' })).toBeNull();
  });

  it('starts a new breed from a name shoppers typed, and a blank one from the add button', async () => {
    open([], [named('Birman', 'CAT', 3)]);
    const asked = within(await screen.findByRole('region', { name: 'ecommPortal.breeds.namedTitle' }));
    expect(asked.getByText('Birman')).toBeTruthy();
    expect(asked.getByText('ecommPortal.breeds.cat')).toBeTruthy();
    fireEvent.click(asked.getByRole('button', { name: 'ecommPortal.breeds.namedAddOne' }));
    expect((screen.getByLabelText(/shell\.common\.name/) as HTMLInputElement).value).toBe('Birman');
    expect(screen.getAllByText('ecommPortal.breeds.cat')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.cancel' }));
    await waitFor(() => expect(screen.queryByTestId('breed-form')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.breeds.add' }));
    expect((screen.getByLabelText(/shell\.common\.name/) as HTMLInputElement).value).toBe('');
  });

  it('dismisses a name that is no breed', async () => {
    const { asked } = open([], [named('my cousin', 'DOG', 1)]);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.breeds.namedDismissOne' }));
    await waitFor(() => expect(asked('StoreDismissNamedBreed')).toEqual([{ name: 'my cousin', pet: 'DOG' }]));
  });
});
