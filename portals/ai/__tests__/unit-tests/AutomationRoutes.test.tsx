import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Routes } from 'react-router';
import { agentsOrigin, agentsWhatsappPath, agentsWhatsappUrl } from '../../src/pages/automation/agents-link';
import { EmailBuilderPage } from '../../src/pages/automation/EmailAutomation';
import { automationRoutes } from '../../src/pages/automation/routes';
import { renderWithProviders } from '../testkit';

/** The package's screens are its own suite's business; here only what this portal hands them matters. */
vi.mock('@duncit/automation-builder', () => ({
  AutomationFlowsList: (props: { channel: string; basePath: string }) => (
    <div data-testid="flows-list" data-channel={props.channel} data-base={props.basePath} />
  ),
  AutomationBuilder: (props: { channel: string; flowId: string; basePath: string }) => (
    <div data-testid="builder" data-channel={props.channel} data-flow={props.flowId} data-base={props.basePath} />
  ),
}));

const passThrough = (element: JSX.Element) => element;

const mount = (entry: string) =>
  renderWithProviders(<Routes>{automationRoutes(passThrough)}</Routes>, { initialEntries: [entry] });

const host = (hostname: string, protocol = 'https:', port = '') => ({ hostname, protocol, port });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('agents-link', () => {
  it('swaps the ai host label for agents in production and staging', () => {
    expect(agentsOrigin(host('ai.duncit.com'))).toBe('https://agents.duncit.com');
    expect(agentsOrigin(host('staging.ai.duncit.com'))).toBe('https://staging.agents.duncit.com');
  });

  it('keeps a non-default port and only swaps the first ai label', () => {
    expect(agentsOrigin(host('ai.ai.example.test', 'http:', '8443'))).toBe('http://agents.ai.example.test:8443');
  });

  it('has no Agents twin for a local build or a host without an ai label', () => {
    expect(agentsOrigin(host('localhost', 'http:', '2052'))).toBeNull();
    expect(agentsOrigin(host('127.0.0.1'))).toBeNull();
    expect(agentsOrigin(host('[::1]'))).toBeNull();
    expect(agentsOrigin(host('ai.localhost'))).toBeNull();
    expect(agentsOrigin(host('main.duncit.com'))).toBeNull();
    // "ai" must be a whole label, not part of one.
    expect(agentsOrigin(host('mail.duncit.com'))).toBeNull();
  });

  it('points the list and one bot at the AiSensy bots page, escaping the id', () => {
    expect(agentsWhatsappPath()).toBe('/whatsapp/aisensy');
    expect(agentsWhatsappPath('F 1/x')).toBe('/whatsapp/aisensy/bots/F%201%2Fx');
    expect(agentsWhatsappUrl(host('ai.duncit.com'), 'F1')).toBe('https://agents.duncit.com/whatsapp/aisensy/bots/F1');
    expect(agentsWhatsappUrl(host('localhost'), 'F1')).toBeNull();
  });
});

describe('automation routes', () => {
  it('lists the email flows with the email base path', () => {
    mount('/automation/email');
    const list = screen.getByTestId('flows-list');
    expect(list).toHaveAttribute('data-channel', 'EMAIL');
    expect(list).toHaveAttribute('data-base', '/automation/email');
  });

  it('opens one email flow in the builder', () => {
    mount('/automation/email/F9');
    const builder = screen.getByTestId('builder');
    expect(builder).toHaveAttribute('data-channel', 'EMAIL');
    expect(builder).toHaveAttribute('data-flow', 'F9');
    expect(builder).toHaveAttribute('data-base', '/automation/email');
  });

  it('gives the builder an empty id when mounted without one', () => {
    renderWithProviders(<EmailBuilderPage />);
    expect(screen.getByTestId('builder')).toHaveAttribute('data-flow', '');
  });

  it('on a local build says where the bots went and does not redirect', () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...host('localhost', 'http:', '2052'), replace });
    mount('/automation/whatsapp/F1');
    expect(screen.getByTestId('automation-whatsapp-moved')).toHaveTextContent('WhatsApp bots have moved');
    expect(screen.getByRole('status')).toHaveTextContent(/This local build does not redirect/);
    expect(replace).not.toHaveBeenCalled();
  });

  it('sends the old list address to the Agents portal bots page', () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...host('staging.ai.duncit.com'), replace });
    mount('/automation/whatsapp');
    expect(screen.getByRole('status')).toHaveTextContent('Opening WhatsApp bots in the Agents portal…');
    expect(replace).toHaveBeenCalledWith('https://staging.agents.duncit.com/whatsapp/aisensy');
  });

  it('sends an old bot address to the same bot there', () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...host('ai.duncit.com'), replace });
    mount('/automation/whatsapp/F1');
    expect(replace).toHaveBeenCalledWith('https://agents.duncit.com/whatsapp/aisensy/bots/F1');
  });
});
