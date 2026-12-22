import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { SUPPORT_PAGE } from '../../../analytics/src/pages/entity-analytics/pages';
import DashboardPage, { SUPPORT_DASHBOARD_PAGE } from '../../src/pages/DashboardPage';
import { renderWithProviders } from '../testkit';
import { dashboardMocks } from '../mocks/dashboard.mock';

const sockMock = vi.hoisted(() => ({ events: {} as Record<string, () => void> }));
vi.mock('../../src/lib/useSupportSocket', () => ({
  useSupportSocket: (events: Record<string, () => void>) => {
    sockMock.events = events;
    return { current: null };
  },
}));

const received = vi.hoisted(() => ({ page: null as unknown }));

// The charts are the Analytics console's Support page, proven by that console's
// suite. What this console owns is WHICH page it mounts and the live strip above it.
vi.mock('../../../analytics/src/pages/entity-analytics/EntityAnalyticsPage', () => ({
  default: ({ page, intro }: { page: { entity: string; dashboardId: string }; intro?: ReactNode }) => {
    received.page = page;
    return (
      <div data-testid="analytics-page">
        <span>{`${page.entity}:${page.dashboardId}`}</span>
        {intro}
      </div>
    );
  },
}));

const renderDashboard = () =>
  renderWithProviders(<></>, {
    mocks: dashboardMocks(),
    initialEntries: ['/'],
    routes: (
      <>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/sos" element={<div>SOS PAGE</div>} />
      </>
    ),
  });

describe('DashboardPage', () => {
  it('mounts the Analytics console’s own Support page under Support’s heading', () => {
    renderDashboard();

    expect(screen.getByText('SUPPORT:analytics.support')).toBeInTheDocument();
    expect(received.page).toBe(SUPPORT_DASHBOARD_PAGE);
    // Same entity and layout id as Analytics › Support, so a layout saved in one console is the other's.
    expect(SUPPORT_DASHBOARD_PAGE).toEqual({
      ...SUPPORT_PAGE,
      path: '/',
      title: 'support.dashboard.title',
      subtitle: 'support.dashboard.subtitle',
    });
  });

  it('shows the live queues above the charts and navigates from a stat card', async () => {
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'Waiting right now' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Active SOS alerts')).toBeInTheDocument());
    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    // The submissions tile counts NEW rows rather than reading a page total.
    expect(screen.getByText('New FAQ submissions')).toBeInTheDocument();
    expect(await screen.findByText('4')).toBeInTheDocument();
    // Learnings: unique members who watched, summed across the videos.
    expect(screen.getByText('Learning views')).toBeInTheDocument();
    expect(await screen.findByText('7')).toBeInTheDocument();

    // Cover every live-refetch callback.
    sockMock.events.onSos();
    sockMock.events.onSosUpdate();
    sockMock.events.onCallback();
    sockMock.events.onCallbackUpdate();
    sockMock.events.onTicketNew();
    sockMock.events.onTicketUpdate();
    sockMock.events.onChatSessionNew();
    sockMock.events.onChatSessionUpdate();

    fireEvent.click(screen.getByText('Active SOS alerts'));
    await waitFor(() => expect(screen.getByText('SOS PAGE')).toBeInTheDocument());
  });
});
