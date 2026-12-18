import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { SmartHost } from '../../src/common/host';
import { usePosWrite } from '../../src/pos/shared/usePosWrite';
import { useToolTab, type ToolTabControl } from '../../src/pos/shared/useToolTab';
import { testLogger } from './render';

const hosted = ({ children }: { children: ReactNode }) => (
  <SmartHost logger={testLogger()} onNavigate={vi.fn()}>
    {children}
  </SmartHost>
);

describe('usePosWrite', () => {
  it('drops a second write while one is on its way, so nothing is sent twice', async () => {
    const { result } = renderHook(() => usePosWrite(), { wrapper: hosted });
    let finish: (value: string) => void = () => undefined;
    const first = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const second = vi.fn(async () => 'second');
    let firstAnswer: Promise<string | null> = Promise.resolve(null);
    let secondAnswer: string | null = 'unset';
    await act(async () => {
      firstAnswer = result.current.run('hold:o-1:1', first);
      secondAnswer = await result.current.run('hold:o-1:1', second);
    });
    expect(secondAnswer).toBeNull();
    expect(second).not.toHaveBeenCalled();
    expect(result.current.busy).toBe(true);
    await act(async () => {
      finish('first');
      await firstAnswer;
    });
    expect(await firstAnswer).toBe('first');
    expect(result.current.busy).toBe(false);
  });

  it('ignores an Approve or Cancel that arrives after the approval step has gone', async () => {
    const { result } = renderHook(() => usePosWrite(), { wrapper: hosted });
    expect(result.current.approval.open).toBe(false);
    await act(async () => {
      await result.current.approval.onApprove({ staff_id: 's-1', pin: '1234' });
      result.current.approval.onCancel();
    });
    expect(result.current.approval.open).toBe(false);
    expect(result.current.busy).toBe(false);
  });

  it('hands a refused write back as nothing and tells the caller the bill moved on', async () => {
    const onConflict = vi.fn();
    const { result } = renderHook(() => usePosWrite(onConflict), { wrapper: hosted });
    let answer: unknown = 'unset';
    await act(async () => {
      answer = await result.current.run('void:o-1:1', async () => {
        throw Object.assign(new Error('x'), { errors: [{ message: 'x', extensions: { code: 'POS_CONFLICT' } }] });
      });
    });
    expect(answer).toBeNull();
    expect(onConflict).toHaveBeenCalledTimes(1);
  });

  it('still hands back nothing and logs the code when the caller has no reload for a moved bill', async () => {
    const logger = testLogger();
    const { result } = renderHook(() => usePosWrite(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <SmartHost logger={logger} onNavigate={vi.fn()}>
          {children}
        </SmartHost>
      ),
    });
    let answer: unknown = 'unset';
    await act(async () => {
      answer = await result.current.run('void:o-1:1', async () => {
        throw Object.assign(new Error('x'), { errors: [{ message: 'x', extensions: { code: 'POS_CONFLICT' } }] });
      });
    });
    expect(answer).toBeNull();
    expect(logger.warn).toHaveBeenCalledWith('venue-smart-pos', 'void', { code: 'POS_CONFLICT' });
    expect(result.current.busy).toBe(false);
  });
});

describe('useToolTab', () => {
  const items = [
    { value: 'staff' as const, label: 'Staff' },
    { value: 'shifts' as const, label: 'Shifts' },
  ];

  it('keeps its own selection when the host holds none', () => {
    const { result } = renderHook(() => useToolTab({ items, fallback: 'staff' }));
    expect(result.current.value).toBe('staff');
    act(() => result.current.onChange('shifts'));
    expect(result.current.value).toBe('shifts');
  });

  it('shows the host selection, falls back on one it does not offer, and hands every switch to the host', () => {
    const control: ToolTabControl = { value: 'shifts', onChange: vi.fn() };
    const { result, rerender } = renderHook((props: { control: ToolTabControl }) => useToolTab({ items, fallback: 'staff', control: props.control }), {
      initialProps: { control },
    });
    expect(result.current.value).toBe('shifts');
    act(() => result.current.onChange('staff'));
    expect(control.onChange).toHaveBeenCalledWith('staff');
    expect(result.current.value).toBe('shifts');
    rerender({ control: { value: 'gone', onChange: control.onChange } });
    expect(result.current.value).toBe('staff');
    rerender({ control: { value: null, onChange: control.onChange } });
    expect(result.current.value).toBe('staff');
  });
});
