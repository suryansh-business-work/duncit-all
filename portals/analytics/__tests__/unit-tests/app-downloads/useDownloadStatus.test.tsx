import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { useApolloClient } from '@apollo/client/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { act } from 'react';
import { DOWNLOAD_POLL_MS, useDownloadStatus } from '../../../src/pages/app-downloads/useDownloadStatus';
import { APP_DOWNLOADS_QUERIES } from '../../../src/pages/app-downloads/queries';
import { byTestId, mount, waitUntil } from '../../dom';
import { downloadStatusMock, integrationStatus, storeIntegration, unconfiguredIos } from '../../mocks/app-downloads';

type Hook = ReturnType<typeof useDownloadStatus>;

/** Mounts the hook, with the client's refetchQueries replaced so the page-wide refresh can be seen. */
async function mountHook(mocks: MockedResponse[], refetchQueries: ReturnType<typeof vi.fn>) {
  const hook: { current: Hook | null } = { current: null };
  function Harness() {
    const client = useApolloClient();
    client.refetchQueries = refetchQueries;
    hook.current = useDownloadStatus();
    const play = hook.current.status?.stores.find((store) => store.platform === 'ANDROID');
    return <span data-testid="state">{`${play?.status ?? 'none'}|${String(hook.current.syncing)}|${String(hook.current.loading)}`}</span>;
  }
  await mount(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <Harness />
    </MockedProvider>,
  );
  return hook;
}

const syncing = () => integrationStatus([storeIntegration({ status: 'SYNCING' }), unconfiguredIos()]);
const settled = () => integrationStatus([storeIntegration({ status: 'CONNECTED' }), unconfiguredIos()]);

describe('useDownloadStatus', () => {
  it('re-reads the status on its own every few seconds while a store syncs, and refreshes every number once the sync ends', async () => {
    expect(DOWNLOAD_POLL_MS).toBe(5000);
    const refetchQueries = vi.fn().mockResolvedValue([]);
    await mountHook([downloadStatusMock(syncing()), downloadStatusMock(settled())], refetchQueries);

    await waitUntil(() => expect(byTestId('state').textContent).toBe('SYNCING|true|false'));
    expect(refetchQueries).not.toHaveBeenCalled();

    // Nobody refetches by hand: only the poll can bring the second answer.
    await waitUntil(() => expect(byTestId('state').textContent).toBe('CONNECTED|false|false'), DOWNLOAD_POLL_MS + 4000);
    expect(refetchQueries).toHaveBeenCalledTimes(1);
    expect(refetchQueries).toHaveBeenCalledWith({ include: APP_DOWNLOADS_QUERIES });
  }, 15_000);

  it('never refreshes the page while no store has been syncing', async () => {
    const refetchQueries = vi.fn().mockResolvedValue([]);
    const hook = await mountHook([downloadStatusMock(settled()), downloadStatusMock(settled())], refetchQueries);
    await waitUntil(() => expect(byTestId('state').textContent).toBe('CONNECTED|false|false'));
    await act(async () => {
      await hook.current?.refetch();
    });
    expect(refetchQueries).not.toHaveBeenCalled();
  });

  it('keeps going when the page-wide refresh fails', async () => {
    const refetchQueries = vi.fn().mockRejectedValue(new Error('network down'));
    const hook = await mountHook([downloadStatusMock(syncing()), downloadStatusMock(settled())], refetchQueries);
    await waitUntil(() => expect(byTestId('state').textContent).toBe('SYNCING|true|false'));
    await act(async () => {
      await hook.current?.refetch();
    });
    await waitUntil(() => expect(byTestId('state').textContent).toBe('CONNECTED|false|false'));
    expect(refetchQueries).toHaveBeenCalledWith({ include: APP_DOWNLOADS_QUERIES });
    expect(hook.current?.error).toBeUndefined();
  });

  it('is loading with no status until the first answer', async () => {
    const refetchQueries = vi.fn().mockResolvedValue([]);
    const hook = await mountHook([{ ...downloadStatusMock(settled()), delay: 200 }], refetchQueries);
    expect(byTestId('state').textContent).toBe('none|false|true');
    expect(hook.current?.status).toBeNull();
    await waitUntil(() => expect(byTestId('state').textContent).toBe('CONNECTED|false|false'));
  });
});
