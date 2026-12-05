import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { GraphQLError } from 'graphql';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import BackfillDialog from '../../../src/pages/app-downloads/BackfillDialog';
import SyncActions from '../../../src/pages/app-downloads/SyncActions';
import { BACKFILL_DOWNLOADS, SYNC_APP_DOWNLOADS } from '../../../src/pages/app-downloads/queries';
import { byTestId, click, mount, queryTestId, waitUntil } from '../../dom';
import { AD, fill, integrationStatus, storeIntegration } from '../../mocks/app-downloads';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

const withApollo = (ui: ReactElement, mocks: MockedResponse[]) =>
  mount(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      {ui}
    </MockedProvider>,
  );

beforeEach(() => {
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('SyncActions', () => {
  it('syncs both stores and says it has started', async () => {
    let asked = false;
    await withApollo(<SyncActions disabled={false} />, [
      {
        request: { query: SYNC_APP_DOWNLOADS, variables: { store: null } },
        result: () => {
          asked = true;
          return { data: { syncAppDownloads: integrationStatus([storeIntegration({ status: 'SYNCING' })]) } };
        },
      },
    ]);
    expect(byTestId('app-downloads-sync').textContent).toBe(AD['analytics.appDownloads.sync.now']);
    await click(byTestId('app-downloads-sync'));
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledWith(AD['analytics.appDownloads.sync.started']));
    expect(asked).toBe(true);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('still says the sync started when the server answers with no status to store', async () => {
    await withApollo(<SyncActions disabled={false} />, [
      { request: { query: SYNC_APP_DOWNLOADS, variables: { store: null } }, result: { data: null } },
    ]);
    await click(byTestId('app-downloads-sync'));
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledWith(AD['analytics.appDownloads.sync.started']));
  });

  it('says why the server refused, in its words', async () => {
    await withApollo(<SyncActions disabled={false} />, [
      {
        request: { query: SYNC_APP_DOWNLOADS, variables: { store: null } },
        result: { errors: [new GraphQLError('Nothing to sync: synced moments ago; try again in 4 minute(s).')] },
      },
    ]);
    await click(byTestId('app-downloads-sync'));
    await waitUntil(() => expect(notifyError).toHaveBeenCalledWith(expect.stringContaining('try again in 4 minute(s)')));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('opens Backfill history’s confirmation, and Cancel closes it without reading anything', async () => {
    await withApollo(<SyncActions disabled={false} />, []);
    expect(queryTestId('confirm-dialog')).toBeNull();
    await click(byTestId('app-downloads-backfill'));
    await waitUntil(() => expect(byTestId('confirm-dialog-title').textContent).toBe(AD['analytics.appDownloads.backfill.title']));
    await click(byTestId('confirm-dialog-cancel'));
    await waitUntil(() => expect(queryTestId('confirm-dialog')).toBeNull());
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('cannot be pressed while disabled', async () => {
    await withApollo(<SyncActions disabled />, []);
    expect(byTestId('app-downloads-sync').hasAttribute('disabled')).toBe(true);
    expect(byTestId('app-downloads-backfill').hasAttribute('disabled')).toBe(true);
  });
});

describe('BackfillDialog', () => {
  const backfillMock = (include_observed: boolean, result: MockedResponse['result']): MockedResponse => ({
    request: { query: BACKFILL_DOWNLOADS, variables: { store: null, include_observed } },
    result,
  });
  const answer = (over: { stores_started?: string[]; skipped?: string[]; observed_installs_seeded?: number | null } = {}) => ({
    data: {
      backfillDownloadHistory: {
        __typename: 'DownloadBackfillResult',
        stores_started: ['GOOGLE_PLAY', 'APP_STORE'],
        skipped: [],
        observed_installs_seeded: 340,
        status: integrationStatus([storeIntegration({ status: 'SYNCING' })]),
        ...over,
      },
    },
  });
  const observedBox = () => {
    const box = byTestId('app-downloads-backfill-observed').querySelector('input[type="checkbox"]');
    if (!(box instanceof HTMLInputElement)) throw new Error('no observed checkbox');
    return box;
  };

  it('rebuilds first opens by default, says which stores started and how many installs it rebuilt, then closes', async () => {
    const onClose = vi.fn();
    await withApollo(<BackfillDialog open onClose={onClose} />, [backfillMock(true, answer())]);
    expect(byTestId('confirm-dialog-message').textContent).toContain(AD['analytics.appDownloads.backfill.body']);
    expect(observedBox().checked).toBe(true);
    expect(byTestId('confirm-dialog-confirm').textContent).toBe(AD['analytics.appDownloads.backfill.confirm']);

    await click(byTestId('confirm-dialog-confirm'));
    await waitUntil(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(notifySuccess).toHaveBeenCalledWith(
      [
        fill('analytics.appDownloads.backfill.started', { stores: 'GOOGLE_PLAY, APP_STORE' }),
        fill('analytics.appDownloads.backfill.seeded', { count: 340 }),
      ].join(' ')
    );
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('with the box cleared, reads only the stores, and names every store it skipped and why', async () => {
    const onClose = vi.fn();
    await withApollo(<BackfillDialog open onClose={onClose} />, [
      backfillMock(false, answer({ stores_started: ['GOOGLE_PLAY'], skipped: ['APP_STORE: not configured', 'GOOGLE_PLAY: busy'], observed_installs_seeded: null })),
    ]);
    await click(observedBox());
    expect(observedBox().checked).toBe(false);

    await click(byTestId('confirm-dialog-confirm'));
    await waitUntil(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(notifySuccess).toHaveBeenCalledWith(
      [
        fill('analytics.appDownloads.backfill.started', { stores: 'GOOGLE_PLAY' }),
        fill('analytics.appDownloads.backfill.skipped', { reasons: 'APP_STORE: not configured; GOOGLE_PLAY: busy' }),
      ].join(' ')
    );
  });

  it('writes a dash when no store started, and still reports a rebuild of zero installs', async () => {
    const onClose = vi.fn();
    await withApollo(<BackfillDialog open onClose={onClose} />, [backfillMock(true, answer({ stores_started: [], observed_installs_seeded: 0 }))]);
    await click(byTestId('confirm-dialog-confirm'));
    await waitUntil(() => expect(onClose).toHaveBeenCalled());
    expect(notifySuccess).toHaveBeenCalledWith(
      [fill('analytics.appDownloads.backfill.started', { stores: '-' }), fill('analytics.appDownloads.backfill.seeded', { count: 0 })].join(' ')
    );
  });

  it('says it started for no store when the server answers with nothing', async () => {
    const onClose = vi.fn();
    await withApollo(<BackfillDialog open onClose={onClose} />, [backfillMock(true, { data: null })]);
    await click(byTestId('confirm-dialog-confirm'));
    await waitUntil(() => expect(onClose).toHaveBeenCalled());
    expect(notifySuccess).toHaveBeenCalledWith(fill('analytics.appDownloads.backfill.started', { stores: '-' }));
  });

  it('says why the server refused, and stays open', async () => {
    const onClose = vi.fn();
    await withApollo(<BackfillDialog open onClose={onClose} />, [
      backfillMock(true, { errors: [new GraphQLError('A backfill is already running.')] }),
    ]);
    await click(byTestId('confirm-dialog-confirm'));
    await waitUntil(() => expect(notifyError).toHaveBeenCalledWith(expect.stringContaining('A backfill is already running.')));
    expect(onClose).not.toHaveBeenCalled();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('Cancel closes without starting anything', async () => {
    const onClose = vi.fn();
    await withApollo(<BackfillDialog open onClose={onClose} />, []);
    await click(byTestId('confirm-dialog-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});
