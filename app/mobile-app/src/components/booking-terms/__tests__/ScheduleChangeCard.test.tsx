import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { ScheduleChangeCard } from '@/components/booking-terms/ScheduleChangeCard';
import { AnswerScheduleChangeDocument, MyScheduleChangeDocument } from '@/graphql/schedule-change';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';
import { renderWithProviders } from '@/utils/test-utils';

let mockRefresh: () => void;
jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (handler: () => void) => {
    mockRefresh = handler;
  },
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as unknown as jest.Mock;
const change = {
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
let open: object | null;
let reply: () => Promise<unknown>;
const onAnswered = jest.fn();
const show = () => renderWithProviders(<ScheduleChangeCard podId="p1" onAnswered={onAnswered} />);

beforeEach(() => {
  jest.clearAllMocks();
  useMeStore.setState({ data: { me: { user_id: 'u1' } } } as never);
  open = change;
  request.mockImplementation((doc: unknown) =>
    doc === MyScheduleChangeDocument ? Promise.resolve({ myPodScheduleChange: open }) : reply(),
  );
});

describe('ScheduleChangeCard', () => {
  it('shows both plans and the refund, and keeps the spot on request', async () => {
    reply = () =>
      Promise.resolve({
        answerPodScheduleChange: { ...change, decision: 'ACCEPTED', refund_amount: 0 },
      });
    show();
    expect(await screen.findByText(/2027.*, Dek Cafe/)).toBeTruthy();
    expect(screen.getByText(/2027.*, Roof Club/)).toBeTruthy();
    expect(screen.getByText(/get Rs500(\.00)? back/)).toBeTruthy();
    expect(screen.getByText('If you do nothing, you keep your spot.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('schedule-change-keep'));
    expect(await screen.findByText('You kept your spot. See you there.')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      AnswerScheduleChangeDocument,
      { podId: 'p1', changeId: 'c1', accept: true },
      { auth: true },
    );
    expect(onAnswered).toHaveBeenCalledTimes(1);
  });

  it('asks again before giving the spot up, and going back changes nothing', async () => {
    reply = () =>
      Promise.resolve({ answerPodScheduleChange: { ...change, decision: 'CANCELLED' } });
    show();
    fireEvent.press(await screen.findByTestId('schedule-change-leave'));
    fireEvent.press(screen.getByTestId('schedule-change-confirm-cancel'));
    await waitFor(() => expect(screen.queryByTestId('schedule-change-confirm')).toBeNull());
    expect(request).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('schedule-change-leave'));
    fireEvent.press(screen.getByTestId('schedule-change-confirm-confirm'));
    expect(await screen.findByText(/Rs500(\.00)? is on its way back to you\./)).toBeTruthy();
    expect(onAnswered).toHaveBeenCalledTimes(1);
  });

  it('says why an answer was refused, and lets the guest try again', async () => {
    reply = () => Promise.reject(new Error('This pod has already started.'));
    show();
    fireEvent.press(await screen.findByTestId('schedule-change-keep'));
    expect(await screen.findByText('This pod has already started.')).toBeTruthy();
    expect(screen.getByTestId('schedule-change-keep')).toBeTruthy();
    expect(onAnswered).not.toHaveBeenCalled();
  });

  it('asks again when the pod moves once more after an answer', async () => {
    reply = () => Promise.resolve({ answerPodScheduleChange: { ...change, decision: 'ACCEPTED' } });
    show();
    fireEvent.press(await screen.findByTestId('schedule-change-keep'));
    expect(await screen.findByTestId('schedule-change-answered')).toBeTruthy();
    open = { ...change, id: 'c2', new_venue_name: 'Garden' };
    act(() => mockRefresh());
    expect(await screen.findByText(/, Garden/)).toBeTruthy();
  });

  it('promises no money when nothing is left to refund, and names no unknown time', async () => {
    open = { ...change, previous_date_time: null, previous_venue_name: '', refund_amount: 0 };
    show();
    expect(await screen.findByText(/, Roof Club/)).toBeTruthy();
    expect(screen.queryByText(/Rs/)).toBeNull();
  });

  it('shows nothing without a choice to make, and asks nothing for a guest', async () => {
    open = null;
    const view = show();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('schedule-change')).toBeNull();
    view.unmount();

    request.mockClear();
    useMeStore.setState({ data: undefined } as never);
    show();
    expect(request).not.toHaveBeenCalled();
  });

  it('logs a failed read and shows nothing', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined as never);
    request.mockRejectedValue(new Error('down'));
    show();
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('schedule-change', 'load', expect.anything()),
    );
    expect(screen.queryByTestId('schedule-change')).toBeNull();
  });
});
