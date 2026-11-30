import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { waLeadListDefaults, WaLeadListForm, waLeadListSchema } from '.';

const echo = ((key: string) => key) as Parameters<typeof waLeadListSchema>[0];
const messages = (values: object) => {
  const result = waLeadListSchema(echo).safeParse({ ...waLeadListDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

const setup = (props: Partial<Parameters<typeof WaLeadListForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(
    <>
      <WaLeadListForm formId="list" defaultValues={waLeadListDefaults} onSubmit={onSubmit} {...props} />
      <button type="submit" form="list">
        Save
      </button>
    </>,
  );
  return { onSubmit, save: () => fireEvent.click(screen.getByRole('button', { name: 'Save' })) };
};

describe('waLeadListSchema', () => {
  it('needs a name, and keeps both fields within their limits', () => {
    expect(messages({})).toEqual(['crmWa.form.nameRequired']);
    expect(messages({ name: 'n'.repeat(81) })).toEqual(['crmWa.form.tooLong']);
    expect(messages({ name: 'Walkers', description: 'd'.repeat(301) })).toEqual(['crmWa.form.tooLong']);
    expect(messages({ name: 'Walkers', description: 'd'.repeat(300) })).toEqual([]);
  });
});

describe('WaLeadListForm', () => {
  it('hands over the trimmed name and description', async () => {
    const { onSubmit, save } = setup();
    fireEvent.change(screen.getByRole('textbox', { name: /^List name/ }), { target: { value: ' Walkers ' } });
    fireEvent.change(screen.getByRole('textbox', { name: /^Description/ }), { target: { value: ' Sunday ' } });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ name: 'Walkers', description: 'Sunday' });
  });

  it('asks for a name', async () => {
    const { onSubmit, save } = setup();
    save();
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('opens with the list as it is, and locks while saving', () => {
    setup({ defaultValues: { name: 'Walkers', description: 'Sunday' }, busy: true });
    expect(screen.getByRole('textbox', { name: /^List name/ })).toHaveValue('Walkers');
    expect(screen.getByRole('textbox', { name: /^List name/ })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: /^Description/ })).toBeDisabled();
  });
});
