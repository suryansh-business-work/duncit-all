import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import { audienceCheckMock, campaignListsMock, makeAudienceCheck } from '../mocks';
import { __setTableRows } from './table-mock';

const fetchMock = vi.hoisted(() => ({ calls: [] as unknown[][], reads: 0 }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  return {
    ...mock,
    useApolloTableFetch: (...args: unknown[]) => {
      fetchMock.calls.push(args);
      const rows = mock.useApolloTableFetch();
      return () => {
        fetchMock.reads += 1;
        return rows();
      };
    },
  };
});
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import AudienceStep from '../../src/pages/campaigns/wizard/audience/AudienceStep';
import { MAX_BY_HAND, type AudienceValue } from '../../src/pages/campaigns/wizard/audience/audience';
import { moveOf, withMoves, type MovablePerson } from '../../src/pages/campaigns/wizard/audience/people/moves';
import { useAudienceGate } from '../../src/pages/campaigns/wizard/audience/useAudienceGate';
import type { CampaignChannel } from '../../src/pages/campaigns/channels';
import type { CampaignAudienceCheck, CampaignAudiencePerson } from '../../src/pages/campaigns/queries';

const PICKED: AudienceValue = { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] };

const person = (over: Partial<CampaignAudiencePerson> = {}): CampaignAudiencePerson => ({
  id: '0:USER:u1',
  key: 'USER:u1',
  person_type: 'USER',
  name: 'Asha Rao',
  address: 'asha@example.com',
  reason: null,
  forced: false,
  can_force: false,
  ...over,
});
const capped = (over: Partial<CampaignAudiencePerson> = {}) => person({ id: '1:USER:u2', key: 'USER:u2', name: 'Bo Das', address: 'bo@example.com', reason: 'RECENTLY_MESSAGED', can_force: true, ...over });
const stopped = (over: Partial<CampaignAudiencePerson> = {}) => person({ id: '2:USER:u3', key: 'USER:u3', name: 'Cy Roy', reason: 'OPTED_OUT', ...over });

const told = vi.fn();

/** The step as the wizard holds it. */
function Harness({ channel = 'EMAIL', initial = PICKED }: Readonly<{ channel?: CampaignChannel; initial?: AudienceValue }>) {
  const [value, setValue] = useState(initial);
  const gate = useAudienceGate({ channel, audience: value, campaignId: 'c1' });
  const change = (next: AudienceValue) => {
    told(next);
    setValue(next);
  };
  return <AudienceStep channel={channel} value={value} onChange={change} gate={gate} readyMade={['ALL_USERS']} />;
}

interface Options {
  channel?: CampaignChannel;
  initial?: AudienceValue;
  check?: Partial<CampaignAudienceCheck>;
  mocks?: MockedResponse[];
  entry?: string;
}

const SLOW = { timeout: 4_000 };
const openButton = () => screen.findByRole('button', { name: 'See the people' }, SLOW);

/** The drawer, opened from the check. */
async function openPeople({ channel, initial, check, mocks, entry = '/page' }: Options = {}) {
  renderCampaigns(<Harness channel={channel} initial={initial} />, { mocks: [campaignListsMock(), ...(mocks ?? [audienceCheckMock(makeAudienceCheck(check))])], entry });
  fireEvent.click(await openButton());
  return screen.findByRole('dialog', { name: 'Who gets it and who does not' });
}

const tab = (name: RegExp) => screen.getByRole('tab', { name });
const rows = () => screen.findAllByTestId('table-row');
const cell = (row: HTMLElement, field: string) => within(row).getByTestId(`cell-${field}`);
/** What the table asks the server, beside its own search and paging. */
const asked = (query = { search: '', page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }) =>
  (fetchMock.calls.at(-1)?.[3] as { buildVariables: (query: unknown) => Record<string, unknown> }).buildVariables(query);

beforeEach(() => {
  __setTableRows([]);
  fetchMock.calls.length = 0;
  fetchMock.reads = 0;
  vi.clearAllMocks();
});

describe('what can be done with a person', () => {
  it.each<[Partial<MovablePerson>, string | null]>([
    [{}, 'REMOVE'],
    [{ forced: true }, 'REMOVE'],
    [{ reason: 'REMOVED' }, 'RESTORE'],
    [{ reason: 'WEEKLY_CAP', can_force: true }, 'FORCE'],
    [{ reason: 'OPTED_OUT', can_force: false }, null],
    [{ reason: 'OPTED_OUT', can_force: false, forced: true }, 'UNFORCE'],
    [{ key: '' }, null],
    [{ key: '', reason: 'INVALID_NUMBER' }, null],
  ])('%o: %s', (over, move) => {
    expect(moveOf({ ...person(), ...over })).toBe(move);
  });

  it('changes the audience by exactly that, and keeps the rest of it', () => {
    const value: AudienceValue = { ...PICKED, removed: ['USER:a'], forced: ['USER:b'] };
    expect(withMoves(value, [person()])).toEqual({ ...value, removed: ['USER:a', 'USER:u1'], forced: ['USER:b'] });
    expect(withMoves(value, [person({ key: 'USER:b', forced: true })])).toEqual({ ...value, removed: ['USER:a', 'USER:b'], forced: [] });
    expect(withMoves(value, [person({ key: 'USER:a', reason: 'REMOVED' })])).toEqual({ ...value, removed: [], forced: ['USER:b'] });
    expect(withMoves(value, [capped()])).toEqual({ ...value, removed: ['USER:a'], forced: ['USER:b', 'USER:u2'] });
    expect(withMoves(value, [stopped({ key: 'USER:b', forced: true })])).toEqual({ ...value, removed: ['USER:a'], forced: [] });
    expect(withMoves(value, [stopped()])).toEqual(value);
    expect(withMoves(PICKED, [])).toEqual({ ...PICKED, removed: [], forced: [] });
  });
});

describe('the people behind the check', () => {
  it('open from it, whoever gets it first, with how many each list is', async () => {
    __setTableRows([person(), person({ id: '1:', key: '', name: '', address: '', person_type: 'CONTACT', forced: true })]);
    const drawer = await openPeople();
    expect(within(drawer).getByText('The people the audience check counted. Take somebody out, or add somebody who was left out.')).toBeInTheDocument();
    expect(tab(/Gets it/)).toHaveTextContent('Gets it (912)');
    expect(tab(/Left out/)).toHaveTextContent('Left out (372)');
    expect(tab(/Gets it/)).toHaveAttribute('aria-selected', 'true');
    const [asha, nameless] = await rows();
    expect(cell(asha, 'name')).toHaveTextContent('Asha Rao');
    expect(cell(asha, 'address')).toHaveTextContent('asha@example.com');
    expect(cell(asha, 'person_type')).toHaveTextContent('Duncit account');
    expect(cell(asha, 'forced')).toHaveTextContent('—');
    expect(within(asha).queryByTestId('cell-reason')).not.toBeInTheDocument();
    expect(cell(nameless, 'name')).toHaveTextContent('—');
    expect(cell(nameless, 'address')).toHaveTextContent('—');
    expect(cell(nameless, 'forced')).toHaveTextContent('Added by hand');
    expect(cell(nameless, 'actions')).toHaveTextContent('Cannot be added');
  });

  it('are asked for exactly as the check was, with the table’s own search and paging', async () => {
    await openPeople();
    expect(asked({ search: 'asha', page: 2, pageSize: 25, sortBy: 'name', sortDir: 'desc', filters: [] } as never)).toMatchObject({
      channel: 'EMAIL',
      audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [] },
      campaign_id: 'c1',
      part: 'REACHED',
      query: { search: 'asha', page: 2, sort_by: 'name', sort_dir: 'desc' },
    });
    fireEvent.click(tab(/Left out/));
    await waitFor(() => expect(asked()).toMatchObject({ part: 'LEFT_OUT' }));
    expect(whereabouts()).toBe('/page?selectedtab_people=LEFT_OUT');
  });

  it('say why each is left out, and who cannot be added', async () => {
    __setTableRows([capped(), stopped(), person({ name: 'Dev' })]);
    await openPeople({ entry: '/page?selectedtab_people=LEFT_OUT' });
    const [bo, cy, dev] = await rows();
    // Reached again since the list was read.
    expect(cell(dev, 'reason')).toHaveTextContent('—');
    expect(cell(bo, 'reason')).toHaveTextContent('Already had as many campaign emails');
    expect(within(bo).getByRole('button', { name: 'Add Bo Das anyway' })).toBeInTheDocument();
    expect(cell(cy, 'reason')).toHaveTextContent('Asked not to get marketing messages');
    expect(within(cy).queryByRole('button', { name: /Cy Roy/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Somebody who asked not to be contacted/)).toBeInTheDocument();
  });

  it('of an app campaign have no address', async () => {
    __setTableRows([person({ address: '' })]);
    await openPeople({ channel: 'POPUP' });
    const [asha] = await rows();
    expect(within(asha).queryByTestId('cell-address')).not.toBeInTheDocument();
  });

  it('are nobody, in words', async () => {
    await openPeople();
    expect(await screen.findByText('Nobody gets this campaign.')).toBeInTheDocument();
    fireEvent.click(tab(/Left out/));
    expect(await screen.findByText('Nobody is left out.')).toBeInTheDocument();
  });

  it('close again, and cannot be opened for an audience nobody is in', async () => {
    const drawer = await openPeople();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('cannot be opened when nobody is in the audience', async () => {
    renderCampaigns(<Harness />, { mocks: [campaignListsMock(), audienceCheckMock(makeAudienceCheck({ total: 0, reachable: 0, skips: [] }))] });
    expect(await screen.findByText('Nobody is in this audience right now.', undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See the people' })).not.toBeInTheDocument();
  });

  it('are forgotten when another audience is picked', async () => {
    renderCampaigns(<Harness initial={{ ...PICKED, removed: ['USER:u1'], forced: ['USER:u2'] }} />, { mocks: [campaignListsMock(), audienceCheckMock()] });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Audience/ }));
    fireEvent.click(await screen.findByRole('option', { name: /Pune venues/ }));
    expect(told).toHaveBeenLastCalledWith({ kind: 'LIST', list_id: 'l3', exclude_list_ids: [], removed: [], forced: [] });
  });
});

describe('taking somebody out', () => {
  it('asks nothing, checks again, and reads the same page again', async () => {
    const onRequest = vi.fn();
    __setTableRows([person()]);
    await openPeople({ mocks: [audienceCheckMock(undefined, { onRequest })] });
    await rows();
    const reads = fetchMock.reads;
    fireEvent.click(screen.getByRole('button', { name: 'Remove Asha Rao' }));
    await waitFor(() => expect(told).toHaveBeenCalledWith({ ...PICKED, removed: ['USER:u1'], forced: [] }));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Taken out of this campaign.');
    await waitFor(() => expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: [], removed: ['USER:u1'] } })), SLOW);
    expect(asked()).toMatchObject({ audience: { removed: ['USER:u1'] } });
    expect(fetchMock.reads).toBe(reads + 1);
    // The counts wait for the check to answer again.
    await waitFor(() => expect(tab(/Gets it/)).toHaveTextContent('Gets it (912)'), SLOW);
  });

  it('can be done to several, and puts back without a question', async () => {
    __setTableRows([person(), person({ id: '1:USER:u9', key: 'USER:u9', name: 'Dev' }), person({ id: '2:', key: '', name: 'Typed' })]);
    await openPeople();
    await rows();
    expect(screen.queryByRole('button', { name: /^Remove \d/ })).not.toBeInTheDocument();
    for (const index of [0, 1, 2]) fireEvent.click(screen.getByRole('checkbox', { name: `tick-${index}` }));
    // The third cannot be picked by hand.
    fireEvent.click(screen.getByRole('button', { name: 'Remove 2 people' }));
    await waitFor(() => expect(told).toHaveBeenCalledWith({ ...PICKED, removed: ['USER:u1', 'USER:u9'], forced: [] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Remove \d/ })).not.toBeInTheDocument());
  });

  it('is undone from the people left out', async () => {
    __setTableRows([person({ reason: 'REMOVED' })]);
    await openPeople({ initial: { ...PICKED, removed: ['USER:u1'] }, entry: '/page?selectedtab_people=LEFT_OUT' });
    const [row] = await rows();
    expect(cell(row, 'reason')).toHaveTextContent('Taken out of this campaign by hand');
    fireEvent.click(within(row).getByRole('button', { name: 'Add back Asha Rao' }));
    await waitFor(() => expect(told).toHaveBeenCalledWith({ ...PICKED, removed: [], forced: [] }));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Added to this campaign.');
  });

  it('stops where the server would refuse more', async () => {
    const removed = Array.from({ length: MAX_BY_HAND }, (_, index) => `USER:${index}`);
    __setTableRows([person()]);
    await openPeople({ initial: { ...PICKED, removed } });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Asha Rao' }));
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('Pick at most 1000 people by hand. To leave out more, use a list.'));
    expect(told).not.toHaveBeenCalled();
  });
});

describe('adding somebody who was left out', () => {
  const LEFT_OUT = '/page?selectedtab_people=LEFT_OUT';
  const question = () => screen.findByRole('dialog', { name: /anyway\?$/ });

  it('warns first that it may not get to them, and adds them only on a yes', async () => {
    __setTableRows([capped()]);
    await openPeople({ entry: LEFT_OUT });
    fireEvent.click(await screen.findByRole('button', { name: 'Add Bo Das anyway' }));
    let dialog = await question();
    expect(dialog).toHaveAccessibleName('Add Bo Das anyway?');
    expect(dialog).toHaveTextContent(/Why they are left out: .+\. You can add them, but there is no guarantee that this campaign gets to them\./);
    expect(dialog).not.toHaveTextContent('AiSensy');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(told).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Add Bo Das anyway' }));
    dialog = await question();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add anyway' }));
    await waitFor(() => expect(told).toHaveBeenCalledWith({ ...PICKED, removed: [], forced: ['USER:u2'] }));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Added to this campaign.');
  });

  it('says what WhatsApp may cost, for several at once, and leaves out whoever cannot be added', async () => {
    __setTableRows([capped({ reason: 'WEEKLY_CAP' }), capped({ id: '4:USER:u8', key: 'USER:u8', name: 'Eve', reason: 'NO_NAME' }), stopped(), stopped({ id: '5:USER:u7', key: 'USER:u7', forced: true })]);
    await openPeople({ channel: 'WHATSAPP', entry: LEFT_OUT });
    await rows();
    for (const index of [0, 1, 2, 3]) fireEvent.click(screen.getByRole('checkbox', { name: `tick-${index}` }));
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 people' }));
    const dialog = await question();
    expect(dialog).toHaveAccessibleName('Add 2 people anyway?');
    expect(dialog).toHaveTextContent('AiSensy may charge for a WhatsApp message that does not arrive.');
    expect(dialog).not.toHaveTextContent('Why they are left out');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add anyway' }));
    await waitFor(() => expect(told).toHaveBeenCalledWith({ ...PICKED, removed: [], forced: ['USER:u2', 'USER:u8'] }));
  });

  it('keeps the ticks when the reader goes back', async () => {
    __setTableRows([capped()]);
    await openPeople({ entry: LEFT_OUT });
    await rows();
    fireEvent.click(screen.getByRole('checkbox', { name: 'tick-0' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 person' }));
    fireEvent.click(within(await question()).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Add 1 person' })).toBeInTheDocument();
    expect(told).not.toHaveBeenCalled();
  });

  it('can be taken back when they are left out all the same', async () => {
    __setTableRows([stopped({ name: '', address: '', forced: true })]);
    await openPeople({ initial: { ...PICKED, forced: ['USER:u3'] }, entry: LEFT_OUT });
    fireEvent.click(await screen.findByRole('button', { name: 'Undo adding Duncit account' }));
    await waitFor(() => expect(told).toHaveBeenCalledWith({ ...PICKED, removed: [], forced: [] }));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Taken out of this campaign.');
  });

  it('is said again over the list for as long as anybody is added', async () => {
    await openPeople({ check: { forced: 2 } });
    expect(screen.getByTestId('forced-warning')).toHaveTextContent('2 people who were left out are added by hand. There is no guarantee that this campaign gets to them.');
  });

  it('is not said when nobody is', async () => {
    await openPeople();
    expect(screen.queryByTestId('forced-warning')).not.toBeInTheDocument();
  });
});
