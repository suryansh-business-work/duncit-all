import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en, renderWithProviders } from '../../../__tests__/testkit';
import { detail } from '../../../__tests__/fixtures';
import NotetakerNotesForm from './notetaker-notes.form';

const notes = () => detail().notes!;
const save = () => userEvent.click(screen.getByRole('button', { name: en('notetaker.notes.save') }));

describe('NotetakerNotesForm', () => {
  it('opens on the stored notes, a box per line', () => {
    renderWithProviders(<NotetakerNotesForm notes={notes()} onSubmit={vi.fn()} />);
    expect(screen.getByRole('textbox', { name: en('notetaker.notes.summary') })).toHaveValue('Walked through the venue and agreed the trial pod.');
    const decisions = screen.getByRole('group', { name: en('notetaker.notes.decisions') });
    expect(within(decisions).getByRole('textbox')).toHaveValue('Trial pod on Saturday');
    expect(within(screen.getByRole('group', { name: en('notetaker.notes.blockers') })).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('adds a line, drops empty ones and removes one, then saves the notes whole', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerNotesForm notes={notes()} onSubmit={onSubmit} />);
    const label = en('notetaker.notes.blockers');
    const blockers = screen.getByRole('group', { name: label });
    await user.click(within(blockers).getByRole('button', { name: en('notetaker.notes.add', { vars: { label } }) }));
    await user.click(within(blockers).getByRole('button', { name: en('notetaker.notes.add', { vars: { label } }) }));
    await user.type(within(blockers).getByRole('textbox', { name: en('notetaker.notes.item', { vars: { label, n: 1 } }) }), 'No parking');
    const decisions = en('notetaker.notes.decisions');
    await user.click(screen.getByRole('button', { name: en('notetaker.notes.remove', { vars: { label: decisions, n: 1 } }) }));
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ blockers: ['No parking'], decisions: [], requirements: ['Projector'], action_items: notes().action_items });
  });

  it('refuses a summary over the limit', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerNotesForm notes={{ ...notes(), summary: 'x'.repeat(10_001) }} onSubmit={onSubmit} />);
    await save();
    expect(await screen.findByText(en('notetaker.validation.tooLong', { vars: { max: 10000 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('opens again on new notes from the server', () => {
    const { rerender } = renderWithProviders(<NotetakerNotesForm notes={notes()} onSubmit={vi.fn()} />);
    rerender(<NotetakerNotesForm notes={{ ...notes(), summary: 'Regenerated.' }} onSubmit={vi.fn()} />);
    expect(screen.getByRole('textbox', { name: en('notetaker.notes.summary') })).toHaveValue('Regenerated.');
  });

  it('keeps Save off while saving', () => {
    renderWithProviders(<NotetakerNotesForm notes={notes()} submitting onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: en('notetaker.notes.save') })).toBeDisabled();
  });
});
