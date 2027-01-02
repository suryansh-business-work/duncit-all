import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import RentedItemsPage from '..';

const h = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  useQuery: h.query,
}));
vi.mock('../../../app/pageMeta', () => ({ useEntityPageMeta: vi.fn() }));
vi.mock('../RentalBookingCard', () => ({
  default: ({ row }: { row: { name: string } }) => <div>{row.name}</div>,
}));

const answer = (myRentalBookings: { id: string; name: string }[]) =>
  h.query.mockReturnValue({ data: { myRentalBookings }, loading: false, refetch: vi.fn() });

const page = () =>
  render(
    <MemoryRouter>
      <RentedItemsPage />
    </MemoryRouter>
  );

describe('RentedItemsPage', () => {
  beforeEach(() => h.query.mockReset());

  it('lists every rented item', () => {
    answer([
      { id: 'r1', name: 'Racket' },
      { id: 'r2', name: 'Shuttles' },
    ]);
    page();

    expect(screen.getByText('Racket')).toBeInTheDocument();
    expect(screen.getByText('Shuttles')).toBeInTheDocument();
    expect(screen.queryByTestId('rented-items-empty')).not.toBeInTheDocument();
  });

  it('says so when nothing has been rented', () => {
    answer([]);
    page();

    expect(screen.getByTestId('rented-items-empty')).toBeInTheDocument();
  });
});
