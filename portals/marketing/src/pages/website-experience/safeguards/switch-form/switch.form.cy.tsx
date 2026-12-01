import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import SwitchForm, { switchSchema } from './index';

const props = { turnsOn: false, busy: false, errorMessage: null, onSubmit: vi.fn(), onCancel: vi.fn() };

describe('the emergency switch', () => {
  it('needs a reason within the server’s limits', () => {
    const schema = switchSchema(renderHook(() => useTranslation()).result.current.t);
    const messages = (reason: string) => schema.safeParse({ reason }).error?.issues.map(({ message }) => message) ?? [];
    expect(messages('  no ')).toEqual(['Say why, in at least 3 characters.']);
    expect(messages('x'.repeat(301))).toEqual(['Keep it under 300 characters.']);
    expect(messages('Wrong price')).toEqual([]);
    expect(switchSchema().safeParse({ reason: 'Wrong price' }).success).toBe(true);
  });

  it('says what it does, and is not pressed without a reason', async () => {
    const onSubmit = vi.fn();
    render(<SwitchForm {...props} onSubmit={onSubmit} errorMessage="Not allowed" />);
    expect(screen.getByText(/Everything of this leaves all four websites/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Not allowed');
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(await screen.findByText('Say why, in at least 3 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Why/), { target: { value: 'Wrong price' } });
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ reason: 'Wrong price' }));
  });

  it('turns things on again, or leaves them', () => {
    const onCancel = vi.fn();
    render(<SwitchForm {...props} turnsOn onCancel={onCancel} />);
    expect(screen.getByText(/shows on its websites again within a minute/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
