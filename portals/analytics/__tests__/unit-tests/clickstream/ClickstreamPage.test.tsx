import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MY_CLICKSTREAM_ACCESS } from '../../../src/pages/clickstream/common/access';
import ClickstreamPage, { type ClickstreamTab } from '../../../src/pages/clickstream/common/ClickstreamPage';
import { CLICKSTREAM_COPY } from '../../../src/pages/clickstream/copy';
import { byTestId, click, queryTestId, waitUntil } from '../../dom';
import { accessMock, copy, gqlError, mountWith } from '../../mocks/clickstream';

// The boundary logs the crash; here every level is a no-op so nothing leaves the test.
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  createLogger: () => new Proxy({}, { get: () => () => undefined }),
}));

function Boom(): never {
  throw new Error('tab exploded');
}

const TABS: ClickstreamTab[] = [
  { value: 'global', label: 'analytics.clickstream.activity.tabGlobal', permissions: ['clickstream.analytics.global.view'], render: () => <div data-testid="global-body" /> },
  { value: 'user', label: 'analytics.clickstream.activity.tabUser', permissions: ['clickstream.analytics.user.view'], render: () => <div data-testid="user-body" /> },
  { value: 'broken', label: 'analytics.clickstream.activity.tabLive', render: () => <Boom /> },
];

const page = (mocks: MockedResponse[], path = '/clickstream/activity') =>
  mountWith(<ClickstreamPage id="cs-test" copy={CLICKSTREAM_COPY.activity} tabs={TABS} />, mocks, path);

describe('the Clickstream page frame', () => {
  it('shows only the tabs the person holds a permission for, opening the first', async () => {
    await page([accessMock(['clickstream.analytics.global.view'])]);
    await waitUntil(() => expect(queryTestId('global-body')).not.toBeNull());
    expect(queryTestId('cs-test-tab-global')).not.toBeNull();
    expect(queryTestId('cs-test-tab-user')).toBeNull();
    expect(document.body.textContent).toContain(copy('analytics.clickstream.activity.title'));
    expect(document.body.textContent).toContain(copy('analytics.clickstream.activity.note'));
  });

  it('opens the tab the URL names, and falls back to the first for one it may not open', async () => {
    await page([accessMock(['clickstream.analytics.global.view', 'clickstream.analytics.user.view'])], '/clickstream/activity?selectedtab=user');
    await waitUntil(() => expect(queryTestId('user-body')).not.toBeNull());
    await click(byTestId('cs-test-tab-global'));
    await waitUntil(() => expect(queryTestId('global-body')).not.toBeNull());
    expect(queryTestId('user-body')).toBeNull();
  });

  it('says so when the person may open no tab at all', async () => {
    const tabs = TABS.slice(0, 2);
    await mountWith(<ClickstreamPage id="cs-test" copy={CLICKSTREAM_COPY.activity} tabs={tabs} />, [accessMock([])]);
    await waitUntil(() => expect(queryTestId('cs-test-no-access')).not.toBeNull());
    expect(byTestId('cs-test-no-access').textContent).toContain(copy('analytics.clickstream.state.noAccess'));
  });

  it('reports a failed permission read instead of showing tabs', async () => {
    const failing: MockedResponse = { request: { query: MY_CLICKSTREAM_ACCESS }, result: { errors: [gqlError('Sign in again', 'UNAUTHENTICATED')] } };
    await page([failing]);
    await waitUntil(() => expect(queryTestId('cs-test-access-error')).not.toBeNull());
    expect(byTestId('cs-test-access-error').textContent).toContain('Sign in again');
    expect(queryTestId('global-body')).toBeNull();
  });

  it('keeps the page and its tabs up when one tab crashes', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await page([accessMock(['clickstream.analytics.global.view'])], '/clickstream/activity?selectedtab=broken');
    await waitUntil(() => expect(queryTestId('cs-test-tab-broken')).not.toBeNull());
    expect(queryTestId('cs-test-tab-global')).not.toBeNull();
    await click(byTestId('cs-test-tab-global'));
    await waitUntil(() => expect(queryTestId('global-body')).not.toBeNull());
    quiet.mockRestore();
  });
});
