// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePolicyConsent } from '../src/react/usePolicyConsent';
import { POLICIES } from './fixtures';

function consent(value: string[] = []) {
  const onChange = vi.fn();
  return { onChange, hook: renderHook(() => usePolicyConsent(POLICIES, value, onChange)) };
}

describe('usePolicyConsent', () => {
  it('counts the policies accepted, ignoring ids no longer offered', () => {
    const { result } = consent(['p2', 'gone']).hook;
    expect(result.current.done).toBe(1);
    expect(result.current.isAccepted('p2')).toBe(true);
    expect(result.current.isAccepted('p1')).toBe(false);
    expect(result.current.mode).toBeNull();
  });

  it('opens a policy to read when its row is ticked, without accepting it yet', () => {
    const { onChange, hook } = consent();
    act(() => hook.result.current.toggle('p1', true));
    expect(hook.result.current).toMatchObject({ mode: { kind: 'one', id: 'p1' }, drawerKey: 'p1' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('unticks without any reading', () => {
    const { onChange, hook } = consent(['p1', 'p2']);
    act(() => hook.result.current.toggle('p1', false));
    expect(onChange).toHaveBeenCalledWith(['p2']);
    expect(hook.result.current.mode).toBeNull();
  });

  it('opens one policy from its link, or every policy for Accept all', () => {
    const { result } = consent().hook;
    act(() => result.current.open('p2'));
    expect(result.current.drawerKey).toBe('p2');
    act(() => result.current.openAll());
    expect(result.current).toMatchObject({ mode: { kind: 'all' }, drawerKey: 'all' });
  });

  it('accepts what was read once, and closes the drawer', () => {
    const { onChange, hook } = consent(['p1']);
    act(() => hook.result.current.openAll());
    act(() => hook.result.current.accept(['p1', 'p2']));
    expect(onChange).toHaveBeenCalledWith(['p1', 'p2']);
    expect(hook.result.current.mode).toBeNull();
  });

  it('withdraws what was denied, and closes the drawer', () => {
    const { onChange, hook } = consent(['p1', 'p2']);
    act(() => hook.result.current.open('p2'));
    act(() => hook.result.current.deny(['p2']));
    expect(onChange).toHaveBeenCalledWith(['p1']);
    expect(hook.result.current.mode).toBeNull();
  });

  it('closes without changing anything', () => {
    const { onChange, hook } = consent();
    act(() => hook.result.current.open('p1'));
    act(() => hook.result.current.close());
    expect(hook.result.current.mode).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});
