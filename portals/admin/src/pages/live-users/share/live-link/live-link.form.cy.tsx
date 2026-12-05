import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LiveLinkForm from './live-link.form';
import { liveLinkDefaults, makeLiveLinkSchema } from './live-link.types';

/** The share-link form: the shared Zod contract, then the form a person fills in. */

const t = (key: string) => key;
const schema = makeLiveLinkSchema(t);
const issues = (values: object) => {
  const result = schema.safeParse({ ...liveLinkDefaults, label: 'Office TV', ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('makeLiveLinkSchema', () => {
  it('accepts a signed-in or public link with no password', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ access: 'PUBLIC', expires_in_days: 90 })).toEqual([]);
  });

  it('needs a name of at most 80 characters, and an expiry from 1 to 90 days', () => {
    expect(issues({ label: '   ' })).toEqual(['label:admin.liveUsers.share.validation.labelRequired']);
    expect(issues({ label: 'x'.repeat(81) })).toEqual(['label:admin.liveUsers.share.validation.labelTooLong']);
    expect(issues({ expires_in_days: 0 })).toEqual(['expires_in_days:admin.liveUsers.share.validation.expiry']);
    expect(issues({ expires_in_days: 91 })).toEqual(['expires_in_days:admin.liveUsers.share.validation.expiry']);
  });

  it('needs a password link’s password to be 8 to 100 characters and typed twice the same', () => {
    expect(issues({ access: 'PASSWORD', password: 'short', confirm_password: 'short' })).toEqual(['password:admin.liveUsers.share.validation.passwordMin']);
    const long = 'p'.repeat(101);
    expect(issues({ access: 'PASSWORD', password: long, confirm_password: long })).toEqual(['password:admin.liveUsers.share.validation.passwordTooLong']);
    expect(issues({ access: 'PASSWORD', password: 'long-enough', confirm_password: 'long-enougH' })).toEqual(['confirm_password:admin.liveUsers.share.validation.passwordsMismatch']);
    expect(issues({ access: 'PASSWORD', password: 'long-enough', confirm_password: 'long-enough' })).toEqual([]);
  });
});

describe('LiveLinkForm', () => {
  const setup = (canMakePublic = true) => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(<LiveLinkForm busy={false} canMakePublic={canMakePublic} onSubmit={onSubmit} onCancel={onCancel} />);
    return { onSubmit, onCancel };
  };
  const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });

  it('sends a signed-in link with its name and expiry', async () => {
    const { onSubmit } = setup();
    type('live-link-label', 'Office TV');
    fireEvent.change(screen.getByTestId('live-link-expiry'), { target: { value: '7' } });
    fireEvent.click(screen.getByTestId('live-link-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ label: 'Office TV', access: 'SIGNED_IN', expires_in_days: 7 });
  });

  it('asks for the password only for a password link, and refuses until both match', async () => {
    const { onSubmit } = setup();
    expect(screen.queryByTestId('live-link-password')).toBeNull();
    fireEvent.click(screen.getByLabelText(/Anyone with the password/));
    type('live-link-label', 'Office TV');
    type('live-link-password', 'office-tv-1');
    type('live-link-confirm', 'office-tv-2');
    fireEvent.click(screen.getByTestId('live-link-submit'));
    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    type('live-link-confirm', 'office-tv-1');
    fireEvent.click(screen.getByTestId('live-link-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ access: 'PASSWORD', password: 'office-tv-1' });
  });

  it('shows and hides the password, and offers "anyone with the link" only to a Super Admin', () => {
    setup(false);
    expect(screen.queryByTestId('live-link-access-PUBLIC')).toBeNull();
    fireEvent.click(screen.getByLabelText(/Anyone with the password/));
    expect(screen.getByTestId('live-link-password')).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByTestId('live-link-toggle-password'));
    expect(screen.getByTestId('live-link-password')).toHaveAttribute('type', 'text');
    expect(screen.getByTestId('live-link-confirm')).toHaveAttribute('type', 'text');
  });

  it('names a missing name, shows the server’s refusal, and cancels', async () => {
    const onCancel = vi.fn();
    render(<LiveLinkForm busy={false} apiError="The link could not be made." canMakePublic onSubmit={vi.fn()} onCancel={onCancel} />);
    expect(screen.getByTestId('live-link-error')).toHaveTextContent('The link could not be made.');
    fireEvent.click(screen.getByTestId('live-link-submit'));
    expect(await screen.findByText('Give the link a name.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('live-link-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
