import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EngagementSettingsForm } from '.';

const INITIAL = { inactive_after_days: 30, highlight_inactive: true };

describe('EngagementSettingsForm', () => {
  it('shows the saved window and only saves once something changed', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(<EngagementSettingsForm initial={INITIAL} onSubmit={onSubmit} />);
    expect(screen.getByTestId('engagement-settings-days')).toHaveValue('30');
    expect(screen.getByRole('switch')).toBeChecked();
    expect(screen.getByTestId('engagement-settings-save')).toBeDisabled();

    fireEvent.click(screen.getByRole('switch'));
    fireEvent.change(screen.getByTestId('engagement-settings-days'), { target: { value: '60' } });
    fireEvent.click(screen.getByTestId('engagement-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ inactive_after_days: 60, highlight_inactive: false }, expect.anything()));
  });

  it('refuses a window outside 1 to 365 days and says the range', async () => {
    const onSubmit = vi.fn();
    render(<EngagementSettingsForm initial={INITIAL} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('engagement-settings-days'), { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('engagement-settings-save'));
    expect(await screen.findByText('Enter a whole number of days from 1 to 365')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows new saved settings when they arrive', async () => {
    const { rerender } = render(<EngagementSettingsForm initial={INITIAL} onSubmit={vi.fn()} />);
    rerender(<EngagementSettingsForm initial={{ inactive_after_days: 90, highlight_inactive: false }} onSubmit={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('engagement-settings-days')).toHaveValue('90'));
    expect(screen.getByRole('switch')).not.toBeChecked();
  });
});
