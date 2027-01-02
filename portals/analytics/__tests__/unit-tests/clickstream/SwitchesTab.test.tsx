import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { notifySuccess } from '@duncit/dialogs';
import { EMERGENCY_DISABLE, TOGGLE_CLICKSTREAM_FEATURE } from '../../../src/pages/clickstream/configuration/queries';
import SwitchesTab from '../../../src/pages/clickstream/configuration/SwitchesTab';
import { byTestId, click, queryTestId, waitUntil } from '../../dom';
import { clickstreamConfig, configMock } from '../../mocks/clickstream-config';
import { copy, mountWith, typeText } from '../../mocks/clickstream';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

const config = clickstreamConfig() as never;
const switchInput = (key: string) => byTestId(`clickstream-switch-${key}`).querySelector('input') as HTMLInputElement;

beforeEach(() => vi.mocked(notifySuccess).mockClear());

describe('Global tracking switches', () => {
  it('shows every switch by group with its state and where it comes from', async () => {
    await mountWith(<SwitchesTab config={config} canManage />, [configMock()]);
    expect(document.body.textContent).toContain(copy('analytics.clickstream.switches.groupCollection'));
    expect(document.body.textContent).toContain(copy('analytics.clickstream.switches.groupSession'));
    expect(switchInput('heatmaps').checked).toBe(true);
    expect(switchInput('session_replay').checked).toBe(false);
    expect(document.body.textContent).toContain(copy('analytics.clickstream.switches.sensitive'));
  });

  it('asks why before turning a switch off, and sends the change without an end', async () => {
    const toggled: MockedResponse = {
      request: { query: TOGGLE_CLICKSTREAM_FEATURE, variables: { input: { key: 'heatmaps', enabled: false, reason: 'cost spike', expires_at: null } } },
      result: { data: { toggleClickstreamFeature: clickstreamConfig({ version: 8 }) } },
    };
    await mountWith(<SwitchesTab config={config} canManage />, [configMock(), toggled]);
    await click(switchInput('heatmaps'));
    await waitUntil(() => expect(queryTestId('clickstream-toggle-form')).not.toBeNull());
    expect(document.body.textContent).toContain(copy('analytics.clickstream.switches.turnOff', { key: 'heatmaps' }));
    await click(byTestId('clickstream-toggle-save'));
    await waitUntil(() => expect(document.body.textContent).toContain(copy('analytics.clickstream.reason.required', { min: 3 })));
    await typeText(byTestId('clickstream-toggle-reason'), 'cost spike');
    await click(byTestId('clickstream-toggle-save'));
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledWith(copy('analytics.clickstream.state.saved')));
    await waitUntil(() => expect(queryTestId('clickstream-toggle-form')).toBeNull());
  });

  it('puts the kill switch first and stops all collection after a reason', async () => {
    const killed: MockedResponse = {
      request: { query: EMERGENCY_DISABLE, variables: { reason: 'data leak suspected' } },
      result: { data: { emergencyDisableClickstream: clickstreamConfig({ killed: true, kill_reason: 'data leak suspected', version: 8 }) } },
    };
    await mountWith(<SwitchesTab config={config} canManage />, [configMock(), killed]);
    expect(byTestId('clickstream-emergency').textContent).toContain(copy('analytics.clickstream.emergency.title'));
    expect(byTestId('clickstream-emergency-throttle').textContent).toBe(copy('analytics.clickstream.emergency.throttle', { level: 'NONE' }));
    await click(byTestId('clickstream-emergency-button'));
    await waitUntil(() => expect(queryTestId('clickstream-reason-input')).not.toBeNull());
    await typeText(byTestId('clickstream-reason-input'), 'data leak suspected');
    await click(byTestId('clickstream-reason-submit'));
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalled());
  });

  it('shows a stopped configuration with the reason, its switches locked', async () => {
    const stopped = clickstreamConfig({ killed: true, kill_reason: 'incident 12' }) as never;
    await mountWith(<SwitchesTab config={stopped} canManage />, [configMock()]);
    expect(byTestId('clickstream-emergency').textContent).toContain(copy('analytics.clickstream.emergency.killedTitle'));
    expect(byTestId('clickstream-emergency').textContent).toContain('incident 12');
    expect(byTestId('clickstream-emergency-button').textContent).toBe(copy('analytics.clickstream.emergency.clear'));
    expect(switchInput('heatmaps').disabled).toBe(true);
  });

  it('names each switch the way the server’s messages do, keeps its key beside it, and names it in the change dialog', async () => {
    const mcp = { __typename: 'ClickstreamSwitch', key: 'mcp_access', group: 'OPERATIONS', enabled: false, default_enabled: false, sensitive: false, collection: false, source: 'default' };
    const named = clickstreamConfig({ switches: [mcp] }) as never;
    await mountWith(<SwitchesTab config={named} canManage />, [configMock()]);
    const row = byTestId('clickstream-switch-mcp_access').closest('li') as HTMLElement;
    expect(copy('analytics.clickstream.switches.names.mcp_access')).toBe('MCP Analytics Access');
    expect(row.textContent).toContain('MCP Analytics Access');
    expect(row.textContent).toContain('mcp_access');
    const about = document.getElementById(switchInput('mcp_access').getAttribute('aria-describedby') ?? '');
    expect(about?.textContent).toBe('Lets AI assistants connected through MCP read clickstream analytics.');
    await click(switchInput('mcp_access'));
    await waitUntil(() => expect(queryTestId('clickstream-toggle-form')).not.toBeNull());
    expect(document.body.textContent).toContain(copy('analytics.clickstream.switches.turnOn', { key: 'MCP Analytics Access' }));
  });

  it('shows a switch it has no name for by its key', async () => {
    await mountWith(<SwitchesTab config={config} canManage />, [configMock()]);
    expect((byTestId('clickstream-switch-heatmaps').closest('li') as HTMLElement).textContent).toContain('heatmaps');
  });

  it('is read-only for someone who may not manage the configuration', async () => {
    await mountWith(<SwitchesTab config={config} canManage={false} />, [configMock()]);
    expect(switchInput('heatmaps').disabled).toBe(true);
    expect(queryTestId('clickstream-emergency-button')).toBeNull();
  });
});
