import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MoveLeadsForm, moveLeadsDefaults, moveLeadsSchema } from '.';

// The schema takes the surface's translator; echoing keys keeps the messages assertable.
const schema = moveLeadsSchema(((key: string) => key) as Parameters<typeof moveLeadsSchema>[0]);
const messages = (values: object) => {
  const result = schema.safeParse({ ...moveLeadsDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

const onFromChange = vi.fn();
const onSubmit = vi.fn();
const form = (selectedCount: number, busy = false) => (
  <MoveLeadsForm busy={busy} selectedCount={selectedCount} onFromChange={onFromChange} onSubmit={onSubmit} />
);
const pick = async (field: RegExp, label: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: field }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: label }));
};
const submit = () => screen.getByTestId('move-leads-submit');

beforeEach(() => {
  onFromChange.mockClear();
  onSubmit.mockClear();
});

describe('moveLeadsSchema', () => {
  it('refuses no target, the same type twice and a reason that is too long', () => {
    expect(messages({})).toEqual(['crm.moveLeads.toRequired']);
    expect(messages({ from: 'HOST_LEAD', to: 'HOST_LEAD' })).toEqual(['crm.moveLeads.sameType']);
    expect(messages({ to: 'HOST_LEAD', reason: 'r'.repeat(301) })).toEqual(['crm.moveLeads.reasonTooLong']);
    expect(messages({ to: 'HOST_LEAD', reason: 'They host workshops' })).toEqual([]);
  });
});

describe('MoveLeadsForm', () => {
  it('hands over both types and the trimmed reason', async () => {
    render(form(2));
    await pick(/^Move to/, 'Host leads');
    fireEvent.change(screen.getByRole('textbox', { name: /^Reason/ }), { target: { value: ' They host workshops ' } });
    fireEvent.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ from: 'VENUE_LEAD', to: 'HOST_LEAD', reason: 'They host workshops' }));
  });

  it('shows why a move was refused and does not submit it', async () => {
    render(form(1));
    fireEvent.click(submit());
    expect(await screen.findByText('Pick the lead type to move them to.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: /^Reason/ }), { target: { value: 'r'.repeat(301) } });
    expect(await screen.findByText('Keep the reason under 300 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('tells the list about every From, never offers it as the target, and clears a target that now matches', async () => {
    render(form(1));
    expect(onFromChange).toHaveBeenLastCalledWith('VENUE_LEAD');
    await pick(/^Move to/, 'Host leads');
    await pick(/^Move from/, 'Host leads');
    await waitFor(() => expect(onFromChange).toHaveBeenLastCalledWith('HOST_LEAD'));
    expect(screen.getByRole('combobox', { name: /^Move to/ })).not.toHaveTextContent('Host leads');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Move to/ }));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: 'Host leads' })).toHaveAttribute('aria-disabled', 'true');
    expect(within(listbox).getByRole('option', { name: 'Venue leads' })).not.toHaveAttribute('aria-disabled');
  });

  it('counts the ticked leads, and cannot submit with none or with more than 100', () => {
    const { rerender } = render(form(0));
    expect(submit()).toBeDisabled();
    expect(screen.getByTestId('move-leads-status')).toHaveTextContent('Tick the leads to move in the list below.');

    rerender(form(1));
    expect(submit()).toBeEnabled();
    expect(submit()).toHaveTextContent('Move 1 lead');
    expect(screen.getByTestId('move-leads-status')).toHaveTextContent('1 lead ticked on this page.');

    rerender(form(101));
    expect(submit()).toBeDisabled();
    expect(screen.getByTestId('move-leads-status')).toHaveTextContent('Move at most 100 leads at a time.');

    rerender(form(1, true));
    expect(screen.getByRole('textbox', { name: /^Reason/ })).toBeDisabled();
  });
});
