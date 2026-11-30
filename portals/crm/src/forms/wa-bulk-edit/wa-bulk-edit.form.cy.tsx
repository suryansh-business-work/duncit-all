import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toWaBulkUpdate, waBulkEditDefaults, WaBulkEditForm, waBulkEditSchema, type WaBulkEditValues } from '.';

const suggestions = { cities: ['Lucknow'], areas: [], states: [], userTypes: [], languages: [], tags: ['VIP'] };
const echo = ((key: string) => key) as Parameters<typeof waBulkEditSchema>[0];
const messages = (values: Partial<WaBulkEditValues>) => {
  const result = waBulkEditSchema(echo).safeParse({ ...waBulkEditDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

const setup = (props: Partial<Parameters<typeof WaBulkEditForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(
    <>
      <WaBulkEditForm formId="bulk" lists={[{ value: 'm1', label: 'Sunday walkers' }]} suggestions={suggestions} onSubmit={onSubmit} {...props} />
      <button type="submit" form="bulk">
        Apply
      </button>
    </>,
  );
  return { onSubmit, apply: () => fireEvent.click(screen.getByRole('button', { name: 'Apply' })) };
};
const pick = async (field: string, label: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: field }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: label }));
};

describe('waBulkEditSchema', () => {
  it('needs something to change; a reason alone is nothing', () => {
    expect(messages({})).toEqual(['crmWa.form.nothingChosen']);
    expect(messages({ do_not_campaign_reason: 'Because' })).toEqual(['crmWa.form.nothingChosen']);
    expect(messages({ city: 'Pune' })).toEqual([]);
  });

  it('turns only what was chosen into the update', () => {
    expect(toWaBulkUpdate({ ...waBulkEditDefaults, add_tags: ['VIP'], stage: 'REPLIED' })).toEqual({ add_tags: ['VIP'], stage: 'REPLIED' });
    expect(toWaBulkUpdate({ ...waBulkEditDefaults, campaign: 'INCLUDE' })).toEqual({ do_not_campaign: false, do_not_campaign_reason: '' });
  });
});

describe('WaBulkEditForm', () => {
  it('asks for something to change', async () => {
    const { onSubmit, apply } = setup();
    apply();
    expect(await screen.findByText('Choose what to change.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('hands over tags, lists, stage and place', async () => {
    const { onSubmit, apply } = setup();
    fireEvent.change(screen.getByRole('combobox', { name: 'Add tags' }), { target: { value: 'Runner' } });
    fireEvent.blur(screen.getByRole('combobox', { name: 'Add tags' }));
    await pick('Add to lists', 'Sunday walkers');
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    await pick('Stage', 'Contacted');
    fireEvent.change(screen.getByRole('combobox', { name: 'City' }), { target: { value: 'Lucknow' } });
    apply();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...waBulkEditDefaults, add_tags: ['Runner'], add_list_ids: ['m1'], stage: 'CONTACTED', city: 'Lucknow' });
  });

  it('asks why only when people are taken out of campaigns', async () => {
    const { onSubmit, apply } = setup();
    expect(screen.queryByRole('textbox', { name: 'Reason' })).toBeNull();
    await pick('Campaigns', 'Include in campaigns again');
    expect(screen.queryByRole('textbox', { name: 'Reason' })).toBeNull();
    await pick('Campaigns', 'Do not include in campaigns');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Reason' }), { target: { value: 'Competitors' } });
    apply();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ campaign: 'EXCLUDE', do_not_campaign_reason: 'Competitors' });
  });

  it('says there are no lists yet, and locks while saving', () => {
    setup({ lists: [], busy: true });
    expect(screen.getByText('No manual list yet. Create one in the Lists tab.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Add tags' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'City' })).toBeDisabled();
  });
});
