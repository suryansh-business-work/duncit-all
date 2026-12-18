import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { FLOOR_FLAGS, m, q, sentAs, serverError, STAY_PENDING, VENUE, type SentOperation } from '../common/floor';
import { doneTask, doneTasks, mountTables as mount, plan, table, task, tasks } from './tableFixtures';

describe('Tables tool: flags and load states', () => {
  it('shows the calm switched-off notice and asks nothing while Tables is off', async () => {
    const sent: SentOperation[] = [];
    mount({ flags: [], sent });
    expect(await screen.findByTestId('venue-smart-tables-off')).toHaveTextContent('switched off');
    expect(sentAs(sent, 'VenueSmartTables')).toHaveLength(0);
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mount({ answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-tables-loading')).toHaveAttribute('role', 'status');
  });

  it('shows the switched-off notice when the server answers FEATURE_DISABLED', async () => {
    mount({ answers: { VenueSmartTables: serverError('FEATURE_DISABLED'), VenueSmartStaffTasks: tasks([]) } });
    expect(await screen.findByTestId('tables-off')).toBeInTheDocument();
    expect(screen.queryByTestId('tables-error')).toBeNull();
  });

  it('shows a failed read with the server words and reads again on Try again', async () => {
    let fail = true;
    const sent: SentOperation[] = [];
    const host = mount({
      sent,
      answers: { VenueSmartTables: () => (fail ? serverError('INTERNAL', 'Tables are down') : plan()), VenueSmartStaffTasks: tasks([]) },
    });
    const alert = await screen.findByTestId('tables-error');
    expect(alert).toHaveTextContent('Tables are down');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('table-card-t-1')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueSmartTables')).toEqual([{ venue_id: VENUE }, { venue_id: VENUE }]);
    expect(host.logger.error).not.toHaveBeenCalled();
  });

  it('logs a Try again that fails again instead of dropping it', async () => {
    let calls = 0;
    const host = mount({
      answers: {
        VenueSmartTables: () => {
          calls += 1;
          return serverError('INTERNAL', 'Still down');
        },
        VenueSmartStaffTasks: tasks([]),
      },
    });
    fireEvent.click(within(await screen.findByTestId('tables-error')).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(host.logger.error).toHaveBeenCalled());
    expect(calls).toBe(2);
    expect(host.logger.error.mock.calls[0]?.slice(0, 2)).toEqual(['venue-smart', 'tables']);
  });

  it('says there are no tables yet, with how to start', async () => {
    mount({ answers: { VenueSmartTables: plan([], []), VenueSmartStaffTasks: tasks([]) } });
    const empty = await screen.findByTestId('tables-empty');
    expect(empty).toHaveTextContent('No tables yet');
    expect(empty).toHaveTextContent('Add your tables');
  });
});

describe('Tables tool: the floor plan', () => {
  it('lists each table with its seats and status, and opens one through the host', async () => {
    const host = mount({ answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([]) } });
    const card = await screen.findByTestId('table-card-t-1');
    expect(card).toHaveTextContent('T1');
    expect(card).toHaveTextContent('4 seats');
    expect(card).toHaveTextContent('Free');
    fireEvent.click(within(card).getByRole('button', { name: 'T1, Free, Just now' }));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'table', id: 't-1' });
  });

  it('counts the tables by status, for the picked floor only', async () => {
    const tables = [table(), table({ id: 't-2', label: 'T2', status: 'IN_USE' }), table({ id: 't-3', label: 'R1', floor: 'Roof', status: 'IN_USE' })];
    mount({ answers: { VenueSmartTables: plan(tables, ['Ground', 'Roof']), VenueSmartStaffTasks: tasks([]) } });
    const counts = await screen.findByRole('group', { name: 'Tables by status' });
    const words = () => Array.from(counts.children, (chip) => chip.textContent);
    expect(words()).toEqual(['Free: 1', 'Occupied: 2', 'Needs cleaning: 0', 'Reserved: 0']);
    fireEvent.click(screen.getByTestId('floor-chip-Roof'));
    expect(words()).toEqual(['Free: 0', 'Occupied: 1', 'Needs cleaning: 0', 'Reserved: 0']);
  });

  it('shows floor chips only with more than one floor, and filters the tables by floor', async () => {
    const tables = [table(), table({ id: 't-2', label: 'R1', floor: 'Roof' })];
    mount({ answers: { VenueSmartTables: plan(tables, ['Ground', 'Roof']), VenueSmartStaffTasks: tasks([]) } });
    const all = await screen.findByTestId('floor-chip-all');
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('table-card-t-2')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('floor-chip-Roof'));
    expect(screen.getByTestId('floor-chip-Roof')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('table-card-t-1')).toBeNull();
    expect(screen.getByTestId('table-card-t-2')).toBeInTheDocument();
  });

  it('has no floor chips for a single floor', async () => {
    mount({ answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([]) } });
    await screen.findByTestId('table-card-t-1');
    expect(screen.queryByTestId('floor-chip-all')).toBeNull();
  });

  it('marks a table the camera saw occupied only while Table monitoring is on', async () => {
    const seen = table({ status: 'IN_USE', status_source: 'CAMERA' });
    mount({ answers: { VenueSmartTables: plan([seen]), VenueSmartStaffTasks: tasks([]) } });
    expect(await screen.findByTestId('table-camera-t-1')).toHaveTextContent('Camera says occupied');
  });

  it('does not mark it while Table monitoring is off', async () => {
    const seen = table({ status: 'IN_USE', status_source: 'CAMERA' });
    mount({
      flags: FLOOR_FLAGS.filter((flag) => flag !== VENUE_SMART_FLAGS.TABLE_MONITORING),
      answers: { VenueSmartTables: plan([seen]), VenueSmartStaffTasks: tasks([]) },
    });
    expect(await screen.findByTestId('table-card-t-1')).toHaveTextContent('Occupied');
    expect(screen.queryByTestId('table-camera-t-1')).toBeNull();
  });
});

describe('Tables tool: how long a table has been so', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says it on the card and moves on each minute', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-17T08:12:00.000Z'));
    mount({ answers: { VenueSmartTables: plan([table({ status: 'IN_USE', status_changed_at: '2026-12-17T08:00:00.000Z' })]), VenueSmartStaffTasks: tasks([]) } });
    await vi.waitFor(() => expect(screen.getByTestId('table-time-t-1')).toHaveTextContent('12 min'));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByTestId('table-time-t-1')).toHaveTextContent('13 min');
    expect(screen.getByRole('button', { name: 'T1, Occupied, 13 min' })).toBeInTheDocument();
  });
});

describe('Tables tool: completed tasks', () => {
  it('reads the finished tasks only once Show completed is pressed, and hides them again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([]), VenueSmartCompletedTasks: doneTasks([doneTask(), doneTask({ id: 'done-2', table_label: 'T9', kind: 'CLEAN_TABLE', done_by: 'Asha' })]) } });
    const toggle = await screen.findByRole('button', { name: 'Show completed' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(sentAs(sent, 'VenueSmartCompletedTasks')).toHaveLength(0);
    fireEvent.click(toggle);
    const list = await screen.findByRole('list');
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('T1 · Calling for staff');
    expect(rows[0]).toHaveTextContent(/Ravi · .*2026/);
    expect(rows[1]).toHaveTextContent('T9 · Needs clearing');
    expect(sentAs(sent, 'VenueSmartCompletedTasks')).toEqual([{ venue_id: VENUE }]);
    fireEvent.click(screen.getByRole('button', { name: 'Hide completed' }));
    expect(screen.queryByTestId('staff-tasks-completed')).toBeNull();
  });

  it('shows the 20 newest of a long list', async () => {
    const many = Array.from({ length: 23 }, (_, index) => doneTask({ id: `done-${index}` }));
    mount({ answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([]), VenueSmartCompletedTasks: doneTasks(many) } });
    fireEvent.click(await screen.findByTestId('staff-tasks-completed-toggle'));
    expect(await screen.findByTestId('staff-task-completed-done-19')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-task-completed-done-20')).toBeNull();
  });

  it('says when nothing is completed, and reads again once a task is done', async () => {
    let finished = false;
    mount({
      answers: {
        VenueSmartTables: plan(),
        VenueSmartStaffTasks: () => tasks(finished ? [] : [task()]),
        VenueSmartCompletedTasks: () => doneTasks(finished ? [doneTask()] : []),
        CompleteVenueSmartStaffTask: () => {
          finished = true;
          return m({ completeVenueStaffTask: { id: 'task-1' } });
        },
      },
    });
    fireEvent.click(await screen.findByTestId('staff-tasks-completed-toggle'));
    expect(await screen.findByTestId('staff-tasks-completed-empty')).toHaveTextContent('Nothing completed yet.');
    fireEvent.click(screen.getByRole('button', { name: 'Done T1' }));
    expect(await screen.findByTestId('staff-task-completed-done-1')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-tasks')).toBeNull();
  });

  it('shows a failed read of them with Try again', async () => {
    let fail = true;
    mount({
      answers: {
        VenueSmartTables: plan(),
        VenueSmartStaffTasks: tasks([]),
        VenueSmartCompletedTasks: () => (fail ? serverError('INTERNAL', 'History is down') : doneTasks()),
      },
    });
    fireEvent.click(await screen.findByTestId('staff-tasks-completed-toggle'));
    const alert = await screen.findByTestId('staff-tasks-completed-error');
    expect(alert).toHaveTextContent('History is down');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('staff-task-completed-done-1')).toBeInTheDocument();
  });
});

describe('Tables tool: guests calling', () => {
  it('lists calls newest first; Accept and Done send the task and read the calls again', async () => {
    const sent: SentOperation[] = [];
    const older = task({ id: 'task-0', table_label: 'T9', kind: 'CLEAN_TABLE', status: 'ACCEPTED', accepted_by: 'Ravi', created_at: '2026-12-17T07:00:00.000Z' });
    mount({
      sent,
      answers: {
        VenueSmartTables: plan(),
        VenueSmartStaffTasks: tasks([older, task()]),
        AcceptVenueSmartStaffTask: m({ acceptVenueStaffTask: { id: 'task-1' } }),
        CompleteVenueSmartStaffTask: m({ completeVenueStaffTask: { id: 'task-0' } }),
      },
    });
    const card = await screen.findByTestId('staff-tasks');
    const rows = within(card).getAllByTestId(/^staff-task-task-/);
    expect(rows.map((row) => row.dataset.testid)).toEqual(['staff-task-task-1', 'staff-task-task-0']);
    expect(rows[0]).toHaveTextContent('Calling for staff');
    expect(rows[1]).toHaveTextContent('Needs clearing · Taken by Ravi');
    // A taken task has only Done.
    expect(screen.queryByTestId('staff-task-accept-task-0')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Accept T1' }));
    await waitFor(() => expect(sentAs(sent, 'AcceptVenueSmartStaffTask')).toEqual([{ id: 'task-1' }]));
    await waitFor(() => expect(sentAs(sent, 'VenueSmartStaffTasks').length).toBeGreaterThanOrEqual(2));
    fireEvent.click(screen.getByRole('button', { name: 'Done T9' }));
    await waitFor(() => expect(sentAs(sent, 'CompleteVenueSmartStaffTask')).toEqual([{ id: 'task-0' }]));
  });

  it('says so when a call could not be settled, and reads nothing again', async () => {
    const sent: SentOperation[] = [];
    const host = mount({
      sent,
      answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks(), CompleteVenueSmartStaffTask: serverError('NOT_FOUND', 'That call was already closed') },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Done T1' }));
    expect(await screen.findByTestId('staff-tasks-failed')).toHaveTextContent('That call was already closed');
    expect(sentAs(sent, 'VenueSmartStaffTasks')).toHaveLength(1);
    expect(host.logger.error).toHaveBeenCalledWith('venue-smart', 'staffTask', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('shows nothing when no guest is calling', async () => {
    mount({ answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([]) } });
    await screen.findByTestId('table-card-t-1');
    await waitFor(() => expect(screen.queryByTestId('staff-tasks-loading')).toBeNull());
    expect(screen.queryByTestId('staff-tasks')).toBeNull();
  });

  it('shows a failed calls read with its own Try again', async () => {
    mount({ answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: serverError('INTERNAL', 'Calls are down') } });
    expect(await screen.findByTestId('staff-tasks-error')).toHaveTextContent('Calls are down');
  });

  it('asks for no calls while Staff tasks is off', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, flags: [VENUE_SMART_FLAGS.TABLES], answers: { VenueSmartTables: plan() } });
    await screen.findByTestId('table-card-t-1');
    expect(sentAs(sent, 'VenueSmartStaffTasks')).toHaveLength(0);
  });
});
