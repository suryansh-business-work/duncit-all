import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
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

describe('NodeInspector — step settings write through', () => {
  it('trigger: switches to manual and hides keywords; copies the webhook', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const spy = vi.fn();
    renderWithProviders(
      <Harness initial={[node('t', 'trigger', { trigger: 'INBOUND_MESSAGE', keywords: '' })]} onChangeSpy={spy} />
    );
    expect(screen.getByDisplayValue('https://hooks.test/wa')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en('ai.automation.inspector.trigger.copyWebhook') }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://hooks.test/wa'));

    type(en('ai.automation.inspector.trigger.keywords'), 'hi, hello');
    await waitFor(() => expect(lastConfig(spy)).toMatchObject({ keywords: 'hi, hello', trigger: 'INBOUND_MESSAGE' }));

    fireEvent.mouseDown(screen.getByRole('combobox', { name: label('ai.automation.inspector.trigger.kind') }));
    fireEvent.click(await screen.findByRole('option', { name: en('ai.automation.trigger.MANUAL') }));
    await waitFor(() => expect(screen.getByText(en('ai.automation.inspector.trigger.manualHint'))).toBeInTheDocument());
    expect(screen.queryByLabelText(en('ai.automation.inspector.trigger.keywords'))).not.toBeInTheDocument();
  });

  it('trigger: warns when the webhook secret is missing, and when an email flow has no mailbox', () => {
    const { unmount } = renderWithProviders(
      <Harness initial={[node('t', 'trigger', { trigger: 'INBOUND_MESSAGE' })]} options={{ ...OPTIONS, webhook_secret_set: false }} />
    );
    expect(screen.getByText(en('ai.automation.inspector.trigger.webhookSecretMissing'))).toBeInTheDocument();
    unmount();

    renderWithProviders(
      <Harness
        channel="EMAIL"
        initial={[node('t', 'trigger', { trigger: 'INBOUND_EMAIL', mailbox: '' })]}
        options={{ ...OPTIONS, mailboxes: [] }}
      />
    );
    expect(screen.getByText(en('ai.automation.inspector.trigger.mailboxNone'))).toBeInTheDocument();
  });

  it('condition: hides the value for is_empty and writes the chosen operator', async () => {
    const spy = vi.fn();
    renderWithProviders(
      <Harness initial={[node('c', 'condition', { variable: 'message.text', operator: 'weird', value: '' })]} onChangeSpy={spy} />
    );
    // An unknown stored operator falls back to "contains" and still shows the value.
    expect(screen.getByLabelText(en('ai.automation.inspector.condition.value'))).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: label('ai.automation.inspector.condition.operator') }));
    fireEvent.click(await screen.findByRole('option', { name: en('ai.automation.inspector.condition.ops.is_empty') }));
    await waitFor(() => expect(lastConfig(spy)).toMatchObject({ operator: 'is_empty' }));
    expect(screen.queryByLabelText(en('ai.automation.inspector.condition.value'))).not.toBeInTheDocument();
  });

  it('condition and set-variable: show a validation message under an invalid field', async () => {
    renderWithProviders(<Harness initial={[node('v', 'set_variable', { name: 'ok', value: '' })]} />);
    type(label('ai.automation.inspector.setVariable.name'), '1bad');
    expect(await screen.findByText(en('ai.automation.inspector.ai.outputInvalid'))).toBeInTheDocument();
  });

  it('wait and delay: write numbers, not strings', async () => {
    const spy = vi.fn();
    const { unmount } = renderWithProviders(<Harness initial={[node('w', 'wait_for_reply', {})]} onChangeSpy={spy} />);
    expect(screen.getByLabelText(en('ai.automation.inspector.wait.timeout'))).toHaveValue(24);
    type(en('ai.automation.inspector.wait.timeout'), '48');
    await waitFor(() => expect(lastConfig(spy)).toMatchObject({ timeout_hours: 48 }));
    unmount();

    const delaySpy = vi.fn();
    renderWithProviders(<Harness initial={[node('d', 'delay', { amount: 2, unit: 'nope' })]} onChangeSpy={delaySpy} />);
    expect(screen.getByLabelText(en('ai.automation.inspector.delay.amount'))).toHaveValue(2);
    type(en('ai.automation.inspector.delay.amount'), '5');
    await waitFor(() => expect(lastConfig(delaySpy)).toMatchObject({ amount: 5, unit: 'HOURS' }));
  });

  it('http: hides the body for GET', async () => {
    renderWithProviders(<Harness initial={[node('h', 'http_request', { method: 'POST', url: 'https://x.test', output_var: '' })]} />);
    expect(screen.getByLabelText(en('ai.automation.inspector.http.body'))).toBeInTheDocument();
    expect(screen.getByLabelText(en('ai.automation.inspector.http.output'))).toHaveValue('webhook');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: label('ai.automation.inspector.http.method') }));
    fireEvent.click(await screen.findByRole('option', { name: 'GET' }));
    await waitFor(() => expect(screen.queryByLabelText(en('ai.automation.inspector.http.body'))).not.toBeInTheDocument());
  });

  it('ai compose and classify: write instructions and split labels per line', async () => {
    const spy = vi.fn();
    const { unmount } = renderWithProviders(
      <Harness initial={[node('a', 'ai_compose', { instructions: '', output_var: 'ai_reply' })]} onChangeSpy={spy} />
    );
    type(label('ai.automation.inspector.ai.instructions'), 'Reply kindly');
    await waitFor(() => expect(lastConfig(spy)).toMatchObject({ instructions: 'Reply kindly', output_var: 'ai_reply' }));
    unmount();

    const classifySpy = vi.fn();
    renderWithProviders(<Harness initial={[node('k', 'ai_classify', { instructions: 'Sort', labels: ['x'] })]} onChangeSpy={classifySpy} />);
    expect(screen.getByLabelText(label('ai.automation.inspector.ai.labels'))).toHaveValue('x');
    type(label('ai.automation.inspector.ai.labels'), 'Sales\n  Help \n\n');
    await waitFor(() => expect(lastConfig(classifySpy)).toMatchObject({ labels: ['Sales', 'Help'], instructions: 'Sort' }));
    expect(lastConfig(classifySpy)).not.toHaveProperty('labels_text');
  });

  it('send email: only the chosen template variables travel', async () => {
    const spy = vi.fn();
    renderWithProviders(
      <Harness
        channel="EMAIL"
        initial={[node('m', 'send_email', { template_slug: 'automation-message', category: '', vars: { body: 'hello', stale: 'x' } })]}
        onChangeSpy={spy}
      />
    );
    expect(screen.getByText('Re: you')).toBeInTheDocument();
    type(en('ai.automation.inspector.email.subject'), 'Welcome');
    await waitFor(() => expect(lastConfig(spy)).toMatchObject({ subject: 'Welcome', category: 'notification', vars: { body: 'hello' } }));
    expect(lastConfig(spy).vars).not.toHaveProperty('stale');
  });

  it('send email: warns when there is no sender or template', () => {
    renderWithProviders(
      <Harness channel="EMAIL" initial={[node('m', 'send_email', {})]} options={{ ...OPTIONS, email_senders: [], email_templates: [] }} />
    );
    expect(screen.getByText(en('ai.automation.inspector.email.noSenders'))).toBeInTheDocument();
    expect(screen.getByText(en('ai.automation.inspector.email.noTemplates'))).toBeInTheDocument();
  });
});
