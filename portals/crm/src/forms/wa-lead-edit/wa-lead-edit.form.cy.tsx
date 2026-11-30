import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WaLeadEditForm, waLeadEditSchema, type WaLeadEditValues, type WaLeadSuggestions } from '.';

const suggestions: WaLeadSuggestions = {
  cities: ['Lucknow', 'Pune'],
  areas: [],
  states: [],
  userTypes: ['Parent'],
  languages: [],
  tags: ['VIP', 'Foodie'],
};
const values: WaLeadEditValues = {
  name: 'Asha Rao',
  city: 'Lucknow',
  area: '',
  state: '',
  user_type: '',
  language: '',
  stage: 'NEW',
  tags: ['VIP'],
  list_ids: ['m1'],
  notes: '',
  do_not_campaign: false,
  do_not_campaign_reason: '',
};
const echo = ((key: string) => key) as Parameters<typeof waLeadEditSchema>[0];
const messages = (over: Partial<WaLeadEditValues>) => {
  const result = waLeadEditSchema(echo).safeParse({ ...values, ...over });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

const setup = (props: Partial<Parameters<typeof WaLeadEditForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(
    <WaLeadEditForm
      defaultValues={values}
      lists={[
        { value: 'm1', label: 'Sunday walkers' },
        { value: 'm2', label: 'Readers' },
      ]}
      suggestions={suggestions}
      saving={false}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  return { onSubmit };
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));
const tags = () => screen.getByRole('combobox', { name: 'Tags' });

describe('waLeadEditSchema', () => {
  it('keeps text, tags, notes and the reason within their limits', () => {
    expect(messages({})).toEqual([]);
    expect(messages({ name: 'n'.repeat(121) })).toEqual(['crmWa.form.tooLong']);
    expect(messages({ tags: ['t'.repeat(41)] })).toEqual(['crmWa.form.tagTooLong']);
    expect(messages({ tags: Array.from({ length: 31 }, (_, i) => `tag ${i}`) })).toEqual(['crmWa.form.tooManyTags']);
    expect(messages({ notes: 'n'.repeat(5001) })).toEqual(['crmWa.form.tooLong']);
    expect(messages({ do_not_campaign_reason: 'r'.repeat(301) })).toEqual(['crmWa.form.tooLong']);
  });
});

describe('WaLeadEditForm', () => {
  it('keeps every field nobody touched', async () => {
    const { onSubmit } = setup();
    expect(screen.getByRole('combobox', { name: 'City' })).toHaveValue('Lucknow');
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual(values);
  });

  it('takes a suggested place from its list, and lets it be cleared', async () => {
    const { onSubmit } = setup();
    const city = screen.getByRole('combobox', { name: 'City' });
    fireEvent.change(city, { target: { value: 'Pu' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Pune' }));
    expect(city).toHaveValue('Pune');
    fireEvent.change(city, { target: { value: '' } });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...values, city: '' });
  });

  it('saves every field as it was typed, trimmed', async () => {
    const { onSubmit } = setup();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: ' Asha R ' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'City' }), { target: { value: 'Pune' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'Likes treks' } });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Stage' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Interested' }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...values, name: 'Asha R', city: 'Pune', notes: 'Likes treks', stage: 'INTERESTED' });
  });

  it('adds a tag on Enter and the one left in the box on leaving, never the same tag twice', async () => {
    const { onSubmit } = setup();
    fireEvent.change(tags(), { target: { value: 'Runner' } });
    fireEvent.keyDown(tags(), { key: 'Enter' });
    fireEvent.change(tags(), { target: { value: ' vip ' } });
    fireEvent.blur(tags());
    fireEvent.change(tags(), { target: { value: 'Reader' } });
    fireEvent.blur(tags());
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].tags).toEqual(['VIP', 'Runner', 'Reader']);
  });

  it('does not add a suggestion that was only looked at', async () => {
    const { onSubmit } = setup();
    fireEvent.mouseDown(tags());
    fireEvent.mouseMove(await screen.findByRole('option', { name: 'Foodie' }));
    fireEvent.blur(tags());
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].tags).toEqual(['VIP']);
  });

  it('says which rule a tag breaks', async () => {
    const { onSubmit } = setup({ defaultValues: { ...values, tags: ['t'.repeat(41)] } });
    save();
    expect(await screen.findByText('A tag takes up to 40 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('puts the lead in another manual list', async () => {
    const { onSubmit } = setup();
    const lists = screen.getByRole('combobox', { name: 'Lists' });
    expect(lists).toHaveTextContent('Sunday walkers');
    fireEvent.mouseDown(lists);
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Readers' }));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].list_ids).toEqual(['m1', 'm2']);
  });

  it('asks for a reason only when the lead is left out of campaigns', async () => {
    const { onSubmit } = setup();
    expect(screen.queryByRole('textbox', { name: 'Reason' })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Do not include in campaigns' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Reason' }), { target: { value: 'Asked by phone' } });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ do_not_campaign: true, do_not_campaign_reason: 'Asked by phone' });
  });

  it('shows the server error, says there are no lists yet, and locks while saving', () => {
    setup({ error: 'This list no longer exists.', lists: [], saving: true, defaultValues: { ...values, list_ids: [] } });
    expect(screen.getByRole('alert')).toHaveTextContent('This list no longer exists.');
    expect(screen.getByText('No manual list yet. Create one in the Lists tab.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
    expect(tags()).toBeDisabled();
    expect(screen.getByRole('button', { name: /Save/ })).toBeDisabled();
  });
});
