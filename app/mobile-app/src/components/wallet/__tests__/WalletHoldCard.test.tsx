import { screen } from '@testing-library/react-native';

import { WalletHoldCard } from '@/components/wallet/WalletHoldCard';
import { renderWithProviders } from '@/utils/test-utils';

describe('WalletHoldCard', () => {
  it('lists what is held and why, the account to be paid and the notes', () => {
    renderWithProviders(
      <WalletHoldCard
        testID="hold"
        title="Before you withdraw"
        view={{
          held: [{ id: 'onHold', label: 'On hold', value: '₹200.00', why: 'Awaiting review' }],
          account: { ok: true, text: 'Verified: UPI a***@upi' },
          notes: ['Paid on 20 Jun 2026'],
        }}
      />,
    );
    expect(screen.getByText('Before you withdraw')).toBeOnTheScreen();
    expect(screen.getByText('On hold')).toBeOnTheScreen();
    expect(screen.getByText('₹200.00')).toBeOnTheScreen();
    expect(screen.getByText('Awaiting review')).toBeOnTheScreen();
    expect(screen.getByTestId('hold-account')).toHaveTextContent('Verified: UPI a***@upi');
    expect(screen.getByTestId('hold-account').props.role).toBeUndefined();
    expect(screen.getByText('Paid on 20 Jun 2026')).toBeOnTheScreen();
  });

  it('warns when there is no verified account to pay', () => {
    renderWithProviders(
      <WalletHoldCard
        testID="hold"
        title="Before you withdraw"
        view={{ held: [], account: { ok: false, text: 'No verified account' }, notes: [] }}
      />,
    );
    expect(screen.getByTestId('hold-account').props.role).toBe('alert');
    expect(screen.queryByTestId('hold-onHold')).toBeNull();
  });

  it('says nothing about accounts the server did not describe', () => {
    renderWithProviders(
      <WalletHoldCard
        testID="hold"
        title="Before you withdraw"
        view={{ held: [], account: null, notes: [] }}
      />,
    );
    expect(screen.queryByTestId('hold-account')).toBeNull();
  });
});
