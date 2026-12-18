import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TableQuerySnapshot } from '@duncit/table';
import { LeadStrategicNetwork, StrategicNetwork, UserStrategicNetwork } from '../src';
import {
  REFRESH_STRATEGIC_RESEARCH,
  RETRY_STRATEGIC_RESEARCH,
  STRATEGIC_CONTACT,
  STRATEGIC_ENTITY,
  STRATEGIC_LEAD_NETWORK,
  STRATEGIC_MAP_NETWORK,
  STRATEGIC_RESEARCH_JOB,
  STRATEGIC_RESEARCH_JOBS,
  STRATEGIC_RESULTS_TABLE,
  STRATEGIC_SCORE_EVIDENCE,
  STRATEGIC_USER_NETWORK,
  SYNC_STRATEGIC_CRM,
} from '../src/queries';
import { contacts, entity, job, node, result, scores, venue } from './fixtures';
import { answer, asked, mutationOf, refetchOf, resetApollo } from './hooks-mock';
import { clearTicks, fetchArgs, reloadRows, rows, seen } from './table-mock';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));

interface MapProps {
  network?: { nodes: Array<{ entity: { id: string; name: string } }> };
  radiusKm: number | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}
// The map has its own tests; here it is what it is given and what it hands back.
vi.mock('../src/map/NetworkMap', () => ({
  default: ({ network, radiusKm, selectedId, onSelect }: MapProps) => (
    <div data-testid="map" data-radius={String(radiusKm)} data-selected={String(selectedId)}>
      {(network?.nodes ?? []).map((one) => (
        <button key={one.entity.id} type="button" onClick={() => onSelect(one.entity.id)}>{`pin ${one.entity.name}`}</button>
      ))}
    </div>
  ),
}));

const snapshot = {
  query: { page: 1, pageSize: 25, search: 'cafe', sort: null, filters: [{ field: 'entity_type', op: 'in', values: ['HOST', 'VENUE', 'COMMUNITY'] }] },
} as unknown as TableQuerySnapshot;
const READS = [STRATEGIC_RESEARCH_JOB, STRATEGIC_MAP_NETWORK, STRATEGIC_ENTITY];

beforeEach(() => {
  resetApollo();
  for (const mock of [clearTicks, fetchArgs, reloadRows]) mock.mockReset();
  rows.current = [result()];
  answer(STRATEGIC_ENTITY, ({ id }) => ({ data: { strategicEntity: id === 'anchor-1' ? entity() : venue() } }));
  answer(STRATEGIC_MAP_NETWORK, { data: { strategicMapNetwork: { nodes: [node()], total: 1, unplaced: 0, truncated: false } } });
  answer(STRATEGIC_RESEARCH_JOB, { data: { strategicResearchJob: job() } });
  answer(STRATEGIC_RESEARCH_JOBS, { data: { strategicResearchJobs: [job()] } });
  answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores() } });
  answer(STRATEGIC_CONTACT, { data: { strategicContact: contacts() } });
});

const open = (props: Partial<Parameters<typeof StrategicNetwork>[0]> = {}) => renderWithProviders(<StrategicNetwork tableId="test.network" anchorId="anchor-1" {...props} />);
const menuItem = async (key: string) => {
  await userEvent.click(screen.getByTestId('row-actions-menu'));
  await userEvent.click(await screen.findByTestId(`row-actions-menu-${key}`));
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
};
const closeDrawer = () => userEvent.click(screen.getByRole('button', { name: en('strategic.close') }));

describe('map and table together', () => {
  it('asks the map for exactly what the table is showing', () => {
    open();
    expect(asked.get(STRATEGIC_MAP_NETWORK)?.skip).toBe(true);
    act(() => seen.current?.onQueryChange(snapshot));
    expect(asked.get(STRATEGIC_MAP_NETWORK)).toMatchObject({
      skip: false,
      variables: { anchor_id: 'anchor-1', job_id: null, query: { search: 'cafe', filters: [{ field: 'entity_type', op: 'in' }] } },
    });
    expect(asked.get(STRATEGIC_MAP_NETWORK)?.variables?.query).not.toHaveProperty('page');
    expect(screen.getByTestId('map')).toHaveAttribute('data-radius', '5');
  });

  it('puts the type filter on both', async () => {
    open();
    await userEvent.click(screen.getByTestId('strategic-filter-HOST'));
    expect(seen.current?.externalFilters).toEqual([{ field: 'entity_type', op: 'in', values: ['VENUE', 'COMMUNITY'] }]);
  });

  it('marks the row of a pressed pin and the pin of a pressed row', async () => {
    open();
    act(() => seen.current?.onQueryChange(snapshot));
    expect(seen.current?.getRowStyle(result())).toBeUndefined();
    await userEvent.click(screen.getByRole('button', { name: 'pin Clay Cafe' }));
    expect(seen.current?.getRowStyle(result())).toHaveProperty('backgroundColor');
    expect(screen.getByTestId('strategic-selected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en('strategic.selected.clear') }));
    expect(screen.queryByTestId('strategic-selected')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'open row' }));
    expect(screen.getByTestId('map')).toHaveAttribute('data-selected', 'venue-1');
  });

  it('narrows both to one research', async () => {
    open();
    act(() => seen.current?.onQueryChange(snapshot));
    await userEvent.click(within(screen.getByTestId('strategic-history')).getByRole('combobox'));
    await userEvent.click(screen.getAllByRole('option')[1]);
    expect(asked.get(STRATEGIC_MAP_NETWORK)?.variables?.job_id).toBe('job-1');
    expect(fetchArgs).toHaveBeenLastCalledWith(
      expect.anything(),
      STRATEGIC_RESULTS_TABLE,
      'strategicResultsTable',
      { extraVariables: { anchor_id: 'anchor-1', job_id: 'job-1' } },
      ['anchor-1', 'job-1']
    );
  });
});

describe('drawers', () => {
  it('opens the contacts and the scores over the same page, and closes them', async () => {
    open();
    await userEvent.click(screen.getByTestId('strategic-contact-venue-1'));
    expect(screen.getByTestId('strategic-contact-row')).toBeInTheDocument();
    await closeDrawer();
    await waitFor(() => expect(screen.queryByTestId('strategic-contact-row')).toBeNull());
    await userEvent.click(screen.getByTestId('strategic-scores-venue-1'));
    expect(screen.getByTestId('strategic-rescore')).toBeInTheDocument();
    await closeDrawer();
    await waitFor(() => expect(screen.queryByTestId('strategic-rescore')).toBeNull());
  });
});

describe('research', () => {
  it('has nothing to refresh before the first research, nor while one runs', () => {
    answer(STRATEGIC_ENTITY, { data: { strategicEntity: entity({ research_status: 'NEVER', last_job_id: null }) } });
    const { unmount } = open();
    expect(screen.getByTestId('strategic-refresh-all')).toBeDisabled();
    expect(screen.queryByTestId('strategic-progress')).toBeNull();
    expect(screen.getByTestId('map')).toHaveAttribute('data-radius', 'null');
    unmount();
    answer(STRATEGIC_ENTITY, { data: { strategicEntity: entity() } });
    answer(STRATEGIC_RESEARCH_JOB, { data: { strategicResearchJob: job({ status: 'RUNNING' }) } });
    open();
    expect(screen.getByTestId('strategic-refresh-all')).toBeDisabled();
  });

  it('researches the neighbourhood again and reads everything back', async () => {
    open();
    await userEvent.click(screen.getByTestId('strategic-refresh-all'));
    expect(await screen.findByText(en('strategic.actions.refreshStarted', { vars: { name: 'Asha Pottery' } }))).toBeInTheDocument();
    expect(mutationOf(REFRESH_STRATEGIC_RESEARCH)).toHaveBeenCalledWith({ variables: { anchor_id: 'anchor-1', target_id: null } });
    for (const read of READS) expect(refetchOf(read)).toHaveBeenCalledOnce();
    expect(reloadRows).toHaveBeenCalledOnce();
  });

  it('stays up when one of those reads fails', async () => {
    answer(STRATEGIC_RESEARCH_JOB, { data: { strategicResearchJob: job({ status: 'FAILED' }) } });
    for (const read of READS) refetchOf(read).mockRejectedValue(new Error('offline'));
    open();
    await userEvent.click(screen.getByTestId('strategic-retry'));
    await waitFor(() => expect(reloadRows).toHaveBeenCalledOnce());
    expect(mutationOf(RETRY_STRATEGIC_RESEARCH)).toHaveBeenCalledOnce();
    expect(screen.getByTestId('strategic-workspace')).toBeInTheDocument();
  });
});

describe('a row menu', () => {
  it('opens the contacts, the map and the scores', async () => {
    open();
    await menuItem('map');
    expect(screen.getByTestId('strategic-selected')).toBeInTheDocument();
    await menuItem('scores');
    expect(await screen.findByTestId('strategic-rescore')).toBeInTheDocument();
    await closeDrawer();
    await waitFor(() => expect(screen.queryByTestId('strategic-rescore')).toBeNull());
    await menuItem('contact');
    expect(await screen.findByTestId('strategic-contact-row')).toBeInTheDocument();
  });

  it('sends a partner to the CRM and says what came of it', async () => {
    mutationOf(SYNC_STRATEGIC_CRM).mockResolvedValue({ data: { syncStrategicCrm: { message: 'Linked to an existing lead' } } });
    open();
    await menuItem('sync');
    expect(await screen.findByText(en('strategic.actions.crmDone', { vars: { message: 'Linked to an existing lead' } }))).toBeInTheDocument();
    expect(mutationOf(SYNC_STRATEGIC_CRM)).toHaveBeenCalledWith({ variables: { id: 'venue-1' } });
  });

  it('researches one partner again', async () => {
    open();
    await menuItem('refresh');
    expect(await screen.findByText(en('strategic.actions.refreshStarted', { vars: { name: 'Clay Cafe' } }))).toBeInTheDocument();
    expect(mutationOf(REFRESH_STRATEGIC_RESEARCH)).toHaveBeenCalledWith({ variables: { anchor_id: 'anchor-1', target_id: 'venue-1' } });
  });

  it('links to the records there are, and to Strategic Onboarding from other portals', async () => {
    const visit = vi.spyOn(globalThis, 'open').mockReturnValue(null);
    open();
    await menuItem('strategic');
    expect(visit).toHaveBeenLastCalledWith(expect.stringContaining('/strategic-onboarding'), '_blank', 'noopener,noreferrer');
    await menuItem('crm');
    expect(visit).toHaveBeenLastCalledWith('https://crm.example.com/leads/1', '_blank', 'noopener,noreferrer');
    await userEvent.click(screen.getByTestId('row-actions-menu'));
    expect(screen.queryByTestId('row-actions-menu-onboarding')).toBeNull();
    expect(screen.queryByTestId('row-actions-menu-anchor')).toBeNull();
    visit.mockRestore();
  });

  it('makes a partner the new centre where the page allows it', async () => {
    const onAnchor = vi.fn();
    open({ onAnchor });
    await menuItem('anchor');
    expect(onAnchor).toHaveBeenCalledWith('venue-1');
    await userEvent.click(screen.getByTestId('row-actions-menu'));
    expect(screen.queryByTestId('row-actions-menu-strategic')).toBeNull();
    expect(screen.queryByRole('link', { name: en('strategic.anchor.openHere') })).toBeNull();
  });
});

describe('what a page adds', () => {
  it('has no tick boxes unless the page can do something with them', () => {
    open({ toolbar: <button type="button">Extra</button> });
    expect(screen.getByRole('button', { name: 'Extra' })).toBeInTheDocument();
    expect(seen.current?.selection).toBeUndefined();
    expect(seen.current?.toolbarActions).toBeUndefined();
  });

  it('hands over the ticked partners, and lets the page clear them', async () => {
    const bulkActions = (ids: string[], clear: () => void) => <button type="button" onClick={clear}>{`Save ${ids.join(',')}`}</button>;
    open({ bulkActions });
    expect(seen.current?.toolbarActions).toBeUndefined();
    act(() => seen.current?.selection?.onChange([result()]));
    await userEvent.click(screen.getByRole('button', { name: 'Save venue-1' }));
    expect(clearTicks).toHaveBeenCalledOnce();
  });

  it('says why a centre could not be read', () => {
    answer(STRATEGIC_ENTITY, { error: new Error('No such partner') });
    open();
    expect(screen.getByText(/No such partner/)).toBeInTheDocument();
    expect(screen.queryByTestId('strategic-workspace')).toBeNull();
  });
});

describe('while it loads', () => {
  const screens = [
    ['a centre', STRATEGIC_ENTITY, { strategicEntity: entity() }, <StrategicNetwork key="one" tableId="t" anchorId="anchor-1" />],
    ['a lead', STRATEGIC_LEAD_NETWORK, { strategicLeadNetwork: entity() }, <LeadStrategicNetwork key="two" tableId="t" type="HOST" leadId="lead-1" />],
    ['an account', STRATEGIC_USER_NETWORK, { strategicUserNetwork: [entity()] }, <UserStrategicNetwork key="three" tableId="t" userId="user-1" />],
  ] as const;

  it.each(screens)('waits for %s, then keeps what it has while it reads again', (_name, document, data, ui) => {
    answer(document, { loading: true });
    const first = renderWithProviders(ui);
    expect(screen.queryByTestId('strategic-workspace')).toBeNull();
    expect(screen.queryByText(en('strategic.user.empty'))).toBeNull();
    first.unmount();
    answer(document, { loading: true, data });
    renderWithProviders(ui);
    expect(screen.getByTestId('strategic-workspace')).toBeInTheDocument();
  });
});

describe('LeadStrategicNetwork', () => {
  it("finds the lead's partner and starts no research by opening", () => {
    answer(STRATEGIC_LEAD_NETWORK, { data: { strategicLeadNetwork: entity() } });
    renderWithProviders(<LeadStrategicNetwork tableId="crm.network" type="HOST" leadId="lead-1" />);
    expect(asked.get(STRATEGIC_LEAD_NETWORK)?.variables).toEqual({ type: 'HOST', lead_id: 'lead-1' });
    expect(screen.getByTestId('strategic-anchor-card')).toHaveTextContent('Asha Pottery');
    expect(mutationOf(REFRESH_STRATEGIC_RESEARCH)).not.toHaveBeenCalled();
  });

  it('says why when there is nothing to show', () => {
    answer(STRATEGIC_LEAD_NETWORK, { error: new Error('Lead not found') });
    renderWithProviders(<LeadStrategicNetwork tableId="crm.network" type="HOST" leadId="lead-1" />);
    expect(screen.getByText(/Lead not found/)).toBeInTheDocument();
    expect(screen.queryByTestId('strategic-anchor-card')).toBeNull();
  });
});

describe('UserStrategicNetwork', () => {
  const show = () => renderWithProviders(<UserStrategicNetwork tableId="admin.network" userId="user-1" />);

  it('starts on the first profile and switches to another', async () => {
    answer(STRATEGIC_USER_NETWORK, { data: { strategicUserNetwork: [entity(), venue()] } });
    show();
    expect(asked.get(STRATEGIC_USER_NETWORK)?.variables).toEqual({ user_id: 'user-1' });
    expect(asked.get(STRATEGIC_ENTITY)?.variables).toEqual({ id: 'anchor-1' });
    await userEvent.click(screen.getByRole('combobox', { name: en('strategic.user.profile') }));
    await userEvent.click(screen.getByRole('option', { name: `Clay Cafe (${en('strategic.types.VENUE')})` }));
    expect(asked.get(STRATEGIC_ENTITY)?.variables).toEqual({ id: 'venue-1' });
  });

  it('says so when the account has no partner profile', () => {
    answer(STRATEGIC_USER_NETWORK, { data: { strategicUserNetwork: [] } });
    show();
    expect(screen.getByText(en('strategic.user.empty'))).toBeInTheDocument();
  });

  it('shows a refusal, not "no profile"', () => {
    answer(STRATEGIC_USER_NETWORK, { error: new Error('Not allowed') });
    show();
    expect(screen.getByText(/Not allowed/)).toBeInTheDocument();
    expect(screen.queryByText(en('strategic.user.empty'))).toBeNull();
  });
});
