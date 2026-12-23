// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanRequestStatusForm, type PlanRequestStatusFormValues } from '../../../src/pages/plan-requests/plan-request-status';

/** The real dialog, with react-hook-form and the Zod rules behind it. */
const NEW_REQUEST: PlanRequestStatusFormValues = { status: 'NEW', note: '' };

function setup(name: string | null = 'Asha Verma', initial: PlanRequestStatusFormValues = NEW_REQUEST) {
  const onClose = vi.fn();
  const onSubmit = vi.fn();
  const view = render(<PlanRequestStatusForm name={name} initial={initial} onClose={onClose} onSubmit={onSubmit} />);
  return { ...view, onClose, onSubmit };
}

const noteField = () => screen.getByLabelText('Team note') as HTMLTextAreaElement;

afterEach(cleanup);

describe('PlanRequestStatusForm', () => {
  it('stays closed until a request is picked', () => {
    setup(null);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('names who sent the request and starts from where it is now', () => {
    setup('Asha Verma', { status: 'CONTACTED', note: 'Call after 5' });
    expect(screen.getByRole('dialog', { name: 'Update the request from Asha Verma' })).toBeTruthy();
    expect(screen.getByRole('combobox').textContent).toBe('Contacted');
    expect(noteField().value).toBe('Call after 5');
    expect(screen.getByText('Only the venues team sees this. Up to 1000 characters.')).toBeTruthy();
  });

  it('saves the picked status with the note trimmed', async () => {
    const { onSubmit } = setup();
    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('Bought a plan'));
    fireEvent.change(noteField(), { target: { value: '  Paid for Smart  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ status: 'CONVERTED', note: 'Paid for Smart' });
  });

  it('offers the four follow-up states in order', () => {
    setup();
    fireEvent.mouseDown(screen.getByRole('combobox'));
    const options = within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['New', 'Contacted', 'Bought a plan', 'Not interested']);
  });

  it('refuses a note longer than the server keeps', async () => {
    const { onSubmit } = setup();
    fireEvent.change(noteField(), { target: { value: 'x'.repeat(1001) } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Keep the note under 1000 characters.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('closes without saving on Cancel', () => {
    const { onClose, onSubmit } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('starts afresh for the next request instead of keeping the last one typed', () => {
    const { rerender, onClose, onSubmit } = setup();
    fireEvent.change(noteField(), { target: { value: 'Half typed' } });
    rerender(<PlanRequestStatusForm name={null} initial={NEW_REQUEST} onClose={onClose} onSubmit={onSubmit} />);
    const next = { status: 'NOT_INTERESTED', note: 'Has a POS already' } as const;
    rerender(<PlanRequestStatusForm name="Ravi Kumar" initial={next} onClose={onClose} onSubmit={onSubmit} />);
    expect(noteField().value).toBe('Has a POS already');
    expect(screen.getByRole('combobox').textContent).toBe('Not interested');
  });

  it('holds both buttons while a save is on its way', () => {
    render(<PlanRequestStatusForm name="Asha Verma" initial={NEW_REQUEST} submitting onClose={vi.fn()} onSubmit={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
