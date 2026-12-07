import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_SCOPE, groupSlotsByDay } from '@duncit/earn-meeting';
import { CATS, copy, mockApi, ok, refused, SLOTS, SUBS, SUPERS, URL } from '@duncit/earn-meeting/testing';
import { CategoryStep } from '../CategoryStep';
import { SlotStep } from '../SlotStep';
import { click } from './booking-harness';

afterEach(() => vi.unstubAllGlobals());

const taxonomy = (subs = SUBS, cats = CATS) => ({
  EarnRoleCategories: (variables: Record<string, unknown>) => {
    if (variables.level === 'SUPER') return ok({ categories: SUPERS });
    if (variables.level === 'CATEGORY') return ok({ categories: cats });
    return ok({ categories: subs });
  },
});

const select = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });

const renderCategory = (submitting = false) => {
  const onContinue = vi.fn();
  render(<CategoryStep graphqlUrl={URL} copy={copy} initial={EMPTY_SCOPE} submitting={submitting} onContinue={onContinue} />);
  return onContinue;
};

describe('CategoryStep', () => {
  it('walks super, category and sub, asking for each level that has options', async () => {
    mockApi(taxonomy());
    const onContinue = renderCategory();
    const supers = await screen.findByRole('combobox', { name: copy.superLabel });
    await screen.findByRole('option', { name: 'Arts' });
    expect(screen.queryByRole('option', { name: 'Retired' })).not.toBeInTheDocument();

    click(copy.continue);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(copy.pickSuper);
    expect(supers).toHaveAttribute('aria-describedby', alert.id);

    select(supers, 's1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const kind = await screen.findByRole('combobox', { name: copy.categoryLabel });
    click(copy.continue);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickCategory);

    select(kind, 'c1');
    const speciality = await screen.findByRole('combobox', { name: copy.subLabel });
    click(copy.continue);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickSub);

    select(speciality, 'u1');
    click(copy.continue);
    expect(onContinue).toHaveBeenCalledWith({ super_category_id: 's1', category_id: 'c1', sub_category_id: 'u1' });
  });

  it('lets a category with nothing under it continue without a speciality', async () => {
    mockApi(taxonomy([], []));
    const onContinue = renderCategory();
    await screen.findByRole('option', { name: 'Sports' });
    select(screen.getByRole('combobox', { name: copy.superLabel }), 's2');
    await waitFor(() => expect(screen.getByRole('button', { name: copy.continue })).toBeEnabled());
    click(copy.continue);
    expect(onContinue).toHaveBeenCalledWith({ super_category_id: 's2', category_id: '', sub_category_id: '' });
  });

  it('shows why the list did not load and tries again on Retry', async () => {
    let down = true;
    mockApi({ EarnRoleCategories: () => (down ? refused('Categories are down') : ok({ categories: SUPERS })) });
    renderCategory();
    expect(await screen.findByRole('alert')).toHaveTextContent('Categories are down');
    down = false;
    click(copy.retry);
    expect(await screen.findByRole('option', { name: 'Arts' })).toBeInTheDocument();
  });

  it('holds the button while the choice is being sent', async () => {
    mockApi(taxonomy());
    renderCategory(true);
    await screen.findByRole('option', { name: 'Arts' });
    expect(screen.getByRole('button', { name: copy.loading })).toBeDisabled();
  });
});

const days = groupSlotsByDay(SLOTS);
const renderSlots = (value = '', notice: string | null = null) => {
  const onPick = vi.fn();
  render(<SlotStep graphqlUrl={URL} kind="VENUE" value={value} notice={notice} onPick={onPick} copy={copy} />);
  return onPick;
};

describe('SlotStep', () => {
  it('opens on the first day with a free slot and books only a time that is free', async () => {
    const api = mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const onPick = renderSlots();
    expect(screen.getByRole('status')).toHaveTextContent(copy.loading);

    const monday = await screen.findByRole('group', { name: days[0].label });
    expect(api.calls[0].variables).toEqual({ kind: 'VENUE' });
    expect(screen.getByRole('button', { name: days[0].label })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: days[2].label })).toBeDisabled();
    expect(within(monday).getByRole('button', { name: days[0].slots[1].label })).toBeDisabled();

    click(copy.continue);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickSlot);
    fireEvent.click(within(monday).getByRole('button', { name: days[0].slots[0].label }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    click(copy.continue);
    expect(onPick).toHaveBeenCalledWith(SLOTS[0].start_at);
  });

  it('switches day, and keeps a pick from another day', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const onPick = renderSlots();
    await screen.findByRole('group', { name: days[0].label });
    click(copy.continue);

    click(days[1].label);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const tuesday = await screen.findByRole('group', { name: days[1].label });
    fireEvent.click(within(tuesday).getByRole('button', { name: days[1].slots[0].label }));
    click(days[0].label);
    click(copy.continue);
    expect(onPick).toHaveBeenCalledWith(SLOTS[2].start_at);
  });

  it('keeps the earlier pick, and says why when it was taken meanwhile', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const onPick = renderSlots(SLOTS[0].start_at, 'That slot was just booked');
    expect(await screen.findByRole('alert')).toHaveTextContent('That slot was just booked');
    expect(screen.getByRole('button', { name: days[0].slots[0].label })).toHaveAttribute('aria-pressed', 'true');
    click(copy.continue);
    expect(onPick).toHaveBeenCalledWith(SLOTS[0].start_at);
  });

  it('says so when no slot is open', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: [SLOTS[1]] }) });
    renderSlots();
    expect(await screen.findByText(copy.noSlots)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.continue })).not.toBeInTheDocument();
  });

  it('shows why the slots did not load and tries again on Retry', async () => {
    let down = true;
    mockApi({ EarnRoleSlots: () => (down ? refused('Slots are down') : ok({ meetingSlots: SLOTS })) });
    renderSlots();
    expect(await screen.findByRole('alert')).toHaveTextContent('Slots are down');
    down = false;
    click(copy.retry);
    expect(await screen.findByRole('group', { name: days[0].label })).toBeInTheDocument();
  });
});
