// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactCheck } from '@duncit/earn-meeting';
import { copy, DETAILS, mockApi, ok, refused, URL } from '@duncit/earn-meeting/testing';

const log = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn() }));
vi.mock('@duncit/logs', () => ({ logs: { website: { earnwith: log } } }));

const { DetailsForm } = await import('../details');

beforeEach(() => log.warn.mockClear());
afterEach(() => vi.unstubAllGlobals());

type User = ReturnType<typeof userEvent.setup>;

/** Answers each ask from the email or number in it, the way the API would. */
function contactApi(byEmail: Record<string, ContactCheck['email_block']>, byPhone: Record<string, ContactCheck['phone_block']> = {}) {
  return mockApi({
    EarnRoleContactCheck: (v) =>
      ok({
        earnMeetingContactCheck: {
          email_block: typeof v.email === 'string' ? (byEmail[v.email] ?? null) : null,
          phone_block: typeof v.phone_number === 'string' ? (byPhone[`${String(v.phone_extension)} ${v.phone_number}`] ?? null) : null,
        },
      }),
  });
}

const renderForm = (notice: string | null = null, initial: typeof DETAILS | null = null) => {
  const onSubmit = vi.fn();
  render(<DetailsForm graphqlUrl={URL} kind="CLUB_ADMIN" copy={copy} initial={initial} notice={notice} onSubmit={onSubmit} />);
  return { onSubmit, user: userEvent.setup() };
};

const field = (label: string) => screen.getByLabelText(label);
const submitButton = () => screen.getByRole('button', { name: copy.detailsSubmit });

async function typeContact(user: User, email = 'asha@example.com', phone = '9876543210') {
  await user.type(field(copy.nameLabel), 'Asha Rao');
  await user.type(field(copy.emailLabel), email);
  await user.type(field(copy.phoneLabel), phone);
}

describe('the Details step live check', () => {
  it('says beside the email that it is already onboarded, and holds Continue until the visitor changes it', async () => {
    const api = contactApi({ 'asha@example.com': 'ONBOARDED' });
    const { onSubmit, user } = renderForm();
    await typeContact(user);

    expect(await screen.findByText(copy.contactOnboarded)).toBeInTheDocument();
    expect(field(copy.emailLabel)).toHaveAttribute('aria-invalid', 'true');
    expect(field(copy.emailLabel)).toHaveAccessibleDescription(copy.contactOnboarded);
    expect(field(copy.phoneLabel)).toHaveAttribute('aria-invalid', 'false');
    expect(submitButton()).toBeDisabled();
    expect(api.calls.find((call) => call.variables.email)?.variables).toEqual({ kind: 'CLUB_ADMIN', email: 'asha@example.com' });

    await user.clear(field(copy.emailLabel));
    await user.type(field(copy.emailLabel), 'new@example.com');
    await waitFor(() => expect(screen.queryByText(copy.contactOnboarded)).not.toBeInTheDocument());
    await waitFor(() => expect(submitButton()).toBeEnabled());
    await user.click(submitButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ email: 'new@example.com' });
  });

  it('puts each refusal under its own box: a booked call on the number, an onboarding in process on the email', async () => {
    contactApi({ 'asha@example.com': 'IN_PROCESS' }, { '+91 9876543210': 'ACTIVE_REQUEST' });
    const { onSubmit, user } = renderForm();
    await typeContact(user);

    expect(await screen.findByText(copy.contactActiveRequest)).toBeInTheDocument();
    expect(field(copy.phoneLabel)).toHaveAccessibleDescription(copy.contactActiveRequest);
    expect(await screen.findByText(copy.contactInProcess)).toBeInTheDocument();
    expect(field(copy.emailLabel)).toHaveAccessibleDescription(copy.contactInProcess);
    await user.type(field(copy.notesLabel), '{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks nothing about a half-typed email or number, and the form rule speaks instead', async () => {
    const api = contactApi({});
    const { user } = renderForm();
    await user.type(field(copy.emailLabel), 'asha@');
    await user.type(field(copy.phoneLabel), '98');
    await user.click(submitButton());

    expect(await screen.findByText(copy.emailInvalid)).toBeInTheDocument();
    expect(screen.getByText(copy.phoneInvalid)).toBeInTheDocument();
    expect(api.calls).toEqual([]);
  });

  it('blocks nothing and logs the failure when the check cannot be asked', async () => {
    mockApi({ EarnRoleContactCheck: () => refused('Server down') });
    const { onSubmit, user } = renderForm();
    await typeContact(user);

    await waitFor(() => expect(log.warn).toHaveBeenCalledTimes(2));
    expect(log.warn.mock.calls.map((call) => call[2].field).sort()).toEqual(['email', 'phone_number']);
    expect(log.warn.mock.calls[0][2]).toMatchObject({ kind: 'CLUB_ADMIN' });
    await waitFor(() => expect(submitButton()).toBeEnabled());
    await user.click(submitButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('checks what the visitor typed before as soon as they come back, and shows why the booking sent them back', async () => {
    contactApi({ 'asha@example.com': 'ONBOARDED' });
    renderForm('You are already onboarded.', DETAILS);

    expect(screen.getByRole('alert')).toHaveTextContent('You are already onboarded.');
    expect(await screen.findByText(copy.contactOnboarded)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
  });
});
