/**
 * The withdraw dialog's account picker, shared by mWeb and the partners portal:
 * only verified accounts to pick from, clear states while they load, fail or are
 * missing, and a link to Verification to add or change one.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { blankWithdrawValues, type WithdrawValues } from '@duncit/forms/schemas';

const { default: PayoutAccountPicker, payoutAccountText } = await import('../src/mui/PayoutAccountPicker');
type Option = Parameters<typeof payoutAccountText>[0];

const UPI: Option = { id: 'USER:1', label: 'Asha Rao', account_holder_name: 'Asha Rao', destination_masked: 'as***@okhdfc' };
const BANK: Option = { id: 'HOST:2', label: '', account_holder_name: 'Cafe Lumen', destination_masked: 'XXXXXXXX9012 · HDFC0001234' };

const COPY: Record<string, string> = {
  'withdraw.account.label': 'Pay to',
  'withdraw.account.hint': 'Only accounts that passed the ₹1 check',
  'withdraw.account.none': 'No verified account yet',
  'withdraw.account.verify': 'Verify an account',
  'withdraw.account.change': 'Change account',
};
const t = (key: string) => COPY[key] ?? key;

function Harness(props: { accounts: Option[]; loading?: boolean; loadError?: string; fieldError?: string; onChangeAccount?: () => void; picked?: string }) {
  const { control, watch } = useForm<WithdrawValues, any, WithdrawValues>({ defaultValues: { ...blankWithdrawValues, account_id: props.picked ?? '' } });
  return (
    <>
      <PayoutAccountPicker
        control={control}
        accounts={props.accounts}
        loading={props.loading ?? false}
        loadError={props.loadError}
        fieldError={props.fieldError}
        onChangeAccount={props.onChangeAccount ?? vi.fn()}
        t={t}
        loadingLabel="Loading"
      />
      <output data-testid="picked">{watch('account_id')}</output>
    </>
  );
}

describe('payoutAccountText', () => {
  it('names an account by its label, else its holder, and where it pays', () => {
    expect(payoutAccountText(UPI)).toBe('Asha Rao · as***@okhdfc');
    expect(payoutAccountText(BANK)).toBe('Cafe Lumen · XXXXXXXX9012 · HDFC0001234');
    expect(payoutAccountText({ id: 'x', label: null, account_holder_name: 'Only Name', destination_masked: null })).toBe('Only Name');
  });
});

describe('PayoutAccountPicker', () => {
  it('lists the verified accounts and records the one picked', () => {
    render(<Harness accounts={[UPI, BANK]} picked="USER:1" />);
    expect(screen.getByText('Only accounts that passed the ₹1 check')).toBeInTheDocument();
    fireEvent.mouseDown(within(screen.getByTestId('withdraw-account')).getByRole('combobox'));
    fireEvent.click(screen.getByTestId('withdraw-account-HOST:2'));
    expect(screen.getByTestId('picked')).toHaveTextContent('HOST:2');
    expect(screen.getByTestId('withdraw-change-account')).toHaveTextContent('Change account');
    expect(screen.queryByTestId('withdraw-no-account')).not.toBeInTheDocument();
  });

  it('shows the field error in place of the hint', () => {
    render(<Harness accounts={[UPI]} picked="USER:1" fieldError="Choose the account to be paid." />);
    expect(screen.getByText('Choose the account to be paid.')).toBeInTheDocument();
    expect(screen.queryByText('Only accounts that passed the ₹1 check')).not.toBeInTheDocument();
  });

  it('shows a spinner while the accounts load, and no "none" message yet', () => {
    render(<Harness accounts={[]} loading />);
    expect(screen.getByTestId('withdraw-accounts-loading')).toHaveAttribute('aria-label', 'Loading');
    expect(screen.queryByTestId('withdraw-no-account')).not.toBeInTheDocument();
    expect(screen.queryByTestId('withdraw-account')).not.toBeInTheDocument();
  });

  it('says why the accounts could not be loaded, without claiming there are none', () => {
    render(<Harness accounts={[]} loadError="Network down" />);
    expect(screen.getByTestId('withdraw-accounts-error')).toHaveTextContent('Network down');
    expect(screen.queryByTestId('withdraw-no-account')).not.toBeInTheDocument();
  });

  it('tells a person with no verified account to verify one, and the link opens Verification', () => {
    const onChangeAccount = vi.fn();
    render(<Harness accounts={[]} onChangeAccount={onChangeAccount} />);
    expect(screen.getByTestId('withdraw-no-account')).toHaveTextContent('No verified account yet');
    const link = screen.getByTestId('withdraw-change-account');
    expect(link).toHaveTextContent('Verify an account');
    fireEvent.click(link);
    expect(onChangeAccount).toHaveBeenCalledTimes(1);
  });
});
