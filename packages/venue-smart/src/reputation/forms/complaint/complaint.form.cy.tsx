import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ComplaintForm from './complaint.form';
import { ASSIGNEE_MAX, NOTE_MAX, toComplaintInput } from './complaint.types';

const assignee = () => screen.getByRole('textbox', { name: /^Assigned to/ });
const note = () => screen.getByRole('textbox', { name: /^Internal note/ });

describe('ComplaintForm', () => {
  it('opens on the complaint as it stands, with no note, and sends the change trimmed', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ComplaintForm status="OPEN" assignee="Asha" onSubmit={onSubmit} />);
    expect(screen.getByRole('combobox', { name: 'Complaint' })).toHaveTextContent('Open');
    expect(assignee()).toHaveValue('Asha');
    expect(note()).toHaveValue('');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Complaint' }));
    fireEvent.click(screen.getByRole('option', { name: 'Resolved' }));
    fireEvent.change(assignee(), { target: { value: '  Vikram ' } });
    fireEvent.change(note(), { target: { value: ' Refunded the chai ' } });
    fireEvent.click(screen.getByTestId('complaint-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ status: 'RESOLVED', assignee: 'Vikram', note: 'Refunded the chai' }, expect.anything()));
  });

  it.each([
    ['assignee', assignee, ASSIGNEE_MAX, 'name'],
    ['note', note, NOTE_MAX, 'note'],
  ])('refuses an %s longer than the server keeps', async (_name, input, max, what) => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ComplaintForm status="IN_PROGRESS" assignee="" onSubmit={onSubmit} />);
    expect(input()).toHaveAttribute('maxlength', String(max));
    fireEvent.change(input(), { target: { value: 'x'.repeat(max + 1) } });
    fireEvent.click(screen.getByTestId('complaint-submit'));
    expect(await screen.findByText(`Keep the ${what} under ${max} characters`)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('has no Cancel: the form sits open under its complaint', () => {
    render(<ComplaintForm status="OPEN" assignee="" onSubmit={vi.fn(async () => undefined)} />);
    expect(screen.queryByTestId('complaint-cancel')).toBeNull();
  });
});

describe('toComplaintInput', () => {
  it('sends a written note, and leaves a blank one out so no empty note is added', () => {
    expect(toComplaintInput({ status: 'OPEN', assignee: 'Asha', note: 'Called back' })).toEqual({ status: 'OPEN', assignee: 'Asha', note: 'Called back' });
    expect(toComplaintInput({ status: 'RESOLVED', assignee: '', note: '' })).toEqual({ status: 'RESOLVED', assignee: '' });
  });
});
