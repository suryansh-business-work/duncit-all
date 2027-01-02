import { fireEvent, screen, within } from '@testing-library/react';
import { SUPPORT_FLAGS } from '@duncit/utils';
import { gql } from '@apollo/client';
import { describe, expect, it, vi } from 'vitest';
import LiveContactRow from '../LiveContactRow';
import LiveEventDetail from '../LiveEventDetail';
import LiveEventList from '../LiveEventList';
import LiveSupportButton from '../LiveSupportButton';
import HostScanDetails from '../HostScanDetails';
import { lastLocation, livePod, renderLive, settle } from './fixtures';

const FLAGS = gql`
  query PublicFeatureFlags {
    publicFeatureFlags {
      key
      enabled
    }
  }
`;

const ticketsOff = {
  request: { query: FLAGS },
  result: {
    data: {
      publicFeatureFlags: [{ __typename: 'PublicFeatureFlag', key: SUPPORT_FLAGS.TICKET_OPEN, enabled: false }],
    },
  },
};

const HOST = { name: 'Asha Rao', phone: '+91 9876543210' };
const ADMIN = { name: 'Vik Shah', phone: '+91 9000000001' };

describe('LiveContactRow', () => {
  it('rings the person on their number', () => {
    renderLive(<LiveContactRow testId="row" caption="Host" contact={HOST} />);

    expect(screen.getByRole('link', { name: 'Call Asha Rao' })).toHaveAttribute('href', 'tel:+91 9876543210');
    expect(screen.getByTestId('row')).toHaveTextContent('Host');
  });

  it('offers no Call without a number, and nothing without a person', () => {
    renderLive(
      <>
        <LiveContactRow testId="row" caption="Host" contact={{ name: 'Asha Rao', phone: null }} />
        <LiveContactRow testId="gone" caption="Venue" contact={null} />
      </>
    );

    expect(screen.getByTestId('row')).toHaveTextContent('Asha Rao');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gone')).not.toBeInTheDocument();
  });
});

describe('LiveSupportButton', () => {
  it('opens the support form with the pod already chosen', () => {
    renderLive(<LiveSupportButton pod={livePod({ title: 'Chess & Chai' })} label="mweb.liveRoles.raiseTicket" />);

    fireEvent.click(screen.getByTestId('live-support'));

    expect(lastLocation).toBe('/support/tickets?podId=pod-1&podTitle=Chess+%26+Chai');
  });

  it('goes while ticket creation is switched off', async () => {
    renderLive(<LiveSupportButton pod={livePod()} label="mweb.liveRoles.needHelp" />, [ticketsOff]);
    await settle();
    await settle();

    expect(screen.queryByTestId('live-support')).not.toBeInTheDocument();
  });
});

describe('LiveEventList', () => {
  const pods = [livePod(), livePod({ pod_id: 'pod-2', title: 'Chess', space_name: 'Hall', attended_count: 0, guest_count: 4 })];

  it('lists each pod with its space and arrivals, and picks one', () => {
    const onPick = vi.fn();
    renderLive(<LiveEventList role="venue" pods={pods} onPick={onPick} />);

    expect(screen.getByTestId('live-event-pod-1')).toHaveTextContent('Court 2');
    expect(screen.getByTestId('live-event-pod-2')).toHaveTextContent('0 of 4 present');
    fireEvent.click(screen.getByTestId('live-event-pod-2'));
    expect(onPick).toHaveBeenCalledWith('pod-2');
  });

  it('shows a guest no arrival counts', () => {
    renderLive(<LiveEventList role="ticket" pods={pods} onPick={vi.fn()} />);

    expect(screen.getByTestId('live-event-pod-1')).not.toHaveTextContent('present');
  });
});

describe('LiveEventDetail', () => {
  const pod = livePod({
    host: HOST,
    club_admin: ADMIN,
    venue: { name: 'Court House', phone: '+91 9000000002' },
    guest_names: ['Meera', 'Meera', 'Kabir'],
  });

  it('gives the venue the counts, the host, the club admin and the guests by name', () => {
    renderLive(<LiveEventDetail role="venue" pod={pod} />);

    expect(screen.getByTestId('live-arrived')).toHaveTextContent('3Arrived');
    expect(screen.getByTestId('live-guest-count')).toHaveTextContent('10Guests');
    expect(screen.getByTestId('live-host-call')).toHaveAccessibleName('Call Asha Rao');
    expect(screen.getByTestId('live-club-admin-call')).toHaveAccessibleName('Call Vik Shah');
    expect(within(screen.getByTestId('live-guests')).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByTestId('live-venue')).not.toBeInTheDocument();
  });

  it('says so when nobody is booked, whether the list is empty or absent', () => {
    renderLive(<LiveEventDetail role="venue" pod={livePod({ guest_names: undefined })} />);

    expect(screen.getByText('No one has booked yet.')).toBeInTheDocument();
  });

  it('gives a club admin the host and the venue, and no guest names', () => {
    renderLive(<LiveEventDetail role="clubAdmin" pod={pod} />);

    expect(screen.getByTestId('live-host-call')).toHaveAccessibleName('Call Asha Rao');
    expect(screen.getByTestId('live-venue-call')).toHaveAccessibleName('Call Court House');
    expect(screen.queryByTestId('live-guests')).not.toBeInTheDocument();
    expect(screen.queryByTestId('live-club-admin')).not.toBeInTheDocument();
  });
});

describe('HostScanDetails', () => {
  it('shows the count at the door, the club admin and the way to support', () => {
    renderLive(<HostScanDetails pod={livePod({ club_admin: ADMIN })} />);

    expect(screen.getByTestId('live-host-present')).toHaveTextContent('3 of 10 present');
    expect(screen.getByTestId('live-club-admin-call')).toHaveAttribute('href', 'tel:+91 9000000001');
    expect(screen.getByTestId('live-support')).toHaveTextContent('Raise support ticket');
  });
});
