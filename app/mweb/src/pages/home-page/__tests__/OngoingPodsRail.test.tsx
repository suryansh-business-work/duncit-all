/**
 * The Ongoing rail — the band for pods that are RUNNING right now.
 *
 * Its whole reason to exist is that a pod used to fall into "Previous Pods" the
 * moment it started, so the two things asserted here are the two that carried
 * that bug: the rail disappears completely when nothing is running (it must not
 * leave a gap between the feed and the clubs), and a card still
 * opens the pod — where a running pod is joined, which is why the rail offers no
 * join of its own.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import OngoingPodsRail from '../OngoingPodsRail';

const navigate = vi.fn();
vi.mock('react-router', async () => ({
  ...(await vi.importActual<typeof import('react-router')>('react-router')),
  useNavigate: () => navigate,
}));

const testTheme = createTheme();

const pod = (over: Record<string, unknown> = {}) => ({
  id: 'pod-4977',
  pod_id: 'DUN-POD-4977',
  pod_title: 'Sunday Badminton',
  pod_type: 'NATIVE_PAID',
  pod_amount: 250,
  no_of_spots: 8,
  pod_attendees: [],
  pod_images_and_videos: [],
  club_slug: 'sunset-club',
  pod_date_time: '2026-08-25T18:30:00.000Z',
  pod_end_date_time: '2026-08-25T20:30:00.000Z',
  ...over,
});

const rail = (pods: ReturnType<typeof pod>[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
      <ThemeProvider theme={testTheme}>
        <MemoryRouter>
          <OngoingPodsRail pods={pods} />
        </MemoryRouter>
      </ThemeProvider>
    </MockedProvider>
  );

describe('OngoingPodsRail', () => {
  it('renders nothing at all when no pod is running', () => {
    const { container } = rail([]);

    expect(container.innerHTML).toBe('');
  });

  it('lists every running pod as live now', () => {
    const { container } = rail([pod(), pod({ id: 'pod-5502', pod_title: 'Evening Football' })]);

    expect(screen.getByTestId('ongoing-pods-rail')).toBeTruthy();
    expect(screen.getAllByText('Live now')).toHaveLength(2);
    expect(container.textContent).toContain('Sunday Badminton');
    expect(container.textContent).toContain('Evening Football');
  });

  it('opens the pod detail from a card', () => {
    rail([pod()]);

    fireEvent.click(screen.getByRole('button', { name: /Sunday Badminton.*Live now/ }));

    expect(navigate).toHaveBeenCalledWith(expect.stringContaining('DUN-POD-4977'));
  });

  it('says when it ends and who joined, with its photo; the spots when neither is known', () => {
    const start = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    rail([
      pod({
        seats_taken: 3,
        pod_date_time: start,
        pod_end_date_time: '2099-08-25T14:30:00.000Z',
        pod_images_and_videos: [{ url: 'https://ik.imagekit.io/d/live.jpg', type: 'IMAGE' }],
      }),
      pod({ id: 'two', pod_id: 'TWO', pod_date_time: start, pod_end_date_time: null }),
    ]);

    expect(screen.getByText(/^Ends \d.* · 3 joining now$/)).toBeInTheDocument();
    expect(screen.getByText('8 spots left')).toBeInTheDocument();
    expect(screen.getByTestId('pod-card-DUN-POD-4977').querySelector('img')).not.toBeNull();
    expect(screen.getByTestId('pod-card-TWO').querySelector('img')).toBeNull();
  });
});
