import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotetakerConsole from '../src/console/NotetakerConsole';
import {
  CONNECT_NOTETAKER_CALENDAR,
  DISCONNECT_NOTETAKER_CALENDAR,
  NOTETAKER_AVAILABILITY,
  NOTETAKER_MEETINGS_TABLE,
  SCHEDULE_NOTETAKER_MEETING,
  SET_NOTETAKER_CALENDAR_AUTO_JOIN,
  SYNC_NOTETAKER_CALENDAR,
} from '../src/operations';
import { answer, asked, busy, client, mutationOf, refetchOf, resetApollo } from './hooks-mock';
import { fetchArgs, reloadRows, rows, seen } from './table-mock';
import { en, renderWithProviders } from './testkit';
import { availability, row } from './fixtures';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));

beforeEach(() => {
  resetApollo();
  rows.current = [];
  reloadRows.mockReset();
  fetchArgs.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const showConsole = (over = {}, route = '/notetaker') => {
  answer(NOTETAKER_AVAILABILITY, { data: { notetakerAvailability: availability(over) } });
  return renderWithProviders(<NotetakerConsole source="CRM" />, { route });
};

describe('NotetakerConsole', () => {
  it('asks for this console’s availability and lists its upcoming meetings first', () => {
    showConsole();
    expect(screen.getByRole('heading', { name: en('notetaker.console.title.CRM') })).toBeInTheDocument();
    expect(asked.get(NOTETAKER_AVAILABILITY)?.variables).toEqual({ source: 'CRM' });
    expect(screen.getByText(en('notetaker.console.seesAll'))).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: en('notetaker.bucket.UPCOMING') })).toHaveAttribute('aria-selected', 'true');
    expect(seen.current?.tableId).toBe('notetaker.CRM.UPCOMING');
    expect(fetchArgs).toHaveBeenLastCalledWith(client, NOTETAKER_MEETINGS_TABLE, 'notetakerMeetingsTable', { extraVariables: { source: 'CRM', bucket: 'UPCOMING', link_entity_id: null } }, ['CRM', 'UPCOMING', undefined]);
    expect(screen.getByText(en('notetaker.table.empty'))).toBeInTheDocument();
  });

  it('says a member sees only their own meetings', () => {
    showConsole({ sees_all: false });
    expect(screen.getByText(en('notetaker.console.seesOwn'))).toBeInTheDocument();
  });

  it('opens the tab in the address and lists that bucket', () => {
    showConsole({}, '/notetaker?selectedtab=FAILED');
    expect(screen.getByRole('tab', { name: en('notetaker.bucket.FAILED') })).toHaveAttribute('aria-selected', 'true');
    expect(seen.current?.tableId).toBe('notetaker.CRM.FAILED');
  });

  it('re-reads the Live list every 5 seconds, and only on the Live tab', () => {
    vi.useFakeTimers();
    showConsole({}, '/notetaker?selectedtab=LIVE');
    act(() => vi.advanceTimersByTime(5000));
    expect(reloadRows).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(10_000));
    expect(reloadRows).toHaveBeenCalledTimes(3);
    act(() => fireEvent.click(screen.getByRole('tab', { name: en('notetaker.bucket.COMPLETED') })));
    act(() => vi.advanceTimersByTime(20_000));
    expect(reloadRows).toHaveBeenCalledTimes(3);
  });

  it('does not poll the Upcoming list', () => {
    vi.useFakeTimers();
    showConsole();
    act(() => vi.advanceTimersByTime(20_000));
    expect(reloadRows).not.toHaveBeenCalled();
  });

  it('re-reads the availability when the person comes back to the tab', () => {
    const { unmount } = showConsole();
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(refetchOf(NOTETAKER_AVAILABILITY)).toHaveBeenCalledTimes(1);
    unmount();
    window.dispatchEvent(new Event('focus'));
    expect(refetchOf(NOTETAKER_AVAILABILITY)).toHaveBeenCalledTimes(1);
  });

  it('keeps the page up when that re-read fails: the error comes back through the query', async () => {
    showConsole();
    const refetch = refetchOf(NOTETAKER_AVAILABILITY);
    refetch.mockRejectedValueOnce(new Error('Offline.'));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    await expect(refetch.mock.results[0].value).rejects.toThrow('Offline.');
    expect(screen.getByTestId('notetaker-console')).toBeInTheDocument();
  });

  it('opens a meeting at its own address', async () => {
    rows.current = [row()];
    showConsole();
    await userEvent.click(screen.getByRole('button', { name: 'open Cafe Aroma walkthrough' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/notetaker/m1');
  });

  it('turns the buttons off and says why when the console is off', () => {
    showConsole({ enabled: false, reason: 'Turned off in Tech.' });
    expect(screen.getByTestId('notetaker-off')).toHaveTextContent(`${en('notetaker.console.off')} Turned off in Tech.`);
    expect(screen.getByTestId('notetaker-join-now')).toBeDisabled();
    expect(screen.getByTestId('notetaker-schedule')).toBeDisabled();
    expect(screen.getByTestId('notetaker-sync')).toBeDisabled();
  });

  it('says only that it is off when no reason was given', () => {
    showConsole({ enabled: false });
    expect(screen.getByTestId('notetaker-off')).toHaveTextContent(new RegExp(`^${en('notetaker.console.off')}$`));
  });

  it('shows the server’s error and keeps the buttons off before the availability is known', () => {
    answer(NOTETAKER_AVAILABILITY, { error: new Error('Not allowed.') });
    renderWithProviders(<NotetakerConsole source="AI" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Not allowed.');
    expect(screen.getByTestId('notetaker-join-now')).toBeDisabled();
    expect(screen.queryByTestId('notetaker-calendar')).not.toBeInTheDocument();
  });

  it('opens the form at Join now or at a time, sends it, then re-reads the list', async () => {
    const user = userEvent.setup();
    showConsole();
    await user.click(screen.getByTestId('notetaker-schedule'));
    expect(screen.getByRole('radio', { name: en('notetaker.schedule.later') })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('notetaker-schedule-form')).not.toBeInTheDocument());

    await user.click(screen.getByTestId('notetaker-join-now'));
    const form = screen.getByTestId('notetaker-schedule-form');
    expect(within(form).getByRole('radio', { name: en('notetaker.schedule.now') })).toBeChecked();
    await user.type(within(form).getByLabelText(new RegExp(en('notetaker.schedule.titleLabel'))), 'Weekly sync');
    await user.type(within(form).getByLabelText(new RegExp(en('notetaker.schedule.meetUrl'))), 'https://meet.google.com/abc-defg-hij');
    await user.click(within(form).getByRole('checkbox'));
    await user.click(within(form).getByRole('button', { name: en('notetaker.schedule.submit') }));

    await waitFor(() => expect(mutationOf(SCHEDULE_NOTETAKER_MEETING)).toHaveBeenCalledTimes(1));
    expect(mutationOf(SCHEDULE_NOTETAKER_MEETING).mock.calls[0][0].variables.input).toMatchObject({
      source: 'CRM',
      title: 'Weekly sync',
      meeting_url: 'https://meet.google.com/abc-defg-hij',
      scheduled_at: null,
      consent_confirmed: true,
      link_kind: null,
    });
    expect(await screen.findByText(en('notetaker.toast.scheduled'))).toBeInTheDocument();
    expect(reloadRows).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('notetaker-schedule-form')).not.toBeInTheDocument());
  });
});

describe('ScheduleDialog', () => {
  it('keeps the form open with the server’s reason when sending failed', async () => {
    const user = userEvent.setup();
    mutationOf(SCHEDULE_NOTETAKER_MEETING).mockRejectedValueOnce(new Error('The queue is full.'));
    showConsole();
    await user.click(screen.getByTestId('notetaker-join-now'));
    const form = screen.getByTestId('notetaker-schedule-form');
    await user.type(within(form).getByLabelText(new RegExp(en('notetaker.schedule.titleLabel'))), 'Sync');
    await user.type(within(form).getByLabelText(new RegExp(en('notetaker.schedule.meetUrl'))), 'https://meet.google.com/abc-defg-hij');
    await user.click(within(form).getByRole('checkbox'));
    await user.click(within(form).getByRole('button', { name: en('notetaker.schedule.submit') }));
    expect(await screen.findByText('The queue is full.')).toBeInTheDocument();
    expect(screen.getByTestId('notetaker-schedule-form')).toBeInTheDocument();
    expect(reloadRows).not.toHaveBeenCalled();
  });
});

describe('CalendarControls', () => {
  it('turns auto-join on, says so and re-reads the availability and the list', async () => {
    showConsole();
    await userEvent.click(screen.getByRole('switch', { name: en('notetaker.calendar.autoJoin') }));
    expect(mutationOf(SET_NOTETAKER_CALENDAR_AUTO_JOIN)).toHaveBeenCalledWith({ variables: { source: 'CRM', enabled: true } });
    expect(await screen.findByText(en('notetaker.calendar.autoJoinOn'))).toBeInTheDocument();
    expect(refetchOf(NOTETAKER_AVAILABILITY)).toHaveBeenCalled();
    expect(reloadRows).toHaveBeenCalled();
  });

  it('turns auto-join off', async () => {
    showConsole({ calendar_auto_join: true });
    const toggle = screen.getByRole('switch', { name: en('notetaker.calendar.autoJoin') });
    expect(toggle).toHaveAccessibleDescription(en('notetaker.calendar.autoJoinHint'));
    await userEvent.click(toggle);
    expect(mutationOf(SET_NOTETAKER_CALENDAR_AUTO_JOIN)).toHaveBeenCalledWith({ variables: { source: 'CRM', enabled: false } });
    expect(await screen.findByText(en('notetaker.calendar.autoJoinOff'))).toBeInTheDocument();
  });

  it('keeps the list as it was when auto-join could not be changed', async () => {
    mutationOf(SET_NOTETAKER_CALENDAR_AUTO_JOIN).mockRejectedValueOnce(new Error('Connect the calendar first.'));
    showConsole();
    await userEvent.click(screen.getByRole('switch', { name: en('notetaker.calendar.autoJoin') }));
    expect(await screen.findByText('Connect the calendar first.')).toBeInTheDocument();
    expect(refetchOf(NOTETAKER_AVAILABILITY)).not.toHaveBeenCalled();
  });

  it('shows who is connected; syncs and says how many meetings came in', async () => {
    mutationOf(SYNC_NOTETAKER_CALENDAR).mockResolvedValueOnce({ data: { syncNotetakerCalendar: 3 } });
    showConsole();
    expect(screen.getByText(en('notetaker.calendar.connectedAs', { vars: { email: 'riya@duncit.com' } }))).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('notetaker-sync'));
    expect(mutationOf(SYNC_NOTETAKER_CALENDAR)).toHaveBeenCalledWith({ variables: { source: 'CRM' } });
    expect(await screen.findByText(en('notetaker.calendar.synced', { vars: { count: 3 } }))).toBeInTheDocument();
    expect(reloadRows).toHaveBeenCalled();
  });

  it('reads a sync without a count as none, and a failed sync changes nothing', async () => {
    showConsole();
    await userEvent.click(screen.getByTestId('notetaker-sync'));
    expect(await screen.findByText(en('notetaker.calendar.synced', { vars: { count: 0 } }))).toBeInTheDocument();
    mutationOf(SYNC_NOTETAKER_CALENDAR).mockRejectedValueOnce(new Error('Google said no.'));
    reloadRows.mockReset();
    await userEvent.click(screen.getByTestId('notetaker-sync'));
    expect(await screen.findByText('Google said no.')).toBeInTheDocument();
    expect(reloadRows).not.toHaveBeenCalled();
  });

  it('disconnects the calendar', async () => {
    showConsole();
    await userEvent.click(screen.getByTestId('notetaker-disconnect'));
    expect(mutationOf(DISCONNECT_NOTETAKER_CALENDAR)).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(en('notetaker.calendar.disconnected'))).toBeInTheDocument();
    expect(refetchOf(NOTETAKER_AVAILABILITY)).toHaveBeenCalled();
  });

  it('does not re-read after a failed disconnect', async () => {
    mutationOf(DISCONNECT_NOTETAKER_CALENDAR).mockRejectedValueOnce(new Error('Try later.'));
    showConsole();
    await userEvent.click(screen.getByTestId('notetaker-disconnect'));
    expect(await screen.findByText('Try later.')).toBeInTheDocument();
    expect(refetchOf(NOTETAKER_AVAILABILITY)).not.toHaveBeenCalled();
  });

  it('opens Google’s consent page in a new tab that cannot reach back into the portal', async () => {
    const tab = { opener: window } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);
    mutationOf(CONNECT_NOTETAKER_CALENDAR).mockResolvedValueOnce({ data: { connectNotetakerCalendar: 'https://accounts.google.com/o/oauth2/auth?x=1' } });
    showConsole({ calendar_connected: false, calendar_email: '' });
    expect(screen.getByText(en('notetaker.calendar.notConnected'))).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: en('notetaker.calendar.autoJoin') })).toBeDisabled();
    await userEvent.click(screen.getByTestId('notetaker-connect'));
    expect(mutationOf(CONNECT_NOTETAKER_CALENDAR)).toHaveBeenCalledWith({ variables: { source: 'CRM' } });
    expect(open).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/auth?x=1', '_blank');
    expect(tab.opener).toBeNull();
  });

  it('says the pop-up was blocked, and opens nothing without a link', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    mutationOf(CONNECT_NOTETAKER_CALENDAR).mockResolvedValueOnce({ data: { connectNotetakerCalendar: 'https://accounts.google.com/x' } });
    showConsole({ calendar_connected: false });
    await userEvent.click(screen.getByTestId('notetaker-connect'));
    expect(await screen.findByText(en('notetaker.calendar.popupBlocked'))).toBeInTheDocument();
    open.mockClear();
    await userEvent.click(screen.getByTestId('notetaker-connect'));
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps the buttons off while a change is on its way', () => {
    busy.add(SET_NOTETAKER_CALENDAR_AUTO_JOIN);
    busy.add(SYNC_NOTETAKER_CALENDAR);
    busy.add(DISCONNECT_NOTETAKER_CALENDAR);
    showConsole();
    expect(screen.getByRole('switch', { name: en('notetaker.calendar.autoJoin') })).toBeDisabled();
    expect(screen.getByTestId('notetaker-sync')).toBeDisabled();
    expect(screen.getByTestId('notetaker-disconnect')).toBeDisabled();
  });
});
