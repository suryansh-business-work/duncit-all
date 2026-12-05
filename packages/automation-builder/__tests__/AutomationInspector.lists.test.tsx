import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
import type { AutomationOptions } from '../src/types';
import { renderWithProviders } from './testkit';
import { OPTIONS, en, label, node } from './automation-fixtures';
import { Harness, lastConfig, type } from './inspector-harness';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
});

describe('NodeInspector — lists only shown when opened', () => {
  it('trigger: names each mailbox, marks a paused one, and writes the pick', async () => {
    const spy = vi.fn();
    renderWithProviders(
      <Harness channel="EMAIL" initial={[node('t', 'trigger', { trigger: 'INBOUND_EMAIL', mailbox: 'in@duncit.test' })]} onChangeSpy={spy} />
    );
    fireEvent.mouseDown(screen.getByRole('combobox', { name: label('ai.automation.inspector.trigger.mailbox') }));
    expect(await screen.findByRole('option', { name: 'Inbox — in@duncit.test' })).toBeInTheDocument();
    const paused = screen.getByRole('option', { name: `old@duncit.test ${en('ai.automation.inspector.trigger.mailboxPaused')}` });
    fireEvent.click(paused);
    await waitFor(() => expect(lastConfig(spy)).toMatchObject({ trigger: 'INBOUND_EMAIL', mailbox: 'old@duncit.test' }));
  });

  it('send email: shows a sender without an address by its name alone', async () => {
    const options: AutomationOptions = {
      ...OPTIONS,
      email_senders: [...OPTIONS.email_senders, { id: 'snd2', name: 'Ops', from_address: '', is_default: false }],
    };
    renderWithProviders(<Harness channel="EMAIL" initial={[node('m', 'send_email', {})]} options={options} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: label('ai.automation.inspector.email.sender') }));
    expect(await screen.findByRole('option', { name: 'Support — help@duncit.test' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Ops' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: en('ai.automation.inspector.email.defaultSender') })).toBeInTheDocument();
  });

  it('send email: a template that is no longer offered carries no variables along', async () => {
    const spy = vi.fn();
    renderWithProviders(
      <Harness channel="EMAIL" initial={[node('m', 'send_email', { template_slug: 'retired', vars: { body: 'old text' } })]} onChangeSpy={spy} />
    );
    // No template matched, so no subject preview and no variable fields.
    expect(screen.queryByText('Re: you')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(en('ai.automation.inspector.email.variable', { name: 'body' }))).not.toBeInTheDocument();
    type(en('ai.automation.inspector.email.subject'), 'Hello');
    await waitFor(() => expect(lastConfig(spy)).toMatchObject({ subject: 'Hello', template_slug: 'retired' }));
    expect(lastConfig(spy).vars).toEqual({});
  });
});
