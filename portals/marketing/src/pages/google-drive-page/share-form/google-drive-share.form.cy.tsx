import { describe, expect, it, vi } from 'vitest';
import { fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { renderWithProviders } from '../../../../__tests__/testkit';
import GoogleDriveShareForm, { blankShareValues, shareSchema, toShareInput } from './google-drive-share.form';
import type { ShareFormValues } from './google-drive-share.types';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

const person: ShareFormValues = { ...blankShareValues(), email: 'host@duncit.com' };

describe('share form rules', () => {
  it('starts as a viewer share with a person, told by email', () => {
    expect(blankShareValues()).toEqual({ type: 'USER', role: 'READER', email: '', domain: '', notify: true, message: '' });
  });

  it('takes a person or group by address, a domain, and anyone with the link as viewer or commenter', () => {
    const schema = shareSchema(translator());
    expect(schema.safeParse(person).success).toBe(true);
    expect(schema.safeParse({ ...person, type: 'GROUP', role: 'WRITER' }).success).toBe(true);
    expect(schema.safeParse({ ...blankShareValues(), type: 'DOMAIN', domain: 'duncit.com' }).success).toBe(true);
    expect(schema.safeParse({ ...blankShareValues(), type: 'ANYONE', role: 'COMMENTER' }).success).toBe(true);
  });

  it('asks for a real address, a real domain, and never offers editing to anyone with the link', () => {
    const schema = shareSchema(translator());
    expect(messages(schema.safeParse({ ...person, email: 'not-an-email' }))).toEqual(['email: Give the email address to share with.']);
    expect(messages(schema.safeParse({ ...blankShareValues(), type: 'DOMAIN', domain: 'duncit' }))).toEqual(['domain: Give the domain to share with, such as duncit.com.']);
    expect(messages(schema.safeParse({ ...blankShareValues(), type: 'DOMAIN', domain: 'duncit.com.' }))).toEqual(['domain: Give the domain to share with, such as duncit.com.']);
    expect(messages(schema.safeParse({ ...blankShareValues(), type: 'ANYONE', role: 'WRITER' }))).toEqual(['role: Anyone with the link can only view or comment.']);
  });

  it('holds the server’s limits and its kinds', () => {
    const schema = shareSchema(translator());
    expect(messages(schema.safeParse({ ...person, email: `${'a'.repeat(250)}@d.com` }))).toContain('email: That email address is too long.');
    expect(messages(schema.safeParse({ ...blankShareValues(), type: 'DOMAIN', domain: `${'a.'.repeat(130)}com` }))).toContain('domain: That domain is too long.');
    expect(messages(schema.safeParse({ ...person, message: 'm'.repeat(1001) }))).toEqual(['message: Keep the note under 1000 characters.']);
    expect(messages(schema.safeParse({ ...person, type: 'ROBOT' }))).toEqual(['type: Say who to share with.']);
    expect(messages(schema.safeParse({ ...person, role: 'OWNER' }))).toEqual(['role: Say how much access to give.']);
  });

  it('works without a translator, on the shipped copy', () => {
    expect(messages(shareSchema().safeParse({ ...person, email: '' }))).toEqual(['email: Give the email address to share with.']);
  });

  it('sends only the fields each kind of share uses, trimmed', () => {
    expect(toShareInput('f1', { ...person, email: ' host@duncit.com ', message: ' Welcome ' })).toEqual({ file: 'f1', type: 'USER', role: 'READER', email: 'host@duncit.com', notify: true, message: 'Welcome' });
    expect(toShareInput('f1', { ...person, notify: false, message: 'ignored' })).toEqual({ file: 'f1', type: 'USER', role: 'READER', email: 'host@duncit.com', notify: false });
    expect(toShareInput('f1', { ...blankShareValues(), type: 'DOMAIN', domain: ' duncit.com ', email: 'x@y.z' })).toEqual({ file: 'f1', type: 'DOMAIN', role: 'READER', domain: 'duncit.com' });
    expect(toShareInput('f1', { ...blankShareValues(), type: 'ANYONE', email: 'x@y.z' })).toEqual({ file: 'f1', type: 'ANYONE', role: 'READER' });
  });
});

describe('share form', () => {
  const form = () => screen.getByTestId('drive-share-form');
  const pick = async (label: RegExp, option: string) => {
    fireEvent.mouseDown(within(form()).getByRole('combobox', { name: label }));
    fireEvent.click(await screen.findByRole('option', { name: option }));
  };

  it('asks for the address, then sends the share and empties itself for the next one', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<GoogleDriveShareForm defaultValues={blankShareValues()} busy={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('drive-share-submit'));
    expect(await screen.findByText('Give the email address to share with.')).toBeInTheDocument();
    const email = within(form()).getByRole('textbox', { name: /Email address/ });
    fireEvent.change(email, { target: { value: 'host@duncit.com' } });
    fireEvent.change(within(form()).getByRole('textbox', { name: /Note in the email/ }), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByTestId('drive-share-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ email: 'host@duncit.com', message: 'Hi' })));
    await waitFor(() => expect(email).toHaveValue(''));
  });

  it('keeps what was typed when the share was refused, and hides the note when nobody is told', async () => {
    const onSubmit = vi.fn().mockResolvedValue(false);
    renderWithProviders(<GoogleDriveShareForm defaultValues={person} busy={false} onSubmit={onSubmit} />);
    fireEvent.click(within(form()).getByRole('switch', { name: /Email them/ }));
    expect(within(form()).queryByRole('textbox', { name: /Note in the email/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('drive-share-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(within(form()).getByRole('textbox', { name: /Email address/ })).toHaveValue('host@duncit.com');
  });

  it('asks a domain share for its domain, and warns about a link anyone can open', async () => {
    renderWithProviders(<GoogleDriveShareForm defaultValues={blankShareValues()} busy={false} onSubmit={vi.fn()} />);
    await pick(/Share with/, 'Everyone at a domain');
    expect(within(form()).getByRole('textbox', { name: /Domain/ })).toBeInTheDocument();
    expect(within(form()).queryByRole('textbox', { name: /Email address/ })).not.toBeInTheDocument();
    await pick(/Share with/, 'Anyone with the link');
    expect(form()).toHaveTextContent('never edit');
    await pick(/Access/, 'Editor');
    fireEvent.click(screen.getByTestId('drive-share-submit'));
    expect(await screen.findByText('Anyone with the link can only view or comment.')).toBeInTheDocument();
  });
});
