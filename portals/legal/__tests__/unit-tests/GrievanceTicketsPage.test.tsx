import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { notifySuccess } from '@duncit/dialogs';
import GrievanceTicketsPage from '../../src/pages/grievance/GrievanceTicketsPage';
import { renderWithProviders } from '../testkit';
import {
  grievanceStatsMock,
  makeGrievanceTicket,
  updateGrievanceStatusErrorMock,
  updateGrievanceStatusMock,
} from '../mocks';
import { __setTableRows } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock(import('@duncit/dialogs'), async (importOriginal) => ({
  ...(await importOriginal()),
  notifySuccess: vi.fn(),
}));

/**
 * The grievance queue and the one dialog that answers a grievance: what the
 * complainant wrote is read-only, the status and resolution note are the reply.
 */
const SKIPPED_SUPPORT = makeGrievanceTicket({
  id: 'grv-1',
  grievance_no: 'GRV-000123',
  status: 'RECEIVED',
  support_ticket_ref: '',
  address: '',
  acknowledged_at: null,
  redress_due_at: '2026-03-19T09:30:00.000Z',
});
const RESOLVED = makeGrievanceTicket({
  id: 'grv-2',
  grievance_no: 'GRV-000124',
  subject: 'Host was rude at the venue',
  status: 'RESOLVED',
  source: 'EMAIL',
  resolution: 'Spoke to the host; warning issued.',
  resolved_at: '2026-03-06T12:00:00.000Z',
  handled_by_name: 'Priya Sharma',
  history: [
    { __typename: 'GrievanceEvent', status: 'RECEIVED', note: '', by_name: '', at: '2026-03-04T09:30:00.000Z' },
    { __typename: 'GrievanceEvent', status: 'RESOLVED', note: 'Warning issued.', by_name: 'Priya Sharma', at: '2026-03-06T12:00:00.000Z' },
  ],
});

const renderPage = (mocks: MockedResponse[] = []) => renderWithProviders(<GrievanceTicketsPage />, { mocks });

const openRow = async (index: number) => {
  await screen.findByText('Refund for the cancelled badminton pod');
  fireEvent.click(screen.getAllByTestId('table-row')[index]);
  return screen.findByTestId('grievance-dialog');
};

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
  __setTableRows([SKIPPED_SUPPORT, RESOLVED]);
});

describe('GrievanceTicketsPage — the queue', () => {
  it('says when grievances are past their time limit, and nothing when none is', async () => {
    const { unmount } = renderPage([grievanceStatsMock(2)]);
    expect(await screen.findByText('2 grievances are past their time limit. Decide them first.')).toBeInTheDocument();
    const [late, closed] = screen.getAllByTestId('table-row');
    expect(within(late).getByText(/^Overdue since /)).toBeInTheDocument();
    expect(within(closed).queryByText(/^Overdue since /)).not.toBeInTheDocument();
    unmount();
    renderPage([grievanceStatsMock(0)]);
    await screen.findByText('Refund for the cancelled badminton pod');
    expect(screen.queryByText(/past their time limit/)).not.toBeInTheDocument();
  });

  it('names the support ticket when there is one and shows each status', async () => {
    renderPage();
    await screen.findByText('Refund for the cancelled badminton pod');
    const [skipped, resolved] = screen.getAllByTestId('table-row');

    expect(within(skipped).getByText('No ticket (none is needed)')).toBeInTheDocument();
    expect(within(skipped).getAllByText('Received').length).toBeGreaterThan(0);
    expect(within(resolved).getByText('ST-000981')).toBeInTheDocument();
    expect(within(resolved).getAllByText('Resolved').length).toBeGreaterThan(0);
    expect(within(resolved).getByText('Email')).toBeInTheDocument();
  });
});

describe('GrievanceTicketsPage — the dialog', () => {
  it('shows what the complainant wrote, with the gaps said in words', async () => {
    renderPage();
    const dialog = await openRow(0);

    expect(within(dialog).getByTestId('grievance-dialog-no')).toHaveTextContent('GRV-000123');
    expect(within(dialog).getByTestId('grievance-dialog-subject')).toHaveTextContent(
      'Refund for the cancelled badminton pod',
    );
    expect(within(dialog).getByText('Not yet: the email has not gone out')).toBeInTheDocument();
    expect(within(dialog).queryByText('History')).not.toBeInTheDocument();
    expect(within(dialog).getByText('No ticket (none is needed)')).toBeInTheDocument();
    // A blank address shows the em-dash every empty fact shows.
    expect(within(dialog).getByText('—')).toBeInTheDocument();
    expect(within(dialog).queryByText('Closed')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Handled by')).not.toBeInTheDocument();
  });

  it('shows when a closed grievance was closed and who handled it', async () => {
    renderPage();
    await screen.findByText('Refund for the cancelled badminton pod');
    const [, resolved] = screen.getAllByTestId('table-row');
    fireEvent.click(within(resolved).getByRole('button', { name: 'Open' }));
    const dialog = await screen.findByTestId('grievance-dialog');

    expect(within(dialog).getByText('Closed')).toBeInTheDocument();
    expect(within(dialog).getByText('Priya Sharma')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Answer to the complainant')).toHaveValue('Spoke to the host; warning issued.');
    const steps = within(within(dialog).getByRole('list', { name: 'History' })).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      expect.stringMatching(/^ResolvedWarning issued\.Priya Sharma · /),
      expect.stringMatching(/^Received\d/),
    ]);
  });

  it('answers a grievance and re-reads the queue', async () => {
    renderPage([updateGrievanceStatusMock(makeGrievanceTicket({ status: 'RESOLVED' }))]);
    const dialog = await openRow(0);

    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Status' }));
    fireEvent.click(screen.getByRole('option', { name: 'Resolved' }));
    // Closing emails the complainant, so it cannot go out empty.
    expect(within(dialog).getByText('Saving emails this answer to asha.rao@example.com.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('grievance-dialog-apply'));
    expect(await within(dialog).findByText('Write what was decided and why before closing it')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Answer to the complainant'), {
      target: { value: 'Refunded ₹499 to the original card.' },
    });
    fireEvent.click(within(dialog).getByTestId('grievance-dialog-apply'));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Grievance updated'));
    await waitFor(() => expect(screen.queryByTestId('grievance-dialog')).not.toBeInTheDocument());
  });

  it("keeps the dialog open with the server's reason", async () => {
    renderPage([updateGrievanceStatusErrorMock('A resolved grievance needs a resolution note')]);
    const dialog = await openRow(0);
    fireEvent.click(within(dialog).getByTestId('grievance-dialog-apply'));

    expect(await within(dialog).findByText('A resolved grievance needs a resolution note')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('closes from the icon and from the Close button', async () => {
    renderPage();
    let dialog = await openRow(0);
    fireEvent.click(within(dialog).getByTestId('grievance-dialog-close-icon'));
    await waitFor(() => expect(screen.queryByTestId('grievance-dialog')).not.toBeInTheDocument());

    dialog = await openRow(1);
    fireEvent.click(within(dialog).getByTestId('grievance-dialog-close'));
    await waitFor(() => expect(screen.queryByTestId('grievance-dialog')).not.toBeInTheDocument());
  });
});
