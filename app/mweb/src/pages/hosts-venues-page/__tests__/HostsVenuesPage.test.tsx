import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';

import HostsVenuesPage from '../../HostsVenuesPage';
import { PUBLIC_HOSTS } from '../queries';

vi.mock('@apollo/client/react', () => ({ useQuery: vi.fn(), useMutation: vi.fn() }));
vi.mock('../HostsVenuesIntroCard', () => ({ default: () => null }));
vi.mock('../MeetingStatusCard', () => ({ default: () => null }));

const HOSTS = [{ id: '1', user_id: 'user-1', full_name: 'Neha Verma', tags: [] }];

beforeEach(() => {
  vi.mocked(useMutation).mockReturnValue([vi.fn(), {}] as never);
  vi.mocked(useQuery).mockImplementation(
    ((query: unknown) => ({
      data: query === PUBLIC_HOSTS ? { publicHosts: HOSTS, me: null } : { publicVenues: [] },
      loading: false,
      refetch: vi.fn(),
    })) as never
  );
});

describe('HostsVenuesPage', () => {
  it('opens on Hosts, counts each tab and switches to Venues', () => {
    render(
      <MemoryRouter>
        <HostsVenuesPage />
      </MemoryRouter>
    );
    expect(screen.getByTestId('hv-tab-hosts').textContent).toBe('Hosts1');
    expect(screen.getByTestId('hv-tab-venues').textContent).toBe('Venues0');
    expect(screen.getByTestId('hosts-list')).toBeTruthy();

    fireEvent.click(screen.getByTestId('hv-tab-venues'));

    expect(screen.queryByTestId('hosts-list')).toBeNull();
    expect(screen.getByTestId('venues-empty')).toBeTruthy();
  });
});
