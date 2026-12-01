import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { RescheduleForm, rescheduleSchema, rescheduleValues, timeChangeOf, type RescheduleFormValues } from '.';

const t = (key: string) => key;
const ahead = new Date(Date.now() + 3_600_000).toISOString();
const values = (over: Partial<RescheduleFormValues>): RescheduleFormValues => ({ ...rescheduleValues(1, ahead), ...over });
const problem = (over: Partial<RescheduleFormValues>) => rescheduleSchema(t).safeParse(values(over)).error?.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) ?? [];

describe('reschedule values', () => {
  it('start one post from its own time, and several from a day later so they keep their distance', () => {
    expect(rescheduleValues(1, ahead)).toEqual({ mode: 'TIME', at: ahead, amount: '1', unit: 'DAYS' });
    expect(rescheduleValues(1, null).at).toBe('');
    expect(rescheduleValues(3, ahead)).toEqual({ mode: 'SHIFT', at: '', amount: '1', unit: 'DAYS' });
  });

  it('become what the server takes', () => {
    expect(timeChangeOf(values({}))).toEqual({ scheduled_at: ahead });
    expect(timeChangeOf(values({ mode: 'SHIFT', amount: '2' }))).toEqual({ shift_minutes: 2880 });
    expect(timeChangeOf(values({ mode: 'SHIFT', amount: '-3', unit: 'HOURS' }))).toEqual({ shift_minutes: -180 });
    expect(timeChangeOf(values({ mode: 'SHIFT', amount: '45', unit: 'MINUTES' }))).toEqual({ shift_minutes: 45 });
  });
});

describe('rescheduleSchema', () => {
  it('asks for a time ahead, with a minute of grace', () => {
    expect(problem({})).toEqual([]);
    expect(problem({ at: new Date(Date.now() - 30_000).toISOString() })).toEqual([]);
    for (const at of ['', 'soon', new Date(Date.now() - 120_000).toISOString()]) expect(problem({ at })).toEqual(['at: marketing.planner.pickTime']);
  });

  it('asks for a whole number of at most a year, either way, that moves something', () => {
    for (const amount of ['1', '-1', '365']) expect(problem({ mode: 'SHIFT', amount })).toEqual([]);
    for (const amount of ['', '0', '1.5', '366', '-366', 'two']) expect(problem({ mode: 'SHIFT', amount })).toEqual(['amount: marketing.planner.pickShift']);
  });

  it('judges only the way of moving that is chosen', () => {
    expect(problem({ mode: 'TIME', amount: '0' })).toEqual([]);
    expect(problem({ mode: 'SHIFT', amount: '1', at: '' })).toEqual([]);
  });
});

describe('RescheduleForm', () => {
  const renderForm = (count: number, at: string | null) => {
    const onSubmit = vi.fn((): Promise<unknown> => Promise.resolve(undefined));
    const onCancel = vi.fn();
    renderWithProviders(<RescheduleForm count={count} at={at} onCancel={onCancel} onSubmit={onSubmit} />);
    return { onSubmit, onCancel };
  };

  it('moves one post to the time it opens with', async () => {
    const { onSubmit } = renderForm(1, ahead);
    expect(screen.getByRole('dialog', { name: 'Reschedule this post' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-reschedule-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ scheduled_at: ahead }));
  });

  it('says what is missing instead of moving', async () => {
    const { onSubmit } = renderForm(1, null);
    fireEvent.click(screen.getByTestId('planner-reschedule-save'));
    expect(await screen.findByText('Pick a time in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('moves several by as much, and refuses to move them by nothing', async () => {
    const { onSubmit } = renderForm(3, null);
    expect(screen.getByRole('dialog', { name: 'Reschedule 3 posts' })).toBeInTheDocument();
    const amount = screen.getByRole('spinbutton', { name: 'Move by' });
    fireEvent.change(amount, { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('planner-reschedule-save'));
    expect(await screen.findByText('Enter a whole number other than 0, within one year.')).toBeInTheDocument();
    fireEvent.change(amount, { target: { value: '7' } });
    fireEvent.click(screen.getByTestId('planner-reschedule-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ shift_minutes: 10_080 }));
  });

  it('cancels, and stays open while it saves', async () => {
    const { onSubmit, onCancel } = renderForm(3, null);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    let finish: () => void = () => undefined;
    onSubmit.mockImplementation(() => new Promise((resolve) => (finish = () => resolve(undefined))));
    fireEvent.click(screen.getByTestId('planner-reschedule-save'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    await act(() => Promise.resolve(finish()));
  });
});
