import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PayrollNoteForm from './index';

type Props = ComponentProps<typeof PayrollNoteForm>;

const mount = (over: Partial<Props> = {}) => {
  const props: Props = {
    title: 'Send this payroll back to HR?',
    message: 'The payroll for November 2026 goes back to draft.',
    label: 'What needs to change',
    hint: 'HR reads this. Write at least 3 characters.',
    required: true,
    confirmLabel: 'Send back',
    busy: false,
    onClose: vi.fn(),
    onSubmit: vi.fn(),
    ...over,
  };
  render(<PayrollNoteForm {...props} />);
  return props;
};

const field = () => screen.getByRole('textbox', { name: /What needs to change/ });
const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Send back' }));

describe('PayrollNoteForm — a required note', () => {
  it('says what will happen and asks for the note', () => {
    mount();
    const dialog = screen.getByRole('dialog', { name: 'Send this payroll back to HR?' });
    expect(dialog).toHaveAccessibleDescription('The payroll for November 2026 goes back to draft.');
    expect(field()).toBeRequired();
    expect(field()).toHaveAttribute('maxlength', '500');
    expect(screen.getByText('HR reads this. Write at least 3 characters.')).toBeInTheDocument();
  });

  it('refuses an empty note, or one of only spaces, and sends nothing', async () => {
    const props = mount();
    confirm();
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    fireEvent.change(field(), { target: { value: '    ' } });
    confirm();
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('sends the note trimmed once it has three characters', async () => {
    const props = mount();
    fireEvent.change(field(), { target: { value: '  Fix Meera’s bonus  ' } });
    confirm();
    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledWith({ note: 'Fix Meera’s bonus' }));
  });
});

describe('PayrollNoteForm — an optional note', () => {
  it('confirms with no note at all', async () => {
    const props = mount({ required: false, label: 'Note (optional)', confirmLabel: 'Pay salary' });
    expect(screen.getByRole('textbox', { name: /Note \(optional\)/ })).not.toBeRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Pay salary' }));
    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledWith({ note: '' }));
  });

  it('still refuses a note longer than the payroll keeps', async () => {
    const props = mount({ required: false, label: 'Note (optional)', confirmLabel: 'Pay salary' });
    // The input stops at 500 characters; a paste that bypasses it still meets the schema.
    fireEvent.change(screen.getByRole('textbox', { name: /Note \(optional\)/ }), { target: { value: 'a'.repeat(501) } });
    fireEvent.click(screen.getByRole('button', { name: 'Pay salary' }));
    expect(await screen.findByText('Must be at most 500 characters')).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });
});

describe('PayrollNoteForm — while sending', () => {
  it('shows why the server refused, and cannot be left or sent twice while busy', () => {
    const props = mount({ busy: true, errorMessage: 'Only an approved payroll can be sent back' });
    expect(screen.getByRole('alert')).toHaveTextContent('Only an approved payroll can be sent back');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Send back/ })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('closes on Cancel or Escape when idle', () => {
    const props = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });
});
