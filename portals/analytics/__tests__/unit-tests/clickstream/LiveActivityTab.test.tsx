import { describe, expect, it } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import LiveActivityTab from '../../../src/pages/clickstream/activity/LiveActivityTab';
import { CLICKSTREAM_LIVE } from '../../../src/pages/clickstream/activity/queries';
import { byTestId, queryTestId, settle, waitUntil } from '../../dom';
import { copy, gqlError, mountWith } from '../../mocks/clickstream';

const event = (id: string, name: string, screen: string) => ({
  __typename: 'ClickstreamEvent',
  id,
  event_name: name,
  category: 'INTERACTION',
  occurred_at: '2026-12-02T10:00:00.000Z',
  user_id: null,
  session_id: 's1',
  platform: 'android',
  app_version: '1.90.0',
  screen_name: screen,
  component_id: 'book-button',
  label: 'Book',
  duration_ms: null,
  action_status: null,
  error_code: null,
});

/** A live-activity answer that counts how often it was asked. */
function counted(result: MockedResponse['result']) {
  const calls = { count: 0 };
  const mock: MockedResponse = {
    request: {
      query: CLICKSTREAM_LIVE,
      variables: () => {
        calls.count += 1;
        return true;
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
    result,
  };
  return { calls, mock };
}

describe('Live activity', () => {
  it('lists the newest events with the active sessions, and keeps asking', async () => {
    const { calls, mock } = counted({
      data: { getClickstreamLiveActivity: { __typename: 'ClickstreamLiveActivity', since: '2026-12-02T09:55:00.000Z', active_sessions: 12, events: [event('e1', 'tap', 'PodDetails'), event('e2', 'view', 'Home')] } },
    });
    await mountWith(<LiveActivityTab filter={{ days: 1 }} pollMs={40} />, [mock]);
    await waitUntil(() => expect(queryTestId('clickstream-live')).not.toBeNull());
    expect(byTestId('clickstream-live').textContent).toContain(copy('analytics.clickstream.live.activeSessions', { count: 12 }));
    expect(byTestId('clickstream-live-events').textContent).toContain('PodDetails');
    expect(byTestId('clickstream-live-events').textContent).toContain('Home');
    const first = calls.count;
    await waitUntil(() => expect(calls.count).toBeGreaterThan(first + 1));
  });

  it('says the stream is switched off, once, and stops asking', async () => {
    const { calls, mock } = counted({ errors: [gqlError('Live Activity Stream is switched off in Clickstream configuration.', 'FEATURE_DISABLED')] });
    await mountWith(<LiveActivityTab filter={{ days: 1 }} pollMs={40} />, [mock]);
    await waitUntil(() => expect(queryTestId('clickstream-live-disabled')).not.toBeNull());
    expect(byTestId('clickstream-live-disabled').textContent).toContain(copy('analytics.clickstream.state.disabledTitle'));
    const settled = calls.count;
    await settle(300);
    expect(calls.count).toBe(settled);
  });
});
