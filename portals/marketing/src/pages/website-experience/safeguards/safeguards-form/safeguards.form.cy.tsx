import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import SafeguardsForm, { safeguardsSchema, toSafeguardsInput, toSafeguardsValues } from './index';

const settings = { cooldown_seconds: 30, max_intrusive: 2 };

describe('the visitor safeguards', () => {
  it('are whole numbers within the server’s limits', () => {
    const schema = safeguardsSchema(renderHook(() => useTranslation()).result.current.t);
    const messages = (cooldown_seconds: string, max_intrusive: string) => schema.safeParse({ cooldown_seconds, max_intrusive }).error?.issues.map(({ path, message }) => `${path.join('.')}: ${message}`) ?? [];
    expect(messages('0', '10')).toEqual([]);
    expect(messages('601', '2')).toEqual(['cooldown_seconds: A whole number from 0 to 600.']);
    expect(messages('30', '2.5')).toEqual(['max_intrusive: A whole number from 0 to 10.']);
    expect(safeguardsSchema().safeParse(toSafeguardsValues(settings)).success).toBe(true);
    expect(toSafeguardsInput({ cooldown_seconds: '45', max_intrusive: '0' })).toEqual({ cooldown_seconds: 45, max_intrusive: 0 });
  });

  it('are changed from what they are', async () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(<SafeguardsForm settings={settings} busy={false} errorMessage="Offline" onSubmit={onSubmit} onCancel={onCancel} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Offline');
    const cooldown = screen.getByLabelText(/Seconds between two interruptions/);
    expect(cooldown).toHaveValue(30);
    fireEvent.change(cooldown, { target: { value: '900' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('A whole number from 0 to 600.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(cooldown, { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ cooldown_seconds: 60, max_intrusive: 2 }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
