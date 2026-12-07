// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fill, type ContactDetails } from '@duncit/earn-meeting';
import { DetailsForm } from '../details';
import { CONTACT_FREE, copy, deferred, DETAILS, mockApi, ok, POLICIES, refused, URL } from '@duncit/earn-meeting/testing';

afterEach(() => vi.unstubAllGlobals());

const renderForm = (initial: ContactDetails | null = null, notice: string | null = null) => {
  const onSubmit = vi.fn();
  render(<DetailsForm graphqlUrl={URL} kind="HOST" copy={copy} initial={initial} notice={notice} onSubmit={onSubmit} />);
  return { onSubmit, user: userEvent.setup() };
};

const field = (label: string) => screen.getByLabelText(label);
const submitButton = () => screen.getByRole('button', { name: copy.detailsSubmit });
/** Continue waits for the live email/number check, so a submit waits for it too. */
async function submit(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(submitButton()).toBeEnabled());
  await user.click(submitButton());
}

/** Accepts the policy open in the drawer once its (short) text counts as read, and waits for the drawer to go. */
async function acceptOpenPolicy(user: ReturnType<typeof userEvent.setup>, title: string) {
  const accept = within(await screen.findByRole('dialog', { name: title })).getByRole('button', { name: copy.policyAccept });
  await waitFor(() => expect(accept).toBeEnabled());
  await user.click(accept);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

async function typeContact(user: ReturnType<typeof userEvent.setup>) {
  await user.type(field(copy.nameLabel), ' Asha Rao ');
  await user.type(field(copy.emailLabel), ' ASHA@Example.com ');
  await user.type(field(copy.phoneLabel), '9876543210');
}

describe('DetailsForm', () => {
  it('books as a guest by default: no account, no policies fetched, the email tidied', async () => {
    const api = mockApi(CONTACT_FREE);
    const { onSubmit, user } = renderForm();
    expect(screen.getByRole('switch', { name: copy.accountSwitch })).toHaveAttribute('aria-checked', 'false');
    expect(field(copy.dialLabel)).toHaveValue('+91');

    await typeContact(user);
    await submit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...DETAILS, email: 'asha@example.com' });
    // Only the live check went out: one ask for the email, one for the number, each with the kind.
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
    const { onSubmit, user } = renderForm();
    await submit(user);

    expect(await screen.findByText(copy.nameRequired)).toBeInTheDocument();
    expect(screen.getByText(copy.emailInvalid)).toBeInTheDocument();
    expect(screen.getByText(copy.phoneInvalid)).toBeInTheDocument();
    expect(field(copy.nameLabel)).toHaveAttribute('aria-invalid', 'true');
    expect(field(copy.nameLabel)).toHaveAccessibleDescription(copy.nameRequired);
    expect(field(copy.notesLabel)).toHaveAttribute('aria-invalid', 'false');

    await user.type(field(copy.nameLabel), 'Asha 99');
    await user.clear(field(copy.dialLabel));
    await user.type(field(copy.dialLabel), '91x');
    fireEvent.change(field(copy.notesLabel), { target: { value: 'x'.repeat(1001) } });
    await submit(user);
    expect(await screen.findByText(copy.nameInvalid)).toBeInTheDocument();
    expect(screen.getByText(copy.dialInvalid)).toBeInTheDocument();
    expect(screen.getByText(copy.notesTooLong)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for age and every signup policy once the account switch is on', async () => {
    const api = mockApi({ ...CONTACT_FREE, EarnRolePolicies: () => ok({ signupPolicies: POLICIES }) });
    const { onSubmit, user } = renderForm();
    await typeContact(user);
    await user.click(screen.getByRole('switch', { name: copy.accountSwitch }));

    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    const termsLabel = fill(copy.policyLabel, { title: 'Terms of Service' });
    // The policy is read here, never on another site: no link out, the row opens it in the drawer.
    expect(await screen.findByRole('button', { name: termsLabel })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(api.ops().filter((op) => op !== 'EarnRoleContactCheck')).toEqual(['EarnRolePolicies']);

    await submit(user);
    expect(await screen.findByText(copy.ageRequired)).toBeInTheDocument();
    expect(screen.getByText(fill(copy.policyRequired, { title: 'Terms of Service' }))).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: copy.ageLabel }));
    // Ticking Privacy opens it; Accept (its short text is read at once) ticks it.
    await user.click(screen.getByRole('checkbox', { name: fill(copy.policyLabel, { title: 'Privacy Policy' }) }));
    await acceptOpenPolicy(user, 'Privacy Policy');
    await submit(user);
    expect(await screen.findByText(fill(copy.policyRequired, { title: 'Terms of Service' }))).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: termsLabel }));
    await acceptOpenPolicy(user, 'Terms of Service');
    await submit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ create_account: true, age_confirmed: true, accepted_policy_ids: ['p2', 'p1'] });
  });

  it("holds the submit while the policies load, and retries a failed load", async () => {
    const first = deferred<ReturnType<typeof refused>>();
    let calls = 0;
    mockApi({ EarnRolePolicies: () => (++calls === 1 ? first.promise : ok({ signupPolicies: POLICIES })) });
    const { user } = renderForm();
    await user.click(screen.getByRole('switch', { name: copy.accountSwitch }));
    expect(screen.getByRole('button', { name: copy.detailsSubmit })).toBeDisabled();

    await act(async () => {
      first.resolve(refused('Policies are down'));
      await first.promise;
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Policies are down');
    expect(screen.getByRole('button', { name: copy.detailsSubmit })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: copy.retry }));
    // The age box plus one box per policy.
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(3));

    await user.click(screen.getByRole('switch', { name: copy.accountSwitch }));
    await waitFor(() => expect(screen.queryByRole('checkbox')).not.toBeInTheDocument());
  });

  it('opens with what the visitor typed before', () => {
    mockApi({ EarnRolePolicies: () => ok({ signupPolicies: [] }) });
    renderForm({ ...DETAILS, notes: 'Evenings', create_account: true, age_confirmed: true });

    expect(field(copy.nameLabel)).toHaveValue('Asha Rao');
    expect(field(copy.notesLabel)).toHaveValue('Evenings');
    expect(screen.getByRole('checkbox', { name: copy.ageLabel })).toBeChecked();
  });
});
