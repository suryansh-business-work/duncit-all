import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { notifySuccess } from '@duncit/dialogs';
import HealthAppealsPage from '../../src/pages/health-appeals';
import { renderWithProviders } from '../testkit';
import {
  decideHealthAppealErrorMock,
  decideHealthAppealMock,
  makeHealthAppeal,
} from '../mocks/health-appeal.mock';
import { __setTableRows } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock(import('@duncit/dialogs'), async (importOriginal) => ({
  ...(await importOriginal()),
  notifySuccess: vi.fn(),
}));

/**
 * Legal > Account Health Appeals: the queue of appealed deductions and the
 * dialog that confirms a verdict before it reaches the person.
 */
const PENDING = makeHealthAppeal();
const DECIDED_VENUE = makeHealthAppeal({
  id: 'apl-2',
  appeal_no: 'APL-000124',
  subject_type: 'VENUE',
  subject_label: 'Courtside Cafe',
  reason: 'INCORRECT',
  status: 'DENIED',
  decided_by_name: 'Priya Sharma',
});

const renderPage = (mocks: MockedResponse[] = []) => renderWithProviders(<HealthAppealsPage />, { mocks });

const openVerdict = async (verdict: 'accept' | 'deny', id = 'apl-1') => {
  fireEvent.click(await screen.findByTestId(`appeal-${verdict}-${id}`));
  return screen.findByTestId('appeal-decision-dialog');
};

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
  __setTableRows([PENDING, DECIDED_VENUE]);
});

describe('HealthAppealsPage — the queue', () => {
  it('shows each appeal with its account type, reason and status', async () => {
    renderPage();
    expect(screen.getByText('Account Health Appeals')).toBeInTheDocument();
    await screen.findByText('Courtside Cafe');
    const [pending, decided] = screen.getAllByTestId('table-row');

    expect(within(pending).getAllByText('APL-000123').length).toBeGreaterThan(0);
    expect(within(pending).getAllByText('Account').length).toBeGreaterThan(0);
    expect(within(pending).getAllByText('It won’t happen again').length).toBeGreaterThan(0);
    expect(within(pending).getAllByText('Appeal pending').length).toBeGreaterThan(0);
    expect(within(decided).getAllByText('Venue').length).toBeGreaterThan(0);
    expect(within(decided).getAllByText('This is a mistake').length).toBeGreaterThan(0);
    expect(within(decided).getAllByText('Appeal not accepted').length).toBeGreaterThan(0);
    expect(within(decided).getByText('Priya Sharma')).toBeInTheDocument();
  });

  it('offers the verdict only on a pending appeal, named for a screen reader', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Accept APL-000123' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Deny APL-000123' })).toBeEnabled();
    expect(screen.getByTestId('appeal-accept-apl-2')).toBeDisabled();
    expect(screen.getByTestId('appeal-deny-apl-2')).toBeDisabled();
  });

  it('says so when nobody has appealed', async () => {
    __setTableRows([]);
    renderPage();
    expect(await screen.findByText('No appeals yet.')).toBeInTheDocument();
  });

  it('keeps the dialog closed until a verdict is picked', async () => {
    renderPage();
    await screen.findByText('Courtside Cafe');
    expect(screen.queryByTestId('appeal-decision-dialog')).not.toBeInTheDocument();
  });
});

describe('HealthAppealsPage — accepting', () => {
  it('shows the deduction and what they said before anything is applied', async () => {
    renderPage();
    const dialog = await openVerdict('accept');

    expect(within(dialog).getByText('Accept this appeal?')).toBeInTheDocument();
    expect(within(dialog).getByText('APL-000123 · Asha Rao')).toBeInTheDocument();
    expect(within(dialog).getByTestId('appeal-decision-warning')).toHaveTextContent(
      'The deduction is lifted and the points go back on their health score.',
    );
    expect(within(dialog).getByText('-10')).toBeInTheDocument();
    expect(within(dialog).getByText('Cancelled a pod within 2 hours')).toBeInTheDocument();
    expect(within(dialog).getByText('My flight was delayed; I told the host first.')).toBeInTheDocument();
    expect(within(dialog).getByTestId('appeal-decision-note')).not.toBeRequired();
  });

  it('accepts without a note, toasts and re-reads the queue', async () => {
    renderPage([decideHealthAppealMock('ACCEPT', { id: 'apl-1', note: '' })]);
    const dialog = await openVerdict('accept');
    __setTableRows([makeHealthAppeal({ status: 'ACCEPTED' }), DECIDED_VENUE]);
    fireEvent.click(within(dialog).getByTestId('appeal-decision-confirm'));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Appeal accepted'));
    await waitFor(() => expect(screen.queryByTestId('appeal-decision-dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('appeal-accept-apl-1')).toBeDisabled());
  });

  it('falls back to its own line when the server gives no reason', async () => {
    renderPage([decideHealthAppealErrorMock('ACCEPT', '')]);
    const dialog = await openVerdict('accept');
    fireEvent.click(within(dialog).getByTestId('appeal-decision-confirm'));

    expect(await within(dialog).findByTestId('appeal-decision-error')).toHaveTextContent(
      'Could not update this appeal',
    );
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('closes from Cancel without applying anything', async () => {
    renderPage();
    const dialog = await openVerdict('accept');
    fireEvent.click(within(dialog).getByTestId('appeal-decision-cancel'));

    await waitFor(() => expect(screen.queryByTestId('appeal-decision-dialog')).not.toBeInTheDocument());
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe('HealthAppealsPage — denying', () => {
  it('refuses a denial without the reason they will read', async () => {
    renderPage();
    const dialog = await openVerdict('deny');
    expect(within(dialog).getByText('Deny this appeal?')).toBeInTheDocument();
    expect(within(dialog).getByTestId('appeal-decision-note')).toBeRequired();

    fireEvent.change(within(dialog).getByTestId('appeal-decision-note'), { target: { value: '   ' } });
    fireEvent.click(within(dialog).getByTestId('appeal-decision-confirm'));

    expect(
      await within(dialog).findByText('Say why the appeal is denied — they will read this'),
    ).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('denies with the trimmed note and toasts', async () => {
    renderPage([decideHealthAppealMock('DENY', { id: 'apl-1', note: 'Third late cancel this month.' })]);
    const dialog = await openVerdict('deny');
    fireEvent.change(within(dialog).getByTestId('appeal-decision-note'), {
      target: { value: '  Third late cancel this month.  ' },
    });
    fireEvent.click(within(dialog).getByTestId('appeal-decision-confirm'));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Appeal denied'));
    await waitFor(() => expect(screen.queryByTestId('appeal-decision-dialog')).not.toBeInTheDocument());
  });

  it("keeps the dialog open with the server's reason", async () => {
    renderPage([decideHealthAppealErrorMock('DENY', 'This appeal was already decided')]);
    const dialog = await openVerdict('deny');
    fireEvent.change(within(dialog).getByTestId('appeal-decision-note'), { target: { value: 'No.' } });
    fireEvent.click(within(dialog).getByTestId('appeal-decision-confirm'));

    expect(await within(dialog).findByText('This appeal was already decided')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe('HealthAppealsPage — gaps in the record', () => {
  it('shows a dash for a blank account label, remark or message', async () => {
    __setTableRows([makeHealthAppeal({ subject_label: '', remark: '', message: '' })]);
    renderPage();
    const dialog = await openVerdict('accept');

    expect(within(dialog).getByText('APL-000123 · —')).toBeInTheDocument();
    expect(within(dialog).getAllByText('—')).toHaveLength(2);
  });
});
