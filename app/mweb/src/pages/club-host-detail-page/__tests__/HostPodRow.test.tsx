import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ClubHostPodRow } from '@duncit/club-hosts';
import HostPodRow from '../HostPodRow';
import { fallbackT } from '../../../i18n/fallback';

// The admin-configured formatter reads the app settings over Apollo; the row only has to print what it returns.
vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDateTime: (d: string | null) => `at:${d}` }),
}));

const renderRow = (pod: ClubHostPodRow) =>
  render(
    <MemoryRouter>
      <HostPodRow pod={pod} to={`/clubs/c1/pods/${pod.id}`} />
    </MemoryRouter>,
  );

/** One of a host's pods: name, the shared status chip, when it runs and who is in. */
describe('HostPodRow', () => {
  it('shows the pod, its status and its seats, and opens the pod', () => {
    renderRow({ id: 'p1', pod_title: 'Sunday Run', pod_date_time: '2026-12-10T10:00:00.000Z', pod_attendees: ['a', 'b'], no_of_spots: 12, is_active: true });
    const row = screen.getByTestId('host-pod-row-p1');
    expect(row).toHaveAttribute('href', '/clubs/c1/pods/p1');
    expect(within(row).getByText('Sunday Run')).toBeInTheDocument();
    expect(row).toHaveTextContent('at:2026-12-10T10:00:00.000Z');
    expect(row).toHaveTextContent(`2 ${fallbackT('mweb.studioPods.attendees')}`);
    expect(row).toHaveTextContent(`12 ${fallbackT('mweb.studioPods.spots')}`);
    expect(row).toHaveTextContent(fallbackT('clubAdmin.podStatus.active'));
  });

  it('counts nobody in and no cap when the row carries neither, and chips a completed pod', () => {
    renderRow({ id: 'p2', pod_title: 'Old Run', pod_date_time: null, pod_attendees: null, no_of_spots: null, is_active: true, completed_at: '2026-11-01T10:00:00.000Z' });
    const row = screen.getByTestId('host-pod-row-p2');
    expect(row).toHaveTextContent(`0 ${fallbackT('mweb.studioPods.attendees')}`);
    expect(row).toHaveTextContent(`0 ${fallbackT('mweb.studioPods.spots')}`);
    expect(row).toHaveTextContent(fallbackT('clubAdmin.podStatus.completed'));
  });
});
