import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { LeadStage } from '../../api/leadStages.gql';
import { savedInput, savedStages } from '../../../__tests__/unit-tests/lead-stages-settings/fixtures';
import { LeadStagesForm } from '.';

const setup = (saved: LeadStage[] = savedStages()) => {
  const onSave = vi.fn();
  const view = render(<LeadStagesForm entityType="HOST_LEAD" saved={saved} onSave={onSave} onSuggest={vi.fn()} />);
  return { onSave, ...view };
};

const heading = (index: number) => within(screen.getByTestId(`stage-card-${index}`)).getByRole('heading', { level: 3 });
const names = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
/** Save is enabled once the form has seen the edit (RHF reports dirty after its async validation). */
const save = async () => {
  await waitFor(() => expect(screen.getByTestId('stages-save')).toBeEnabled());
  fireEvent.click(screen.getByTestId('stages-save'));
};

describe('LeadStagesForm', () => {
  it('shows the saved pipeline in order with each stage’s leads, and nothing to save yet', () => {
    setup();
    expect(names()).toEqual(['New', 'Contacted', 'Proposal', 'Won', 'Not interested']);
    expect(screen.getByTestId('stage-0-leads')).toHaveTextContent('5 leads');
    expect(screen.getByTestId('stage-1-leads')).toHaveTextContent('0 leads');
    expect(screen.getByText('Stage 4')).toBeInTheDocument();
    expect(screen.getByTestId('stage-0-probability')).toHaveValue(10);
    expect(screen.queryByTestId('stage-3-probability')).toBeNull();
    expect(screen.getByTestId('stages-save')).toBeDisabled();
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
    expect(screen.getByRole('button', { name: 'Move New up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Not interested down' })).toBeDisabled();
  });

  it('adds an open stage after the last open one and a lost stage at the end, and discards both', () => {
    setup();
    fireEvent.click(screen.getByTestId('stages-add'));
    fireEvent.click(screen.getByTestId('stages-add-lost'));
    expect(names()).toEqual(['New', 'Contacted', 'Proposal', 'Untitled stage', 'Won', 'Not interested', 'Untitled stage']);
    expect(screen.queryByTestId('stage-3-leads')).toBeNull();
    expect(screen.getByTestId('stages-unsaved')).toHaveTextContent('You have unsaved changes.');

    fireEvent.click(screen.getByTestId('stages-discard'));
    expect(names()).toEqual(['New', 'Contacted', 'Proposal', 'Won', 'Not interested']);
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
  });

  it('removes stages, the last one included', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Not interested' }));
    fireEvent.click(screen.getByTestId('stage-0-remove'));
    expect(names()).toEqual(['Contacted', 'Proposal', 'Won']);
    expect(screen.getByRole('button', { name: 'Move Won down' })).toBeDisabled();
  });

  it('stops adding at the 20-stage limit', () => {
    const [created, contacted, proposal, ...closed] = savedStages();
    const extra = Array.from({ length: 14 }, (_, i) => ({ ...contacted, id: `s-extra-${i}`, name: `Follow-up ${i + 1}` }));
    setup([created, contacted, proposal, ...extra, ...closed]);
    expect(screen.getByTestId('stages-add')).toBeEnabled();
    fireEvent.click(screen.getByTestId('stages-add'));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(20);
    expect(screen.getByTestId('stages-add')).toBeDisabled();
    expect(screen.getByTestId('stages-add-lost')).toBeDisabled();
  });

  it('moves a stage up and down, keeping its fields, and saves the new order', async () => {
    const { onSave } = setup();
    fireEvent.click(screen.getByTestId('stage-1-up'));
    expect(names().slice(0, 2)).toEqual(['Contacted', 'New']);
    expect(screen.getByTestId('stage-1-probability')).toHaveValue(10);
    fireEvent.click(screen.getByTestId('stage-1-down'));
    expect(names().slice(0, 3)).toEqual(['Contacted', 'Proposal', 'New']);

    await save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [created, contacted, proposal, ...closed] = savedInput();
    expect(onSave.mock.calls[0][0].stages).toEqual([contacted, proposal, created, ...closed]);
  });

  it('saves an edit as the exact saveCrmLeadStages input, trimmed', async () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByTestId('stage-0-description'), { target: { value: '  Just arrived.  ' } });
    fireEvent.change(screen.getByTestId('stage-1-target_days'), { target: { value: '5' } });
    fireEvent.change(screen.getByTestId('stage-0-target_days'), { target: { value: '' } });
    await save();

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [created, contacted, ...rest] = savedInput();
    expect(onSave).toHaveBeenCalledWith({
      entity_type: 'HOST_LEAD',
      stages: [{ ...created, description: 'Just arrived.', target_days: null }, { ...contacted, target_days: 5 }, ...rest],
      reassign: [],
    });
  });

  it('shows what is wrong with a stage or the whole list, and does not save', async () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByTestId('stage-0-name'), { target: { value: ' ' } });
    expect(await screen.findByText('Give the stage a name.')).toBeInTheDocument();
    expect(heading(0)).toHaveTextContent('Untitled stage');
    fireEvent.change(screen.getByTestId('stage-0-name'), { target: { value: 'New' } });
    fireEvent.change(screen.getByTestId('stage-1-name'), { target: { value: ' new ' } });
    fireEvent.change(screen.getByTestId('stage-1-name'), { target: { value: 'Contacted' } });
    fireEvent.change(screen.getByTestId('stage-0-name'), { target: { value: 'New' } });
    fireEvent.change(screen.getByTestId('stage-0-probability'), { target: { value: '150' } });
    expect(await screen.findByText('Enter a whole number from 0 to 100.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('stage-0-probability'), { target: { value: '10' } });

    fireEvent.click(screen.getByTestId('stage-3-remove'));
    expect(screen.getByTestId('stages-list-issues')).toHaveTextContent('Keep exactly one Won stage.');
    await save();
    await waitFor(() => expect(screen.getByTestId('stages-list-issues')).toBeInTheDocument());
    expect(onSave).not.toHaveBeenCalled();
  });

  it('asks where the leads of a removed stage go, then saves with the move', async () => {
    const { onSave } = setup();
    fireEvent.click(screen.getByTestId('stage-2-remove'));
    await save();

    const dialog = await screen.findByTestId('stages-reassign-dialog');
    expect(within(dialog).getByRole('heading', { name: 'Move leads from removed stages' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('stages-reassign-confirm'));
    expect(await within(dialog).findByText('Pick a stage for these leads.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Proposal (4 leads)' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Contacted' }));
    fireEvent.click(within(dialog).getByTestId('stages-reassign-confirm'));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [created, contacted, , won, lost] = savedInput();
    expect(onSave).toHaveBeenCalledWith({ entity_type: 'HOST_LEAD', stages: [created, contacted, won, lost], reassign: [{ from: 'Proposal', to: 'Contacted' }] });
    await waitFor(() => expect(screen.queryByTestId('stages-reassign-dialog')).toBeNull());
  });

  it('lets Save ask again after the move dialog is cancelled', async () => {
    const { onSave } = setup();
    fireEvent.click(screen.getByTestId('stage-2-remove'));
    await save();
    fireEvent.click(within(await screen.findByTestId('stages-reassign-dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('stages-reassign-dialog')).toBeNull());

    await save();
    expect(await screen.findByTestId('stages-reassign-dialog')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('starts again from the pipeline a save answers with', async () => {
    const { rerender } = setup();
    fireEvent.click(screen.getByTestId('stages-add'));
    expect(screen.getByTestId('stages-unsaved')).toBeInTheDocument();

    const next = savedStages().filter((s) => s.id !== 's-lost');
    rerender(<LeadStagesForm entityType="HOST_LEAD" saved={next} busy onSave={vi.fn()} onSuggest={vi.fn()} />);
    await waitFor(() => expect(names()).toEqual(['New', 'Contacted', 'Proposal', 'Won']));
    expect(screen.queryByTestId('stages-unsaved')).toBeNull();
    expect(screen.getByTestId('stages-save')).toHaveTextContent('Saving…');
  });
});
