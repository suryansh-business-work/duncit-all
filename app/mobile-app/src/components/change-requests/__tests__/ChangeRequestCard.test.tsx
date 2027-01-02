import type { PodChangeRow } from '@duncit/utils';
import type { ComponentProps } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { ChangeRequestCard } from '@/components/change-requests/ChangeRequestCard';
import { renderWithProviders } from '@/utils/test-utils';

const row = (over: Partial<PodChangeRow> = {}) =>
  ({
    id: 'c1',
    change_request_no: 'CR-214',
    role: 'HOST',
    status: 'OPEN',
    resolution: 'NONE',
    reason: 'Travelling that week',
    health_penalty: 0,
    pod: { pod_title: 'Sunday jam', attendee_count: 9 },
    offer: null,
    ...over,
  }) as PodChangeRow;

const card = (props: Partial<ComponentProps<typeof ChangeRequestCard>> = {}) =>
  renderWithProviders(
    <ChangeRequestCard
      row={row()}
      when="5 Jan"
      filedOn="31 Dec"
      testID="card"
      busy={false}
      {...props}
    />,
  );

describe('ChangeRequestCard answers', () => {
  it('offers Pass and Approve to the person it is waiting on', () => {
    const onApprove = jest.fn();
    const onPass = jest.fn();
    card({ onApprove, onPass });

    fireEvent.press(screen.getByTestId('card-pass'));
    fireEvent.press(screen.getByTestId('card-approve'));

    expect(onPass).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('card-withdraw')).toBeNull();
  });

  it('lets the requester withdraw a live request', () => {
    const onWithdraw = jest.fn();
    card({ row: row({ health_penalty: 5, reason: '' }), onWithdraw });

    fireEvent.press(screen.getByTestId('card-withdraw'));

    expect(onWithdraw).toHaveBeenCalledTimes(1);
    expect(screen.getByText('-5')).toBeTruthy();
    expect(screen.queryByTestId('card-approve')).toBeNull();
  });

  it('shows no answers once there is nothing left to answer', () => {
    card({ row: row({ status: 'WITHDRAWN' as PodChangeRow['status'] }), onWithdraw: jest.fn() });

    expect(screen.queryByTestId('card-withdraw')).toBeNull();
  });

  it('says who holds the offer on the requester’s own card only', () => {
    card({
      row: row({ offer: { display_name: 'Priya Verma' } as PodChangeRow['offer'] }),
      onWithdraw: jest.fn(),
    });
    expect(screen.getByText('Priya Verma')).toBeOnTheScreen();
    screen.unmount();

    card({ onWithdraw: jest.fn() });
    expect(screen.getByText('Nobody yet')).toBeOnTheScreen();
    screen.unmount();

    card({ onApprove: jest.fn() });
    expect(screen.queryByText('Offered to')).toBeNull();
  });

  it('opens the pod from the link, and has none without a handler', () => {
    const onOpen = jest.fn();
    card({ onOpen });
    fireEvent.press(screen.getByTestId('card-open'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    screen.unmount();

    card();
    expect(screen.queryByTestId('card-open')).toBeNull();
  });
});
