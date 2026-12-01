import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { makePlannerPost } from '../../../../../__tests__/mocks/planner.mock';
import { uniqueTexts } from '../labels';
import { BLANK_LABELS, LabelsForm, labelsFormSchema, labelsOfPosts } from '.';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const messages = (values: { add: string[]; remove: string[] }) => labelsFormSchema(t).safeParse(values).error?.issues.map((issue) => issue.message) ?? [];
const posts = [makePlannerPost({ labels: ['Event', 'Tips'] }), makePlannerPost({ id: 'c2', labels: ['event', 'Festival'] })];

describe('labels', () => {
  it('are kept once each, whatever their capitals, trimmed and never blank', () => {
    expect(uniqueTexts([' Event ', 'event', '', '  ', 'Tips'])).toEqual(['Event', 'Tips']);
    expect(labelsOfPosts(posts)).toEqual(['Event', 'Tips', 'Festival']);
  });

  it('ask for something to do, within the limits', () => {
    expect(messages(BLANK_LABELS)).toEqual(['marketing.planner.labelsPick']);
    expect(messages({ add: ['Event'], remove: [] })).toEqual([]);
    expect(messages({ add: [], remove: ['Event'] })).toEqual([]);
    expect(messages({ add: ['x'.repeat(41)], remove: [] })).toEqual(['marketing.planner.labelTooLong:{"max":40}']);
    expect(messages({ add: Array.from({ length: 11 }, (_, i) => `L${i}`), remove: [] })).toEqual(['marketing.planner.labelsTooMany:{"max":10}']);
  });
});

describe('LabelsForm', () => {
  const renderForm = () => {
    const onSubmit = vi.fn((): Promise<unknown> => Promise.resolve(undefined));
    const onCancel = vi.fn();
    renderWithProviders(<LabelsForm posts={posts} options={['Event', 'Promotion']} onCancel={onCancel} onSubmit={onSubmit} />);
    return { onSubmit, onCancel };
  };
  const field = (name: string) => screen.getByRole('combobox', { name });
  const type = (name: string, text: string) => {
    fireEvent.change(field(name), { target: { value: text } });
    fireEvent.keyDown(field(name), { key: 'Enter' });
  };

  it('adds a label from the list and one typed, and takes off one the posts have', async () => {
    const { onSubmit } = renderForm();
    expect(screen.getByRole('dialog', { name: 'Labels of 2 posts' })).toBeInTheDocument();
    fireEvent.mouseDown(field('Add'));
    fireEvent.click(await screen.findByRole('option', { name: 'Promotion' }));
    type('Add', 'Diwali');
    fireEvent.mouseDown(field('Take off'));
    const listbox = await screen.findByRole('listbox', { name: 'Take off' });
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual(['Event', 'Tips', 'Festival']);
    fireEvent.click(within(listbox).getByRole('option', { name: 'Tips' }));
    fireEvent.click(screen.getByTestId('planner-labels-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ add: ['Promotion', 'Diwali'], remove: ['Tips'] }));
  });

  it('says what is wrong instead of saving', async () => {
    const { onSubmit } = renderForm();
    fireEvent.click(screen.getByTestId('planner-labels-save'));
    expect(await screen.findByText('Pick a label to add or to take off.')).toBeInTheDocument();
    type('Add', 'x'.repeat(41));
    expect(await screen.findByText('Keep a label within 40 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cancels, and stays open while it saves', async () => {
    const { onSubmit, onCancel } = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    let finish: () => void = () => undefined;
    onSubmit.mockImplementation(() => new Promise((resolve) => (finish = () => resolve(undefined))));
    type('Add', 'Diwali');
    fireEvent.click(screen.getByTestId('planner-labels-save'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    await act(() => Promise.resolve(finish()));
  });
});
