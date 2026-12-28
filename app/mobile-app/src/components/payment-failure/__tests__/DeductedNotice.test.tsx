import { act, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { DeductedNotice } from '@/components/payment-failure/DeductedNotice';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const request = graphqlRequest as jest.Mock;
const days = (refund_processing_days: number) => ({
  publicFinanceSettings: { refund_processing_days },
});

afterEach(() => jest.restoreAllMocks());

describe('DeductedNotice', () => {
  it.each([
    [9, /within 9 days\./],
    [1, /within 1 day\./],
  ])('gives the refund time Finance has set: %s', async (count, text) => {
    request.mockResolvedValue(days(count));
    renderWithProviders(<DeductedNotice />);
    expect(await screen.findByText(text)).toBeOnTheScreen();
  });

  it('promises no time when it cannot be read', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    request.mockRejectedValue(new Error('offline'));
    renderWithProviders(<DeductedNotice />);
    await act(async () => undefined);
    expect(screen.getByTestId('payment-deducted-notice')).not.toHaveTextContent(/\d/);
    expect(warn).toHaveBeenCalledWith('DeductedNotice', 'load', { error: expect.any(Error) });
  });

  it('leaves a closed dialog alone', async () => {
    let finish: (value: unknown) => void = () => undefined;
    request.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const view = renderWithProviders(<DeductedNotice />);
    view.unmount();
    await act(async () => finish(days(9)));
    expect(view.toJSON()).toBeNull();
  });
});
