import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DeleteForm from './delete.form';
import { DELETE_REASON_LIMITS, makeDeleteSchema } from './delete.types';

/** Reads the key and its vars back, so a message names the rule it came from. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}(${JSON.stringify(options.vars)})` : key;
const schema = makeDeleteSchema(t);

const renderForm = (over: Partial<Parameters<typeof DeleteForm>[0]> = {}) => {
  const props = { fileName: 'cover.jpg', deleting: false, errorMessage: null, onCancel: vi.fn(), onSubmit: vi.fn(), ...over };
  render(<DeleteForm {...props} />);
  return props;
};

describe('makeDeleteSchema', () => {
  it('accepts a real reason and trims it', () => {
    expect(schema.parse({ reason: '  Duplicate upload  ' })).toEqual({ reason: 'Duplicate upload' });
  });

  it.each([[''], ['  '], ['ab']])('refuses %j as too short', (reason) => {
    const result = schema.safeParse({ reason });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(`uploads.delete.reasonRequired(${JSON.stringify({ min: DELETE_REASON_LIMITS.min })})`);
  });

  it('accepts the longest reason and refuses one character more', () => {
    expect(schema.safeParse({ reason: 'x'.repeat(DELETE_REASON_LIMITS.max) }).success).toBe(true);
    const result = schema.safeParse({ reason: 'x'.repeat(DELETE_REASON_LIMITS.max + 1) });
    expect(result.error?.issues[0].message).toBe(`uploads.delete.reasonTooLong(${JSON.stringify({ max: DELETE_REASON_LIMITS.max })})`);
  });
});

describe('DeleteForm', () => {
  it('names the file and refuses to submit without a reason', async () => {
    const props = renderForm();
    expect(screen.getByText(/“cover.jpg” is removed from its store/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Enter a reason of at least 3 characters.')).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('submits the trimmed reason', async () => {
    const props = renderForm();
    fireEvent.change(screen.getByRole('textbox', { name: /Reason/ }), { target: { value: '  Uploaded by mistake ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledWith('Uploaded by mistake'));
  });

  it('shows the server refusal, and locks both buttons while deleting', () => {
    renderForm({ deleting: true, errorMessage: 'Not allowed' });
    expect(screen.getByText('Not allowed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('cancels without submitting', () => {
    const props = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });
});
