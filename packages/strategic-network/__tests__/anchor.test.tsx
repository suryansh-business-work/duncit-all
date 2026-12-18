import { screen, waitFor, within, renderHook } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AnchorCard from '../src/anchor/AnchorCard';
import HistorySelect from '../src/anchor/HistorySelect';
import ResearchProgress from '../src/anchor/ResearchProgress';
import { useResearchJob } from '../src/anchor/useResearchJob';
import { CANCEL_STRATEGIC_RESEARCH, RESOLVE_STRATEGIC_LOCATION, RETRY_STRATEGIC_RESEARCH, STRATEGIC_RESEARCH_JOB, STRATEGIC_RESEARCH_JOBS } from '../src/queries';
import { entity, job } from './fixtures';
import { answer, asked, mutationOf, polling, resetApollo } from './hooks-mock';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);

beforeEach(resetApollo);

describe('AnchorCard', () => {
  it('says where the centre is, how it was found and when', () => {
    renderWithProviders(<AnchorCard anchor={entity()} linkHome onChanged={vi.fn()} />);
    const card = screen.getByTestId('strategic-anchor-card');
    expect(card).toHaveTextContent(en('strategic.centreKinds.PERMANENT'));
    expect(card).toHaveTextContent('12 Test Road');
    expect(card).toHaveTextContent(en('strategic.anchor.foundVia', { vars: { source: en('strategic.locationSources.PARTNER_ADDRESS') } }));
    expect(screen.getByRole('link', { name: en('strategic.anchor.openHere') })).toHaveAttribute('href', expect.stringContaining('?anchor=anchor-1'));
    expect(screen.getByRole('link', { name: en('strategic.anchor.openCrm') })).toBeInTheDocument();
  });

  it('leaves out what is not known, and the link to the page it is already on', () => {
    renderWithProviders(
      <AnchorCard
        anchor={entity({ centre_kind: null, location_source: null, location_verified_at: null, address: '', location_label: 'Event hall', crm_url: null })}
        linkHome={false}
        onChanged={vi.fn()}
      />
    );
    expect(screen.queryByText(en('strategic.anchor.centre'))).toBeNull();
    expect(screen.queryByText(en('strategic.anchor.source'))).toBeNull();
    expect(screen.getByText('Event hall, Gomti Nagar, Lucknow')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: en('strategic.anchor.openHere') })).toBeNull();
    expect(screen.queryByRole('link', { name: en('strategic.anchor.openCrm') })).toBeNull();
  });

  it('warns when there is no place, and when two records may be the same partner', () => {
    const { rerender } = renderWithProviders(<AnchorCard anchor={entity({ lat: null, lng: null, identity_pending: true })} linkHome onChanged={vi.fn()} />);
    expect(screen.getByText(en('strategic.anchor.noPlace'))).toBeInTheDocument();
    expect(screen.getByText(en('strategic.anchor.identityPending'))).toBeInTheDocument();
    rerender(<AnchorCard anchor={entity({ identity_pending: true, identity_note: 'Same phone as another branch' })} linkHome onChanged={vi.fn()} />);
    expect(screen.getByText('Same phone as another branch')).toBeInTheDocument();
  });

  it.each([
    [true, 'strategic.anchor.placeFound'],
    [false, 'strategic.anchor.placeNotFound'],
  ])('looks the place up again and reports it (found: %s)', async (resolved, key) => {
    const onChanged = vi.fn();
    mutationOf(RESOLVE_STRATEGIC_LOCATION).mockResolvedValue({ data: { resolveStrategicLocation: { resolved } } });
    renderWithProviders(<AnchorCard anchor={entity()} linkHome onChanged={onChanged} />);
    await userEvent.click(screen.getByTestId('strategic-locate'));
    expect(await screen.findByText(en(key))).toBeInTheDocument();
    expect(mutationOf(RESOLVE_STRATEGIC_LOCATION)).toHaveBeenCalledWith({ variables: { id: 'anchor-1', refresh: true } });
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it('changes nothing when the lookup fails', async () => {
    const onChanged = vi.fn();
    mutationOf(RESOLVE_STRATEGIC_LOCATION).mockRejectedValue(new Error('Maps is busy'));
    renderWithProviders(<AnchorCard anchor={entity()} linkHome onChanged={onChanged} />);
    await userEvent.click(screen.getByTestId('strategic-locate'));
    expect(await screen.findByText('Maps is busy')).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('ResearchProgress', () => {
  it('shows every count the research reports', () => {
    renderWithProviders(<ResearchProgress job={job()} onChanged={vi.fn()} />);
    const counts = Object.fromEntries(screen.getAllByRole('term').map((term, index) => [term.textContent, screen.getAllByRole('definition')[index].textContent]));
    expect(counts).toEqual({
      [en('strategic.progress.stats.discovered')]: '11',
      [en('strategic.progress.stats.verified')]: '9',
      [en('strategic.progress.stats.duplicates')]: '2',
      [en('strategic.progress.stats.crmCreated')]: '3',
      [en('strategic.progress.stats.crmEnriched')]: '4',
      [en('strategic.progress.stats.pending')]: '1',
      [en('strategic.progress.stats.connections')]: '8',
      [en('strategic.progress.stats.outside')]: '6',
      [en('strategic.progress.stats.unplaced')]: '7',
    });
    expect(screen.queryByTestId('strategic-cancel')).toBeNull();
    expect(screen.queryByTestId('strategic-retry')).toBeNull();
    expect(screen.queryByTestId('strategic-job-notes')).toBeNull();
    expect(screen.getByText(new RegExp(en('strategic.progress.requestedBy', { vars: { name: 'Test Admin' } })))).toBeInTheDocument();
  });

  it('shows the step and the time left, or that it is still working that out', () => {
    const { rerender } = renderWithProviders(<ResearchProgress job={job({ status: 'RUNNING', phase: 'DISCOVER', progress: 40, minutes_left: 6 })} onChanged={vi.fn()} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByRole('status')).toHaveTextContent(`${en('strategic.phases.DISCOVER')}. ${en('strategic.progress.minutesLeft', { count: 6 })}`);
    rerender(<ResearchProgress job={job({ status: 'RUNNING', scheduled: true, minutes_left: null })} onChanged={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent(en('strategic.progress.estimating'));
    expect(screen.getByText(new RegExp(en('strategic.progress.scheduled')))).toBeInTheDocument();
  });

  it('asks before it stops a research, and stops only on yes', async () => {
    const onChanged = vi.fn();
    renderWithProviders(<ResearchProgress job={job({ status: 'RUNNING' })} onChanged={onChanged} />);
    await userEvent.click(screen.getByTestId('strategic-cancel'));
    const ask = await screen.findByRole('dialog');
    await userEvent.click(within(ask).getByRole('button', { name: en('strategic.progress.keepGoing') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mutationOf(CANCEL_STRATEGIC_RESEARCH)).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId('strategic-cancel'));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: en('strategic.progress.cancel') }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
    expect(mutationOf(CANCEL_STRATEGIC_RESEARCH)).toHaveBeenCalledWith({ variables: { id: 'job-1' } });
  });

  it('gives the reason a research failed, what each source refused, and a way to go on', async () => {
    const onChanged = vi.fn();
    const notes = [{ source: 'Instagram', message: 'Sign-in needed', at: '2026-12-02T09:10:00.000Z' }];
    renderWithProviders(<ResearchProgress job={job({ status: 'FAILED', error_message: 'Search is down', notes })} onChanged={onChanged} />);
    expect(screen.getByText(en('strategic.progress.failed', { vars: { reason: 'Search is down' } }))).toBeInTheDocument();
    expect(screen.getByTestId('strategic-job-notes')).toHaveTextContent('Instagram: Sign-in needed');
    await userEvent.click(screen.getByTestId('strategic-retry'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
    expect(mutationOf(RETRY_STRATEGIC_RESEARCH)).toHaveBeenCalledWith({ variables: { id: 'job-1' } });
  });

  it('says a stopped research was stopped, and reports a retry that fails', async () => {
    const onChanged = vi.fn();
    mutationOf(RETRY_STRATEGIC_RESEARCH).mockRejectedValue(new Error('Already running'));
    renderWithProviders(<ResearchProgress job={job({ status: 'CANCELLED' })} onChanged={onChanged} />);
    expect(screen.getByText(en('strategic.progress.cancelled'))).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('strategic-retry'));
    expect(await screen.findByText('Already running')).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('HistorySelect', () => {
  const list = [{ id: 'job-1', status: 'COMPLETED', created_at: '2026-12-02T09:00:00.000Z', config: { radius_km: 5 } }];

  it('offers everything found, or one research', async () => {
    answer(STRATEGIC_RESEARCH_JOBS, { data: { strategicResearchJobs: list } });
    const onChange = vi.fn();
    const { rerender } = renderWithProviders(<HistorySelect anchorId="anchor-1" value={null} onChange={onChange} />);
    expect(asked.get(STRATEGIC_RESEARCH_JOBS)?.variables).toEqual({ anchor_id: 'anchor-1', limit: 20 });
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(screen.getAllByRole('option')[1]);
    expect(onChange).toHaveBeenLastCalledWith('job-1');
    rerender(<HistorySelect anchorId="anchor-1" value="job-1" onChange={onChange} />);
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(screen.getByRole('option', { name: en('strategic.history.all') }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('shows "everything" until the list has the chosen research in it', () => {
    renderWithProviders(<HistorySelect anchorId="anchor-1" value="job-1" onChange={vi.fn()} />);
    expect(screen.getByRole('combobox')).toHaveTextContent(en('strategic.history.all'));
  });
});

describe('useResearchJob', () => {
  const run = (id: string | null) => {
    const onMoved = vi.fn();
    const hook = renderHook(({ jobId }) => useResearchJob(jobId, onMoved), { initialProps: { jobId: id } });
    return { onMoved, ...hook };
  };
  const serve = (over: Parameters<typeof job>[0]) => answer(STRATEGIC_RESEARCH_JOB, { data: { strategicResearchJob: job(over) } });

  it('asks for nothing when the partner was never researched', () => {
    const { result } = run(null);
    expect(asked.get(STRATEGIC_RESEARCH_JOB)).toMatchObject({ skip: true, variables: { id: '' } });
    expect(result.current.job).toBeUndefined();
    expect(polling.start).not.toHaveBeenCalled();
  });

  it('reads again while it runs, stops when it ends, and says when something moved', () => {
    serve({ status: 'RUNNING' });
    const { rerender, onMoved } = run('job-1');
    expect(polling.start).toHaveBeenCalledOnce();
    expect(onMoved).not.toHaveBeenCalled();

    serve({ status: 'RUNNING' });
    rerender({ jobId: 'job-1' });
    expect(onMoved).not.toHaveBeenCalled();

    serve({ status: 'RUNNING', stats: { ...job().stats, connections: 9 } });
    rerender({ jobId: 'job-1' });
    expect(onMoved).toHaveBeenCalledTimes(1);

    serve({ status: 'COMPLETED', stats: { ...job().stats, connections: 9 } });
    rerender({ jobId: 'job-1' });
    expect(onMoved).toHaveBeenCalledTimes(2);
    expect(polling.stop).toHaveBeenCalled();
  });

  it('does not take a new research for a change in the old one', () => {
    serve({ status: 'COMPLETED' });
    const { rerender, onMoved } = run('job-1');
    serve({ id: 'job-2', status: 'RUNNING' });
    rerender({ jobId: 'job-2' });
    expect(onMoved).not.toHaveBeenCalled();
  });
});
