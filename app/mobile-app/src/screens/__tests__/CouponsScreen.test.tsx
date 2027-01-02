import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { MyCouponsDocument } from '@/graphql/coupons';
import { CouponsScreen } from '@/screens/CouponsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

let mockParams: { code?: string } | undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockCopy = Clipboard.setStringAsync as jest.Mock;

const coupon = (code: string, over: Record<string, unknown> = {}) => ({
  id: code,
  code,
  description: `${code} saver`,
  discount_pct: 10,
  min_order_amount: 0,
  valid_until: null,
  expires_in_seconds: null,
  offer_title: null,
  offer_message: null,
  ...over,
});
const offer = (code: string, seconds: number) =>
  coupon(code, {
    offer_title: `${code} offer`,
    offer_message: `${code} message`,
    expires_in_seconds: seconds,
  });
const ROWS = [
  coupon('WELCOME', {
    min_order_amount: 199,
    valid_until: '2099-01-22T10:00:00.000Z',
    expires_in_seconds: 30 * 86_400,
  }),
  offer('LATE', 7200),
  offer('SOON', 1800),
];

const order = () =>
  screen
    .getAllByTestId(/^coupon-copy-/)
    .map((node) => String(node.props.testID).replace('coupon-copy-', ''))
    .filter((code, index, all) => all.indexOf(code) === index);

beforeEach(() => {
  mockParams = undefined;
  mockRequest.mockReset();
  mockCopy.mockReset();
});

describe('CouponsScreen', () => {
  it('shows the running offers first to end on top, each counting down, then the other codes', async () => {
    mockRequest.mockResolvedValue({ myCoupons: ROWS });
    renderWithProviders(<CouponsScreen />);
    expect(screen.getByTestId('coupons-loading')).toBeTruthy();

    await screen.findByTestId('coupons-running');
    expect(mockRequest).toHaveBeenCalledWith(MyCouponsDocument, undefined, { auth: true });
    expect(order()).toEqual(['SOON', 'LATE', 'WELCOME']);
    expect(screen.getAllByTestId('coupon-countdown')).toHaveLength(2);
    expect(screen.getByTestId('coupon-SOON')).toHaveTextContent(/0:(30:00|29:5\d)/);
    expect(screen.getByTestId('coupon-SOON')).toHaveTextContent(/SOON message/);
    expect(screen.getByTestId('coupon-LATE')).toHaveTextContent(/(2:00:00|1:59:5\d)/);
    expect(screen.getByTestId('coupon-WELCOME')).toHaveTextContent(/199/);
    expect(screen.getByTestId('coupon-WELCOME')).toHaveTextContent(/2099/);
  });

  it('puts the code a notification named on top', async () => {
    mockParams = { code: 'LATE' };
    mockRequest.mockResolvedValue({ myCoupons: ROWS });
    renderWithProviders(<CouponsScreen />);

    await screen.findByTestId('coupons-running');
    expect(order()).toEqual(['LATE', 'SOON', 'WELCOME']);
  });

  it('reads again when the named code was not there yet', async () => {
    mockParams = { code: 'NEW' };
    mockRequest
      .mockResolvedValueOnce({ myCoupons: [offer('SOON', 1800)] })
      .mockResolvedValue({ myCoupons: [offer('SOON', 1800), offer('NEW', 7200)] });
    renderWithProviders(<CouponsScreen />);

    await screen.findByTestId('coupon-NEW');
    expect(order()).toEqual(['NEW', 'SOON']);
  });

  it('copies a code and says so for a moment, or says it could not', async () => {
    mockRequest.mockResolvedValue({ myCoupons: ROWS });
    mockCopy.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('denied'));
    renderWithProviders(<CouponsScreen />);

    fireEvent.press(await screen.findByTestId('coupon-copy-SOON'));
    expect(await screen.findByTestId('coupons-notice')).toHaveTextContent(/SOON/);
    expect(mockCopy).toHaveBeenCalledWith('SOON');
    await waitFor(() => expect(screen.queryByTestId('coupons-notice')).toBeNull(), {
      timeout: 4000,
    });

    fireEvent.press(screen.getByTestId('coupon-copy-LATE'));
    expect(await screen.findByTestId('coupons-notice')).not.toHaveTextContent(/LATE/);
  }, 10_000);

  it('drops a code the moment it ends', async () => {
    mockRequest.mockResolvedValue({ myCoupons: [offer('BLINK', 1)] });
    renderWithProviders(<CouponsScreen />);

    await screen.findByTestId('coupon-BLINK');
    await waitFor(() => expect(screen.queryByTestId('coupon-BLINK')).toBeNull(), {
      timeout: 4000,
    });
    expect(screen.getByTestId('coupons-empty')).toBeTruthy();
  }, 10_000);

  it('offers a retry when the codes cannot be read', async () => {
    mockRequest
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ myCoupons: [coupon('BACK')] });
    renderWithProviders(<CouponsScreen />);

    fireEvent.press(await screen.findByTestId('coupons-retry'));
    expect(await screen.findByTestId('coupon-BACK')).toBeTruthy();
    expect(screen.queryByTestId('coupons-error')).toBeNull();
  });
});
