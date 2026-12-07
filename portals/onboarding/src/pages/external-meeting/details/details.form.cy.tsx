import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { fill, type ContactDetails } from '@duncit/earn-meeting';
import { CONTACT_FREE, copy, deferred, DETAILS, mockApi, ok, POLICIES, refused, URL } from '@duncit/earn-meeting/testing';
import { click, type } from '../__tests__/booking-harness';
import { DetailsForm } from './index';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderForm = (initial: ContactDetails | null = null, notice: string | null = null) => {
  const onSubmit = vi.fn();
  render(<DetailsForm graphqlUrl={URL} kind="HOST" copy={copy} initial={initial} notice={notice} onSubmit={onSubmit} />);
  return onSubmit;
};

const field = (label: string) => screen.getByLabelText(label);
const submitButton = () => screen.getByRole('button', { name: copy.detailsSubmit });
/** Continue waits for the live email/number check, so a submit waits for it too. */
async function submit() {
  await waitFor(() => expect(submitButton()).toBeEnabled());
  fireEvent.click(submitButton());
}

async function acceptOpenPolicy(title: string) {
  const accept = within(await screen.findByRole('dialog', { name: title })).getByRole('button', { name: copy.policyAccept });
  await waitFor(() => expect(accept).toBeEnabled());
  fireEvent.click(accept);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

function typeContact(email = ' ASHA@Example.com ') {
  type(field(copy.nameLabel), ' Asha Rao ');
  type(field(copy.emailLabel), email);
  type(field(copy.phoneLabel), '9876543210');
}

const contactBlocks = (email: string | null, phone: string | null) => ({
  EarnRoleContactCheck: (variables: Record<string, unknown>) =>
    ok({ earnMeetingContactCheck: { email_block: variables.email ? email : null, phone_block: variables.phone_number ? phone : null } }),
});

describe('DetailsForm', () => {
  it('books as a guest by default: no account, no policies fetched, the email tidied', async () => {
    const api = mockApi(CONTACT_FREE);
    const onSubmit = renderForm();
    expect(field(copy.accountSwitch)).not.toBeChecked();
    expect(field(copy.dialLabel)).toHaveValue('+91');

    typeContact();
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...DETAILS, email: 'asha@example.com' });
    expect(api.ops().every((op) => op === 'EarnRoleContactCheck')).toBe(true);
    expect(api.calls.map((call) => call.variables)).toEqual(
      expect.arrayContaining([
        { kind: 'HOST', email: 'asha@example.com' },
        { kind: 'HOST', phone_extension: '+91', phone_number: '9876543210' },
      ]),
    );
  });

  it('says what is wrong with each field, tied to it for screen readers', async () => {
    mockApi({});
    const onSubmit = renderForm();
    await submit();

    expect(await screen.findByText(copy.nameRequired)).toBeInTheDocument();
    expect(screen.getByText(copy.emailInvalid)).toBeInTheDocument();
    expect(screen.getByText(copy.phoneInvalid)).toBeInTheDocument();
    expect(field(copy.nameLabel)).toHaveAttribute('aria-invalid', 'true');
    expect(field(copy.nameLabel)).toHaveAccessibleDescription(copy.nameRequired);
    expect(field(copy.notesLabel)).toHaveAttribute('aria-invalid', 'false');

    type(field(copy.nameLabel), 'Asha 99');
    type(field(copy.dialLabel), '91x');
    type(field(copy.notesLabel), 'x'.repeat(1001));
    await submit();
    expect(await screen.findByText(copy.nameInvalid)).toBeInTheDocument();
    expect(screen.getByText(copy.dialInvalid)).toBeInTheDocument();
    expect(screen.getByText(copy.notesTooLong)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for age and every signup policy once the account switch is on', async () => {
    const api = mockApi({ ...CONTACT_FREE, EarnRolePolicies: () => ok({ signupPolicies: POLICIES }) });
    const onSubmit = renderForm();
    typeContact();
    fireEvent.click(field(copy.accountSwitch));
    expect(field(copy.accountSwitch)).toBeChecked();
    const termsLabel = fill(copy.policyLabel, { title: 'Terms of Service' });
    expect(await screen.findByRole('button', { name: termsLabel })).toBeInTheDocument();
    expect(api.ops().filter((op) => op !== 'EarnRoleContactCheck')).toEqual(['EarnRolePolicies']);

    await submit();
    expect(await screen.findByText(copy.ageRequired)).toBeInTheDocument();
    expect(screen.getByText(fill(copy.policyRequired, { title: 'Terms of Service' }))).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: copy.ageLabel }));
    fireEvent.click(screen.getByRole('checkbox', { name: fill(copy.policyLabel, { title: 'Privacy Policy' }) }));
    await acceptOpenPolicy('Privacy Policy');
    await submit();
    expect(await screen.findByText(fill(copy.policyRequired, { title: 'Terms of Service' }))).toBeInTheDocument();

    click(termsLabel);
    await acceptOpenPolicy('Terms of Service');
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ create_account: true, age_confirmed: true, accepted_policy_ids: ['p2', 'p1'] });
  });

  it('holds the submit while the policies load, and retries a failed load', async () => {
    const first = deferred<ReturnType<typeof refused>>();
    let calls = 0;
    mockApi({ ...CONTACT_FREE, EarnRolePolicies: () => (++calls === 1 ? first.promise : ok({ signupPolicies: POLICIES })) });
    renderForm();
    fireEvent.click(field(copy.accountSwitch));
    expect(submitButton()).toBeDisabled();

    await act(async () => {
      first.resolve(refused('Policies are down'));
      await first.promise;
    });
    expect(await screen.findByText('Policies are down')).toBeInTheDocument();
    click(copy.retry);
    expect(await screen.findByRole('button', { name: fill(copy.policyLabel, { title: 'Privacy Policy' }) })).toBeInTheDocument();
  });

  it('says beside each box why it cannot book again, and holds Continue until it changes', async () => {
    mockApi(contactBlocks('ONBOARDED', 'ACTIVE_REQUEST'));
    const onSubmit = renderForm();
    typeContact();

    expect(await screen.findByText(copy.contactOnboarded)).toBeInTheDocument();
    expect(await screen.findByText(copy.contactActiveRequest)).toBeInTheDocument();
    expect(field(copy.emailLabel)).toHaveAccessibleDescription(copy.contactOnboarded);
    expect(submitButton()).toBeDisabled();
    fireEvent.submit(submitButton().closest('form') as HTMLFormElement);
    // The submit's validation is async: let it finish before checking nothing was sent.
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('says an onboarding is in process, and shows the checking line while it asks', async () => {
    const answer = deferred<ReturnType<typeof ok>>();
    mockApi({ EarnRoleContactCheck: (variables) => (variables.email ? answer.promise : ok({ earnMeetingContactCheck: { email_block: null, phone_block: null } })) });
    renderForm();
    typeContact();
    expect(await screen.findByText(copy.contactChecking)).toBeInTheDocument();
    answer.resolve(ok({ earnMeetingContactCheck: { email_block: 'IN_PROCESS', phone_block: null } }));
    expect(await screen.findByText(copy.contactInProcess)).toBeInTheDocument();
  });

  it('blocks nothing and logs the failure when the check cannot be asked', async () => {
    const warn = vi.spyOn(logs.portal.onboarding, 'warn').mockImplementation(() => undefined);
    mockApi({ EarnRoleContactCheck: () => refused('Server down') });
    const onSubmit = renderForm();
    typeContact('asha@example.com');
    await waitFor(() => expect(warn).toHaveBeenCalledWith('external-meeting', 'useContactCheck', expect.objectContaining({ field: 'email', kind: 'HOST' })));
    expect(screen.queryByText('Server down')).not.toBeInTheDocument();
    await submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('keeps what the visitor typed before and shows why the booking sent them back', () => {
    mockApi(CONTACT_FREE);
    renderForm(DETAILS, 'This email already has a call booked');
    expect(field(copy.nameLabel)).toHaveValue('Asha Rao');
    expect(screen.getByRole('alert')).toHaveTextContent('This email already has a call booked');
  });
});
