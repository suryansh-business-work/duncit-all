import { StyleSheet } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { StatementDialog } from '@/components/wallet/StatementDialog';
import { useWalletStatement } from '@/hooks/useWalletStatement';
import { fallbackT } from '@/i18n/fallback';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useWalletStatement', () => ({
  STATEMENT_SHARING_UNAVAILABLE: 'STATEMENT_SHARING_UNAVAILABLE',
  useWalletStatement: jest.fn(),
}));

const download = jest.fn();

beforeEach(() => {
  download.mockReset().mockResolvedValue({
    filename: 'statement.pdf',
    mime: 'application/pdf',
    content_base64: 'QUJD',
    transaction_count: 2,
  });
  (useWalletStatement as jest.Mock).mockReturnValue({ download, busy: false });
});

describe('StatementDialog', () => {
  it('sets From and To side by side for a custom period', () => {
    renderWithProviders(<StatementDialog onClose={jest.fn()} />);
    expect(screen.queryByTestId('statement-custom-days')).toBeNull();

    fireEvent.press(screen.getByTestId('statement-preset-CUSTOM'));

    const row = screen.getByTestId('statement-custom-days');
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
    expect(
      within(row).getAllByText(fallbackT('withdraw.statement.fromLabel')).length,
    ).toBeGreaterThan(0);
    expect(
      within(row).getAllByText(fallbackT('withdraw.statement.toLabel')).length,
    ).toBeGreaterThan(0);
  });

  it('downloads this month from its own button and says so', async () => {
    renderWithProviders(<StatementDialog onClose={jest.fn()} />);
    const submit = screen.getByTestId('statement-submit');
    expect(submit).toHaveTextContent(fallbackT('withdraw.statement.download'), { exact: false });

    fireEvent.press(submit);

    await waitFor(() => expect(screen.getByTestId('statement-done')).toBeOnTheScreen());
    expect(download).toHaveBeenCalledWith(expect.objectContaining({ format: 'PDF' }));
  });
});
