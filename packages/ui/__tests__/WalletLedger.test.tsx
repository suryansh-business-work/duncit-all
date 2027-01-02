import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LedgerRowView, WalletHoldView } from '@duncit/utils';
import { PayoutStatementButton, WalletHoldCard, WalletLedgerRow } from '../src';

const download = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (original) => ({ ...(await original<object>()), downloadBase64File: download }));

afterEach(() => {
  cleanup();
  download.mockReset();
});

const view = (over: Partial<LedgerRowView> = {}): LedgerRowView => ({
  title: 'Host payout',
  subtitle: 'Sunset Pod',
  when: '20 Mar 2026',
  amount: '+₹900.00',
  credit: true,
  status: { label: 'Credited', tone: 'success' },
  reference: 'Reference: rel_1',
  lines: [
    { id: 'gross', label: 'Gross amount', value: '₹1000.00' },
    { id: 'net', label: 'Net credited', value: '₹900.00' },
  ],
  notes: ['Reason: held'],
  ...over,
});

describe('WalletLedgerRow', () => {
  it('draws everything the view carries, and what the surface adds', () => {
    render(
      <WalletLedgerRow testId="row" view={view()} icon={<span>icon</span>}>
        <span>extra</span>
      </WalletLedgerRow>,
    );
    const row = screen.getByTestId('row');
    for (const text of ['Host payout', 'Sunset Pod', '20 Mar 2026', '+₹900.00', 'Credited', 'Reason: held', 'icon', 'extra']) {
      expect(within(row).getByText(text)).toBeTruthy();
    }
    expect(screen.getByTestId('row-lines').textContent).toBe('Gross amount₹1000.00Net credited₹900.00');
    expect(screen.getByTestId('row-reference').textContent).toBe('Reference: rel_1');
  });

  it('leaves out what is empty', () => {
    render(
      <WalletLedgerRow testId="row" view={view({ subtitle: '', status: null, reference: '', lines: [], notes: [], credit: false })} />,
    );
    expect(screen.queryByTestId('row-lines')).toBeNull();
    expect(screen.queryByTestId('row-reference')).toBeNull();
    expect(screen.queryByText('Sunset Pod')).toBeNull();
    expect(screen.queryByText('Credited')).toBeNull();
  });
});

describe('WalletHoldCard', () => {
  const hold = (over: Partial<WalletHoldView> = {}): WalletHoldView => ({
    held: [{ id: 'onHold', label: 'On hold', value: '₹100.00', why: 'Not yet paid' }],
    account: { ok: true, text: 'Verified' },
    notes: ['Next payout soon'],
    ...over,
  });

  it('states what is held and why, and the account', () => {
    render(<WalletHoldCard testId="hold" title="Money on the way" view={hold()} />);
    expect(screen.getByTestId('hold-onHold').textContent).toBe('On hold₹100.00Not yet paid');
    expect(screen.getByTestId('hold-account').className).toContain('Success');
    expect(screen.getByText('Next payout soon')).toBeTruthy();
  });

  it('warns about a missing account, and shows none when unknown', () => {
    const { rerender } = render(<WalletHoldCard testId="hold" title="t" view={hold({ account: { ok: false, text: 'None' } })} />);
    expect(screen.getByTestId('hold-account').className).toContain('Warning');
    rerender(<WalletHoldCard testId="hold" title="t" view={hold({ account: null })} />);
    expect(screen.queryByTestId('hold-account')).toBeNull();
  });
});

describe('PayoutStatementButton', () => {
  const mount = (fetchFile: () => Promise<{ content_base64: string; filename: string; mime: string } | null>) => {
    const onError = vi.fn();
    render(<PayoutStatementButton testId="dl" label="Download" failedLabel="Failed" fetchFile={fetchFile} onError={onError} />);
    fireEvent.click(screen.getByTestId('dl'));
    return onError;
  };

  it('saves the file the server answers', async () => {
    const onError = mount(async () => ({ content_base64: 'JVBE', filename: 'payout-rel_1.pdf', mime: 'application/pdf' }));
    await waitFor(() => expect(download).toHaveBeenCalledWith('JVBE', 'payout-rel_1.pdf', 'application/pdf'));
    expect(onError).not.toHaveBeenCalled();
    expect(screen.queryByTestId('dl-error')).toBeNull();
  });

  it('says so and hands the error to the surface when no file comes back', async () => {
    const onError = mount(async () => null);
    expect((await screen.findByTestId('dl-error')).textContent).toBe('Failed');
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
    expect(download).not.toHaveBeenCalled();
  });
});
