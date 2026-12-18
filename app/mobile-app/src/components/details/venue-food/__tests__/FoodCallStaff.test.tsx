import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { FoodCallStaff } from '@/components/details/venue-food/FoodCallStaff';
import { callVenueStaff, fetchVenueTableByQr } from '@/services/food-customer';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

let mockParams: { venueId: string; qr?: string } | undefined;
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: mockParams }) }));
jest.mock('@/services/food-customer', () => ({
  callVenueStaff: jest.fn(),
  fetchVenueTableByQr: jest.fn(),
}));

const fetchTable = jest.mocked(fetchVenueTableByQr);
const callStaff = jest.mocked(callVenueStaff);
const TABLE = { venue_id: 'v1', table_label: 'T4', can_call_staff: true };
const press = async () =>
  fireEvent.press(await screen.findByTestId('venue-food-call-staff-button'));
const result = () => screen.findByTestId('venue-food-call-staff-result');

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { venueId: 'v1', qr: 'tok' };
  fetchTable.mockResolvedValue(TABLE);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('FoodCallStaff', () => {
  it('calls staff for the scanned table and says somebody is coming', async () => {
    callStaff.mockResolvedValue({ called: true, already_called: false });
    renderWithProviders(<FoodCallStaff venueId="v1" />);
    expect(await screen.findByText('You are at table T4')).toBeTruthy();
    expect(fetchTable).toHaveBeenCalledWith('tok');
    await press();
    expect(await result()).toHaveTextContent(/A staff member is on the way\./);
    expect(callStaff).toHaveBeenCalledWith('tok');
  });

  it('says staff already know when a call is waiting', async () => {
    callStaff.mockResolvedValue({ called: false, already_called: true });
    renderWithProviders(<FoodCallStaff venueId="v1" />);
    await press();
    expect(await result()).toHaveTextContent(/Staff already know/);
  });

  it('words a refusal, logs it, and lets the guest try again', async () => {
    callStaff.mockRejectedValueOnce(new ApiError('slow', 200, { code: 'RATE_LIMITED' }));
    renderWithProviders(<FoodCallStaff venueId="v1" />);
    await press();
    expect(await result()).toHaveTextContent(/You have called a few times/);
    expect(logs.mobileApp.warn).toHaveBeenCalledWith('venueFood', 'callStaff', expect.anything());
    callStaff.mockResolvedValue({ called: true, already_called: false });
    await press();
    await waitFor(async () =>
      expect(await result()).toHaveTextContent(/A staff member is on the way\./),
    );
  });

  it('says a call that failed for any other reason did not go through', async () => {
    callStaff.mockRejectedValue(new Error('offline'));
    renderWithProviders(<FoodCallStaff venueId="v1" />);
    await press();
    expect(await result()).toHaveTextContent(/The call did not go through\. Try again\./);
  });

  it.each([
    ['a sticker that no longer works', null],
    ['another venue’s table', { ...TABLE, venue_id: 'v2' }],
    ['a table that takes no calls', { ...TABLE, can_call_staff: false }],
  ])('offers nothing for %s', async (_name, table) => {
    fetchTable.mockResolvedValue(table);
    renderWithProviders(<FoodCallStaff venueId="v1" />);
    await waitFor(() => expect(fetchTable).toHaveBeenCalled());
    expect(screen.queryByTestId('venue-food-call-staff')).toBeNull();
  });

  it('asks nothing when the link names no table', () => {
    mockParams = undefined;
    renderWithProviders(<FoodCallStaff venueId="v1" />);
    expect(fetchTable).not.toHaveBeenCalled();
    expect(screen.queryByTestId('venue-food-call-staff')).toBeNull();
  });

  it('stays out of the menu’s way, and logs it, when the table cannot be read', async () => {
    fetchTable.mockRejectedValue(new Error('offline'));
    renderWithProviders(<FoodCallStaff venueId="v1" />);
    await waitFor(() =>
      expect(logs.mobileApp.warn).toHaveBeenCalledWith('venueFood', 'tableByQr', expect.anything()),
    );
    expect(screen.queryByTestId('venue-food-call-staff')).toBeNull();
  });

  it('drops an answer that comes after the screen closed', async () => {
    let answer: (table: typeof TABLE) => void = () => undefined;
    fetchTable.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { unmount } = renderWithProviders(<FoodCallStaff venueId="v1" />);
    unmount();
    await act(async () => answer(TABLE));
    expect(screen.toJSON()).toBeNull();
    expect(logs.mobileApp.warn).not.toHaveBeenCalled();
  });
});
