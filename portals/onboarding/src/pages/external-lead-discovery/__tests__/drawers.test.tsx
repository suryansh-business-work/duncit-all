/** The three side panels: repeating researches, shortlists and weights. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { gql } from '@apollo/client';
import { GraphQLError } from 'graphql';
import SchedulesDrawer from '../drawers/SchedulesDrawer';
import ShortlistsDrawer from '../drawers/ShortlistsDrawer';
import WeightsDrawer from '../drawers/WeightsDrawer';
import { DELETE_STRATEGIC_SCHEDULE, STRATEGIC_SCHEDULES, STRATEGIC_SETTINGS, STRATEGIC_SHORTLISTS, UPDATE_STRATEGIC_SETTINGS } from '../queries';
import { answer, show, t } from './kit';

/** Sent by the shared shortlist hook in @duncit/strategic-network. */
const DELETE_STRATEGIC_SHORTLIST = gql`
  mutation DeleteStrategicShortlist($id: ID!) {
    deleteStrategicShortlist(id: $id)
  }
`;
const refused = { errors: [new GraphQLError('Not allowed')] };

describe('SchedulesDrawer', () => {
  const title = t('strategic.schedules.stopTitle');
  const schedule = (over: object = {}) => ({
    __typename: 'StrategicSchedule',
    id: 's1',
    anchor_id: 'host-1',
    anchor_name: 'Asha Pottery',
    every_days: 14,
    next_run_at: '2026-12-25T10:00:00.000Z',
    last_error: '',
    ...over,
  });
  const list = (...rows: object[]): MockedResponse => ({ request: { query: STRATEGIC_SCHEDULES }, result: { data: { strategicSchedules: rows } } });
  const remove = (result: MockedResponse['result']): MockedResponse => ({ request: { query: DELETE_STRATEGIC_SCHEDULE, variables: { id: 's1' } }, result });
  const open = (mocks: MockedResponse[]) => {
    const props = { onClose: vi.fn(), onOpen: vi.fn() };
    show(<SchedulesDrawer {...props} />, mocks);
    return props;
  };

  it('shows how often each runs, why the last one failed, and opens its centre', async () => {
    const { onOpen } = open([list(schedule(), schedule({ id: 's2', anchor_id: 'venue-1', anchor_name: 'Clay Cafe', last_error: 'No location' }))]);
    expect(await screen.findByTestId('schedule-s1')).toHaveTextContent('Every 14 days');
    expect(screen.getByTestId('schedule-s1')).not.toHaveTextContent('Last run failed');
    expect(screen.getByTestId('schedule-s2')).toHaveTextContent(t('strategic.schedules.lastError', { vars: { reason: 'No location' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Clay Cafe' }));
    expect(onOpen).toHaveBeenCalledWith('venue-1');
  });

  it('stops one after a yes and reads the list again', async () => {
    open([list(schedule()), remove({ data: { deleteStrategicSchedule: true } }), list()]);
    fireEvent.click(await screen.findByTestId('schedule-stop-s1'));
    await answer(title, t('strategic.schedules.stop'));
    expect(await screen.findByText(t('strategic.schedules.empty'))).toBeInTheDocument();
    expect(screen.getByText(t('strategic.schedules.stopped'))).toBeInTheDocument();
  });

  it('leaves it running on a no, and says why when the server refuses', async () => {
    open([list(schedule()), remove(refused)]);
    fireEvent.click(await screen.findByTestId('schedule-stop-s1'));
    await answer(title, t('strategic.cancel'));
    await waitFor(() => expect(screen.queryByText(title)).toBeNull());
    expect(screen.queryByText('Not allowed')).toBeNull();
    fireEvent.click(screen.getByTestId('schedule-stop-s1'));
    await answer(title, t('strategic.schedules.stop'));
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.getByTestId('schedule-s1')).toBeInTheDocument();
  });

  it('shows the reason instead of an empty list when it cannot be read', async () => {
    open([{ request: { query: STRATEGIC_SCHEDULES }, result: refused }]);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByText(t('strategic.schedules.empty'))).toBeNull();
  });
});

describe('ShortlistsDrawer', () => {
  const title = t('strategic.shortlist.removeTitle');
  const bin = t('strategic.shortlist.remove', { vars: { name: 'January' } });
  const variables = { anchor_id: 'host-1' };
  const shortlist = (over: object = {}) => ({
    __typename: 'StrategicShortlist',
    id: 'l1',
    name: 'January',
    note: 'Call first',
    created_by: 'Test Admin',
    created_at: '2026-12-10T10:00:00.000Z',
    entities: [{ __typename: 'StrategicEntity', id: 'venue-1', name: 'Clay Cafe', entity_type: 'VENUE' }],
    ...over,
  });
  const list = (...rows: object[]): MockedResponse => ({ request: { query: STRATEGIC_SHORTLISTS, variables }, result: { data: { strategicShortlists: rows } } });
  const remove = (result: MockedResponse['result']): MockedResponse => ({ request: { query: DELETE_STRATEGIC_SHORTLIST, variables: { id: 'l1' } }, result });
  const open = (mocks: MockedResponse[]) => show(<ShortlistsDrawer anchorId="host-1" onClose={vi.fn()} />, mocks);

  it('lists who is on each, with the note when there is one', async () => {
    open([list(shortlist(), shortlist({ id: 'l2', name: 'February', note: '', entities: [] }))]);
    const first = await screen.findByTestId('shortlist-l1');
    expect(first).toHaveTextContent('Clay Cafe (Venue)');
    expect(first).toHaveTextContent('Call first');
    expect(first).toHaveTextContent('Test Admin');
    expect(screen.getByTestId('shortlist-l2')).not.toHaveTextContent('Call first');
  });

  it('deletes one after a yes and reads the list again', async () => {
    open([list(shortlist()), remove({ data: { deleteStrategicShortlist: true } }), list()]);
    fireEvent.click(await screen.findByRole('button', { name: bin }));
    await answer(title, bin);
    expect(await screen.findByText(t('strategic.shortlist.empty'))).toBeInTheDocument();
    expect(screen.getByText(t('strategic.shortlist.removed'))).toBeInTheDocument();
  });

  it('keeps it on a no, and says why when the server refuses', async () => {
    open([list(shortlist()), remove(refused)]);
    fireEvent.click(await screen.findByRole('button', { name: bin }));
    await answer(title, t('strategic.cancel'));
    await waitFor(() => expect(screen.queryByText(title)).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: bin }));
    await answer(title, bin);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.getByTestId('shortlist-l1')).toBeInTheDocument();
  });

  it('shows the reason when the shortlists cannot be read', async () => {
    open([{ request: { query: STRATEGIC_SHORTLISTS, variables }, result: refused }]);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
  });
});

describe('WeightsDrawer', () => {
  const weights = { category: 25, proximity: 20, events: 20, pricing: 15, capacity: 10, contact: 10 };
  const read: MockedResponse = { request: { query: STRATEGIC_SETTINGS }, result: { data: { strategicSettings: { __typename: 'StrategicWeights', ...weights, version: 3 } } } };
  const update = (result: MockedResponse['result']): MockedResponse => ({
    request: { query: UPDATE_STRATEGIC_SETTINGS, variables: { input: { ...weights, category: 30, events: 15 } } },
    result,
  });
  const open = (mocks: MockedResponse[]) => {
    const onClose = vi.fn();
    show(<WeightsDrawer onClose={onClose} />, mocks);
    return onClose;
  };
  const change = async () => {
    fireEvent.change(await screen.findByTestId('weight-category'), { target: { value: '30' } });
    fireEvent.change(screen.getByTestId('weight-events'), { target: { value: '15' } });
    fireEvent.click(screen.getByTestId('weights-save'));
  };

  it('saves new weights and closes', async () => {
    const onClose = open([read, update({ data: { updateStrategicSettings: { __typename: 'StrategicWeights', version: 4 } } })]);
    await change();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(await screen.findByText(t('strategic.weights.saved'))).toBeInTheDocument();
  });

  it('stays open with the reason when the save is refused', async () => {
    const onClose = open([read, update(refused)]);
    await change();
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('offers no form when the weights cannot be read', async () => {
    open([{ request: { query: STRATEGIC_SETTINGS }, result: refused }]);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByTestId('weights-save')).toBeNull();
  });
});
