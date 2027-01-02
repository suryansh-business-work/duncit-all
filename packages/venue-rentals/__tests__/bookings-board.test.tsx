/** The bookings board's row actions: the venue's worded Open, and Finance's eye. */
import type { DuncitColumn } from '@duncit/table';
import type { RentalBookingRow } from '@duncit/utils';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import RentalBookingsBoard from '../src/bookings/RentalBookingsBoard';
import { booking } from './support/booking-fixture';

const rows = [booking({ id: 'rb-1', name: 'Racket' }), booking({ id: 'rb-2', name: 'Net' })];

// The grid itself is @duncit/table's; only the actions cell it is handed matters here.
vi.mock('@duncit/table', () => ({
  EM_DASH: '—',
  DuncitTable: ({ columns }: { columns: DuncitColumn<RentalBookingRow>[] }) => {
    const actions = columns.find((column) => column.field === 'actions');
    return (
      <div>
        {rows.map((row) => (
          <div key={row.id} data-testid={`row-${row.id}`}>
            {actions?.cellRenderer?.(row)}
          </div>
        ))}
      </div>
    );
  },
}));
vi.mock('../src/bookings/detail/RentalDetailDrawer', () => ({
  default: ({ rentalId }: { rentalId: string | null }) => <p data-testid="open-rental">{rentalId ?? 'none'}</p>,
}));

const board = (wordedOpen?: boolean) =>
  render(
    <MemoryRouter>
      <RentalBookingsBoard
        tableId="t"
        fetchRows={vi.fn()}
        updateRowRef={{ current: null }}
        // Only the first rental still waits to be marked.
        renderActions={(row) => (row.id === 'rb-1' ? <button type="button">Mark</button> : null)}
        wordedOpen={wordedOpen}
      />
    </MemoryRouter>
  );

describe('the rental bookings board actions', () => {
  it('words Open after the mark button, and "Open rental" on a row with nothing else to do', () => {
    board(true);
    const marked = screen.getByRole('button', { name: 'Open, Racket' });
    expect(marked).toHaveTextContent('Open');
    expect(screen.getByTestId('row-rb-1')).toHaveTextContent('MarkOpen');
    const closed = screen.getByRole('button', { name: 'Open rental, Net' });
    expect(closed).toHaveTextContent('Open rental');

    fireEvent.click(closed);
    expect(screen.getByTestId('open-rental')).toHaveTextContent('rb-2');
  });

  it('keeps the eye button before the row action where worded Open is not asked for', () => {
    board();
    expect(screen.queryByText('Open rental')).not.toBeInTheDocument();
    const eye = screen.getByRole('button', { name: 'Open the rental of Racket' });
    const mark = screen.getByRole('button', { name: 'Mark' });
    expect(eye.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(eye);
    expect(screen.getByTestId('open-rental')).toHaveTextContent('rb-1');
  });
});
