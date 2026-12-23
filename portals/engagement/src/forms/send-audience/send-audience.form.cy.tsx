import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SendAudienceForm } from '.';

describe('SendAudienceForm', () => {
  it('starts with the suggested name and sends it trimmed with the reason', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(<SendAudienceForm defaultName="Engagement required · 22 Dec" onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.getByTestId('send-audience-name')).toHaveValue('Engagement required · 22 Dec');
    fireEvent.change(screen.getByTestId('send-audience-description'), { target: { value: ' No pods in December ' } });
    fireEvent.click(screen.getByTestId('send-audience-submit'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ name: 'Engagement required · 22 Dec', description: 'No pods in December' }, expect.anything())
    );
  });

  it('asks for a name, and keeps the name and reason within their limits', async () => {
    const onSubmit = vi.fn();
    render(<SendAudienceForm defaultName="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByTestId('send-audience-submit'));
    expect(await screen.findByText('Give the audience a name')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('send-audience-name'), { target: { value: 'x'.repeat(121) } });
    fireEvent.change(screen.getByTestId('send-audience-description'), { target: { value: 'y'.repeat(501) } });
    fireEvent.click(screen.getByTestId('send-audience-submit'));
    expect(await screen.findByText('Keep the name under 120 characters')).toBeInTheDocument();
    expect(screen.getByText('Keep the description under 500 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cancels without sending', () => {
    const onCancel = vi.fn();
    render(<SendAudienceForm defaultName="List" onSubmit={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('send-audience-cancel'));
    expect(onCancel).toHaveBeenCalled();
  });
});
