import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en, renderWithProviders } from '../../../__tests__/testkit';
import { detail } from '../../../__tests__/fixtures';
import NotetakerActionItemsForm from './notetaker-action-items.form';

const notes = () => detail().notes!;
const save = () => userEvent.click(screen.getByRole('button', { name: en('notetaker.actionItems.save') }));

describe('NotetakerActionItemsForm', () => {
  it('adds an item with its owner and due, and saves it with the rest of the notes', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerActionItemsForm notes={notes()} onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: en('notetaker.actionItems.add') }));
    const item = screen.getByTestId('notetaker-action-item-1');
    await user.type(within(item).getByRole('textbox', { name: new RegExp(en('notetaker.actionItems.text')) }), 'Book the projector');
    await user.type(within(item).getByRole('textbox', { name: en('notetaker.actionItems.owner') }), 'Aman');
    await user.type(within(item).getByRole('textbox', { name: en('notetaker.actionItems.due') }), 'Monday');
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      summary: notes().summary,
      decisions: notes().decisions,
      action_items: [notes().action_items[0], { text: 'Book the projector', owner: 'Aman', due: 'Monday', done: false }],
    });
  });

  it('asks for what to do on a new item', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerActionItemsForm notes={notes()} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', { name: en('notetaker.actionItems.add') }));
    await save();
    expect(await screen.findByText(en('notetaker.validation.required'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('removes an item and says when none are left', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerActionItemsForm notes={notes()} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', { name: en('notetaker.actionItems.remove', { vars: { n: 1 } }) }));
    expect(screen.getByText(en('notetaker.actionItems.empty'))).toBeInTheDocument();
    await save();
    await waitFor(() => expect(onSubmit.mock.calls[0][0].action_items).toEqual([]));
  });
});
