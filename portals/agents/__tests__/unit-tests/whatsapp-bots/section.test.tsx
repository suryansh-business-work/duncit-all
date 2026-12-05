import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { logs } from '@duncit/logs';
import WhatsappBotBuilderPage from '../../../src/pages/whatsapp-bots/WhatsappBotBuilderPage';
import WhatsappSectionPage from '../../../src/pages/whatsapp-bots/WhatsappSectionPage';
import { providerOfSlug, sectionPathOf } from '../../../src/pages/whatsapp-bots/providers';
import { renderWith } from './harness';

const crash = vi.hoisted(() => ({ mcp: false }));

vi.mock('@duncit/automation-builder', async (io) => ({
  ...(await io<typeof import('@duncit/automation-builder')>()),
  AutomationFlowsList: (p: { channel: string; provider: string; basePath: string; title: string }) => (
    <div data-testid="flows-list">{`${p.channel}|${p.provider}|${p.basePath}|${p.title}`}</div>
  ),
  AutomationBuilder: (p: { channel: string; provider: string; flowId: string; basePath: string }) => (
    <div data-testid="builder">{`${p.channel}|${p.provider}|${p.flowId}|${p.basePath}`}</div>
  ),
}));
vi.mock('../../../src/pages/whatsapp-bots/numbers/aisensy/AisensyNumbersTab', () => ({ default: () => <p>AiSensy numbers panel</p> }));
vi.mock('../../../src/pages/whatsapp-bots/numbers/openwa/OpenwaNumbersTab', () => ({ default: () => <p>OpenWA numbers panel</p> }));
vi.mock('../../../src/pages/whatsapp-bots/sessions/SessionsTab', () => ({ default: ({ provider }: { provider: string }) => <p>{`Sessions panel ${provider}`}</p> }));
vi.mock('../../../src/pages/whatsapp-bots/logs/LogsTab', () => ({ default: ({ provider }: { provider: string }) => <p>{`Logs panel ${provider}`}</p> }));
vi.mock('../../../src/pages/whatsapp-bots/mcp/McpLogsTab', () => ({
  default: () => {
    if (crash.mcp) throw new Error('MCP panel broke');
    return <p>MCP logs panel</p>;
  },
}));

const section = (path: string) => renderWith(<WhatsappSectionPage />, [], path, '/whatsapp/:provider');

describe('providers', () => {
  it('reads only the two provider slugs from the URL', () => {
    expect(providerOfSlug('aisensy')).toBe('AISENSY');
    expect(providerOfSlug('openwa')).toBe('OPENWA');
    expect(providerOfSlug('AISENSY')).toBeNull();
    expect(providerOfSlug('toString')).toBeNull();
    let missing: string | undefined;
    expect(providerOfSlug(missing)).toBeNull();
    expect(providerOfSlug('')).toBeNull();
  });

  it('builds the section path a provider lives at', () => {
    expect(sectionPathOf('AISENSY')).toBe('/whatsapp/aisensy');
    expect(sectionPathOf('OPENWA')).toBe('/whatsapp/openwa');
  });
});

describe('WhatsappSectionPage', () => {
  it('opens AiSensy on its bots list, with its own header and the five tabs', () => {
    section('/whatsapp/aisensy');
    expect(screen.getByRole('heading', { name: 'AiSensy bots' })).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'WhatsApp bot sections' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Bots', 'Numbers', 'Sessions', 'Logs', 'MCP logs']);
    expect(screen.getByTestId('flows-list')).toHaveTextContent('WHATSAPP|AISENSY|/whatsapp/aisensy/bots|AiSensy bots');
  });

  it('shows the OpenWA section with its own bots and numbers', () => {
    section('/whatsapp/openwa');
    expect(screen.getByRole('heading', { name: 'OpenWA bots' })).toBeInTheDocument();
    expect(screen.getByTestId('flows-list')).toHaveTextContent('WHATSAPP|OPENWA|/whatsapp/openwa/bots|OpenWA bots');
    fireEvent.click(screen.getByRole('tab', { name: 'Numbers' }));
    expect(screen.getByText('OpenWA numbers panel')).toBeInTheDocument();
  });

  it('opens the tab the URL names and switches between every tab', () => {
    section('/whatsapp/aisensy?selectedtab=numbers');
    expect(screen.getByText('AiSensy numbers panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Sessions' }));
    expect(screen.getByText('Sessions panel AISENSY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(screen.getByText('Logs panel AISENSY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'MCP logs' }));
    expect(screen.getByText('MCP logs panel')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'MCP logs' })).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps the page up when one tab crashes, and offers Retry', () => {
    crash.mcp = true;
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => null);
    const logged = vi.spyOn(logs.portal.agents, 'error').mockImplementation(() => null);
    section('/whatsapp/openwa?selectedtab=mcp');
    expect(screen.getByRole('heading', { name: 'OpenWA bots' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(logged).toHaveBeenCalled();
    crash.mcp = false;
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(screen.getByText('Logs panel OPENWA')).toBeInTheDocument();
    quiet.mockRestore();
    logged.mockRestore();
  });

  it('goes home for a provider it does not know', () => {
    section('/whatsapp/telegram');
    expect(screen.getByText('somewhere else')).toBeInTheDocument();
    expect(screen.queryByTestId('agents-whatsapp-section')).toBeNull();
  });
});

describe('WhatsappBotBuilderPage', () => {
  it('opens the bot in the builder, with Back returning to its provider', () => {
    renderWith(<WhatsappBotBuilderPage />, [], '/whatsapp/openwa/bots/f42', '/whatsapp/:provider/bots/:flowId');
    expect(screen.getByTestId('builder')).toHaveTextContent('WHATSAPP|OPENWA|f42|/whatsapp/openwa');
  });

  it('hands the builder an empty id when the URL names no bot', () => {
    renderWith(<WhatsappBotBuilderPage />, [], '/whatsapp/aisensy', '/whatsapp/:provider');
    expect(screen.getByTestId('builder')).toHaveTextContent('WHATSAPP|AISENSY||/whatsapp/aisensy');
  });

  it('goes home for a provider it does not know', () => {
    renderWith(<WhatsappBotBuilderPage />, [], '/whatsapp/sms/bots/f1', '/whatsapp/:provider/bots/:flowId');
    expect(screen.getByText('somewhere else')).toBeInTheDocument();
    expect(screen.queryByTestId('builder')).toBeNull();
  });
});
