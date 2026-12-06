// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fill } from '../copy';
import { DetailsForm } from '../details';
import type { ContactDetails } from '../flow';
import { copy, deferred, DETAILS, mockApi, ok, POLICIES, refused, URL } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

const renderForm = (initial: ContactDetails | null = null) => {
  const onSubmit = vi.fn();
  render(<DetailsForm graphqlUrl={URL} mainSiteUrl="https://duncit.test" copy={copy} initial={initial} onSubmit={onSubmit} />);
  return { onSubmit, user: userEvent.setup() };
};

const field = (label: string) => screen.getByLabelText(label);
const submit = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: copy.detailsSubmit }));

async function typeContact(user: ReturnType<typeof userEvent.setup>) {
  await user.type(field(copy.nameLabel), ' Asha Rao ');
  await user.type(field(copy.emailLabel), ' ASHA@Example.com ');
  await user.type(field(copy.phoneLabel), '9876543210');
}

describe('DetailsForm', () => {
  it('books as a guest by default: no account, no policies fetched, the email tidied', async () => {
    const api = mockApi({});
    const { onSubmit, user } = renderForm();
    expect(screen.getByRole('switch', { name: copy.accountSwitch })).toHaveAttribute('aria-checked', 'false');
    expect(field(copy.dialLabel)).toHaveValue('+91');

    await typeContact(user);
    await submit(user);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...DETAILS, email: 'asha@example.com' });
    expect(api.calls).toEqual([]);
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
    const api = mockApi({ EarnRolePolicies: () => ok({ signupPolicies: POLICIES }) });
    const { onSubmit, user } = renderForm();
    await typeContact(user);
    await user.click(screen.getByRole('switch', { name: copy.accountSwitch }));

    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    const terms = await screen.findByRole('link', { name: fill(copy.policyLabel, { title: 'Terms of Service' }) });
    expect(terms).toHaveAttribute('href', 'https://duncit.test/policies/terms');
    expect(terms).toHaveAttribute('target', '_blank');
    expect(api.ops()).toEqual(['EarnRolePolicies']);

    await submit(user);
    expect(await screen.findByText(copy.ageRequired)).toBeInTheDocument();
    expect(screen.getByText(fill(copy.policyRequired, { title: 'Terms of Service' }))).toBeInTheDocument();

    const [age, termsBox, privacyBox] = screen.getAllByRole('checkbox');
    await user.click(age);
    await user.click(termsBox);
    await user.click(privacyBox);
    await user.click(termsBox);
    await submit(user);
    expect(await screen.findByText(fill(copy.policyRequired, { title: 'Terms of Service' }))).toBeInTheDocument();
    await user.click(termsBox);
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
    expect(await screen.findAllByRole('link')).toHaveLength(2);

    await user.click(screen.getByRole('switch', { name: copy.accountSwitch }));
    await waitFor(() => expect(screen.queryByRole('link')).not.toBeInTheDocument());
  });

  it('opens with what the visitor typed before', () => {
    mockApi({ EarnRolePolicies: () => ok({ signupPolicies: [] }) });
    renderForm({ ...DETAILS, notes: 'Evenings', create_account: true, age_confirmed: true });

    expect(field(copy.nameLabel)).toHaveValue('Asha Rao');
    expect(field(copy.notesLabel)).toHaveValue('Evenings');
    expect(screen.getByRole('checkbox', { name: copy.ageLabel })).toBeChecked();
  });
});
