import { describe, expect, it } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import EffectiveTab from '../../../src/pages/clickstream/configuration/EffectiveTab';
import { CLICKSTREAM_EFFECTIVE_CONFIG } from '../../../src/pages/clickstream/configuration/queries';
import { byTestId, waitUntil } from '../../dom';
import { copy, mountWith } from '../../mocks/clickstream';

const sw = (key: string, enabled: boolean, source: string) => ({
  __typename: 'ClickstreamSwitch',
  key,
  group: 'OPERATIONS',
  enabled,
  default_enabled: false,
  sensitive: false,
  collection: false,
  source,
});

const effective: MockedResponse = {
  request: { query: CLICKSTREAM_EFFECTIVE_CONFIG, variables: { platform: 'android', app_version: null, segment: null, user_id: null } },
  result: {
    data: {
      getClickstreamEffectiveConfig: {
        __typename: 'ClickstreamEffectiveConfig',
        version: 12,
        enabled: true,
        killed: false,
        throttle: 'NONE',
        switches: [sw('mcp_access', true, 'GLOBAL:*'), sw('new_server_switch', false, 'default')],
        sample_rate: 1,
        replay_sample_rate: 0.1,
        disabled_events: [],
        excluded_screens: [],
        screen_rules: [],
        component_rules: [],
      },
    },
  },
};

describe('Effective config', () => {
  it('names each switch with where its state comes from, and a switch it has no name for by its key', async () => {
    await mountWith(<EffectiveTab />, [effective]);
    await waitUntil(() => expect(byTestId('clickstream-effective-enabled').textContent).toBe(copy('analytics.clickstream.effective.collecting')));
    const text = byTestId('clickstream-effective').textContent;
    expect(text).toContain(`${copy('analytics.clickstream.switches.names.mcp_access')} · GLOBAL:*`);
    expect(text).toContain('new_server_switch · default');
  });
});
