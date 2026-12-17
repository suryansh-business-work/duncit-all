import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, sentAs, serverError, VENUE, type SentOperation } from '../common/floor';
import { mountTables as mount, plan, tasks } from './tableFixtures';

describe('Tables tool: adding a table', () => {
  it('saves a new table with the venue, then reads the floor plan again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([]), SaveVenueSmartTable: m({ saveVenueTable: { id: 't-9' } }) } });
    fireEvent.click(await screen.findByTestId('tables-add'));
    const dialog = screen.getByTestId('table-dialog');
    expect(within(dialog).getByText('Add a table')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Table name/), { target: { value: 'T9' } });
    fireEvent.change(within(dialog).getByLabelText(/Seats/), { target: { value: '6' } });
    fireEvent.click(within(dialog).getByTestId('table-form-submit'));
    await waitFor(() => expect(screen.queryByTestId('table-dialog')).toBeNull());
    expect(sentAs(sent, 'SaveVenueSmartTable')).toEqual([{ input: expect.objectContaining({ venue_id: VENUE, label: 'T9', seats: 6 }) }]);
    expect(sentAs(sent, 'SaveVenueSmartTable')[0]?.input).not.toHaveProperty('id');
    await waitFor(() => expect(sentAs(sent, 'VenueSmartTables')).toHaveLength(2));
  });

  it('keeps the dialog open with the server refusal, and Cancel closes it', async () => {
    mount({ answers: { VenueSmartTables: plan(), VenueSmartStaffTasks: tasks([]), SaveVenueSmartTable: serverError('BAD_USER_INPUT', 'A table called T9 exists') } });
    fireEvent.click(await screen.findByTestId('tables-add'));
    fireEvent.change(screen.getByLabelText(/Table name/), { target: { value: 'T9' } });
    fireEvent.change(screen.getByLabelText(/Seats/), { target: { value: '2' } });
    fireEvent.click(screen.getByTestId('table-form-submit'));
    expect(await screen.findByTestId('table-form-error')).toHaveTextContent('A table called T9 exists');
    fireEvent.click(screen.getByTestId('table-form-cancel'));
    await waitFor(() => expect(screen.queryByTestId('table-dialog')).toBeNull());
  });
});
