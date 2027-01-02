import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { PHONE_STATUS_TONE, STATUS_TONE } from '../../src/tables/statusTone';
import { q, serverError } from '../common/floor';
import { asPhone } from '../common/phoneWidth';
import { mountTables, plan, table, task, tasks } from './tableFixtures';

afterEach(() => vi.unstubAllGlobals());

describe('Tables on a phone', () => {
  it('shows each table’s seats with its area', async () => {
    asPhone();
    mountTables({ answers: { VenueSmartTables: plan([table(), table({ id: 't-2', label: 'T2', area: null })]), VenueSmartStaffTasks: tasks([]) } });
    expect((await screen.findByTestId('table-seats-t-1')).textContent).toBe('4 seats · Window');
    expect(screen.getByTestId('table-seats-t-2').textContent).toBe('4 seats');
    expect(within(screen.getByTestId('table-seats-t-1')).getByTestId('EventSeatIcon')).toBeTruthy();
  });

  it('names a call first, then the table it is at', async () => {
    asPhone();
    mountTables({ answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([task({ status: 'ACCEPTED', accepted_by: 'Sunil' })]) } });
    const row = await screen.findByTestId('staff-task-task-1');
    expect(within(row).getByText('Calling for staff')).toBeTruthy();
    expect(within(row).getByText('T1 · Taken by Sunil')).toBeTruthy();
  });

  it('draws a table in use in the theme colour on a phone, and keeps the desktop tone', () => {
    expect(PHONE_STATUS_TONE.IN_USE).toBe('primary');
    expect(STATUS_TONE.IN_USE).toBe('error');
    expect(PHONE_STATUS_TONE.AVAILABLE).toBe(STATUS_TONE.AVAILABLE);
  });

  it('keeps the area off a desktop card', async () => {
    mountTables({ answers: { VenueSmartTables: q({ venueTables: { floors: ['Ground'], tables: [table()] } }), VenueSmartStaffTasks: serverError('INTERNAL') } });
    expect((await screen.findByTestId('table-seats-t-1')).textContent).toBe('4 seats');
  });
});
