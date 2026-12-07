// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fill, type MeetingKind, groupSlotsByDay } from '@duncit/earn-meeting';
import MeetingBooking from '../MeetingBooking';
import { CAPTCHA, CONTACT_FREE, captchaCopy, copy, mockApi, ok, POLICIES, refused, SLOTS, SUPERS, SURVEY, URL } from '@duncit/earn-meeting/testing';

afterEach(() => vi.unstubAllGlobals());

const MONDAY = groupSlotsByDay(SLOTS)[0];
type Api = ReturnType<typeof mockApi>;
type User = ReturnType<typeof userEvent.setup>;

function api(overrides: Record<string, () => ReturnType<typeof ok>> = {}) {
  return mockApi({
    ...CAPTCHA,
    ...CONTACT_FREE,
    EarnRoleCategories: (variables) => ok({ categories: variables.level === 'SUPER' ? SUPERS : [] }),
    EarnRoleSurvey: () => ok({ activeSurveyFor: null }),
    EarnRoleSlots: () => ok({ meetingSlots: SLOTS }),
    EarnRolePolicies: () => ok({ signupPolicies: POLICIES }),
    RequestEarnMeetingEmailOtp: () => ok({ requestEarnMeetingEmailOtp: { expires_in_minutes: 10, resend_after_seconds: 30, sent: true, test_code: null } }),
    VerifyEarnMeetingEmailOtp: () => ok({ verifyEarnMeetingEmailOtp: { token: 'email-proof', has_account: false } }),
    EarnRoleWhatsAppOtp: () => ok({ requestSignupWhatsAppOtp: { ok: true, dev_otp: null } }),
    EarnRoleWhatsAppVerify: () => ok({ verifySignupWhatsAppOtp: { whatsapp_token: 'wa-proof' } }),
    BookEarnMeeting: () => ok({ bookEarnMeeting: { booked_as: 'GUEST', meeting: { id: 'm1', request_no: 'DUN-HOST-9', requested_at: SLOTS[0].start_at } } }),
    ...overrides,
  });
}

const renderBooking = (kind: MeetingKind = 'HOST') => {
  render(<MeetingBooking kind={kind} graphqlUrl={URL} mainSiteUrl="https://duncit.test" appUrl="https://app.test" homeUrl="/" copy={copy} captchaCopy={captchaCopy} />);
  return userEvent.setup();
};

const progress = (current: number, total: number) => screen.getByText(fill(copy.progress, { current, total }));

async function pickCategoryAndSlot(user: User) {
  await user.selectOptions(await screen.findByRole('combobox', { name: copy.superLabel }), await screen.findByRole('option', { name: 'Arts' }));
  await waitFor(() => expect(screen.getByRole('button', { name: copy.continue })).toBeEnabled());
  await user.click(screen.getByRole('button', { name: copy.continue }));
  const day = await screen.findByRole('group', { name: MONDAY.label });
  await user.click(within(day).getByRole('button', { name: MONDAY.slots[0].label }));
  await user.click(screen.getByRole('button', { name: copy.continue }));
}

async function fillDetails(user: User, account = false) {
  await screen.findByRole('heading', { name: copy.detailsHeading });
  await user.type(screen.getByLabelText(copy.nameLabel), 'Asha Rao');
  await user.type(screen.getByLabelText(copy.emailLabel), 'asha@example.com');
  await user.type(screen.getByLabelText(copy.phoneLabel), '9876543210');
  if (account) {
    await user.click(screen.getByRole('switch', { name: copy.accountSwitch }));
    await user.click(screen.getByRole('checkbox', { name: copy.ageLabel }));
    // Every policy is read in the drawer and accepted in one go.
    await user.click(await screen.findByRole('button', { name: copy.policyAcceptAll }));
    const acceptAll = within(await screen.findByRole('dialog', { name: copy.policyDrawerAllTitle })).getByRole('button', { name: copy.policyAcceptAllClose });
    await waitFor(() => expect(acceptAll).toBeEnabled());
    await user.click(acceptAll);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }
  // Continue waits for the live email/number check.
  await waitFor(() => expect(screen.getByRole('button', { name: copy.detailsSubmit })).toBeEnabled());
  await user.click(screen.getByRole('button', { name: copy.detailsSubmit }));
}

async function proveEmail(user: User) {
  await screen.findByRole('heading', { name: copy.emailHeading });
  await screen.findByRole('img', { name: captchaCopy.imageAlt });
  await user.type(screen.getByLabelText(captchaCopy.label), 'K7Q');
  await user.click(screen.getByRole('button', { name: copy.sendCode }));
  await user.type(await screen.findByLabelText(copy.codeLabel), '123456');
  await user.click(screen.getByRole('button', { name: copy.verify }));
}

const bookedInput = (calls: Api) => calls.calls.find((call) => call.op === 'BookEarnMeeting')?.variables.input as Record<string, unknown>;

describe('MeetingBooking', () => {
  it('books a guest host call from category to confirmation, with Back along the way', async () => {
    const calls = api();
    const user = renderBooking();
    expect(progress(1, 4)).toBeInTheDocument();

    await pickCategoryAndSlot(user);
    await screen.findByRole('heading', { name: copy.detailsHeading });
    expect(progress(3, 4)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.back }));
    expect(await screen.findByRole('heading', { name: copy.slotHeading })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.continue }));

    await fillDetails(user);
    await proveEmail(user);

    expect(await screen.findByRole('heading', { name: copy.doneHeading })).toBeInTheDocument();
    expect(screen.getByText(fill(copy.doneRequest, { number: 'DUN-HOST-9' }))).toBeInTheDocument();
    expect(bookedInput(calls)).toMatchObject({ kind: 'HOST', super_category_id: 's1', email_token: 'email-proof', create_account: false, whatsapp_token: null });
    expect(calls.unexpected).toEqual([]);
  });

  it("opens a freelancer's booking on the survey their kind asks, once it is looked up", async () => {
    api({ EarnRoleSurvey: () => ok({ activeSurveyFor: SURVEY }) });
    renderBooking('FREELANCER');
    expect(screen.getByRole('status')).toHaveTextContent(copy.loading);

    expect(await screen.findByRole('heading', { name: 'Your experience' })).toBeInTheDocument();
    expect(progress(1, 4)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.back })).not.toBeInTheDocument();
  });

  it('asks for WhatsApp when the account is switched on, and books without it when switched back off', async () => {
    const calls = api();
    const user = renderBooking();
    await pickCategoryAndSlot(user);
    await fillDetails(user, true);
    await proveEmail(user);

    expect(await screen.findByRole('heading', { name: copy.whatsappHeading })).toBeInTheDocument();
    expect(screen.getByText(fill(copy.whatsappText, { phone: '+91 9876543210' }))).toBeInTheDocument();
    expect(progress(4, 4)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.back }));
    await screen.findByRole('heading', { name: copy.emailHeading });
    await user.click(screen.getByRole('button', { name: copy.back }));

    // Changing their mind about the account keeps the email proof and books at once.
    expect(await screen.findByLabelText(copy.nameLabel)).toHaveValue('Asha Rao');
    await user.click(screen.getByRole('switch', { name: copy.accountSwitch }));
    await waitFor(() => expect(screen.getByRole('button', { name: copy.detailsSubmit })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: copy.detailsSubmit }));
    expect(await screen.findByRole('heading', { name: copy.doneHeading })).toBeInTheDocument();
    expect(bookedInput(calls)).toMatchObject({ create_account: false, email_token: 'email-proof', whatsapp_token: null });
    expect(calls.ops().filter((op) => op === 'RequestEarnMeetingEmailOtp')).toHaveLength(1);
  });

  it('says the email already has an account, and keeps the reason in view when booking is refused', async () => {
    api({
      VerifyEarnMeetingEmailOtp: () => ok({ verifyEarnMeetingEmailOtp: { token: 'email-proof', has_account: true } }),
      BookEarnMeeting: () => refused('Too many bookings', 'RATE_LIMITED'),
    });
    const user = renderBooking();
    await pickCategoryAndSlot(user);
    await fillDetails(user, true);
    await proveEmail(user);

    expect(await screen.findByText(copy.hasAccount)).toBeInTheDocument();
    expect(await screen.findByText('Too many bookings')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: copy.whatsappHeading })).not.toBeInTheDocument();
  });

  it('books with both proofs once the WhatsApp code is in, and points the new account to the app', async () => {
    const calls = api({
      BookEarnMeeting: () => ok({ bookEarnMeeting: { booked_as: 'NEW_ACCOUNT', meeting: { id: 'm1', request_no: 'DUN-HOST-9', requested_at: null } } }),
    });
    const user = renderBooking();
    await pickCategoryAndSlot(user);
    await fillDetails(user, true);
    await proveEmail(user);
    await screen.findByRole('heading', { name: copy.whatsappHeading });
    await user.type(await screen.findByLabelText(copy.codeLabel), '654321');
    await user.click(screen.getByRole('button', { name: copy.verify }));

    expect(await screen.findByRole('heading', { name: copy.doneHeading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.doneApp })).toHaveAttribute('href', 'https://app.test');
    expect(bookedInput(calls)).toMatchObject({ create_account: true, whatsapp_token: 'wa-proof', age_confirmed: true, accepted_policy_ids: ['p1', 'p2'] });
  });
});
