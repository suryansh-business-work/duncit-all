import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { FollowStatus } from '@duncit/utils';

import HostList from '../HostList';

const host = (id: string) => ({
  id,
  user_id: `user-${id}`,
  full_name: `Host ${id}`,
  full_address: 'Gomti Nagar',
  tags: ['Art', 'Pottery'],
});

const renderList = (hosts: ReturnType<typeof host>[]) => {
  const onToggleFollow = vi.fn();
  render(
    <HostList
      hosts={hosts}
      meId="user-me"
      statusFor={() => 'NONE' as FollowStatus}
      pendingUserId={null}
      onToggleFollow={onToggleFollow}
    />
  );
  return { onToggleFollow };
};

describe('HostList', () => {
  it('shows the empty state when there are no approved hosts', () => {
    renderList([]);
    expect(screen.getByTestId('hosts-empty')).toBeTruthy();
    expect(screen.queryByTestId('hosts-list')).toBeNull();
  });

  it('stacks every host as a row on one card and follows the row tapped', () => {
    const { onToggleFollow } = renderList([host('1'), host('2')]);
    const card = screen.getByTestId('hosts-list');

    expect(within(card).getByTestId('host-card-user-1').textContent).toContain('Gomti Nagar');
    expect(within(card).getByTestId('host-card-user-1').textContent).toContain('Pottery');
    expect(card.querySelectorAll('hr')).toHaveLength(1);

    fireEvent.click(within(screen.getByTestId('host-card-user-2')).getByTestId('follow-button'));
    expect(onToggleFollow).toHaveBeenCalledWith('user-2');
  });
});
