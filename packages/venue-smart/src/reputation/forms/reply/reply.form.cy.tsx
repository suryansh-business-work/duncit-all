import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReplyForm from './reply.form';
import { REPLY_MAX } from './reply.types';

const field = () => screen.getByRole('textbox', { name: /^Reply/ });

describe('ReplyForm', () => {
  it('opens on the reply already on Google and sends the edited one, trimmed', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ReplyForm text="Thanks!" onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(field()).toHaveValue('Thanks!');
    fireEvent.change(field(), { target: { value: '  Thank you for coming, Meera.  ' } });
    fireEvent.click(screen.getByTestId('reply-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ text: 'Thank you for coming, Meera.' }, expect.anything()));
  });

  it.each([
    ['a blank reply', '   '],
    ['a single character', ' a '],
  ])('refuses %s', async (_why, value) => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ReplyForm text="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(field(), { target: { value } });
    fireEvent.click(screen.getByTestId('reply-submit'));
    expect(await screen.findByText('Write a reply first')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes a reply of exactly the server’s longest, and refuses one character more', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ReplyForm text="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(field(), { target: { value: 'a'.repeat(REPLY_MAX + 1) } });
    fireEvent.click(screen.getByTestId('reply-submit'));
    expect(await screen.findByText(`Keep it under ${REPLY_MAX} characters`)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(field(), { target: { value: 'a'.repeat(REPLY_MAX) } });
    fireEvent.click(screen.getByTestId('reply-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('caps typing at the server’s longest and cancels without sending', () => {
    const onSubmit = vi.fn(async () => undefined);
    const onCancel = vi.fn();
    render(<ReplyForm text="" onSubmit={onSubmit} onCancel={onCancel} />);
    expect(field()).toHaveAttribute('maxlength', String(REPLY_MAX));
    fireEvent.click(screen.getByTestId('reply-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
