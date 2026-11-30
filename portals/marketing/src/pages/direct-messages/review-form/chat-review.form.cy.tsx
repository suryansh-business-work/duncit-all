import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { ChatReviewForm } from '.';

describe('ChatReviewForm', () => {
  it('reviews today unless another period is picked', async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderWithProviders(<ChatReviewForm busy={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('chat-review-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ period: 'TODAY', from: null, to: null }, expect.anything()));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Last 7 days' }));
    fireEvent.click(screen.getByTestId('chat-review-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({ period: 'LAST_7_DAYS', from: null, to: null }, expect.anything()));
  });

  it('asks for the days of a custom period', async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderWithProviders(<ChatReviewForm busy={false} onSubmit={onSubmit} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Pick dates' }));
    fireEvent.click(screen.getByTestId('chat-review-submit'));
    expect(await screen.findAllByText('Pick a date.')).toHaveLength(2);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
