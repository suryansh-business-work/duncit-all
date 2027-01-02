import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { shareBase64File } from '@/components/public-page/publicPageRequests';
import { PayoutStatementButton } from '@/components/wallet/PayoutStatementButton';
import { fallbackT } from '@/i18n/fallback';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/components/public-page/publicPageRequests', () => ({ shareBase64File: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const share = shareBase64File as jest.Mock;
const file = { filename: 'payout.pdf', mime: 'application/pdf', content_base64: 'QUJD' };
const button = 'wallet-txn-row-t1-statement';
const errorText = () => screen.queryByTestId(`${button}-error`);

beforeEach(() => {
  jest.clearAllMocks();
  request.mockResolvedValue({ myPayoutStatementFile: file });
  share.mockResolvedValue(true);
});

describe('PayoutStatementButton', () => {
  it('fetches the statement of that entry and hands it to the share sheet', async () => {
    renderWithProviders(<PayoutStatementButton transactionId="t1" />);
    expect(screen.getByText(fallbackT('withdraw.ledger.downloadPayout'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith('QUJD', 'payout.pdf', 'application/pdf'),
    );
    expect(request).toHaveBeenCalledWith(
      expect.anything(),
      { transaction_id: 't1' },
      { auth: true },
    );
    await waitFor(() => expect(screen.getByTestId(button).props['aria-busy']).toBe(false));
    expect(errorText()).toBeNull();
  });

  it('says so, and logs it, when the request fails — and clears that on a good retry', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn');
    request.mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<PayoutStatementButton transactionId="t1" />);
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() =>
      expect(errorText()).toHaveTextContent(fallbackT('withdraw.ledger.downloadFailed')),
    );
    expect(warn).toHaveBeenCalledWith('WalletScreen', 'downloadPayoutStatement', {
      error: expect.any(Error),
    });
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() => expect(share).toHaveBeenCalled());
    await waitFor(() => expect(errorText()).toBeNull());
  });

  it('stays usable even when logging the failure itself throws', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementationOnce(() => {
      throw new Error('logger down');
    });
    request.mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<PayoutStatementButton transactionId="t1" />);
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() => expect(warn).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId(button).props['aria-busy']).toBe(false));
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
  });

  it('says so when the phone cannot share the file', async () => {
    share.mockResolvedValue(false);
    renderWithProviders(<PayoutStatementButton transactionId="t1" />);
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() => expect(errorText()).not.toBeNull());
  });
});
