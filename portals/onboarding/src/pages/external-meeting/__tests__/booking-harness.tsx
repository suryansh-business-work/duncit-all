// The matchers' types: vitest.setup.ts registers them, but this helper is type-checked with the app.
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { groupSlotsByDay, type MeetingKind } from '@duncit/earn-meeting';
import { CAPTCHA, captchaCopy, CONTACT_FREE, copy, mockApi, ok, POLICIES, SLOTS, SUPERS, URL } from '@duncit/earn-meeting/testing';
import { MeetingBooking } from '../MeetingBooking';

export const MONDAY = groupSlotsByDay(SLOTS)[0];
export type Api = ReturnType<typeof mockApi>;
type Reply = ReturnType<typeof ok>;

/** The public API as the booking calls it, every answer a happy one unless overridden. */
export function api(overrides: Record<string, (variables: Record<string, unknown>) => Reply | Promise<Reply>> = {}) {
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

export const renderBooking = (kind: MeetingKind = 'HOST') =>
  render(<MeetingBooking kind={kind} graphqlUrl={URL} appUrl="https://app.test" homeUrl="https://earn.test" />);

/** Types into a field the way a change event reaches react-hook-form. */
export const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

export const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

export async function pickCategory() {
  await screen.findByRole('option', { name: 'Arts' });
  fireEvent.change(screen.getByRole('combobox', { name: copy.superLabel }), { target: { value: 's1' } });
  await waitFor(() => expect(screen.getByRole('button', { name: copy.continue })).toBeEnabled());
  click(copy.continue);
}

export async function pickSlot() {
  const day = await screen.findByRole('group', { name: MONDAY.label });
  fireEvent.click(within(day).getByRole('button', { name: MONDAY.slots[0].label }));
  click(copy.continue);
}

export async function pickCategoryAndSlot() {
  await pickCategory();
  await pickSlot();
}

/** Every signup policy read in the drawer and accepted in one go. */
export async function acceptAllPolicies() {
  fireEvent.click(await screen.findByRole('button', { name: copy.policyAcceptAll }));
  const drawer = await screen.findByRole('dialog', { name: copy.policyDrawerAllTitle });
  const acceptAll = within(drawer).getByRole('button', { name: copy.policyAcceptAllClose });
  await waitFor(() => expect(acceptAll).toBeEnabled());
  fireEvent.click(acceptAll);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

export async function fillDetails(account = false) {
  await screen.findByRole('heading', { name: copy.detailsHeading });
  type(screen.getByLabelText(copy.nameLabel), 'Asha Rao');
  type(screen.getByLabelText(copy.emailLabel), 'asha@example.com');
  type(screen.getByLabelText(copy.phoneLabel), '9876543210');
  if (account) {
    fireEvent.click(screen.getByLabelText(copy.accountSwitch));
    fireEvent.click(await screen.findByRole('checkbox', { name: copy.ageLabel }));
    await acceptAllPolicies();
  }
  // Continue waits for the live email/number check.
  await waitFor(() => expect(screen.getByRole('button', { name: copy.detailsSubmit })).toBeEnabled());
  click(copy.detailsSubmit);
}

export async function proveEmail() {
  await screen.findByRole('heading', { name: copy.emailHeading });
  await screen.findByRole('img', { name: captchaCopy.imageAlt });
  type(screen.getByLabelText(captchaCopy.label), 'K7Q');
  click(copy.sendCode);
  type(await screen.findByLabelText(copy.codeLabel), '123456');
  click(copy.verify);
}

export const bookedInput = (calls: Api) => calls.calls.find((call) => call.op === 'BookEarnMeeting')?.variables.input as Record<string, unknown>;

/**
 * jsdom lays nothing out; give the drawer's text box a real height so reading
 * to the end means scrolling. The portal's setup pins `clientHeight` on
 * HTMLElement, so that is where it is overridden.
 */
export function layOut(scrollHeight: number, clientHeight: number) {
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
}

export function scrollTextTo(scrollTop: number) {
  const box = screen.getByTestId('policy-drawer-text');
  box.scrollTop = scrollTop;
  fireEvent.scroll(box);
}
