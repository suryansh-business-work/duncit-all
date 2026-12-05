import { describe, expect, it, vi } from 'vitest';
import RulesManager from '../../../src/pages/clickstream/configuration/RulesManager';
import { waitUntil } from '../../dom';
import { clickstreamConfig, configMock } from '../../mocks/clickstream-config';
import { copy, mountWith } from '../../mocks/clickstream';

vi.mock('@duncit/table', () => import('../../mocks/table'));

const rule = {
  __typename: 'ClickstreamRule',
  id: 'r2',
  scope: 'GLOBAL',
  match: '*',
  match_label: '',
  platform: '',
  features: [
    { __typename: 'ClickstreamFeatureValue', key: 'mcp_access', enabled: true },
    { __typename: 'ClickstreamFeatureValue', key: 'heatmaps', enabled: false },
  ],
  sample_rate: null,
  enabled: true,
  starts_at: null,
  expires_at: null,
  live: true,
  reason: 'One hour of AI analytics',
  updated_at: '2026-12-05T08:00:00.000Z',
};

describe('Rules', () => {
  it('lists what each rule changes by switch name, and a switch it has no name for by its key', async () => {
    const config = clickstreamConfig({ rules: [rule] }) as never;
    await mountWith(<RulesManager config={config} canManage={false} scopes={['GLOBAL']} tableId="clickstream-rules-global" />, [configMock()]);
    const expected = [
      copy('analytics.clickstream.rules.on', { key: copy('analytics.clickstream.switches.names.mcp_access') }),
      copy('analytics.clickstream.rules.off', { key: 'heatmaps' }),
    ].join(', ');
    await waitUntil(() => expect(document.body.textContent).toContain(expected));
  });
});
