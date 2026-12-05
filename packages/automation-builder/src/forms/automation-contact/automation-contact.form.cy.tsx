import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../__tests__/testkit';
import AutomationContactForm from './automation-contact.form';
import { buildAutomationContactSchema } from './automation-contact.types';

/** Reads the key back, so a message names the rule it came from. */
const t = (key: string) => key;

const errorsOf = (channel: 'WHATSAPP' | 'EMAIL', input: Record<string, unknown>) => {
  const result = buildAutomationContactSchema(t, channel).safeParse(input);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]));
};

describe('buildAutomationContactSchema', () => {
  it.each(['919876543210', '+919876543210', ' 14155550123 '])('takes %j as a WhatsApp number', (phone) => {
    expect(errorsOf('WHATSAPP', { name: 'Asha', phone })).toEqual({});
  });

  it.each(['', '0919876543210', '98765', '+91 98765 43210', '9198765432101234'])('refuses %j as a WhatsApp number', (phone) => {
    expect(errorsOf('WHATSAPP', { name: 'Asha', phone })).toEqual({ phone: 'ai.automation.test.phoneInvalid' });
  });

  it('needs a name, and an email address on an email flow', () => {
    expect(errorsOf('EMAIL', { name: ' ', email: 'not-an-address' })).toEqual({
      name: 'ai.automation.test.contactNameRequired',
      email: 'ai.automation.test.emailInvalid',
    });
    expect(errorsOf('EMAIL', { name: 'Ravi', email: 'ravi@example.test' })).toEqual({});
  });

  it('defaults the optional fields, the number to send from included', () => {
    expect(buildAutomationContactSchema(t, 'WHATSAPP').parse({ name: 'Asha', phone: '919876543210' })).toEqual({
      name: 'Asha',
      phone: '919876543210',
      email: '',
      text: '',
      subject: '',
      deliver: false,
      account_key: '',
    });
  });
});

describe('AutomationContactForm', () => {
  it('asks an email flow for a subject, offers no number picker, and submits', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<AutomationContactForm channel="EMAIL" submitLabel="Start" onSubmit={onSubmit} />);
    expect(screen.queryByTestId('automation-contact-number')).not.toBeInTheDocument();
    expect(screen.queryByTestId('automation-contact-deliver')).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId('automation-contact-name'), { target: { value: 'Ravi' } });
    fireEvent.change(screen.getByTestId('automation-contact-email'), { target: { value: 'ravi@example.test' } });
    fireEvent.change(screen.getByTestId('automation-contact-subject'), { target: { value: 'Hello' } });
    await waitFor(() => expect(screen.getByTestId('automation-contact-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('automation-contact-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ravi', subject: 'Hello', account_key: '' })));
  });
});
