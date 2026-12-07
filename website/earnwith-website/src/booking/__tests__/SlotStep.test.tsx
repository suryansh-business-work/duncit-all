// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { groupSlotsByDay } from '@duncit/earn-meeting';
import { SlotStep } from '../SlotStep';
import { copy, mockApi, ok, refused, SLOTS, URL } from '@duncit/earn-meeting/testing';

afterEach(() => vi.unstubAllGlobals());

const days = groupSlotsByDay(SLOTS);
const renderStep = (value = '', notice: string | null = null) => {
  const onPick = vi.fn();
  render(<SlotStep graphqlUrl={URL} kind="VENUE" value={value} notice={notice} onPick={onPick} copy={copy} />);
  return { onPick, user: userEvent.setup() };
};

describe('SlotStep', () => {
  it("opens on the first day with a free slot and books only a time that is free", async () => {
    const api = mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const { onPick, user } = renderStep();
    expect(screen.getByRole('status')).toHaveTextContent(copy.loading);

    const monday = await screen.findByRole('group', { name: days[0].label });
    expect(api.calls[0].variables).toEqual({ kind: 'VENUE' });
    expect(screen.getByRole('button', { name: days[0].label })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: days[2].label })).toBeDisabled();
    expect(within(monday).getByRole('button', { name: days[0].slots[1].label })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickSlot);
    await user.click(within(monday).getByRole('button', { name: days[0].slots[0].label }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(onPick).toHaveBeenCalledWith(SLOTS[0].start_at);
  });

  it('switches day, and keeps a pick from another day', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const { onPick, user } = renderStep();
    await screen.findByRole('group', { name: days[0].label });
    await user.click(screen.getByRole('button', { name: copy.continue }));

    await user.click(screen.getByRole('button', { name: days[1].label }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const tuesday = await screen.findByRole('group', { name: days[1].label });
    await user.click(within(tuesday).getByRole('button', { name: days[1].slots[0].label }));
    await user.click(screen.getByRole('button', { name: days[0].label }));
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(onPick).toHaveBeenCalledWith(SLOTS[2].start_at);
  });

  it('keeps the earlier pick, and says why when it was taken meanwhile', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const { onPick, user } = renderStep(SLOTS[0].start_at, 'That slot was just booked');

    expect(await screen.findByRole('alert')).toHaveTextContent('That slot was just booked');
    expect(screen.getByRole('button', { name: days[0].slots[0].label })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(onPick).toHaveBeenCalledWith(SLOTS[0].start_at);
  });

  it('says so when no slot is open', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: [SLOTS[1]] }) });
    renderStep();
    expect(await screen.findByText(copy.noSlots)).toBeInTheDocument();
  });

  it('shows why the slots did not load and tries again', async () => {
    let down = true;
    mockApi({ EarnRoleSlots: () => (down ? refused('Calendar is down') : ok({ meetingSlots: SLOTS })) });
    const { user } = renderStep();
    expect(await screen.findByRole('alert')).toHaveTextContent('Calendar is down');

    down = false;
    await user.click(screen.getByRole('button', { name: copy.retry }));
    expect(await screen.findByRole('group', { name: days[0].label })).toBeInTheDocument();
  });
});
