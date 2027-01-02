import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { shareBase64File } from '@/components/public-page/publicPageRequests';
import { CommissionInvoiceButton } from '@/components/wallet/CommissionInvoiceButton';
import { CommissionInvoiceFileDocument } from '@/graphql/wallet';
import { fallbackT } from '@/i18n/fallback';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/components/public-page/publicPageRequests', () => ({ shareBase64File: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const share = shareBase64File as jest.Mock;
const file = { filename: 'invoice.pdf', mime: 'application/pdf', content_base64: 'QUJD' };
const button = 'wallet-txn-row-t1-commission-invoice';
const errorText = () => screen.queryByTestId(`${button}-error`);
const renderButton = () =>
  renderWithProviders(<CommissionInvoiceButton transactionId="t1" releaseDocId="r9" />);

beforeEach(() => {
  jest.clearAllMocks();
  request.mockResolvedValue({ commissionInvoiceFile: file });
  share.mockResolvedValue(true);
});

describe('CommissionInvoiceButton', () => {
  it('fetches the invoice of that payout and hands it to the share sheet', async () => {
    renderButton();
    expect(
      screen.getByText(fallbackT('withdraw.ledger.downloadCommissionInvoice')),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith('QUJD', 'invoice.pdf', 'application/pdf'),
    );
    expect(request).toHaveBeenCalledWith(
      CommissionInvoiceFileDocument,
      { release_doc_id: 'r9' },
      { auth: true },
    );
    await waitFor(() => expect(screen.getByTestId(button).props['aria-busy']).toBe(false));
    expect(errorText()).toBeNull();
  });

  it('says so, and logs it, when the invoice cannot be prepared', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn');
    request.mockRejectedValueOnce(new Error('not found'));
    renderButton();
    fireEvent.press(screen.getByTestId(button));
    await waitFor(() =>
      expect(errorText()).toHaveTextContent(fallbackT('withdraw.ledger.commissionInvoiceFailed')),
    );
    expect(warn).toHaveBeenCalledWith('WalletScreen', 'downloadCommissionInvoice', {
      error: expect.any(Error),
    });
    expect(share).not.toHaveBeenCalled();
  });
});
