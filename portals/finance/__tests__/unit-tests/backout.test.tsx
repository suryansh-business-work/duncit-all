import { describe, expect, it, beforeEach, vi } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import BackoutRefundPage, { BackoutRefundDetailPage } from '../../src/pages/finance/backout-refund-page';
import RefundBreakupDialog from '../../src/pages/finance/backout-refund-page/RefundBreakupDialog';
import RefundPartAccordion from '../../src/pages/finance/backout-refund-page/RefundPartAccordion';
import type { RefundSection } from '../../src/pages/finance/backout-refund-page/refundParts';
import { notifyError, notifySuccess } from './mocks/dialogs';
import { resetTableControls, tableControls } from './mocks/table';
import { renderWithProviders } from '../testkit';
import {
  backoutDetailLoadingMock,
  backoutDetailMock,
  backoutFinanceSettingsErrorMock,
  backoutFinanceSettingsMock,
  makeAnonymousBackoutRow,
  makeBackoutDetail,
  makeBackoutRow,
  makeDetailPod,
  type BackoutRowMock,
  processBackoutRefundMock,
  processBackoutRefundErrorMock,
} from '../mocks/backout.mock';

const rowFull = makeBackoutRow();

/** The CASH-part mutation answering with `processBackoutRefund` replaced. */
const processAnswering = (processBackoutRefund: Record<string, unknown> | null): MockedResponse => ({
  ...processBackoutRefundMock(),
  result: { data: { processBackoutRefund } },
});

/** The success mock's processed row, for overriding what the server echoes. */
const processedRow = () =>
  (processBackoutRefundMock().result as { data: { processBackoutRefund: Record<string, unknown> } }).data
    .processBackoutRefund;

beforeEach(() => {
  resetTableControls();
  (notifySuccess as unknown as { mockClear: () => void }).mockClear();
  (notifyError as unknown as { mockClear: () => void }).mockClear();
});

describe('BackoutRefundPage', () => {
  it('shows an error alert when the settings query fails', async () => {
    renderWithProviders(<BackoutRefundPage />, { path: '/', mocks: [backoutFinanceSettingsErrorMock()] });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('lists Backout ID + Status and processes a refund for a Spot Filled row', async () => {
    tableControls.rows = [rowFull];
    renderWithProviders(<BackoutRefundPage />, {
      path: '/',
      mocks: [backoutFinanceSettingsMock(), processBackoutRefundMock()],
    });

    await waitFor(() => expect(screen.getByText('Yoga')).toBeInTheDocument());
    expect(screen.getByText('DUN-BKO-000001')).toBeInTheDocument();
    expect(screen.getByText('Spot Filled')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /process refund/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Riya — Backout DUN-BKO-000001/)).toBeInTheDocument();
    // A Razorpay-only booking: one payment method, one box, processed on its own.
    expect(within(dialog).getAllByText('Razorpay').length).toBeGreaterThan(0);
    fireEvent.click(within(dialog).getByTestId('refund-part-cash-action'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Refund processed'));
  });

  it('keeps the dialog open on the updated row while another part is still pending', async () => {
    const split: Partial<BackoutRowMock> = { refund_parts: ['CASH', 'COINS'], coins_paid: 40, coins_refunded: 36 };
    tableControls.rows = [makeBackoutRow({ ...split, pending_refund_parts: ['CASH', 'COINS'] })];
    renderWithProviders(<BackoutRefundPage />, {
      path: '/',
      mocks: [
        backoutFinanceSettingsMock(),
        processAnswering({
          ...processedRow(),
          ...split,
          refund_processed_at: null,
          refund_status: 'PENDING',
          pending_refund_parts: ['COINS'],
        }),
      ],
    });

    fireEvent.click(await screen.findByRole('button', { name: /process refund/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByTestId('refund-part-cash-action'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Refund part processed'));

    // The cash box is now done; the coins box still waits on its own action.
    await waitFor(() => expect(within(dialog).queryByTestId('refund-part-cash-action')).not.toBeInTheDocument());
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(within(dialog).getByTestId('refund-part-coins-action')).toBeEnabled();
    expect(within(within(dialog).getByTestId('refund-part-coins')).getByText('Pending')).toBeInTheDocument();
  });

  it('treats an empty mutation answer as the refund being finished', async () => {
    tableControls.rows = [rowFull];
    renderWithProviders(<BackoutRefundPage />, {
      path: '/',
      mocks: [backoutFinanceSettingsMock(), processAnswering(null)],
    });

    fireEvent.click(await screen.findByRole('button', { name: /process refund/i }));
    fireEvent.click(await screen.findByTestId('refund-part-cash-action'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Refund processed'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('surfaces a mutation failure inside an error toast', async () => {
    tableControls.rows = [rowFull];
    renderWithProviders(<BackoutRefundPage />, {
      path: '/',
      mocks: [backoutFinanceSettingsMock(), processBackoutRefundErrorMock()],
    });

    fireEvent.click(await screen.findByRole('button', { name: /process refund/i }));
    fireEvent.click(await screen.findByTestId('refund-part-cash-action'));
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('hides the Refund action for in-process/cancelled/processed rows', async () => {
    tableControls.rows = [
      makeAnonymousBackoutRow(), // IN_PROCESS, free
      makeBackoutRow({
        id: 'b3',
        backout_no: 'DUN-BKO-000003',
        backout_status: 'CANCELLED',
        replacement_confirmed: false,
        refund_status: 'NONE',
      }),
      makeBackoutRow({
        id: 'b4',
        backout_no: 'DUN-BKO-000004',
        refund_processed_at: '2024-01-04T10:00:00Z',
        refund_status: 'PROCESSED',
      }),
    ];
    renderWithProviders(<BackoutRefundPage />, { path: '/', mocks: [backoutFinanceSettingsMock()] });

    await waitFor(() => expect(screen.getByText('Backout In Process')).toBeInTheDocument());
    expect(screen.getByText('Backout Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /process refund/i })).not.toBeInTheDocument();
  });

  it('shows the "this member" fallback for an anonymous eligible row and closes', async () => {
    tableControls.rows = [makeBackoutRow({ user_name: null })];
    renderWithProviders(<BackoutRefundPage />, { path: '/', mocks: [backoutFinanceSettingsMock()] });

    fireEvent.click(await screen.findByRole('button', { name: /process refund/i }));
    // The breakup dialog names the member inside its "Refund for …" line.
    expect(await screen.findByText(/this member/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^close$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('disables the dialog actions while the refund is processing', () => {
    renderWithProviders(
      <RefundBreakupDialog
        refundFor={rowFull}
        sym="₹"
        deductionPct={10}
        busy
        onClose={() => undefined}
        onConfirm={() => undefined}
      />,
      { path: '/', mocks: [] },
    );
    // Every part's action reads Processing… and nothing can be pressed, Close included.
    const processing = screen.getAllByRole('button', { name: /processing…/i });
    expect(processing.length).toBeGreaterThan(0);
    for (const button of processing) expect(button).toBeDisabled();
    expect(screen.getByRole('button', { name: /^close$/i })).toBeDisabled();
  });

  it('navigates to a row detail', async () => {
    tableControls.rows = [rowFull];
    renderWithProviders(<BackoutRefundPage />, {
      path: '/',
      mocks: [backoutFinanceSettingsMock()],
      extra: <Route path="/backout-refunds/:id" element={<div data-testid="detail-probe">detail</div>} />,
    });
    await waitFor(() => expect(screen.getByText('Yoga')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('row-open'));
    expect(screen.getByTestId('detail-probe')).toBeInTheDocument();
  });
});

describe('RefundPartAccordion', () => {
  const section = (over: Partial<RefundSection> = {}): RefundSection => ({
    part: 'EARN_REVOKE',
    title: 'Earned coins revoked',
    summary: '- 18',
    lines: [
      { key: 'earn-share', label: 'Coins earned', value: '20' },
      { key: 'earn-revoke', label: 'Coins to revoke', value: '18', bold: true },
    ],
    processedAt: null,
    blockedReason: null,
    ...over,
  });

  it('offers Revoke coins for a pending revocation and passes its part back', () => {
    const onProcess = vi.fn();
    renderWithProviders(<RefundPartAccordion section={section()} busy={false} onProcess={onProcess} />);
    const box = screen.getByTestId('refund-part-earn-revoke');
    expect(within(box).getByText('Earned coins revoked')).toBeInTheDocument();
    expect(within(box).getByText('Coins to revoke')).toBeInTheDocument();
    expect(within(box).getByText('Pending').closest('.MuiChip-root')).toHaveClass('MuiChip-colorWarning');
    expect(within(box).queryByRole('alert')).not.toBeInTheDocument();

    const action = screen.getByTestId('refund-part-earn-revoke-action');
    expect(action).toHaveTextContent('Revoke coins');
    fireEvent.click(action);
    expect(onProcess).toHaveBeenCalledWith('EARN_REVOKE');
  });

  it('explains and blocks a pending part that has to wait', () => {
    renderWithProviders(
      <RefundPartAccordion
        section={section({ blockedReason: 'Refund the Duncit Coins first.' })}
        busy={false}
        onProcess={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Refund the Duncit Coins first.');
    expect(screen.getByTestId('refund-part-earn-revoke-action')).toBeDisabled();
  });

  it('shows a processed part as done, with no action and no blocking note', () => {
    renderWithProviders(
      <RefundPartAccordion
        section={section({ processedAt: '2024-01-04T10:00:00Z', blockedReason: 'stale reason' })}
        busy={false}
        onProcess={vi.fn()}
      />,
    );
    expect(screen.getByText(/^Processed /).closest('.MuiChip-root')).toHaveClass('MuiChip-colorSuccess');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByTestId('refund-part-earn-revoke-action')).not.toBeInTheDocument();
  });
});

describe('BackoutRefundDetailPage', () => {
  const mount = (mock: ReturnType<typeof backoutDetailMock>) =>
    renderWithProviders(<BackoutRefundDetailPage />, {
      path: '/backout-refunds/:id',
      entry: '/backout-refunds/b1',
      mocks: [mock],
      extra: <Route path="/backout-refunds" element={<div data-testid="list-probe">list</div>} />,
    });

  it('shows the loading guard', () => {
    mount(backoutDetailLoadingMock());
    expect(screen.getByTestId('qg-loading')).toBeInTheDocument();
  });

  it('renders the detail with timeline, attempts and replacement cards', async () => {
    mount(backoutDetailMock());
    expect(await screen.findByRole('heading', { name: 'Yoga' })).toBeInTheDocument();
    expect(screen.getByAltText('Yoga')).toBeInTheDocument();
    expect(screen.getByText('Asha, Ravi')).toBeInTheDocument();
    expect(screen.getByText('Yoga Club')).toBeInTheDocument();

    // Backout Attempts x / n + Replacement Confirmed? cards.
    expect(screen.getByTestId('backout-attempts-metric')).toHaveTextContent('1 / 3');
    expect(screen.getByTestId('replacement-confirmed-metric')).toHaveTextContent('Yes');

    // Member card — the contact details Finance needs to action the refund.
    expect(screen.getByText('+91 9876543210')).toBeInTheDocument();
    expect(screen.getByText('u1')).toBeInTheDocument();

    // The day Finance must pay it by.
    expect(screen.getByText('Refund due by').parentElement).toHaveTextContent(/2024/);

    // Replacement card — who closed this Backout.
    expect(screen.getByText('Priya')).toBeInTheDocument();
    expect(screen.getByText('priya@x.com')).toBeInTheDocument();
    expect(screen.getByText('u2')).toBeInTheDocument();

    // The timeline is the WHOLE booking, drawn by the shared component so a
    // Finance reader and the member on Pod History see one story — not this
    // request's own flat strip of events, which could not say what followed
    // from what.
    expect(screen.getByText('Pod Joined')).toBeInTheDocument();
    expect(screen.getByText('Pod Backout Requested')).toBeInTheDocument();
    // "Spot Filled" is also this request's own status chip, so the timeline's
    // step is picked out by its heading.
    expect(screen.getByText('Spot Filled', { selector: 'h6' })).toBeInTheDocument();
    expect(screen.getByText('Spot Filled', { selector: '[data-testid="status-chip"]' })).toBeInTheDocument();
    // The DUN-BKO id is what ties this branch to the row Finance opened it
    // from, so it is marked on the request being looked at.
    expect(screen.getAllByText('DUN-BKO-000001').length).toBeGreaterThan(1);

    fireEvent.click(screen.getByRole('button', { name: /back to backout refunds/i }));
    expect(screen.getByTestId('list-probe')).toBeInTheDocument();
  });

  it('shows No replacement + an empty timeline for an in-process request', async () => {
    mount(
      backoutDetailMock(
        makeBackoutDetail({
          backout_status: 'IN_PROCESS',
          replacement_confirmed: false,
          replacement_user_id: null,
          replacement_user_name: null,
          replacement_user_email: null,
          user_phone: null,
          refund_amount: null,
          events: [],
          // The booking this refund came off is gone — a request whose pod row
          // was purged still has to open, and say why there is no timeline.
          participation: null,
        }),
      ),
    );
    expect(await screen.findByTestId('replacement-confirmed-metric')).toHaveTextContent('No');
    expect(
      screen.getByText('The booking behind this request is no longer on file.'),
    ).toBeInTheDocument();
    // An open request has no replacement yet, and this member has no phone.
    expect(screen.queryByText('Priya')).not.toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4);
  });

  it('renders a pod with an image but all other fields null', async () => {
    mount(
      backoutDetailMock(
        makeBackoutDetail({
          user_name: null,
          user_email: null,
          payment_amount: null,
          payment_currency: null,
          payment_status: null,
          payment_id: null,
          pod: makeDetailPod({
            pod_title: null,
            club_slug: null,
            host_names: [],
            venue_id: null,
            club: null,
            pod_images_and_videos: [{ __typename: 'PodMedia', url: 'https://img/x.jpg', type: 'IMAGE' }],
          }),
        }),
      ),
    );
    expect(await screen.findByAltText('Pod')).toBeInTheDocument();
  });

  it('renders the detail when the pod is missing entirely', async () => {
    mount(backoutDetailMock(makeBackoutDetail({ user_email: null, pod: null })));
    expect(await screen.findByText('Backout refund')).toBeInTheDocument();
  });

  it('renders nothing when the request is not found', async () => {
    mount(backoutDetailMock(null));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /back to backout refunds/i })).not.toBeInTheDocument(),
    );
  });
});
