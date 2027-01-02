import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { brandRow, connected, deletionRequest } from '@duncit/brand-studio/test-fixtures';
import type { ScriptedAnswer } from '@duncit/brand-studio/test-link';
import BrandListPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

const table = (rows: unknown[], total = rows.length) => ({
  myEcommBrandsTable: { __typename: 'EcommBrandTablePage', total, page_size: 20, rows },
});
const draft = brandRow({ id: 'b1', brand_name: 'Aurora Pets', status: 'DRAFT' });
const live = brandRow({ id: 'b2', brand_name: 'Chai Point', status: 'APPROVED', live: true, integrations: connected(true, true) });

const renderList = (answers: Record<string, ScriptedAnswer> = {}) =>
  renderBrandPage(<BrandListPage />, {
    path: '/products/brands',
    route: '/products/brands',
    answers: {
      MwebMyEcommBrandsTable: table([draft, live]),
      MwebMyCatalogDeletionRequests: { myCatalogDeletionRequests: [] },
      ...answers,
    },
  });

const pick = async (brandId: string, action: string) => {
  fireEvent.click(await screen.findByTestId(`brand-menu-${brandId}`));
  fireEvent.click(await screen.findByTestId(`brand-action-${action}`));
};
const where = () => screen.getByTestId('where').textContent;

describe('BrandListPage', () => {
  it('lists the partner’s brands and opens one', async () => {
    renderList();
    expect(within(await screen.findByTestId('brand-row-b1')).getByText('Aurora Pets')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('brand-row-b2'));
    expect(where()).toBe('/products/brands/b2');
  });

  it('starts a new brand inside the app', async () => {
    renderList();
    fireEvent.click(await screen.findByTestId('brands-new-brand'));
    expect(where()).toBe('/ecomm-brand/new');
  });

  it.each([
    ['b1', 'view', '/products/brands/b1'],
    ['b1', 'setup', '/ecomm-brand/b1/edit'],
    ['b1', 'integrations', '/ecomm-brand/b1/edit?step=integration'],
    ['b2', 'products', '/ecomm-brand/b2/products'],
    ['b2', 'settings', '/ecomm-brand/b2/settings'],
  ])('opens %s’s %s without leaving the app', async (brandId, action, address) => {
    renderList();
    await pick(brandId, action);
    await waitFor(() => expect(where()).toBe(address));
  });

  it('says so when there is no brand yet', async () => {
    renderList({ MwebMyEcommBrandsTable: table([]) });
    expect(await screen.findByTestId('brand-list-empty')).toBeInTheDocument();
  });

  it('opens the row menu as a sheet headed by the brand, and closes it without doing anything', async () => {
    renderList();
    fireEvent.click(await screen.findByTestId('brand-menu-b1'));
    expect(await screen.findByRole('dialog', { name: 'Aurora Pets' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('brand-actions-menu-close'));
    await waitFor(() => expect(screen.queryByTestId('brand-action-view')).toBeNull());
    expect(where()).toBe('/products/brands');
  });

  it('pauses an approved brand after a confirmation', async () => {
    const sent = renderList({
      MwebSetMyEcommBrandActive: { setMyEcommBrandActive: { __typename: 'EcommBrand', id: 'b2', is_active: false } },
    });
    await pick('b2', 'pause');
    fireEvent.click(await screen.findByTestId('brand-pause-confirm-confirm'));
    expect(await screen.findByTestId('brand-list-notice')).toHaveTextContent('Brand visibility updated.');
    expect(sent.find((op) => op.name === 'MwebSetMyEcommBrandActive')?.variables).toEqual({ id: 'b2', active: false });
  });

  it('deletes a brand still in setup, and says why when the server refuses', async () => {
    const sent = renderList({ MwebDeleteMyEcommBrand: new Error('Brand has open orders') });
    await pick('b1', 'delete');
    fireEvent.click(await screen.findByTestId('brand-delete-confirm-confirm'));
    expect(await screen.findByTestId('brand-list-notice')).toHaveTextContent('Brand has open orders');
    expect(sent.find((op) => op.name === 'MwebDeleteMyEcommBrand')?.variables).toEqual({ id: 'b1' });
  });

  it('asks for a deletion request on an approved brand instead of deleting it', async () => {
    const sent = renderList();
    await pick('b2', 'delete');
    expect(await screen.findByRole('dialog')).toHaveTextContent('Chai Point');
    expect(sent.some((op) => op.name === 'MwebDeleteMyEcommBrand')).toBe(false);
  });

  it('withdraws an open deletion request', async () => {
    const request = deletionRequest({ brand_id: 'b2' });
    const sent = renderList({
      MwebMyCatalogDeletionRequests: { myCatalogDeletionRequests: [request] },
      MwebWithdrawCatalogDeletion: { withdrawCatalogDeletion: { ...request, status: 'WITHDRAWN' } },
    });
    await pick('b2', 'withdraw-deletion');
    fireEvent.click(await screen.findByTestId('brand-withdraw-confirm-confirm'));
    await waitFor(() => expect(sent.find((op) => op.name === 'MwebWithdrawCatalogDeletion')?.variables).toEqual({ id: 'r1' }));
    expect(await screen.findByTestId('brand-list-notice')).toHaveTextContent('Chai Point');
  });
});
