import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { asDuration } from '../../../src/pages/clickstream/common/format';
import { CLICKSTREAM_REPLAY } from '../../../src/pages/clickstream/sessions/queries';
import ReplayView from '../../../src/pages/clickstream/sessions/replay/ReplayView';
import { byTestId, click, queryTestId, waitUntil } from '../../dom';
import { copy, gqlError, mountWith } from '../../mocks/clickstream';

// rrweb-player is a Svelte bundle for real browsers; an events-only replay never loads it, and these tests prove that.
vi.mock('../../../src/pages/clickstream/sessions/replay/DomStage', () => ({ default: () => <div data-testid="dom-stage-loaded" /> }));

const timelineEvent = (id: string, at: string, name: string, marker: string | null = null, errorCode: string | null = null) => ({
  __typename: 'ClickstreamTimelineEvent',
  id,
  event_name: name,
  category: 'INTERACTION',
  occurred_at: at,
  screen_name: 'Checkout',
  component_id: 'pay-button',
  component_type: 'Button',
  label: 'Pay',
  duration_ms: null,
  x: null,
  y: null,
  action_status: null,
  error_code: errorCode,
  marker,
});

const replay = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: CLICKSTREAM_REPLAY, variables: { session_id: 's-9', reason: 'payment complaint' } },
  result: {
    data: {
      getClickstreamSessionReplay: {
        __typename: 'ClickstreamSessionReplay',
        session: {
          __typename: 'ClickstreamSessionRow',
          session_id: 's-9',
          user_id: 'u1',
          platform: 'android',
          app_version: '1.90.0',
          device_type: 'phone',
          started_at: '2026-12-02T10:00:00.000Z',
          ended_at: '2026-12-02T10:00:20.000Z',
          duration_ms: 20000,
          events: 2,
          errors: 1,
          frustrations: 0,
          has_replay: true,
          has_recording: false,
        },
        metadata: { __typename: 'ClickstreamSessionMetadata', device_model: 'Pixel 9', browser: '', os_version: 'Android 16', viewport: '412x915', network_type: 'wifi' },
        truncated: false,
        sequence_gaps: 3,
        gap_ranges: [{ __typename: 'ClickstreamGapRange', from: 4, to: 6 }],
        events: [timelineEvent('e1', '2026-12-02T10:00:01.000Z', 'tap'), timelineEvent('e2', '2026-12-02T10:00:15.000Z', 'payment_failed', 'ERROR', 'CARD_DECLINED')],
        replay_kind: null,
        fidelity: 'EVENTS_ONLY',
        completeness: 0,
        missing_chunks: 0,
        chunks: [],
        ...over,
      },
    },
  },
});

describe('a session replay', () => {
  it('says how faithful and complete it is, and where events went missing', async () => {
    await mountWith(<ReplayView sessionId="s-9" reason="payment complaint" />, [replay()]);
    await waitUntil(() => expect(queryTestId('clickstream-replay')).not.toBeNull());
    expect(byTestId('clickstream-replay-fidelity').textContent).toBe(copy('analytics.clickstream.replay.fidelityEvents'));
    expect(byTestId('clickstream-replay-gaps').textContent).toBe(copy('analytics.clickstream.replay.gaps', { count: '3' }));
    expect(byTestId('clickstream-replay-gap-ranges').textContent).toContain('4–6');
    expect(document.body.textContent).toContain(copy('analytics.clickstream.replay.eventsOnly'));
    expect(document.body.textContent).toContain('Pixel 9');
    expect(queryTestId('dom-stage-loaded')).toBeNull();
  });

  it('marks the error on the timeline and jumps to it, showing what happened there', async () => {
    await mountWith(<ReplayView sessionId="s-9" reason="payment complaint" />, [replay()]);
    await waitUntil(() => expect(queryTestId('clickstream-marker-ERROR')).not.toBeNull());
    await click(byTestId('clickstream-marker-ERROR'));
    await waitUntil(() => expect(byTestId('clickstream-inspector-current').textContent).toContain('payment_failed'));
    expect(byTestId('clickstream-inspector-current').textContent).toContain('CARD_DECLINED');
    // 15 s into a 20 s session, written the way the console writes every duration.
    expect(byTestId('clickstream-player-time').textContent).toBe(copy('analytics.clickstream.replay.time', { at: asDuration(15_000), total: asDuration(20_000) }));
  });

  it('steps from event to event with previous and next', async () => {
    await mountWith(<ReplayView sessionId="s-9" reason="payment complaint" />, [replay()]);
    await waitUntil(() => expect(queryTestId('clickstream-player-next')).not.toBeNull());
    await click(byTestId('clickstream-player-next'));
    await waitUntil(() => expect(byTestId('clickstream-inspector-current').textContent).toContain('tap'));
    await click(byTestId('clickstream-player-next'));
    await waitUntil(() => expect(byTestId('clickstream-inspector-current').textContent).toContain('payment_failed'));
    await click(byTestId('clickstream-player-previous'));
    await waitUntil(() => expect(byTestId('clickstream-inspector-current').textContent).toContain('tap'));
  });

  it('says so when the person may not watch replays', async () => {
    const refused: MockedResponse = {
      request: { query: CLICKSTREAM_REPLAY, variables: { session_id: 's-9', reason: 'payment complaint' } },
      result: { errors: [gqlError('You may not view session replays.', 'FORBIDDEN')] },
    };
    await mountWith(<ReplayView sessionId="s-9" reason="payment complaint" />, [refused]);
    await waitUntil(() => expect(queryTestId('clickstream-replay-forbidden')).not.toBeNull());
  });
});
