import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { CartReminderNudge } from '@/components/cart/CartReminderNudge';
import type { CartLine } from '@/stores/cart.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useBottomNavSpace', () => ({ useBottomNavSpace: () => 72 }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { vars?: Record<string, unknown> }) =>
      [key, ...Object.values(options?.vars ?? {})].join(' '),
  }),
}));

const line = (id: string, image: string) =>
  ({ pod_id: 'p1', product_id: id, variant_id: '', image_url: image }) as CartLine;

const handlers = () => ({
  onCheckout: jest.fn(),
  onHide: jest.fn(),
  onLater: jest.fn(),
  onMute: jest.fn(),
});

const mount = async (lines: CartLine[], totalCount: number) => {
  const calls = handlers();
  renderWithProviders(
    <CartReminderNudge lines={lines} totalCount={totalCount} hideMs={1000} {...calls} />,
  );
  await act(async () => undefined);
  return calls;
};

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

describe('CartReminderNudge', () => {
  it('words one product and several differently', async () => {
    await mount([line('a', '')], 1);
    expect(screen.getByText('mweb.cart.nudgeBodyOne')).toBeOnTheScreen();
    await mount([line('a', 'https://img/a.png'), line('b', 'https://img/b.png')], 4);
    expect(screen.getByText('mweb.cart.nudgeBodyMany 4')).toBeOnTheScreen();
  });

  it('answers each of its controls', async () => {
    const calls = await mount([line('a', '')], 1);
    fireEvent.press(screen.getByTestId('cart-nudge-checkout'));
    fireEvent.press(screen.getByTestId('cart-nudge-later'));
    fireEvent.press(screen.getByTestId('cart-nudge-mute'));
    fireEvent.press(screen.getByTestId('cart-nudge-close'));
    expect(calls.onCheckout).toHaveBeenCalledTimes(1);
    expect(calls.onLater).toHaveBeenCalledTimes(1);
    expect(calls.onMute).toHaveBeenCalledTimes(1);
    expect(calls.onHide).toHaveBeenCalledTimes(1);
  });
});
