import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const dialogs = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify }));

import { logs } from '@duncit/logs';
import { RhfChips } from '../../src/pages/competitors/rhf-fields';
import { useAction } from '../../src/pages/competitors/useAction';
import { useBaseline } from '../../src/pages/competitors/useBaseline';
import { POLL_MS, usePolling } from '../../src/pages/competitors/usePolling';

/** How the Competitors pages work: chips, a form's start, asking again, and a button that asks the server. */

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a list typed as chips', () => {
  const words = z.object({ words: z.array(z.string().max(5, 'Keep it short.')).max(2, 'Two at most.') });

  function Words({ hint }: Readonly<{ hint?: string }>) {
    const { control, trigger } = useForm({ defaultValues: { words: ['one'] }, resolver: zodResolver(words) });
    return (
      <>
        <RhfChips control={control} name="words" label="Words" hint={hint} />
        <button type="button" onClick={() => trigger()}>
          check
        </button>
      </>
    );
  }
  const box = () => screen.getByRole('combobox', { name: 'Words' });
  const add = (value: string) => {
    fireEvent.change(box(), { target: { value } });
    fireEvent.keyDown(box(), { key: 'Enter' });
  };
  const chips = () => screen.queryAllByText(/./, { selector: '.MuiChip-label' }).map((one) => one.textContent);

  it('takes a word on Enter or on leaving the box, trimmed and once', () => {
    render(<Words hint="Press Enter after each." />);
    add(' two ');
    add('two');
    fireEvent.change(box(), { target: { value: 'three' } });
    fireEvent.blur(box());
    expect(chips()).toEqual(['one', 'two', 'three']);
    expect(box()).toHaveAccessibleDescription('Press Enter after each.');
  });

  it('says what is wrong with one word, or with the list, and its hint again once it is right', async () => {
    render(<Words />);
    add('longer');
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText('Keep it short.')).toBeInTheDocument();
    expect(box()).toHaveAttribute('aria-invalid', 'true');
    fireEvent.keyDown(box(), { key: 'Backspace' });
    add('two');
    add('three');
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText('Two at most.')).toBeInTheDocument();
    fireEvent.keyDown(box(), { key: 'Backspace' });
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    await waitFor(() => expect(box()).toHaveAttribute('aria-invalid', 'false'));
    expect(screen.queryByText('Two at most.')).not.toBeInTheDocument();
  });
});

describe('a form that starts from what is saved', () => {
  it('starts again only when what is saved has changed, not when the same answer comes again', () => {
    const reset = vi.fn();
    const { rerender } = renderHook(({ saved }) => useBaseline(saved, reset), { initialProps: { saved: { name: 'Pods', cities: ['Lucknow'] } } });
    expect(reset).toHaveBeenCalledExactlyOnceWith({ name: 'Pods', cities: ['Lucknow'] });
    rerender({ saved: { name: 'Pods', cities: ['Lucknow'] } });
    expect(reset).toHaveBeenCalledTimes(1);
    rerender({ saved: { name: 'Pods', cities: ['Lucknow', 'Noida'] } });
    expect(reset).toHaveBeenCalledTimes(2);
    expect(reset).toHaveBeenLastCalledWith({ name: 'Pods', cities: ['Lucknow', 'Noida'] });
  });
});

describe('asking again while something runs', () => {
  it('starts when it runs, stops when it ends, and stops when the page is left', () => {
    const start = vi.fn();
    const stop = vi.fn();
    const { rerender, unmount } = renderHook(({ running }) => usePolling(running, start, stop), { initialProps: { running: true } });
    expect(start).toHaveBeenCalledExactlyOnceWith(POLL_MS);
    expect(stop).not.toHaveBeenCalled();
    rerender({ running: true });
    expect(start).toHaveBeenCalledTimes(1);
    rerender({ running: false });
    expect(stop).toHaveBeenCalled();
    expect(start).toHaveBeenCalledTimes(1);
    stop.mockClear();
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('never starts while nothing runs', () => {
    const start = vi.fn();
    renderHook(() => usePolling(false, start, vi.fn()));
    expect(start).not.toHaveBeenCalled();
    expect(POLL_MS).toBe(8000);
  });
});

describe('a button that asks the server', () => {
  it('is busy while it waits, then says it worked', async () => {
    const { result } = renderHook(() => useAction());
    let finish: (value: string) => void = () => undefined;
    let outcome: Promise<boolean> = Promise.resolve(false);
    act(() => {
      outcome = result.current.run('sync', () => new Promise<string>((resolve) => { finish = resolve; }), 'Reading has started.');
    });
    expect(result.current.busy).toBe(true);
    expect(dialogs.notify).not.toHaveBeenCalled();
    await act(async () => {
      finish('done');
      await outcome;
    });
    expect(await outcome).toBe(true);
    expect(result.current.busy).toBe(false);
    expect(dialogs.notify).toHaveBeenCalledExactlyOnceWith('Reading has started.', 'success');
  });

  it('says why it failed, logs it, and is ready to be pressed again', async () => {
    const logged = vi.spyOn(logs.portal.marketing, 'error').mockImplementation(() => undefined);
    const { result } = renderHook(() => useAction());
    const error = new Error('Access denied');
    let worked = true;
    await act(async () => {
      worked = await result.current.run('delete', () => Promise.reject(error), 'Deleted');
    });
    expect(worked).toBe(false);
    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(dialogs.notify).toHaveBeenCalledExactlyOnceWith('Access denied', 'error');
    expect(logged).toHaveBeenCalledExactlyOnceWith('competitors', 'delete', { error });
    logged.mockRestore();
  });
});
