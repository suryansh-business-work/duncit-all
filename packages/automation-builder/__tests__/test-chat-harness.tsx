import { vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import TestChatPanel from '../src/test-chat/TestChatPanel';
import type { AutomationChannel, AutomationRun, RunMessage } from '../src/types';
import { renderWithProviders } from './testkit';
import { node, run } from './automation-fixtures';

export const message = (over: Partial<RunMessage>): RunMessage => ({
  id: 'm1',
  direction: 'OUT',
  kind: 'text',
  text: 'Welcome aboard',
  subject: '',
  html: '',
  template_name: '',
  buttons: [],
  delivered: false,
  at: '2026-10-01T10:00:01.000Z',
  ...over,
});

export const mount = (channel: AutomationChannel = 'WHATSAPP', extra: Partial<Parameters<typeof TestChatPanel>[0]> = {}) => {
  const onIssues = vi.fn();
  const onClose = vi.fn();
  renderWithProviders(
    <TestChatPanel flowId="F1" channel={channel} nodes={[node('trigger', 'trigger')]} edges={[]} numbers={[]} onIssues={onIssues} onClose={onClose} {...extra} />
  );
  return { onIssues, onClose };
};

export const fillContact = (name: string, phone: string) => {
  fireEvent.change(screen.getByTestId('automation-contact-name'), { target: { value: name } });
  fireEvent.change(screen.getByTestId('automation-contact-phone'), { target: { value: phone } });
};

export const started = (over: Partial<AutomationRun> = {}) => ({ data: { startAutomationTest: run(over) } });
