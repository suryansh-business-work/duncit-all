import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfirmProvider } from '@duncit/dialogs';
import { ChangeRequestBoard } from '@duncit/pod-change-requests';

const withdraw = vi.hoisted(() => vi.fn(() => Promise.resolve({})));
const refetch = vi.hoisted(() => vi.fn(() => Promise.resolve({})));
vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({
    loading: false,
    refetch,
    data: {
      myPodChangeBoard: {
        incoming: [],
        mine: [
          {
            id: 'c1',
            change_request_no: 'CR-214',
            role: 'HOST',
            status: 'OPEN',
            resolution: 'NONE',
            reason: '',
            health_penalty: 0,
            pod: { pod_title: 'Sunday jam', pod_date_time: '2027-01-05T12:00:00.000Z', attendee_count: 9 },
            offer: null,
            created_at: '2026-12-31T12:00:00.000Z',
          },
        ],
      },
    },
  }),
  useMutation: () => [withdraw, { loading: false }],
}));
vi.mock('@duncit/app-settings', async (orig) => ({
  ...(await orig<object>()),
  useDateFormat: () => ({ formatDateTime: (d: string) => `when:${d}` }),
}));

describe('mWeb change request withdrawal', () => {
  it('withdraws only after the red-outlined confirm', async () => {
    const onChanged = vi.fn();
    render(
      <ConfirmProvider>
        <ChangeRequestBoard onChanged={onChanged} />
      </ConfirmProvider>,
    );

    fireEvent.click(screen.getByTestId('change-requests-mine-c1-withdraw'));
    const confirm = screen.getByTestId('confirm-dialog-confirm');
    expect(confirm).toHaveClass('MuiButton-outlined', 'MuiButton-colorError');
    expect(withdraw).not.toHaveBeenCalled();

    fireEvent.click(confirm);
    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
    expect(withdraw).toHaveBeenCalledWith({ variables: { request_id: 'c1' } });
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});
