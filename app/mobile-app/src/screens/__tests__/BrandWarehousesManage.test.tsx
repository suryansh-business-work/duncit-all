import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { PickupOwnerKind } from '@/generated/graphql/graphql';
import {
  DeleteMyBrandWarehouseDocument,
  MyBrandWarehouseUsageDocument,
  SaveMyBrandWarehouseDocument,
  SetDefaultMyBrandWarehouseDocument,
  SetMyBrandWarehouseActiveDocument,
} from '@/graphql/brand-warehouses';
import { useBrandWarehouses } from '@/hooks/useBrandWarehouses';
import { BrandWarehousesScreen } from '@/screens/BrandWarehousesScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: { brandId: 'b1' } }),
}));
jest.mock('@/hooks/useBrandWarehouses', () => ({ useBrandWarehouses: jest.fn() }));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockedDesk = useBrandWarehouses as jest.Mock;
const mockRequest = graphqlRequest as jest.Mock;

const MAIN = {
  id: 'w1',
  nickname: 'Main',
  contact_name: 'Riya',
  phone: '9845012345',
  email: 'ops@paws.in',
  address_line1: '221B, Indiranagar 2nd Stage',
  address_line2: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
  country: 'India',
  is_default: true,
  is_active: true,
  review_status: 'APPROVED',
  shiprocket_registered: true,
  shiprocket_error: '',
};
const ANNEX = {
  ...MAIN,
  id: 'w2',
  nickname: 'Annex',
  is_default: false,
  review_status: 'PENDING',
  email: '',
};
const OLD = {
  ...MAIN,
  id: 'w3',
  nickname: 'Old',
  is_default: false,
  is_active: false,
  review_status: 'REJECTED',
};

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (handlers: [unknown, Handler][]) => {
  const map = new Map(handlers);
  mockRequest.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const handler = map.get(doc);
    if (!handler) throw new Error('Unexpected request');
    return handler(vars);
  });
};
const usage =
  (count: number, products: { id: string; name: string; status: string }[] = []) =>
  () => ({
    myBrandPickupLocationUsage: { count, products },
  });

let reload: jest.Mock;
beforeEach(() => {
  jest.clearAllMocks();
  reload = jest.fn().mockResolvedValue(undefined);
  mockedDesk.mockReturnValue({
    brands: [{ id: 'b1', brand_name: 'Paws' }],
    brandId: 'b1',
    warehouses: [MAIN, ANNEX, OLD],
    isLoading: false,
    error: null,
    syncing: false,
    outcome: null,
    syncError: null,
    selectBrand: jest.fn(),
    retry: jest.fn(),
    reload,
    sync: jest.fn(),
  });
});

const fill = (values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values))
    fireEvent.changeText(screen.getByTestId(`field-${name}`), value);
};

describe('BrandWarehousesScreen — managing pickup addresses', () => {
  it('reads each card: contact, inactive and what the review means', () => {
    renderWithProviders(<BrandWarehousesScreen />);
    expect(screen.getByTestId('pickup-card-w1')).toHaveTextContent(
      /Riya · 9845012345 · ops@paws\.in/,
    );
    expect(screen.queryByTestId('pickup-review-hint-w1')).toBeNull();
    expect(screen.getByTestId('pickup-review-hint-w2')).toHaveTextContent(
      /until the Duncit team approves it/,
    );
    expect(screen.getByTestId('pickup-review-hint-w3')).toHaveTextContent(/was rejected/);
    expect(screen.getByTestId('pickup-inactive-w3')).toHaveTextContent('Inactive');
    expect(screen.getByTestId('pickup-card-w3')).toHaveTextContent(
      /cannot be chosen for a product or made primary/,
    );
    expect(screen.getByTestId('pickup-primary-w1')).toHaveProp('aria-disabled', true);
    expect(screen.getByTestId('pickup-primary-w3')).toHaveProp('aria-disabled', true);
  });

  it('pairs City with State and Pincode with Country on one line each', async () => {
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent.press(await screen.findByTestId('brand-warehouses-add'));
    for (const [row, fields] of [
      ['warehouse-form-city-state', ['city', 'state']],
      ['warehouse-form-pincode-country', ['pincode', 'country']],
    ] as const) {
      const line = screen.getByTestId(row);
      expect(line).toHaveStyle({ flexDirection: 'row' });
      fields.forEach((field) => expect(within(line).getByTestId(`field-${field}`)).toBeTruthy());
    }
  });

  it('adds a pickup address with the ShipRocket rules, and says it was saved', async () => {
    serve([[SaveMyBrandWarehouseDocument, () => ({ saveMyBrandPickupLocation: MAIN })]]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent.press(screen.getByTestId('brand-warehouses-add'));
    expect(screen.getByTestId('warehouse-sheet')).toHaveTextContent(/New pickup address/);
    fireEvent.press(screen.getByTestId('warehouse-form-save'));
    expect(await screen.findByText('Address nickname must be at least 2 characters')).toBeTruthy();
    expect(screen.getByText('Enter a valid 6-digit pincode')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
    fill({
      nickname: 'Studio',
      contact_name: 'Riya',
      phone: '98450 12345',
      email: 'ops@paws.in',
      address_line1: '14 Residency Road, Ashok Nagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560025',
    });
    fireEvent(screen.getByTestId('warehouse-form-default'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('warehouse-form-save'));
    // The whole address form is validated and saved before the sheet closes, which takes
    // longer than waitFor's 1 s default under coverage instrumentation in CI.
    await waitFor(() => expect(screen.queryByTestId('warehouse-sheet')).toBeNull(), {
      timeout: 5000,
    });
    expect(mockRequest).toHaveBeenCalledWith(
      SaveMyBrandWarehouseDocument,
      {
        brand_doc_id: 'b1',
        id: null,
        input: expect.objectContaining({
          nickname: 'Studio',
          pincode: '560025',
          is_default: true,
          owner_kind: PickupOwnerKind.Brand,
        }),
      },
      { auth: true },
    );
    expect(screen.getByTestId('brand-warehouses-notice')).toHaveTextContent(
      'Pickup address saved.',
    );
    expect(reload).toHaveBeenCalled();
  });

  it('edits a saved address and keeps the server’s refusal in the sheet', async () => {
    serve([
      [
        SaveMyBrandWarehouseDocument,
        () => {
          throw new Error('Nickname already used');
        },
      ],
    ]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent.press(screen.getByTestId('pickup-edit-w2'));
    expect(screen.getByTestId('warehouse-sheet')).toHaveTextContent(/Edit pickup address/);
    expect(screen.getByTestId('field-nickname')).toHaveProp('value', 'Annex');
    fill({ email: 'annex@paws.in' });
    fireEvent.press(screen.getByTestId('warehouse-form-save'));
    expect(await screen.findByTestId('warehouse-form-error')).toHaveTextContent(
      'Nickname already used',
    );
    expect(mockRequest.mock.calls[0][1]).toMatchObject({
      id: 'w2',
      input: { email: 'annex@paws.in' },
    });
    fireEvent.press(screen.getByTestId('warehouse-form-cancel'));
    expect(screen.queryByTestId('warehouse-sheet')).toBeNull();
  });

  it('makes an address primary, and shows a refusal', async () => {
    let fail = false;
    serve([
      [
        SetDefaultMyBrandWarehouseDocument,
        () => {
          if (fail) throw new Error('Not approved');
          return { setDefaultMyBrandPickupLocation: ANNEX };
        },
      ],
    ]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent.press(screen.getByTestId('pickup-primary-w2'));
    await waitFor(() =>
      expect(screen.getByTestId('brand-warehouses-notice')).toHaveTextContent(
        'Annex is now the primary pickup address.',
      ),
    );
    expect(mockRequest).toHaveBeenCalledWith(
      SetDefaultMyBrandWarehouseDocument,
      { brandId: 'b1', id: 'w2' },
      { auth: true },
    );
    fail = true;
    fireEvent.press(screen.getByTestId('pickup-primary-w2'));
    await waitFor(() =>
      expect(screen.getByTestId('brand-warehouses-notice')).toHaveTextContent('Not approved'),
    );
  });

  it('switches an inactive address on at once', async () => {
    serve([[SetMyBrandWarehouseActiveDocument, () => ({ setMyBrandPickupLocationActive: OLD })]]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent(screen.getByTestId('pickup-active-w3'), 'valueChange', true);
    await waitFor(() =>
      expect(screen.getByTestId('brand-warehouses-notice')).toHaveTextContent(
        'Old is active again.',
      ),
    );
    expect(mockRequest).toHaveBeenCalledWith(
      SetMyBrandWarehouseActiveDocument,
      { brandId: 'b1', id: 'w3', active: true },
      { auth: true },
    );
  });

  it('asks before switching an address off, after checking nothing ships from it', async () => {
    serve([
      [MyBrandWarehouseUsageDocument, usage(0)],
      [SetMyBrandWarehouseActiveDocument, () => ({ setMyBrandPickupLocationActive: ANNEX })],
    ]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent(screen.getByTestId('pickup-active-w2'), 'valueChange', false);
    expect(screen.getByTestId('pickup-removal')).toHaveTextContent(/Disable pickup address/);
    expect(await screen.findByTestId('pickup-removal-message')).toHaveTextContent(
      /Annex will be made inactive/,
    );
    fireEvent.press(screen.getByTestId('pickup-removal-confirm'));
    // The sheet closes only after the switch-off is saved, which can outlast waitFor's
    // 1 s default under coverage instrumentation in CI (same as the save test above).
    await waitFor(() => expect(screen.queryByTestId('pickup-removal')).toBeNull(), {
      timeout: 5000,
    });
    expect(screen.getByTestId('brand-warehouses-notice')).toHaveTextContent(
      /Annex is now inactive/,
    );
  });

  it('will not switch off the primary address', async () => {
    serve([[MyBrandWarehouseUsageDocument, usage(0)]]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent(screen.getByTestId('pickup-active-w1'), 'valueChange', false);
    expect(await screen.findByTestId('pickup-removal-blocked')).toHaveTextContent(
      /Main is the primary pickup address/,
    );
    expect(screen.getByTestId('pickup-removal-confirm')).toHaveProp('aria-disabled', true);
    fireEvent.press(screen.getByTestId('pickup-removal-cancel'));
    expect(screen.queryByTestId('pickup-removal')).toBeNull();
  });

  it('lists the products still shipping from an address, each opening where it is changed', async () => {
    serve([
      [
        MyBrandWarehouseUsageDocument,
        usage(3, [
          { id: 'p1', name: 'Collar', status: 'LIVE' },
          { id: 'p2', name: 'Leash', status: 'DRAFT' },
        ]),
      ],
    ]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent.press(screen.getByTestId('pickup-delete-w2'));
    expect(await screen.findByTestId('pickup-removal-blocked')).toHaveTextContent(
      /3 product\(s\) ship from Annex/,
    );
    expect(screen.getByTestId('pickup-removal-products')).toHaveTextContent(
      /Collar.*LIVE.*Leash.*DRAFT/,
    );
    expect(screen.getByText('…and 1 more.')).toBeTruthy();
    expect(screen.queryByTestId('pickup-removal-message')).toBeNull();
    fireEvent.press(screen.getByTestId('pickup-removal-product-p1'));
    expect(mockNavigate).toHaveBeenCalledWith('BrandProductDetail', {
      brandId: 'b1',
      productId: 'p1',
    });
    expect(screen.queryByTestId('pickup-removal')).toBeNull();
  });

  it('deletes an unused address, and reports a refused delete', async () => {
    let fail = false;
    serve([
      [MyBrandWarehouseUsageDocument, usage(0)],
      [
        DeleteMyBrandWarehouseDocument,
        () => {
          if (fail) throw new Error('Still in use');
          return { deleteMyBrandPickupLocation: true };
        },
      ],
    ]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent.press(screen.getByTestId('pickup-delete-w2'));
    expect(await screen.findByTestId('pickup-removal-message')).toHaveTextContent(
      'Annex will be deleted. No product ships from it.',
    );
    fireEvent.press(screen.getByTestId('pickup-removal-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('brand-warehouses-notice')).toHaveTextContent(
        'Pickup address deleted.',
      ),
    );
    expect(mockRequest).toHaveBeenCalledWith(
      DeleteMyBrandWarehouseDocument,
      { brandId: 'b1', id: 'w2' },
      { auth: true },
    );
    fail = true;
    fireEvent.press(screen.getByTestId('pickup-delete-w2'));
    fireEvent.press(await screen.findByTestId('pickup-removal-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('brand-warehouses-notice')).toHaveTextContent('Still in use'),
    );
  });

  it('says when it could not check what ships from an address', async () => {
    serve([
      [
        MyBrandWarehouseUsageDocument,
        () => {
          throw new Error('Offline');
        },
      ],
    ]);
    renderWithProviders(<BrandWarehousesScreen />);
    fireEvent.press(screen.getByTestId('pickup-delete-w2'));
    expect(await screen.findByTestId('pickup-removal-error')).toHaveTextContent(
      'Could not check which products ship from this address. Try again. Offline',
    );
    expect(screen.getByTestId('pickup-removal-confirm')).toHaveProp('aria-disabled', true);
  });
});
