import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { MY_BRAND_WAREHOUSES, SYNC_MY_WAREHOUSES } from '@duncit/brand-studio';
import type { ScriptedAnswer } from '@duncit/brand-studio/test-link';
import BrandWarehousesPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';
import { MY_BRAND_OPTIONS } from '../queries';

const warehouse = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'BrandPickupLocation',
  id,
  nickname: `WH ${id}`,
  contact_name: 'Asha',
  phone: '9845012345',
  address_line1: '12 MG Road',
  address_line2: '',
  city: 'Pune',
  state: 'MH',
  pincode: '411001',
  is_default: false,
  review_status: 'APPROVED',
  shiprocket_registered: true,
  shiprocket_error: '',
  owner_kind: 'BRAND',
  brand_id: 'b1',
  email: 'asha@paws.example.com',
  country: 'India',
  is_active: true,
  shiprocket_pickup_id: '',
  updated_at: '2027-01-01T00:00:00.000Z',
  ...over,
});

const brandsMock = (brands: Array<{ id: string; brand_name: string }>): MockedResponse => ({
  request: { query: MY_BRAND_OPTIONS },
  result: { data: { myEcommBrands: brands.map((b) => ({ __typename: 'EcommBrand', ...b })) } },
});
const listMock = (brandId: string, rows: unknown[]): MockedResponse => ({
  request: { query: MY_BRAND_WAREHOUSES, variables: { brand_doc_id: brandId } },
  result: { data: { myBrandPickupLocations: rows } },
});
const syncMock = (brandId: string, result: Record<string, unknown>): MockedResponse => ({
  request: { query: SYNC_MY_WAREHOUSES, variables: { brand_doc_id: brandId } },
  result: {
    data: { syncMyBrandPickupLocations: { __typename: 'BrandPickupSync', synced_at: 'now', warehouses: [], ...result } },
  },
});

function renderPage(mocks: MockedResponse[]) {
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={['/products/warehouses']}>
        <BrandWarehousesPage />
      </MemoryRouter>
    </MockedProvider>,
  );
}

describe('BrandWarehousesPage', () => {
  it('lists the brand’s warehouses with their default, review and ShipRocket standing', async () => {
    renderPage([
      brandsMock([{ id: 'b1', brand_name: 'Paws' }]),
      listMock('b1', [
        warehouse('w1', { is_default: true }),
        warehouse('w2', { review_status: 'PENDING', shiprocket_error: 'Awaiting phone verification in ShipRocket' }),
        warehouse('w3', { shiprocket_registered: false }),
      ]),
    ]);
    const main = await screen.findByTestId('brand-warehouse-w1');
    expect(within(main).getByText('Default')).toBeInTheDocument();
    expect(main).toHaveTextContent('12 MG Road, Pune, MH, 411001');
    expect(screen.getByTestId('brand-warehouse-shiprocket-w1')).toHaveTextContent('Registered with ShipRocket');
    expect(screen.getByTestId('brand-warehouse-review-w2')).toHaveTextContent('Awaiting approval');
    expect(screen.getByTestId('brand-warehouse-shiprocket-w2')).toHaveTextContent('Awaiting verification in ShipRocket');
    expect(screen.getByTestId('brand-warehouse-error-w2')).toHaveTextContent('phone verification');
    expect(screen.getByTestId('brand-warehouse-shiprocket-w3')).toHaveTextContent('Not in ShipRocket');
    expect(screen.getByTestId('brand-warehouses-list').querySelectorAll('li')).toHaveLength(3);
    expect(screen.getByTestId('brand-warehouses-review-notice')).toHaveTextContent(/approv/i);
    // One brand needs no picker.
    expect(screen.queryByTestId('brand-warehouses-brand')).toBeNull();
  });

  it('picks between two brands with chips, and reads the picked brand’s addresses', async () => {
    renderPage([
      brandsMock([
        { id: 'b1', brand_name: 'Paws' },
        { id: 'b2', brand_name: 'Whiskers' },
      ]),
      listMock('b1', [warehouse('w1')]),
      listMock('b2', [warehouse('w2')]),
    ]);
    expect(await screen.findByTestId('brand-warehouse-w1')).toBeInTheDocument();
    expect(screen.getByTestId('brand-warehouses-brand-b1')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('brand-warehouses-brand-b2'));
    expect(await screen.findByTestId('brand-warehouse-w2')).toBeInTheDocument();
    expect(screen.getByTestId('brand-warehouses-brand-b2')).toHaveAttribute('aria-pressed', 'true');
  });

  it('syncs with ShipRocket: the list takes in what it found, and says how many', async () => {
    renderPage([
      brandsMock([{ id: 'b1', brand_name: 'Paws' }]),
      listMock('b1', [warehouse('w1')]),
      syncMock('b1', { shiprocket_error: '', adopted: 1, warehouses: [warehouse('w1'), warehouse('w9')] }),
    ]);
    fireEvent.click(await screen.findByTestId('brand-warehouses-sync'));
    expect(await screen.findByTestId('brand-warehouses-synced')).toHaveTextContent(
      'Synced with ShipRocket. 1 pickup address taken in from your ShipRocket account.',
    );
    expect(await screen.findByTestId('brand-warehouse-w9')).toBeInTheDocument();
  });

  it('says why ShipRocket could not be read', async () => {
    renderPage([
      brandsMock([{ id: 'b1', brand_name: 'Paws' }]),
      listMock('b1', [warehouse('w1')]),
      syncMock('b1', { shiprocket_error: 'Bad token', adopted: 0, warehouses: [warehouse('w1')] }),
    ]);
    fireEvent.click(await screen.findByTestId('brand-warehouses-sync'));
    expect(await screen.findByTestId('brand-warehouses-sync-error')).toHaveTextContent('ShipRocket could not be read: Bad token');
  });

  it('opens the brand’s own settings to add or edit pickup addresses', async () => {
    renderPage([brandsMock([{ id: 'b1', brand_name: 'Paws' }]), listMock('b1', [])]);
    expect(await screen.findByTestId('brand-warehouses-empty')).toBeInTheDocument();
    expect(screen.getByTestId('brand-warehouses-manage')).toHaveAttribute('href', '/ecomm-brand/b1/settings');
  });

  it('tells a partner with no brand so, with nothing to sync', async () => {
    renderPage([brandsMock([])]);
    expect(await screen.findByTestId('brand-warehouses-no-brands')).toBeInTheDocument();
    expect(screen.queryByTestId('brand-warehouses-sync')).toBeNull();
  });

  it('says why the brands did not load', async () => {
    renderPage([{ request: { query: MY_BRAND_OPTIONS }, error: new Error('Network down') }]);
    expect(await screen.findByTestId('brand-warehouses-error')).toHaveTextContent('Network down');
  });
});

/** The page answered operation by operation, for the changes it makes. */
const openDesk = (rows: unknown[], answers: Record<string, ScriptedAnswer> = {}) =>
  renderBrandPage(<BrandWarehousesPage />, {
    path: '/products/warehouses',
    route: '/products/warehouses',
    answers: {
      MwebBrandOptions: { myEcommBrands: [{ __typename: 'EcommBrand', id: 'b1', brand_name: 'Paws' }] },
      MyBrandPickupLocations: { myBrandPickupLocations: rows },
      MyBrandPickupLocationUsage: { myBrandPickupLocationUsage: { __typename: 'PickupUsage', count: 0, products: [] } },
      ...answers,
    },
  });

const named = (sent: ReturnType<typeof openDesk>, name: string) => sent.filter((op) => op.name === name);

describe('BrandWarehousesPage changes', () => {
  it('adds a pickup address from the pinned button, through the New sheet', async () => {
    openDesk([]);
    fireEvent.click(await screen.findByTestId('brand-warehouses-add'));
    const sheet = within(await screen.findByTestId('warehouse-sheet'));
    expect(sheet.getByText('New pickup address')).toBeInTheDocument();
    expect(sheet.getByLabelText(/Address nickname/)).toHaveValue('');
    fireEvent.click(sheet.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('New pickup address')).toBeNull());
  });

  it('saves an edit, closes the sheet and says so', async () => {
    const sent = openDesk([warehouse('w1')], { SaveMyBrandPickupLocation: { saveMyBrandPickupLocation: warehouse('w1') } });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit WH w1' }));
    expect(await screen.findByText('Edit pickup address')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save pickup address' }));
    expect(await screen.findByTestId('brand-warehouses-notice')).toHaveTextContent('Pickup address saved.');
    await waitFor(() => expect(screen.queryByText('Edit pickup address')).toBeNull());
    expect(named(sent, 'SaveMyBrandPickupLocation')[0].variables).toMatchObject({ brand_doc_id: 'b1', id: 'w1' });
  });

  it('makes another address primary, and shows the server refusal when it cannot', async () => {
    const sent = openDesk([warehouse('w1')], { SetDefaultMyBrandPickupLocation: new Error('Approve it first.') });
    fireEvent.click(await screen.findByRole('button', { name: 'Make WH w1 the primary pickup address' }));
    expect(await screen.findByTestId('brand-warehouses-notice')).toHaveTextContent('Approve it first.');
    expect(named(sent, 'SetDefaultMyBrandPickupLocation')[0].variables).toEqual({ brand_doc_id: 'b1', id: 'w1' });
  });

  it('asks before switching an address off', async () => {
    const sent = openDesk([warehouse('w1')], {
      SetMyBrandPickupLocationActive: { setMyBrandPickupLocationActive: warehouse('w1', { is_active: false }) },
    });
    fireEvent.click(await screen.findByRole('switch', { name: /WH w1/ }));
    expect(await screen.findByText('Disable pickup address')).toBeInTheDocument();
    expect(named(sent, 'SetMyBrandPickupLocationActive')).toHaveLength(0);
    await waitFor(() => expect(screen.getByTestId('pickup-removal-confirm')).toBeEnabled());
    fireEvent.click(screen.getByTestId('pickup-removal-confirm'));
    await waitFor(() => expect(named(sent, 'SetMyBrandPickupLocationActive')[0].variables).toEqual({ brand_doc_id: 'b1', id: 'w1', active: false }));
  });

  it('deletes an address after checking what ships from it', async () => {
    const sent = openDesk([warehouse('w1')], { DeleteMyBrandPickupLocation: { deleteMyBrandPickupLocation: true } });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete WH w1' }));
    await waitFor(() => expect(screen.getByTestId('pickup-removal-confirm')).toBeEnabled());
    fireEvent.click(screen.getByTestId('pickup-removal-confirm'));
    expect(await screen.findByTestId('brand-warehouses-notice')).toHaveTextContent('Pickup address deleted.');
    expect(named(sent, 'DeleteMyBrandPickupLocation')).toHaveLength(1);
  });

  it('says what an inactive, rejected address means, and an awaiting one', async () => {
    openDesk([warehouse('w1', { is_active: false, review_status: 'REJECTED' }), warehouse('w2', { review_status: 'PENDING' })]);
    expect(await screen.findByTestId('pickup-inactive-w1')).toHaveTextContent('Inactive');
    expect(screen.getByTestId('pickup-review-hint-w1')).toHaveTextContent(/rejected/i);
    expect(screen.getByTestId('pickup-review-hint-w2')).toHaveTextContent(/approv/i);
    expect(screen.queryByTestId('pickup-inactive-w2')).toBeNull();
  });
});
