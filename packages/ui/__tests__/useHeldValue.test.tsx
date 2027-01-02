import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useHeldValue } from '../src/useHeldValue';

const render = (initial: string | null) =>
  renderHook(({ value }) => useHeldValue(value), { initialProps: { value: initial } });

describe('useHeldValue', () => {
  it('keeps the message after it is cleared, until another one arrives', () => {
    const { result, rerender } = render('Saved');
    expect(result.current).toBe('Saved');

    rerender({ value: null });
    expect(result.current).toBe('Saved');

    rerender({ value: 'Removed' });
    expect(result.current).toBe('Removed');

    rerender({ value: '' });
    expect(result.current).toBe('Removed');
  });

  it('stays empty until there has been something to show', () => {
    const { result, rerender } = render(null);
    expect(result.current).toBeNull();

    rerender({ value: 'Saved' });
    expect(result.current).toBe('Saved');
  });
});
