import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WA_FORM_LIMITS } from '@duncit/forms/schemas';
import { WaAddLeadsForm, waAddLeadsDefaults, waAddLeadsSchema } from '.';

const schema = waAddLeadsSchema(((key: string) => key) as Parameters<typeof waAddLeadsSchema>[0]);
const messages = (values: object) => {
  const result = schema.safeParse({ ...waAddLeadsDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

const setup = (props: Partial<Parameters<typeof WaAddLeadsForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <WaAddLeadsForm
      lists={[
        { id: 'a', name: 'Sunday football' },
        { id: 'b', name: 'Book club' },
      ]}
      busy={false}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onSubmit, onCancel, submit: () => fireEvent.click(screen.getByTestId('wa-add-submit')) };
};
const addTag = (value: string) => {
  const box = screen.getByRole('combobox', { name: 'Tags' });
  fireEvent.change(box, { target: { value } });
  fireEvent.keyDown(box, { key: 'Enter' });
};

describe('waAddLeadsSchema', () => {
  it('takes no tags and no list', () => {
    expect(messages({})).toEqual([]);
  });

  it('stops tags at their length and their number', () => {
    expect(messages({ tags: ['t'.repeat(WA_FORM_LIMITS.tag)] })).toEqual([]);
    expect(messages({ tags: ['t'.repeat(WA_FORM_LIMITS.tag + 1)] })).toEqual(['crmWa.form.tagTooLong']);
    const many = (n: number) => Array.from({ length: n }, (_item, index) => `tag ${index}`);
    expect(messages({ tags: many(WA_FORM_LIMITS.tags) })).toEqual([]);
    expect(messages({ tags: many(WA_FORM_LIMITS.tags + 1) })).toEqual(['crmWa.form.tooManyTags']);
  });
});

describe('WaAddLeadsForm', () => {
  it('hands over the tags, each once, and the list', async () => {
    const { onSubmit, submit } = setup();
    addTag('Lucknow');
    addTag(' lucknow ');
    addTag('Football');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Manual list' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Book club' }));
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ tags: ['Lucknow', 'Football'], list_id: 'b' });
  });

  it('adds without a tag or a list', async () => {
    const { onSubmit, submit } = setup();
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ tags: [], list_id: '' });
  });

  it('says which tag is too long and does not submit', async () => {
    const { onSubmit, submit } = setup();
    addTag('t'.repeat(WA_FORM_LIMITS.tag + 1));
    submit();
    expect(await screen.findByText('A tag takes up to 40 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('still works when the lists could not be read, and shows the server error', () => {
    setup({ lists: [], listsFailed: true, error: 'Select at least one row.' });
    expect(screen.getByText('The lists could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText('Select at least one row.')).toBeInTheDocument();
    expect(screen.getByTestId('wa-add-submit')).toBeEnabled();
  });

  it('goes back on Cancel, and cannot be left or sent twice while it adds', () => {
    const { onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('locks while it adds', () => {
    setup({ busy: true });
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByTestId('wa-add-submit')).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Tags' })).toBeDisabled();
  });
});
