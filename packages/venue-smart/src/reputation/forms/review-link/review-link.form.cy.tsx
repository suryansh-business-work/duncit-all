import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReviewLinkForm from './review-link.form';
import { REF_MAX } from './review-link.types';

const label = () => screen.getByRole('textbox', { name: /^Label/ });

describe('ReviewLinkForm', () => {
  it('starts at the venue with no label', async () => {
    const onSubmit = vi.fn();
    render(<ReviewLinkForm onSubmit={onSubmit} />);
    expect(screen.getByRole('combobox', { name: 'Placement' })).toHaveTextContent('At the venue');
    fireEvent.click(screen.getByTestId('review-link-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ source: 'VENUE', ref: '' }, expect.anything()));
  });

  it('sends the placement picked and its label, trimmed', async () => {
    const onSubmit = vi.fn();
    render(<ReviewLinkForm onSubmit={onSubmit} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Placement' }));
    fireEvent.click(screen.getByRole('option', { name: 'On the bill' }));
    fireEvent.change(label(), { target: { value: ' counter-2 ' } });
    fireEvent.click(screen.getByTestId('review-link-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ source: 'POS_RECEIPT', ref: 'counter-2' }, expect.anything()));
  });

  it('refuses a label longer than the limit', async () => {
    const onSubmit = vi.fn();
    render(<ReviewLinkForm onSubmit={onSubmit} />);
    expect(label()).toHaveAttribute('maxlength', String(REF_MAX));
    fireEvent.change(label(), { target: { value: 'x'.repeat(REF_MAX + 1) } });
    fireEvent.click(screen.getByTestId('review-link-submit'));
    expect(await screen.findByText(`Keep it under ${REF_MAX} characters`)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
