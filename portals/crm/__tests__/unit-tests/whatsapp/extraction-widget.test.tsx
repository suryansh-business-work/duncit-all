import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { NotifyHost } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { ExtractionProvider, ExtractionWidget, useExtraction } from '@/pages/tools/whatsapp/extraction';
import { WA_CANCEL_EXTRACTION, WA_EXTRACTION, WA_START_EXTRACTION, type WaExtraction } from '@/pages/tools/whatsapp/whatsappQueries';
import { clearToken, setToken } from '@/lib/session';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { extractionJob } from './fixtures';

const jobMock = (job: WaExtraction | null, uses = 1): MockedResponse => ({
  request: { query: WA_EXTRACTION },
  result: { data: { waExtraction: job } },
  maxUsageCount: uses,
});

/** A consumer registering its completion callback the way the context's contract describes. */
function DoneListener({ onFinish }: Readonly<{ onFinish: () => void }>) {
  const { setOnDone } = useExtraction();
  useEffect(() => {
    setOnDone(onFinish);
  }, [setOnDone, onFinish]);
  return null;
}

/** Drives the context the way the WhatsApp browser does, and prints what it exposes. */
function Controls({ onSettled }: Readonly<{ onSettled: (action: string) => void }>) {
  const { job, open, start, cancel } = useExtraction();
  const settle = (action: string) => () => onSettled(action);
  return (
    <div>
      <output data-testid="extraction-state">{`${job?.status ?? 'none'}|${open ? 'open' : 'closed'}`}</output>
      <button type="button" onClick={() => start().then(settle('start'))}>
        start
      </button>
      <button type="button" onClick={() => start(true).then(settle('startWithMessages'))}>
        start with messages
      </button>
      <button type="button" onClick={() => cancel().then(settle('cancel'))}>
        cancel
      </button>
    </div>
  );
}

/** Reads the hook with no provider above it. */
function Orphan() {
  useExtraction();
  return null;
}

const renderWidget = (mocks: MockedResponse[], onFinish?: () => void) =>
  renderWithApollo(
    <ExtractionProvider>
      <ExtractionWidget />
      {onFinish ? <DoneListener onFinish={onFinish} /> : null}
    </ExtractionProvider>,
    mocks,
  );

beforeEach(() => {
  setToken('fixture-session');
});

afterEach(() => {
  clearToken();
  vi.restoreAllMocks();
});

describe('ExtractionWidget', () => {
  it('renders nothing while signed out, because the job is never asked for', () => {
    clearToken();
    const { container } = renderWidget([]);
    expect(container.querySelector('.MuiChip-root')).toBeNull();
    expect(screen.queryByText(/Extract/)).toBeNull();
  });

  it('floats a running job as a chip with an indeterminate start, then expands it', async () => {
    renderWidget([jobMock(extractionJob({ status: 'RUNNING', total: 0 }), 5)]);

    fireEvent.click(await screen.findByText('Extracting 0%'));

    expect(screen.getByText('Extracting data…')).toBeInTheDocument();
    expect(screen.getByText('0 / … contacts (0%)')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByText('Memberships: 0')).toBeInTheDocument();
    expect(screen.queryByText(/New leads/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Minimize' }));
    expect(await screen.findByText('Extracting 0%')).toBeInTheDocument();
  });

  it('shows real progress once the contact total is known, with a full summary on demand', async () => {
    renderWidget([
      jobMock(
        extractionJob({ status: 'RUNNING', total: 200, processed: 50, valid: 40, members: 310, hidden: 6, named: 33, already_leads: 21, duncit_users: 9, communities: 3, groups: 12 }),
        5,
      ),
    ]);

    fireEvent.click(await screen.findByText('Extracting 25%'));
    expect(screen.getByText('50 / 200 contacts (25%)')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    for (const chip of ['Memberships: 310', 'Named: 33', 'Hidden: 6', 'Already leads: 21', 'On Duncit: 9']) {
      expect(screen.getByText(chip)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    const summary = within(await screen.findByRole('dialog', { name: 'Extraction summary' }));
    expect(summary.getByText('50 / 200')).toBeInTheDocument();
    const value = (label: string) => summary.getByText(label).nextElementSibling?.textContent;
    expect(value('Status')).toBe('Extracting data…');
    expect(value('Group memberships')).toBe('310');
    expect(value('With a number')).toBe('40');
    expect(value('Number hidden by WhatsApp')).toBe('6');
    expect(value('With a name')).toBe('33');
    expect(value('Already leads')).toBe('21');
    expect(value('Already on Duncit')).toBe('9');
    expect(summary.getByText(/Extracting never creates leads/)).toBeInTheDocument();
    expect(summary.queryByRole('alert')).toBeNull();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says which of several accounts it is reading', async () => {
    renderWidget([jobMock(extractionJob({ total: 40, processed: 10, account_phone: '919800000002', accounts_total: 2, accounts_done: 1 }), Number.POSITIVE_INFINITY)]);
    fireEvent.click(await screen.findByRole('button', { name: /Extracting/ }));
    expect(await screen.findByText('Reading +919800000002, 2 of 2')).toBeInTheDocument();
  });

  it('does not count the accounts when it reads one', async () => {
    renderWidget([jobMock(extractionJob({ total: 40, processed: 10, account_phone: '919800000002' }), Number.POSITIVE_INFINITY)]);
    fireEvent.click(await screen.findByRole('button', { name: /Extracting/ }));
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText(/^Reading /)).toBeNull();
  });

  it('cancels a running job and shows the cancelled state', async () => {
    const cancelled = extractionJob({ status: 'CANCELLED', total: 200, processed: 80 });
    renderWidget([
      jobMock(extractionJob({ status: 'RUNNING', total: 200, processed: 50 })),
      { request: { query: WA_CANCEL_EXTRACTION }, result: { data: { waCancelExtraction: cancelled } } },
      jobMock(cancelled, 5),
    ]);

    fireEvent.click(await screen.findByText('Extracting 25%'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel extraction' }));

    expect(await screen.findByText('Extraction cancelled')).toBeInTheDocument();
    expect(screen.getByText('80 contacts processed')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('logs a cancel whose follow-up refresh fails instead of crashing', async () => {
    const logError = vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    renderWidget([
      jobMock(extractionJob({ status: 'RUNNING', total: 10, processed: 1 })),
      { request: { query: WA_CANCEL_EXTRACTION }, error: new Error('Gateway went away') },
      { request: { query: WA_EXTRACTION }, error: new Error('Gateway went away') },
    ]);

    fireEvent.click(await screen.findByText('Extracting 10%'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel extraction' }));

    await waitFor(() =>
      expect(logError).toHaveBeenCalledWith(
        'ExtractionWidget',
        'cancel',
        expect.objectContaining({ msg: 'Failed to cancel extraction', jobId: 'job-1' }),
      ),
    );
  });

  it('reports a finished job once to the registered listener and can be dismissed', async () => {
    const onFinish = vi.fn();
    renderWidget([jobMock(extractionJob({ status: 'DONE', total: 20, processed: 20, named: 7 }), 5)], onFinish);

    fireEvent.click(await screen.findByText('Extraction finished'));
    expect(screen.getByText('20 contacts processed')).toBeInTheDocument();
    expect(screen.getByText('Named: 7')).toBeInTheDocument();
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByText('Extraction finished')).toBeNull());
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('explains a failed job, with the server reason in the summary', async () => {
    renderWidget([jobMock(extractionJob({ status: 'FAILED', total: 50, processed: 5, error: 'Session logged out' }), 5)]);

    fireEvent.click(await screen.findByText('Extraction failed'));
    expect(screen.getByRole('alert')).toHaveTextContent('Session logged out');

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    const summary = within(await screen.findByRole('dialog', { name: 'Extraction summary' }));
    expect(summary.getByRole('alert')).toHaveTextContent('Session logged out');
  });

  it('falls back to a generic line when a failed job carries no reason', async () => {
    renderWidget([jobMock(extractionJob({ status: 'FAILED', error: null }), 5)]);

    fireEvent.click(await screen.findByText('Extraction failed'));
    expect(screen.getByRole('alert')).toHaveTextContent('Extraction failed.');
  });
});

describe('useExtraction', () => {
  const renderControls = (mocks: MockedResponse[], onSettled: (action: string) => void) =>
    renderWithApollo(
      <ExtractionProvider>
        <Controls onSettled={onSettled} />
        <NotifyHost />
      </ExtractionProvider>,
      mocks,
    );

  it('starts a job by opening the widget, then refreshes the job and cancels it', async () => {
    const onSettled = vi.fn();
    const running = extractionJob({ status: 'RUNNING', total: 10, processed: 1 });
    const cancelled = extractionJob({ status: 'CANCELLED', total: 10, processed: 1 });
    const startCalled = vi.fn(() => ({ data: { waStartExtraction: running } }));
    const cancelCalled = vi.fn(() => ({ data: { waCancelExtraction: cancelled } }));
    renderControls(
      [
        jobMock(null),
        { request: { query: WA_START_EXTRACTION, variables: { input: { read_messages: false } } }, result: startCalled },
        jobMock(running),
        { request: { query: WA_CANCEL_EXTRACTION }, result: cancelCalled },
        jobMock(cancelled, 5),
      ],
      onSettled,
    );
    const state = screen.getByTestId('extraction-state');
    await waitFor(() => expect(state).toHaveTextContent('none|closed'));

    fireEvent.click(screen.getByRole('button', { name: 'start' }));
    expect(state).toHaveTextContent('none|open');
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith('start'));
    expect(startCalled).toHaveBeenCalledTimes(1);
    expect(state).toHaveTextContent('RUNNING|open');

    fireEvent.click(screen.getByRole('button', { name: 'cancel' }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith('cancel'));
    expect(cancelCalled).toHaveBeenCalledTimes(1);
    expect(state).toHaveTextContent('CANCELLED|open');
  });

  it('still refreshes the job when the server refuses to start one, and says why', async () => {
    const logError = vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    const onSettled = vi.fn();
    renderControls(
      [
        jobMock(null),
        { request: { query: WA_START_EXTRACTION, variables: { input: { read_messages: false } } }, error: new Error('Session not connected') },
        jobMock(extractionJob({ status: 'FAILED', error: 'Session not connected' }), 5),
      ],
      onSettled,
    );
    const state = screen.getByTestId('extraction-state');
    await waitFor(() => expect(state).toHaveTextContent('none|closed'));

    fireEvent.click(screen.getByRole('button', { name: 'start' }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith('start'));
    expect(state).toHaveTextContent('FAILED|open');
    expect(screen.getByTestId('notify-error')).toHaveTextContent('Session not connected');
    expect(logError).toHaveBeenCalledWith('ExtractionProvider', 'start', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('asks for the recent messages too when told to', async () => {
    const onSettled = vi.fn();
    const startCalled = vi.fn(() => ({ data: { waStartExtraction: extractionJob() } }));
    renderControls(
      [
        jobMock(null),
        { request: { query: WA_START_EXTRACTION, variables: { input: { read_messages: true } } }, result: startCalled },
        jobMock(extractionJob(), 5),
      ],
      onSettled,
    );
    await waitFor(() => expect(screen.getByTestId('extraction-state')).toHaveTextContent('none|closed'));

    fireEvent.click(screen.getByRole('button', { name: 'start with messages' }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith('startWithMessages'));
    expect(startCalled).toHaveBeenCalledTimes(1);
  });

  it('says why a running job could not be stopped', async () => {
    vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    const onSettled = vi.fn();
    renderControls(
      [
        jobMock(extractionJob({ total: 10, processed: 1 }), 5),
        { request: { query: WA_CANCEL_EXTRACTION }, error: new Error('Gateway went away') },
      ],
      onSettled,
    );
    await waitFor(() => expect(screen.getByTestId('extraction-state')).toHaveTextContent('RUNNING|closed'));

    fireEvent.click(screen.getByRole('button', { name: 'cancel' }));
    expect(await screen.findByTestId('notify-error')).toHaveTextContent('Gateway went away');
  });

  it('refuses to run outside its provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Orphan />)).toThrow('useExtraction must be used within an ExtractionProvider');
  });
});
