import { StyleSheet } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import {
  BrandShippingMode,
  CatalogDeletionKind,
  CatalogDeletionMode,
  CatalogDeletionStatus,
  EcommBrandStatus,
} from '@/generated/graphql/graphql';
import {
  DeleteMyBrandDocument,
  MyBrandsTableDocument,
  SetMyBrandActiveDocument,
} from '@/graphql/brand-list';
import {
  CatalogDeletionPreviewDocument,
  MyCatalogDeletionRequestsDocument,
  RequestCatalogDeletionDocument,
  WithdrawCatalogDeletionDocument,
} from '@/graphql/catalog-deletion';
import { BrandListScreen } from '@/screens/BrandListScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const DRAFT = {
  id: 'b1',
  brand_no: 'BR-1',
  brand_name: 'Paws',
  logo_url: '',
  tagline: 'Pet things',
  product_categories: ['Pets'],
  status: EcommBrandStatus.Draft,
  is_active: true,
  live: false,
  shipping_mode: BrandShippingMode.OwnShiprocket,
  updated_at: '2026-11-01T00:00:00.000Z',
  completion: { percent: 40 },
  integrations: { shiprocket: { connected: false }, razorpay: { connected: false } },
};
const LIVE = {
  ...DRAFT,
  id: 'b2',
  brand_name: 'Tails',
  logo_url: 'https://cdn.example.com/tails.png',
  status: EcommBrandStatus.Approved,
  live: true,
  shipping_mode: BrandShippingMode.DuncitCourier,
  completion: { percent: 100 },
  integrations: { shiprocket: { connected: false }, razorpay: { connected: true } },
};
const PAUSED = {
  ...LIVE,
  id: 'b3',
  brand_name: '',
  tagline: '',
  completion: null,
  is_active: false,
};
const UNCONNECTED = { ...LIVE, id: 'b4', brand_name: 'Hooves', live: false };
const OPEN_REQUEST = {
  id: 'r1',
  kind: CatalogDeletionKind.Brand,
  brand_id: 'b2',
  product_id: null,
  parent_id: null,
  status: CatalogDeletionStatus.Approved,
  scheduled_for: '2026-12-20',
  blocked_reason: null,
};
const PREVIEW = {
  kind: CatalogDeletionKind.Brand,
  window: { earliest: '2026-12-10', latest: '2027-01-10' },
  impact: {
    open_orders: 3,
    open_returns: 1,
    orders: [
      {
        id: 'o1',
        order_no: 'ORD-1',
        fulfilment_status: 'PACKED',
        created_at: '2026-11-20T00:00:00.000Z',
        buyer_name: 'Asha',
        total: 499,
        currency_symbol: '₹',
        units: 2,
      },
      {
        id: 'o2',
        order_no: 'ORD-2',
        fulfilment_status: 'NEW',
        created_at: '2026-11-21T00:00:00.000Z',
        buyer_name: 'Ravi',
        total: 250,
        currency_symbol: '',
        units: 1,
      },
    ],
    products: [
      { id: 'p1', product_name: 'Collar', is_active: true },
      { id: 'p2', product_name: 'Leash', is_active: false },
    ],
  },
};

type Handler = (vars: Record<string, unknown>) => unknown;
function serve(extra: [unknown, Handler][] = [], requests: unknown[] = []) {
  const handlers = new Map<unknown, Handler>([
    [
      MyBrandsTableDocument,
      () => ({
        myEcommBrandsTable: { rows: [DRAFT, LIVE, PAUSED, UNCONNECTED], total: 4, page_size: 20 },
      }),
    ],
    [MyCatalogDeletionRequestsDocument, () => ({ myCatalogDeletionRequests: requests })],
    ...extra,
  ]);
  mockRequest.mockImplementation((doc: unknown, vars: Record<string, unknown>) => {
    const handler = handlers.get(doc);
    return handler
      ? Promise.resolve().then(() => handler(vars))
      : Promise.reject(new Error('unexpected operation'));
  });
}
const openMenu = async (id: string) =>
  fireEvent.press(await screen.findByTestId(`brand-menu-${id}`));

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockReset();
});

describe('BrandListScreen', () => {
  it('shows each brand with its status, progress, integrations and open deletion request', async () => {
    serve(
      [],
      [
        OPEN_REQUEST,
        { ...OPEN_REQUEST, id: 'r0', status: CatalogDeletionStatus.Withdrawn, brand_id: 'b1' },
      ],
    );
    renderWithProviders(<BrandListScreen />);
    const draft = await screen.findByTestId('brand-row-b1');
    expect(draft).toHaveTextContent(/Paws/);
    expect(draft).toHaveTextContent(/Pet things/);
    expect(draft).toHaveTextContent(/40%/);
    expect(within(draft).queryByTestId('deletion-chip')).toBeNull();
    const live = screen.getByTestId('brand-row-b2');
    expect(within(live).getByTestId('brand-live-chip')).toHaveTextContent(/Live/);
    expect(within(live).getByTestId('brand-courier-b2')).toBeTruthy();
    expect(within(live).getByTestId('deletion-chip')).toHaveTextContent(/20/);
    expect(
      within(screen.getByTestId('brand-row-b4')).getByTestId('brand-live-chip'),
    ).not.toHaveTextContent(/^Live$/);
    expect(screen.getByTestId('brand-paused-b3')).toBeTruthy();
    expect(screen.getByTestId('brand-row-b3')).toHaveTextContent(/Untitled brand/);
  });

  it('opens every page of a brand, and a new one’s setup, in the app', async () => {
    serve();
    renderWithProviders(<BrandListScreen />);
    fireEvent.press(await screen.findByTestId('brand-row-b1'));
    expect(mockNavigate).toHaveBeenCalledWith('BrandDetails', { id: 'b1' });
    await openMenu('b1');
    fireEvent.press(screen.getByTestId('brand-action-view'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandDetails', { id: 'b1' });
    await openMenu('b1');
    fireEvent.press(screen.getByTestId('brand-action-setup'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandWizard', { id: 'b1' });
    await openMenu('b1');
    fireEvent.press(screen.getByTestId('brand-action-integrations'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandWizard', { id: 'b1', step: 'integration' });
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-action-products'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandProducts', { brandId: 'b2' });
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-action-settings'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandWarehouses', { brandId: 'b2' });
    fireEvent.press(screen.getByTestId('brands-new-brand'));
    expect(mockNavigate).toHaveBeenLastCalledWith('BrandWizard');
  });

  it('pauses a live brand after confirming, and says so', async () => {
    serve([
      [
        SetMyBrandActiveDocument,
        (vars) => ({ setMyEcommBrandActive: { id: vars.id, is_active: vars.active } }),
      ],
    ]);
    renderWithProviders(<BrandListScreen />);
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-action-pause'));
    expect(screen.getByText(/and all of its products will be hidden from the shop/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('brand-pause-confirm-confirm'));
    await waitFor(() => expect(screen.getByTestId('brand-paused-b2')).toBeTruthy());
    expect(mockRequest).toHaveBeenCalledWith(
      SetMyBrandActiveDocument,
      { id: 'b2', active: false },
      { auth: true },
    );
    expect(screen.getByTestId('brand-list-notice')).toHaveTextContent('Brand visibility updated.');
  });

  it('reactivates a paused brand', async () => {
    serve([
      [
        SetMyBrandActiveDocument,
        (vars) => ({ setMyEcommBrandActive: { id: vars.id, is_active: vars.active } }),
      ],
    ]);
    renderWithProviders(<BrandListScreen />);
    await openMenu('b3');
    fireEvent.press(screen.getByTestId('brand-action-pause'));
    expect(screen.getByText(/and its products will be visible in the shop again/)).toBeTruthy();
    expect(screen.getByText('Reactivate brand')).toBeTruthy();
    fireEvent.press(screen.getByTestId('brand-pause-confirm-confirm'));
    expect(await screen.findByText('Brand visibility updated.')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      SetMyBrandActiveDocument,
      { id: 'b3', active: true },
      { auth: true },
    );
  });

  it('deletes a brand still in setup outright, and reports a refusal', async () => {
    serve([[DeleteMyBrandDocument, () => ({ deleteMyEcommBrand: true })]]);
    renderWithProviders(<BrandListScreen />);
    await openMenu('b1');
    fireEvent.press(screen.getByTestId('brand-action-delete'));
    fireEvent.press(screen.getByTestId('brand-delete-confirm-confirm'));
    expect(await screen.findByText('Brand deleted.')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(DeleteMyBrandDocument, { id: 'b1' }, { auth: true });

    serve([
      [
        DeleteMyBrandDocument,
        () => {
          throw new Error('Brand has products');
        },
      ],
    ]);
    await openMenu('b1');
    fireEvent.press(screen.getByTestId('brand-action-delete'));
    fireEvent.press(screen.getByTestId('brand-delete-confirm-confirm'));
    expect(await screen.findByText('Brand has products')).toBeTruthy();
  });

  it('asks for a deletion request on a live brand: impact, mode and day', async () => {
    serve([
      [CatalogDeletionPreviewDocument, () => ({ catalogDeletionPreview: PREVIEW })],
      [RequestCatalogDeletionDocument, () => ({ requestCatalogDeletion: OPEN_REQUEST })],
    ]);
    renderWithProviders(<BrandListScreen />);
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-action-delete'));
    expect(await screen.findByTestId('deletion-impact')).toHaveTextContent(/3/);
    // The lists start folded; each opens on its own row.
    expect(screen.queryByTestId('deletion-orders')).toBeNull();
    fireEvent.press(screen.getByTestId('deletion-orders-fold'));
    fireEvent.press(screen.getByTestId('deletion-products-fold'));
    expect(screen.getByTestId('deletion-orders')).toHaveTextContent(/ORD-1/);
    expect(screen.getByTestId('deletion-orders')).toHaveTextContent(/Showing the oldest 2 of 3/);
    expect(screen.getByTestId('deletion-product-paused-p2')).toBeTruthy();
    fireEvent.press(screen.getByTestId('deletion-mode-cancel'));
    expect(screen.getByTestId('deletion-mode-cancel')).toHaveProp('aria-checked', true);
    // Each way is its own outlined card; only the picked one takes the accent edge.
    const edge = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(`deletion-mode-${id}`).props.style);
    expect(edge('cancel').borderTopWidth).toBe(1);
    expect(edge('wait').borderTopWidth).toBe(1);
    expect(edge('cancel').borderTopColor).not.toEqual(edge('wait').borderTopColor);
    fireEvent.changeText(screen.getByTestId('field-reason'), '  Closing the label  ');
    // A day past the window is refused by the shared rule, then one inside it is taken.
    fireEvent.press(screen.getByTestId('deletion-request-date-open'));
    fireEvent.press(screen.getByTestId('deletion-request-date-next-month'));
    fireEvent.press(screen.getByTestId('deletion-request-date-day-20'));
    fireEvent.press(screen.getByTestId('deletion-request-date-done'));
    fireEvent.press(screen.getByTestId('deletion-request-submit'));
    expect(await screen.findByTestId('deletion-request-date-error')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalledWith(
      RequestCatalogDeletionDocument,
      expect.anything(),
      expect.anything(),
    );
    fireEvent.press(screen.getByTestId('deletion-request-date-open'));
    fireEvent.press(screen.getByTestId('deletion-request-date-prev-month'));
    fireEvent.press(screen.getByTestId('deletion-request-date-day-15'));
    fireEvent.press(screen.getByTestId('deletion-request-date-done'));
    fireEvent.press(screen.getByTestId('deletion-request-submit'));
    await waitFor(() => expect(screen.getByTestId('brand-list-notice')).toHaveTextContent(/Tails/));
    expect(mockRequest).toHaveBeenCalledWith(
      RequestCatalogDeletionDocument,
      {
        input: {
          kind: CatalogDeletionKind.Brand,
          target_id: 'b2',
          mode: CatalogDeletionMode.CancelAndRefund,
          scheduled_for: '2026-12-15',
          reason: 'Closing the label',
        },
      },
      { auth: true },
    );
  });

  it('keeps a refused request in the sheet, and retries a preview that failed', async () => {
    let previewCalls = 0;
    serve([
      [
        CatalogDeletionPreviewDocument,
        () => {
          previewCalls += 1;
          if (previewCalls === 1) throw new Error('Preview down');
          return {
            catalogDeletionPreview: {
              ...PREVIEW,
              impact: {
                ...PREVIEW.impact,
                open_orders: 0,
                open_returns: 0,
                orders: [],
                products: [],
              },
            },
          };
        },
      ],
      [
        RequestCatalogDeletionDocument,
        () => {
          throw new Error('Already requested');
        },
      ],
    ]);
    renderWithProviders(<BrandListScreen />);
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-action-delete'));
    expect(await screen.findByTestId('deletion-preview-error')).toHaveTextContent(/Preview down/);
    fireEvent.press(screen.getByTestId('deletion-preview-retry'));
    expect(await screen.findByTestId('deletion-impact')).toBeTruthy();
    expect(screen.queryByTestId('deletion-orders-fold')).toBeNull();
    fireEvent.press(screen.getByTestId('deletion-request-submit'));
    expect(await screen.findByTestId('deletion-request-error')).toHaveTextContent(
      'Already requested',
    );
    fireEvent.press(screen.getByTestId('deletion-request-cancel'));
    await waitFor(() => expect(screen.queryByTestId('deletion-request-form')).toBeNull());
  });

  it('asks for a day when the server offers none, listing every running order without a “more” line', async () => {
    const impact = { ...PREVIEW.impact, open_orders: PREVIEW.impact.orders.length };
    serve([
      [
        CatalogDeletionPreviewDocument,
        () => ({
          catalogDeletionPreview: { ...PREVIEW, impact, window: { earliest: '', latest: '' } },
        }),
      ],
    ]);
    renderWithProviders(<BrandListScreen />);
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-action-delete'));
    fireEvent.press(await screen.findByTestId('deletion-orders-fold'));
    expect(screen.getByTestId('deletion-orders')).not.toHaveTextContent(/Showing the oldest/);
    fireEvent.press(screen.getByTestId('deletion-request-submit'));
    expect(await screen.findByTestId('deletion-request-date-error')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalledWith(
      RequestCatalogDeletionDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('marks a request waiting on running orders, and one still under review', async () => {
    serve(
      [],
      [
        { ...OPEN_REQUEST, blocked_reason: '2 orders still running' },
        { ...OPEN_REQUEST, id: 'r5', brand_id: 'b1', status: CatalogDeletionStatus.Pending },
        { ...OPEN_REQUEST, id: 'r6', brand_id: 'b3', parent_id: 'p1' },
      ],
    );
    renderWithProviders(<BrandListScreen />);
    await waitFor(() =>
      expect(
        within(screen.getByTestId('brand-row-b2')).getByTestId('deletion-chip'),
      ).toHaveTextContent(/2 orders still running/),
    );
    expect(within(screen.getByTestId('brand-row-b1')).getByTestId('deletion-chip')).toBeTruthy();
    // A request that belongs to a parent one cannot be withdrawn on its own.
    await openMenu('b3');
    expect(screen.getByTestId('brand-action-withdraw-deletion')).toHaveProp('aria-disabled', true);
    fireEvent.press(screen.getByTestId('brand-action-withdraw-deletion'));
    expect(screen.queryByTestId('brand-withdraw-confirm')).toBeNull();
  });

  it('closes the menu and a confirmation without changing anything', async () => {
    serve();
    renderWithProviders(<BrandListScreen />);
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-action-pause'));
    fireEvent.press(screen.getByTestId('brand-pause-confirm-cancel'));
    await waitFor(() => expect(screen.queryByTestId('brand-pause-confirm')).toBeNull());
    await openMenu('b2');
    fireEvent.press(screen.getByTestId('brand-actions-sheet-backdrop'));
    await waitFor(() => expect(screen.queryByTestId('brand-action-view')).toBeNull());
    expect(mockRequest).not.toHaveBeenCalledWith(
      SetMyBrandActiveDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('withdraws an open deletion request', async () => {
    serve(
      [
        [
          WithdrawCatalogDeletionDocument,
          () => ({
            withdrawCatalogDeletion: { ...OPEN_REQUEST, status: CatalogDeletionStatus.Withdrawn },
          }),
        ],
      ],
      [OPEN_REQUEST],
    );
    renderWithProviders(<BrandListScreen />);
    await waitFor(() =>
      expect(within(screen.getByTestId('brand-row-b2')).getByTestId('deletion-chip')).toBeTruthy(),
    );
    await openMenu('b2');
    expect(screen.queryByTestId('brand-action-delete')).toBeNull();
    fireEvent.press(screen.getByTestId('brand-action-withdraw-deletion'));
    fireEvent.press(screen.getByTestId('brand-withdraw-confirm-confirm'));
    await waitFor(() => expect(screen.getByTestId('brand-list-notice')).toHaveTextContent(/Tails/));
    expect(mockRequest).toHaveBeenCalledWith(
      WithdrawCatalogDeletionDocument,
      { id: 'r1' },
      { auth: true },
    );
  });

  it('shows the empty state, and says when the deletion requests could not load', async () => {
    mockRequest.mockImplementation((doc: unknown) =>
      doc === MyBrandsTableDocument
        ? Promise.resolve({ myEcommBrandsTable: { rows: [], total: 0, page_size: 20 } })
        : Promise.reject(new Error('Requests down')),
    );
    renderWithProviders(<BrandListScreen />);
    expect(await screen.findByTestId('brand-list-empty')).toBeTruthy();
    expect(await screen.findByTestId('brand-list-notice')).toHaveTextContent('Requests down');
  });

  it('fails with a Retry that loads again', async () => {
    mockRequest.mockRejectedValue(new Error('Server down'));
    renderWithProviders(<BrandListScreen />);
    expect(await screen.findByTestId('brand-list-error')).toHaveTextContent(/Server down/);
    serve();
    fireEvent.press(screen.getByTestId('brand-list-retry'));
    expect(await screen.findByTestId('brand-row-b1')).toBeTruthy();
  });
});
