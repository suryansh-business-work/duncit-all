import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, useParams } from 'react-router';
import { BankCheckDetailPage, BankChecksPage } from '../../src/pages/finance';
import { sourceOptions, statusLabel, statusOptions } from '../../src/pages/finance/bank-checks-page/options';
import { renderWithProviders } from '../testkit';
import { resetTableControls, tableControls } from './mocks/table';
import { bankCheckErrorMock, bankCheckMock, makeBankCheckDetail, makeBankCheckRow } from '../mocks/bank-checks.mock';

const cellTexts = (field: string) => screen.getAllByTestId(`cell-${field}`).map((cell) => cell.textContent);

function DetailProbe() {
  const { id } = useParams();
  return <div data-testid="detail-probe">{id}</div>;
}

beforeEach(() => {
  resetTableControls();
});

describe('BankChecksPage', () => {
  it('lists every check with the account masked to its last four characters', async () => {
    tableControls.rows = [
      makeBankCheckRow(),
      makeBankCheckRow({ id: 'bc2', source: 'USER', record_label: null, user_name: 'Riya Sharma', account_holder_name: null, registered_name: null, payout_method: null, destination_last4: null, status: 'NAME_MISMATCH' }),
      makeBankCheckRow({ id: 'bc3', source: 'CLUB_ADMIN', record_label: null, user_name: null, status: 'LEGACY_STATE' }),
    ];
    renderWithProviders(<BankChecksPage />);

    expect(screen.getByRole('heading', { name: 'Bank Verification' })).toBeInTheDocument();
    expect(await screen.findByText('Aarav Events')).toBeInTheDocument();
    expect(cellTexts('destination_last4')).toEqual(['••••4321', '—', '••••4321']);
    expect(cellTexts('record_label')).toEqual(['Aarav Events', 'Riya Sharma', '—']);
    expect(cellTexts('account_holder_name')).toEqual(['Aarav Mehta', '—', 'Aarav Mehta']);
    expect(cellTexts('registered_name')).toEqual(['AARAV MEHTA', '—', 'AARAV MEHTA']);
    expect(cellTexts('payout_method')).toEqual(['BANK', '—', 'BANK']);
    expect(cellTexts('status')).toEqual(['Verified', 'Name does not match', 'LEGACY_STATE']);
    expect(cellTexts('source')).toHaveLength(3);
  });

  it('opens the check a row stands for', async () => {
    tableControls.rows = [makeBankCheckRow()];
    renderWithProviders(<BankChecksPage />, {
      path: '/bank-verification',
      entry: '/bank-verification',
      extra: <Route path="/bank-verification/:id" element={<DetailProbe />} />,
    });
    await screen.findByText('Aarav Events');
    fireEvent.click(screen.getByTestId('row-open'));
    expect(screen.getByTestId('detail-probe')).toHaveTextContent('bc1');
  });

  it('shows the empty state when no check has been sent', async () => {
    renderWithProviders(<BankChecksPage />);
    expect(await screen.findByTestId('table-empty')).toBeInTheDocument();
  });
});

describe('bank check options', () => {
  const t = (key: string) => key;

  it('offers every source and every stored status, but not the derived NOT_VERIFIED', () => {
    expect(sourceOptions(t).map((o) => o.value)).toEqual(['USER', 'HOST', 'VENUE', 'ECOMM_BRAND', 'CLUB_ADMIN']);
    const statuses = statusOptions(t).map((o) => o.value);
    expect(statuses).toContain('VERIFIED');
    expect(statuses).not.toContain('NOT_VERIFIED');
  });

  it('labels a known status and passes an unknown one through', () => {
    expect(statusLabel(t, 'VERIFIED')).toMatch(/recordCheck/);
    expect(statusLabel(t, 'SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});

describe('BankCheckDetailPage', () => {
  const mount = (mocks: Parameters<typeof renderWithProviders>[1] extends infer O ? (O extends { mocks?: infer M } ? M : never) : never) =>
    renderWithProviders(<BankCheckDetailPage />, { path: '/bank-verification/:id', entry: '/bank-verification/bc1', mocks });

  it('shows who, which account, what the bank said and the Razorpay references', async () => {
    mount([bankCheckMock(makeBankCheckDetail())]);

    expect(await screen.findByRole('heading', { name: 'Aarav Events' })).toBeInTheDocument();
    expect(screen.getAllByText('Verified').length).toBeGreaterThan(0);
    expect(screen.getByTestId('bank-check-who-card')).toHaveTextContent('aarav@duncit.com');
    expect(screen.getByTestId('bank-check-who-card')).toHaveTextContent('Finance Admin');
    expect(screen.getByTestId('bank-check-account-card')).toHaveTextContent('••••4321');
    expect(screen.getByTestId('bank-check-account-card')).toHaveTextContent('HDFC0001234');
    expect(screen.getByTestId('bank-check-result-card')).toHaveTextContent('active');
    expect(screen.getByTestId('bank-check-razorpay-card')).toHaveTextContent('fav_1');
  });

  it('dashes what the check never recorded and falls back to the owner for the title', async () => {
    mount([
      bankCheckMock(
        makeBankCheckDetail({
          record_label: null,
          destination_last4: null,
          completed_at: null,
          created_at: null,
          status: 'IN_PROGRESS',
          verification_status: 'PENDING',
        }),
      ),
    ]);
    expect(await screen.findByRole('heading', { name: 'Aarav Mehta' })).toBeInTheDocument();
    expect(screen.getByTestId('bank-check-account-card')).not.toHaveTextContent('••••');
    expect(screen.getByTestId('bank-check-result-card')).toHaveTextContent('PENDING');
  });

  it('uses the generic title when neither the record nor its owner is known, and an unknown status stays plain', async () => {
    mount([bankCheckMock(makeBankCheckDetail({ record_label: null, user_name: null, status: 'LEGACY_STATE' }))]);
    expect(await screen.findByRole('heading', { name: 'Bank check' })).toBeInTheDocument();
    expect(screen.getAllByText('LEGACY_STATE').length).toBeGreaterThan(0);
  });

  it('says so when the check does not exist', async () => {
    mount([bankCheckMock(null)]);
    // The QueryGuard stub renders nothing for a missing record (the real one shows the notFound text).
    await waitFor(() => expect(screen.queryByTestId('qg-loading')).not.toBeInTheDocument());
    expect(screen.queryByTestId('bank-check-who-card')).not.toBeInTheDocument();
  });

  it('shows a failed read', async () => {
    mount([bankCheckErrorMock()]);
    expect(await screen.findByTestId('qg-error')).toBeInTheDocument();
  });
});
