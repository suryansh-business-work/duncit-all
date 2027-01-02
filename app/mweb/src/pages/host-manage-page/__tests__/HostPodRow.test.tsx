import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import {
  HostPodActionsProvider,
  mwebHostPodLabels,
  type HostPodMenuHandlers,
} from '@duncit/host-pod-actions';
import { buildSlotLabels } from '@duncit/slots';
import { mwebPodMediaLabels } from '@duncit/utils';

import HostPodRow from '../HostPodRow';

const t = (key: string) => key;

const menuHandlers = (onEdit: () => void): HostPodMenuHandlers => ({
  podTitle: 'Hike',
  venueRejected: false,
  canComplete: false,
  scanWindow: 'NOT_OPEN',
  canAmend: true,
  onScan: vi.fn(),
  onComplete: vi.fn(),
  onEdit,
  onOpenFeedback: vi.fn(),
  onShareFeedback: vi.fn(),
  onCopyFeedback: vi.fn(),
  onCancel: vi.fn(),
});

const renderRow = (over: Record<string, unknown> = {}) => {
  const onEdit = vi.fn();
  render(
    <MockedProvider mocks={[]}>
      <MemoryRouter>
        <HostPodActionsProvider
          labels={mwebHostPodLabels(t)}
          renderMediaField={() => <span />}
          onViewProfile={vi.fn()}
          linkBaseUrl="https://duncit.com"
          onOpenFeedback={vi.fn()}
          notifySuccess={vi.fn()}
          notifyError={vi.fn()}
          slotLabels={buildSlotLabels(t, 'mweb.slots')}
          podMediaLabels={mwebPodMediaLabels(t)}
        >
          <HostPodRow
            pod={{ id: 'p1', pod_id: 'pod-1', club_slug: 'hikers', pod_title: 'Hike', ...over }}
            actions={menuHandlers(onEdit)}
            onClubAdmin={vi.fn()}
            onSeeAttendance={vi.fn()}
            onChallenges={vi.fn()}
            onSlotRequest={vi.fn()}
            onRequestChange={vi.fn()}
            requestChangeLabel="Request change"
          />
        </HostPodActionsProvider>
      </MemoryRouter>
    </MockedProvider>,
  );
  return { onEdit };
};

describe('HostPodRow actions', () => {
  it('opens the pod actions as a bottom sheet titled with the pod', () => {
    const { onEdit } = renderRow();
    fireEvent.click(screen.getByTestId('host-pod-row-p1').querySelector('button') as HTMLElement);
    expect(screen.getByRole('dialog', { name: 'Hike' })).toBeInTheDocument();
    expect(screen.getByTestId('host-pod-actions-more-p1')).toHaveTextContent('More options');
    fireEvent.click(screen.getByTestId('host-pod-action-edit-p1'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('puts the type, the venue decision and a counter-offer under the date', () => {
    renderRow({
      pod_type: 'FREE',
      venue_approval_status: 'PENDING',
      venue_offer_status: 'COUNTERED',
    });
    expect(screen.getByTestId('host-pod-type-p1')).toHaveTextContent('Free');
    expect(screen.getByTestId('host-pod-approval-p1')).toBeInTheDocument();
    expect(screen.getByTestId('host-pod-countered-p1')).toBeInTheDocument();
  });
});

describe('HostPodRow for a rejected external venue', () => {
  it('says the venue was not approved by Duncit and what to do next', () => {
    renderRow({ venue_approval_status: 'DECLINED', host_venue: { name: 'Chai Courtyard' } });
    expect(screen.getByTestId('host-pod-approval-p1')).toHaveTextContent('Venue not approved');
    expect(screen.getByText(/Fix this venue, pick another one, or use a Duncit venue/)).toBeInTheDocument();
  });
});
