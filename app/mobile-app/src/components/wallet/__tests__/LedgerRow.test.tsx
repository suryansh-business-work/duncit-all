import { screen } from '@testing-library/react-native';
import { Text } from 'tamagui';
import type { LedgerRowView } from '@duncit/utils';

import { LedgerRow } from '@/components/wallet/LedgerRow';
import { renderWithProviders } from '@/utils/test-utils';

const view: LedgerRowView = {
  title: 'Host payout',
  subtitle: 'Sunday Jam',
  when: '13 Jun 2026',
  amount: '+₹900.00',
  credit: true,
  status: { label: 'Credited', tone: 'success' },
  reference: 'Reference: ABC123',
  lines: [
    { id: 'gross', label: 'Gross', value: '₹1000.00' },
    { id: 'net', label: 'Net', value: '₹900.00' },
  ],
  notes: ['Reason: short by one ticket'],
};

describe('LedgerRow', () => {
  it('draws every recorded part of an entry and what is added under it', () => {
    renderWithProviders(
      <LedgerRow view={view} testID="row" divided>
        <Text testID="row-extra">extra</Text>
      </LedgerRow>,
    );
    expect(screen.getByText('Host payout')).toBeOnTheScreen();
    expect(screen.getByText('Sunday Jam')).toBeOnTheScreen();
    expect(screen.getByText('13 Jun 2026')).toBeOnTheScreen();
    expect(screen.getByTestId('row-amount')).toHaveTextContent('+₹900.00');
    expect(screen.getByTestId('row-status')).toHaveTextContent('Credited');
    expect(screen.getByText('Gross')).toBeOnTheScreen();
    expect(screen.getByText('₹1000.00')).toBeOnTheScreen();
    expect(screen.getByText('Net')).toBeOnTheScreen();
    expect(screen.getByText('Reason: short by one ticket')).toBeOnTheScreen();
    expect(screen.getByTestId('row-reference')).toHaveTextContent('Reference: ABC123');
    expect(screen.getByTestId('row-extra')).toBeOnTheScreen();
  });

  it('draws nothing for the parts the server did not record', () => {
    renderWithProviders(
      <LedgerRow
        view={{
          ...view,
          subtitle: '',
          amount: '−₹500.00',
          credit: false,
          status: null,
          reference: '',
          lines: [],
          notes: [],
        }}
        testID="row"
        divided={false}
      />,
    );
    expect(screen.getByTestId('row-amount')).toHaveTextContent('−₹500.00');
    expect(screen.queryByTestId('row-status')).toBeNull();
    expect(screen.queryByTestId('row-lines')).toBeNull();
    expect(screen.queryByTestId('row-reference')).toBeNull();
    expect(screen.queryByText('Sunday Jam')).toBeNull();
  });
});
