import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import BreedsPage from '../../src/pages/breeds/BreedsPage';
import { renderConsole } from './harness';

const PHOTO = 'https://img.test/pug.jpg';
const breed = (over = {}) => ({ id: 'b1', name: 'Pug', slug: 'pug', pet: 'DOG', image_url: PHOTO, votes: 4, is_active: true, sort_order: 0, __typename: 'StoreBreed', ...over });
const open = (rows: unknown[]) => renderConsole(<BreedsPage />, { StoreAdminBreeds: { storeAdminBreeds: rows }, StoreSaveBreed: { storeSaveBreed: breed() } });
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
});
