import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import ClubHostDetailView from '../src/detail/ClubHostDetailView';
import { HOST_PODS_LIFECYCLE, hostPodsFilter, type HostPodsListProps } from '../src/detail/HostPodsTabs';
import { CLUB_ADMIN_HOST_DETAIL, SET_CLUB_HOST_ENGAGEMENT } from '../src/queries';
import { hostDetail, renderWithProviders } from './testkit';

const variables = { club_id: 'club-1', user_id: 'host-1' };
const detailMock = (value: unknown = hostDetail()): MockedResponse => ({
  request: { query: CLUB_ADMIN_HOST_DETAIL, variables },
  result: { data: { clubAdminHostDetail: value } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});
const renderPods = ({ tab, lifecycle, emptyText }: HostPodsListProps) => (
  <div data-testid="host-pods">{`${tab}|${lifecycle}|${emptyText}`}</div>
);
const mount = (mocks: MockedResponse[], route = '/clubs/club-1/hosts/host-1') =>
  renderWithProviders(
    <ClubHostDetailView clubId="club-1" userId="host-1" hostsPath="/clubs/club-1/hosts" renderPods={renderPods} />,
    { mocks, route },
  );

describe('ClubHostDetailView member look', () => {
  it('titles each block over its own card, the past months included', async () => {
    renderWithProviders(
      <ClubHostDetailView clubId="club-1" userId="host-1" hostsPath="/clubs/club-1/hosts" renderPods={renderPods} appearance="member" />,
      { mocks: [detailMock()], route: '/clubs/club-1/hosts/host-1' },
    );
    await screen.findByRole('heading', { level: 1, name: 'Ravi Kumar' });
    for (const name of ['Contact details', 'Performance this month', 'Previous months', 'Engagement status']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    expect(within(screen.getByTestId('club-host-history')).getByTestId('club-host-history-2026-10')).toHaveTextContent('4 / 8 pods');
    expect(within(screen.getByTestId('club-host-score')).queryByTestId('club-host-history-2026-10')).toBeNull();
  });
});

describe('ClubHostDetailView', () => {
  it('shows a skeleton first, then warns about an inactive host with reach-out buttons that dial', async () => {
    mount([detailMock()]);
    expect(screen.getByTestId('club-host-loading')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ravi Kumar' })).toBeInTheDocument();
    expect(screen.getByText('Club Admin · Sunrise Tennis Club')).toBeInTheDocument();
    const warning = screen.getByTestId('club-host-inactive-warning');
    expect(warning).toHaveTextContent('Ravi Kumar has not run a pod in the last 14 days');
    expect(warning).toHaveTextContent('help them conduct more pods');
    expect(within(warning).getByTestId('club-host-reach-phone')).toHaveAttribute('href', 'tel:+919876543210');
    expect(within(warning).getByTestId('club-host-reach-phone')).not.toHaveAttribute('target');
    expect(within(warning).getByTestId('club-host-reach-whatsapp')).toHaveAttribute('href', 'https://wa.me/919876543211');
    expect(within(warning).getByTestId('club-host-reach-whatsapp')).toHaveAttribute('target', '_blank');
    expect(within(warning).getByTestId('club-host-reach-email')).toHaveAttribute('href', 'mailto:ravi@example.com');
    expect(screen.getByTestId('club-host-back')).toHaveAttribute('href', '/clubs/club-1/hosts');
  });

  it('shows the month’s score and the snapshotted months', async () => {
    mount([detailMock()]);
    const score = await screen.findByTestId('club-host-score');
    expect(within(score).getByText('25%')).toBeInTheDocument();
    expect(within(score).getByText('2 of 8 pods completed')).toBeInTheDocument();
    expect(within(score).getByText('Upcoming pods: 0')).toBeInTheDocument();
    expect(within(score).getByTestId('club-host-history-2026-10')).toHaveTextContent('50%');
    expect(within(score).getByTestId('club-host-history-2026-10')).toHaveTextContent('4 / 8 pods');
  });

  it('hands the surface the Upcoming pods first and the Past ones from the Past tab, kept in the URL', async () => {
    mount([detailMock()]);
    expect(await screen.findByTestId('host-pods')).toHaveTextContent('upcoming|UPCOMING|No upcoming pods in this club.');
    expect(screen.getByRole('tablist', { name: 'Pods' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('club-host-tab-past'));
    expect(screen.getByTestId('host-pods')).toHaveTextContent('past|COMPLETED|No past pods in this club yet.');
    expect(screen.getByTestId('location')).toHaveTextContent('tab=past');
  });

  it('opens the Past tab straight from a link', async () => {
    mount([detailMock()], '/clubs/club-1/hosts/host-1?tab=past');
    expect(await screen.findByTestId('host-pods')).toHaveTextContent('past|COMPLETED');
  });

  it('shows no warning for an active host, and plain notes for no contacts and no past months', async () => {
    mount([detailMock(hostDetail({ is_inactive: false, phone: null, whatsapp: null, email: null, score_history: [] }))]);
    await screen.findByRole('heading', { level: 1, name: 'Ravi Kumar' });
    expect(screen.queryByTestId('club-host-inactive-warning')).toBeNull();
    expect(screen.getByText('This host has not added a phone, WhatsApp number or email yet.')).toBeInTheDocument();
    expect(screen.getByText('Monthly scores appear here once a month has been calculated.')).toBeInTheDocument();
  });

  it('words the warning for a host who never ran a pod, and offers no buttons without contacts', async () => {
    mount([detailMock(hostDetail({ last_pod_at: null, phone: null, whatsapp: null, email: null, photo_url: 'https://x.test/r.jpg', score: 100 }))]);
    const warning = await screen.findByTestId('club-host-inactive-warning');
    expect(warning).toHaveTextContent('Ravi Kumar has not completed a pod in this club yet');
    expect(within(warning).queryByTestId('club-host-reach-phone')).toBeNull();
    expect(screen.getByText('Last pod: No pod yet')).toBeInTheDocument();
    expect(document.querySelector('img')).toHaveAttribute('src', 'https://x.test/r.jpg');
  });

  it('saves a new engagement status with a note, says so, and lets the message be dismissed', async () => {
    const save = vi.fn(() => ({
      data: {
        setClubHostEngagement: {
          host_user_id: 'host-1',
          status_key: 'CONTACTED',
          status_label: 'Contacted',
          note: 'Busy with exams',
          updated_at: '2026-11-22T10:00:00.000Z',
        },
      },
    }));
    mount([
      detailMock(),
      {
        request: {
          query: SET_CLUB_HOST_ENGAGEMENT,
          variables: { club_id: 'club-1', host_user_id: 'host-1', status_key: 'CONTACTED', note: 'Busy with exams' },
        },
        result: save,
      },
    ]);
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Status' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Not Contacted', 'Contacted']);
    fireEvent.click(screen.getByRole('option', { name: 'Contacted' }));
    fireEvent.change(screen.getByTestId('club-host-engagement-note'), { target: { value: 'Busy with exams' } });
    fireEvent.click(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByText('Engagement status saved.')).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Engagement status saved.')).toBeNull());
  });

  it('shows the server’s refusal of a status change', async () => {
    mount([
      detailMock(),
      {
        request: {
          query: SET_CLUB_HOST_ENGAGEMENT,
          variables: { club_id: 'club-1', host_user_id: 'host-1', status_key: 'CONTACTED', note: null },
        },
        error: new Error('Pick one of the active engagement statuses.'),
      },
    ]);
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Status' }));
    fireEvent.click(screen.getByRole('option', { name: 'Contacted' }));
    fireEvent.click(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByText('Pick one of the active engagement statuses.')).toBeInTheDocument();
  });

  it('says so for a user who does not host this club, with the way back', async () => {
    mount([detailMock(null)]);
    expect(await screen.findByTestId('club-host-not-found')).toHaveTextContent('This person does not host pods in this club.');
    expect(screen.getByRole('link', { name: 'Back to hosts' })).toHaveAttribute('href', '/clubs/club-1/hosts');
  });

  it('shows the server’s refusal for a club the caller does not administer', async () => {
    mount([{ request: { query: CLUB_ADMIN_HOST_DETAIL, variables }, error: new Error('You do not administer this club') }]);
    expect(await screen.findByText('You do not administer this club')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to hosts' })).toBeInTheDocument();
  });
});

describe('host pods helpers', () => {
  it('pins the club pods table to one host and maps each tab to its lifecycle bucket', () => {
    expect(hostPodsFilter('host-9')).toEqual({ field: 'host_user_id', op: 'eq', value: 'host-9' });
    expect(HOST_PODS_LIFECYCLE).toEqual({ upcoming: 'UPCOMING', past: 'COMPLETED' });
  });
});
