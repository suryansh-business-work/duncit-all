import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { gql } from '@apollo/client';
import { ANSWER_SCHEDULE_CHANGE_SDL, MY_SCHEDULE_CHANGE_SDL, type PodScheduleChange } from '@duncit/utils';
import { GraphQLError } from 'graphql';
import { describe, expect, it, vi } from 'vitest';
import ScheduleChangeCard from '../ScheduleChangeCard';

const change: PodScheduleChange = {
  id: 'c1',
  pod_id: 'p1',
  previous_date_time: '2027-01-02T11:30:00.000Z',
  previous_venue_name: 'Dek Cafe',
  new_date_time: '2027-01-03T11:30:00.000Z',
  new_venue_name: 'Roof Club',
  decision: null,
  refund_amount: 500,
  currency_symbol: 'Rs',
};
const read = (value: PodScheduleChange | null): MockedResponse => ({
  request: { query: gql(MY_SCHEDULE_CHANGE_SDL), variables: { podId: 'p1' } },
  result: { data: { myPodScheduleChange: value } },
});
const reply = (accept: boolean, over: Partial<PodScheduleChange>, changeId = 'c1'): MockedResponse => ({
  request: { query: gql(ANSWER_SCHEDULE_CHANGE_SDL), variables: { podId: 'p1', changeId, accept } },
  result: { data: { answerPodScheduleChange: { ...change, id: changeId, ...over } } },
});
const show = (mocks: MockedResponse[], onAnswered = vi.fn().mockResolvedValue(undefined)) => {
  const view = render(
    <MockedProvider mocks={mocks}>
      <ScheduleChangeCard podId="p1" onAnswered={onAnswered} />
    </MockedProvider>,
  );
  return { ...view, onAnswered };
};

describe('ScheduleChangeCard', () => {
  it('shows both plans and the refund, and keeps the spot on request', async () => {
    const { onAnswered } = show([read(change), reply(true, { decision: 'ACCEPTED', refund_amount: 0 })]);
    expect(await screen.findByTestId('schedule-change-before')).toHaveTextContent(/2027.*, Dek Cafe/);
    expect(screen.getByTestId('schedule-change-now')).toHaveTextContent(/2027.*, Roof Club/);
    expect(screen.getByTestId('schedule-change')).toHaveTextContent('get Rs500.00 back');
    expect(screen.getByTestId('schedule-change')).toHaveTextContent('If you do nothing, you keep your spot.');
    fireEvent.click(screen.getByTestId('schedule-change-keep'));
    expect(await screen.findByTestId('schedule-change-answered')).toHaveTextContent('You kept your spot.');
    expect(onAnswered).toHaveBeenCalledTimes(1);
  });

  it('asks again before giving the spot up, and going back changes nothing', async () => {
    const { onAnswered } = show([read(change), reply(false, { decision: 'CANCELLED' })]);
    fireEvent.click(await screen.findByTestId('schedule-change-leave'));
    fireEvent.click(screen.getByTestId('schedule-change-confirm-cancel'));
    await waitFor(() => expect(screen.queryByTestId('schedule-change-confirm')).toBeNull());
    expect(onAnswered).not.toHaveBeenCalled();

    onAnswered.mockRejectedValue(new Error('offline'));
    fireEvent.click(screen.getByTestId('schedule-change-leave'));
    fireEvent.click(await screen.findByTestId('schedule-change-confirm-confirm'));
    expect(await screen.findByTestId('schedule-change-answered')).toHaveTextContent('Rs500.00 is on its way back to you.');
    expect(onAnswered).toHaveBeenCalledTimes(1);
  });

  it('says why an answer was refused, and lets the guest try again', async () => {
    show([
      read(change),
      {
        request: { query: gql(ANSWER_SCHEDULE_CHANGE_SDL), variables: { podId: 'p1', changeId: 'c1', accept: true } },
        result: { errors: [new GraphQLError('This pod has already started.')] },
      },
    ]);
    fireEvent.click(await screen.findByTestId('schedule-change-keep'));
    expect(await screen.findByTestId('schedule-change-error')).toHaveTextContent('This pod has already started.');
    expect(screen.getByTestId('schedule-change-keep')).toBeEnabled();
  });

  it('promises no money when nothing is left to refund, and names no unknown time', async () => {
    show([read({ ...change, previous_date_time: null, previous_venue_name: '', refund_amount: 0 })]);
    expect(await screen.findByTestId('schedule-change-before')).toHaveTextContent(/^Before$/);
    expect(screen.getByTestId('schedule-change')).not.toHaveTextContent('Rs');
  });

  it('shows nothing when there is no choice to make', async () => {
    const { container } = show([read(null)]);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('keeps asking when the server answers without a booking', async () => {
    show([
      read(change),
      {
        request: { query: gql(ANSWER_SCHEDULE_CHANGE_SDL), variables: { podId: 'p1', changeId: 'c1', accept: true } },
        result: { data: undefined },
      },
    ]);
    fireEvent.click(await screen.findByTestId('schedule-change-keep'));
    await waitFor(() => expect(screen.getByTestId('schedule-change-keep')).toBeEnabled());
    expect(screen.queryByTestId('schedule-change-answered')).toBeNull();
  });
});
