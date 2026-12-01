import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useRecordingAttach } from '../src/staff-chat/useRecordingAttach';

const URL_READY = 'https://cdn.test/recorded.mp4';

const setup = (attach = vi.fn(async (): Promise<unknown> => ({}))) => {
  const onAttached = vi.fn();
  const view = renderHook(
    ({ readyUrl, callId }: { readyUrl: string | null; callId: string | null }) => useRecordingAttach({ readyUrl, callId, attach, onAttached }),
    { initialProps: { readyUrl: null as string | null, callId: null as string | null } },
  );
  const show = (props: { readyUrl: string | null; callId: string | null }) => act(async () => view.rerender(props));
  return { attach, onAttached, show };
};

describe('useRecordingAttach', () => {
  it('waits for both the finished file and the call it came from', async () => {
    const { attach, onAttached, show } = setup();
    await show({ readyUrl: URL_READY, callId: null });
    await show({ readyUrl: null, callId: 'call-1' });
    expect(attach).not.toHaveBeenCalled();
    expect(onAttached).not.toHaveBeenCalled();
  });

  it('hangs the file on its call once, and says it did', async () => {
    const { attach, onAttached, show } = setup();
    await show({ readyUrl: URL_READY, callId: 'call-1' });
    await show({ readyUrl: URL_READY, callId: 'call-1' });
    expect(attach).toHaveBeenCalledTimes(1);
    expect(attach).toHaveBeenCalledWith({ variables: { callId: 'call-1', url: URL_READY } });
    expect(onAttached).toHaveBeenCalledTimes(1);
  });

  it('does not claim a recording was attached when the server refused it', async () => {
    const { attach, onAttached, show } = setup(vi.fn(async (): Promise<unknown> => Promise.reject(new Error('refused'))));
    await show({ readyUrl: URL_READY, callId: 'call-1' });
    expect(attach).toHaveBeenCalledTimes(1);
    expect(onAttached).not.toHaveBeenCalled();
  });
});
