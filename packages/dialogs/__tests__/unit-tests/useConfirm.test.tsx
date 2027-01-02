import { describe, expect, it } from 'vitest';
import { render, renderHook, screen, fireEvent, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ConfirmProvider, useConfirm } from '../../src/useConfirm';

const wrapper = ({ children }: { children: ReactNode }) => <ConfirmProvider>{children}</ConfirmProvider>;

describe('useConfirm', () => {
  it('throws when used outside the provider', () => {
    expect(() => renderHook(() => useConfirm())).toThrow(/within <ConfirmProvider>/i);
  });

  it('resolves true when confirmed (with custom labels)', async () => {
    const { result } = renderHook(() => useConfirm(), { wrapper });
    let promise: Promise<boolean>;
    act(() => {
      promise = result.current({ title: 'Proceed?', confirmLabel: 'Yes', cancelLabel: 'No', destructive: true });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await expect(promise!).resolves.toBe(true);
  });

  it('resolves false when cancelled and uses default labels', async () => {
    const { result } = renderHook(() => useConfirm(), { wrapper });
    let promise: Promise<boolean>;
    act(() => {
      promise = result.current({ title: 'Proceed?' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await expect(promise!).resolves.toBe(false);
  });

  it('passes confirmColor through to the dialog', async () => {
    const { result } = renderHook(() => useConfirm(), { wrapper });
    let promise: Promise<boolean>;
    act(() => {
      promise = result.current({ title: 'Proceed?', confirmColor: 'warning' });
    });
    const confirmButton = screen.getByRole('button', { name: 'Confirm' });
    expect(confirmButton.className).toContain('MuiButton-colorWarning');
    fireEvent.click(confirmButton);
    await expect(promise!).resolves.toBe(true);
  });

  it('passes outlined through to the dialog', async () => {
    const { result } = renderHook(() => useConfirm(), { wrapper });
    let promise: Promise<boolean> = Promise.resolve(false);
    act(() => {
      promise = result.current({ title: 'Proceed?', destructive: true, outlined: true });
    });
    const confirmButton = screen.getByRole('button', { name: 'Confirm' });
    expect(confirmButton).toHaveClass('MuiButton-outlined');
    fireEvent.click(confirmButton);
    await expect(promise).resolves.toBe(true);
  });

  it('renders children passed to the provider', () => {
    render(
      <ConfirmProvider>
        <div data-testid="child">hi</div>
      </ConfirmProvider>
    );
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });
});
