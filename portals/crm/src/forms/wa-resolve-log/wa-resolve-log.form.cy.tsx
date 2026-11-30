import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WA_FORM_LIMITS } from '@duncit/forms/schemas';
import { WaResolveLogForm, waResolveLogSchema } from '.';

const schema = waResolveLogSchema(((key: string) => key) as Parameters<typeof waResolveLogSchema>[0]);

const setup = (props: Partial<Parameters<typeof WaResolveLogForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(<WaResolveLogForm count={2} busy={false} onSubmit={onSubmit} {...props} />);
  return { onSubmit, note: screen.getByTestId('wa-resolve-note'), submit: screen.getByTestId('wa-resolve-submit') };
};

describe('waResolveLogSchema', () => {
  it('trims the note, lets it be empty and stops it at the limit', () => {
    expect(schema.parse({ note: '  restarted the phone ' })).toEqual({ note: 'restarted the phone' });
    expect(schema.safeParse({ note: '' }).success).toBe(true);
    expect(schema.safeParse({ note: 'n'.repeat(WA_FORM_LIMITS.note) }).success).toBe(true);
    expect(schema.safeParse({ note: 'n'.repeat(WA_FORM_LIMITS.note + 1) }).error?.issues[0].message).toBe('crmWa.form.tooLong');
  });
});

describe('WaResolveLogForm', () => {
  it('says how many logs it marks and hands over the trimmed note', async () => {
    const { onSubmit, note, submit } = setup();
    expect(submit).toHaveTextContent('Mark 2 as handled');
    fireEvent.change(note, { target: { value: ' Linked again ' } });
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ note: 'Linked again' });
  });

  it('refuses a note that is too long', async () => {
    const { onSubmit, note, submit } = setup();
    fireEvent.change(note, { target: { value: 'n'.repeat(WA_FORM_LIMITS.note + 1) } });
    fireEvent.click(submit);
    expect(await screen.findByText('This is too long.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cannot be sent with nothing to mark, and shows the server error', () => {
    const { submit } = setup({ count: 0, error: 'This log is no longer here.' });
    expect(submit).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('This log is no longer here.');
  });
});
