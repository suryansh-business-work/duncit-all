import { fireEvent, screen } from '@testing-library/react-native';

import { DeliveryAddressBar } from '@/components/shop/DeliveryAddressBar';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
const mockSession = { isAuthenticated: true };
jest.mock('@/hooks/useSession', () => ({ useSession: () => mockSession }));
const mockBook = {
  addresses: [] as Record<string, unknown>[],
  selected: null as Record<string, unknown> | null,
  select: jest.fn(),
  loading: false,
  failed: false,
  reload: jest.fn(),
};
jest.mock('@/hooks/useDeliveryAddress', () => ({ useDeliveryAddress: () => mockBook }));

const home = {
  id: 'a1',
  label: 'Home',
  line1: '12 MG Road',
  city: 'Pune',
  pincode: '411001',
  is_default: true,
};

const open = () => fireEvent.press(screen.getByTestId('shop-delivery-address'));

beforeEach(() => {
  mockNavigate.mockClear();
  mockBook.select.mockClear();
  mockBook.reload.mockClear();
  mockSession.isAuthenticated = true;
  Object.assign(mockBook, { addresses: [], selected: null, loading: false, failed: false });
});

describe('DeliveryAddressBar', () => {
  it('names the picked place on one line, reports its pincode and switches address', () => {
    Object.assign(mockBook, { addresses: [home], selected: home });
    const onPincodeChange = jest.fn();
    renderWithProviders(<DeliveryAddressBar onPincodeChange={onPincodeChange} />);

    expect(screen.getByTestId('shop-delivery-address-line')).toHaveTextContent('Pune 411001');
    expect(screen.getByText('Deliver to · Home')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-delivery-address').props['aria-label']).toBe(
      'Change delivery address: Pune 411001',
    );
    expect(onPincodeChange).toHaveBeenCalledWith('411001');

    open();
    fireEvent.press(screen.getByTestId('delivery-address-option-a1'));
    expect(mockBook.select).toHaveBeenCalledWith('a1');
  });

  it('holds a placeholder, and reports nothing, while the address book loads', () => {
    mockBook.loading = true;
    const onPincodeChange = jest.fn();
    renderWithProviders(<DeliveryAddressBar onPincodeChange={onPincodeChange} />);
    expect(screen.getByTestId('shop-delivery-address-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('shop-delivery-address-line')).toBeNull();
    expect(onPincodeChange).not.toHaveBeenCalled();
    open();
    expect(screen.queryByTestId('delivery-address-empty')).toBeNull();
  });

  it('offers to add an address when the book is empty', () => {
    renderWithProviders(<DeliveryAddressBar />);
    expect(screen.getByTestId('shop-delivery-address-line')).toHaveTextContent(
      'Add a delivery address',
    );
    expect(screen.getByText('Deliver to')).toBeOnTheScreen();
    open();
    expect(screen.getByTestId('delivery-address-empty')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('delivery-address-manage'));
    expect(mockNavigate).toHaveBeenCalledWith('AddressBook');
  });

  it('says the addresses failed to load, and retries', () => {
    mockBook.failed = true;
    renderWithProviders(<DeliveryAddressBar />);
    open();
    expect(screen.getByTestId('delivery-address-error')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('delivery-address-error-retry'));
    expect(mockBook.reload).toHaveBeenCalled();
  });

  it('goes straight to the address book when signed out', () => {
    mockSession.isAuthenticated = false;
    renderWithProviders(<DeliveryAddressBar />);
    open();
    expect(mockNavigate).toHaveBeenCalledWith('AddressBook');
    expect(screen.queryByTestId('delivery-address-manage')).toBeNull();
  });
});
