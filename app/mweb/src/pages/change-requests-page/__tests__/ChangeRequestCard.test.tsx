import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChangeRequestCard } from '@duncit/pod-change-requests';
import type { PodChangeRow } from '@duncit/utils';

vi.mock('@duncit/app-settings', async (orig) => ({
  ...(await orig<object>()),
  useDateFormat: () => ({ formatDateTime: (d: string) => `when:${d}` }),
}));

const row = (over: Partial<PodChangeRow> = {}) =>
  ({
    id: 'c1',
    change_request_no: 'CR-214',
    role: 'HOST',
    status: 'OPEN',
    resolution: 'NONE',
    reason: 'Travelling that week',
    health_penalty: 0,
    pod: { pod_title: 'Sunday jam', pod_date_time: '2027-01-05T12:00:00.000Z', attendee_count: 9 },
    offer: null,
    created_at: '2026-12-31T12:00:00.000Z',
    ...over,
  }) as PodChangeRow;

describe('ChangeRequestCard answers', () => {
  it('offers Pass and Approve to the person it is waiting on', () => {
    const onApprove = vi.fn();
    const onPass = vi.fn();
    render(<ChangeRequestCard testId="card" row={row()} onApprove={onApprove} onPass={onPass} busy={false} />);
    fireEvent.click(screen.getByTestId('card-pass'));
    fireEvent.click(screen.getByTestId('card-approve'));
    expect(onPass).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('card-withdraw')).toBeNull();
  });

  it('offers Withdraw to the requester while the request is live, and holds it while busy', () => {
    const onWithdraw = vi.fn();
    render(<ChangeRequestCard testId="card" row={row({ health_penalty: 5, reason: '' })} onWithdraw={onWithdraw} busy />);
    const withdraw = screen.getByTestId('card-withdraw') as HTMLButtonElement;
    expect(withdraw.disabled).toBe(true);
    expect(screen.getByText('-5')).toBeTruthy();
    expect(screen.queryByTestId('card-approve')).toBeNull();
  });

  it('shows no answers once there is nothing left to answer', () => {
    render(<ChangeRequestCard testId="card" row={row({ status: 'WITHDRAWN' })} onWithdraw={vi.fn()} busy={false} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lays the member card out as label and value lines, with who holds the offer', () => {
    const offer = { display_name: 'Priya Verma', slot_start_at: '2027-01-05T12:00:00.000Z' } as PodChangeRow['offer'];
    render(<ChangeRequestCard testId="card" row={row({ offer, health_penalty: 5 })} onWithdraw={vi.fn()} busy={false} member />);
    expect(screen.getByText('Offered to')).toBeTruthy();
    expect(screen.getByText('Priya Verma')).toBeTruthy();
    expect(screen.getByText('when:2027-01-05T12:00:00.000Z', { selector: 'div' })).toBeTruthy();
    expect(screen.getByText('-5')).toBeTruthy();
    expect(screen.getByTestId('card-reason').textContent).toBe('Travelling that week');
  });

  it('says nobody holds the offer yet, and keeps that line off a request waiting on you', () => {
    const { unmount } = render(<ChangeRequestCard testId="card" row={row({ reason: '' })} onWithdraw={vi.fn()} busy={false} member />);
    expect(screen.getByText('Nobody yet')).toBeTruthy();
    expect(screen.getByTestId('card-reason').textContent).toBe('No reason given');
    unmount();

    render(<ChangeRequestCard testId="card" row={row()} onApprove={vi.fn()} busy={false} member />);
    expect(screen.queryByText('Offered to')).toBeNull();
  });

  it('draws the Open link only where the surface can open the pod', () => {
    const onOpen = vi.fn();
    const { unmount } = render(<ChangeRequestCard testId="card" row={row()} busy={false} member onOpen={onOpen} />);
    fireEvent.click(screen.getByTestId('card-open'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    unmount();

    render(<ChangeRequestCard testId="card" row={row()} busy={false} member />);
    expect(screen.queryByTestId('card-open')).toBeNull();
  });
});
