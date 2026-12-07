import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fill } from '@duncit/earn-meeting';
import { copy, ok, refused, SURVEY } from '@duncit/earn-meeting/testing';
import { api, bookedInput, click, fillDetails, pickCategory, pickCategoryAndSlot, proveEmail, renderBooking, type } from './booking-harness';

afterEach(() => vi.unstubAllGlobals());

const progress = (current: number, total: number) => screen.getByText(fill(copy.progress, { current, total }));

describe('MeetingBooking (public onboarding-call booking)', () => {
  it('books a guest host call from category to confirmation, with Back along the way', async () => {
    const calls = api();
    renderBooking();
    expect(progress(1, 4)).toBeInTheDocument();

    await pickCategoryAndSlot();
    await screen.findByRole('heading', { name: copy.detailsHeading });
    expect(progress(3, 4)).toBeInTheDocument();
    click(copy.back);
    expect(await screen.findByRole('heading', { name: copy.slotHeading })).toBeInTheDocument();
    click(copy.continue);

    await fillDetails();
    await proveEmail();

    expect(await screen.findByRole('heading', { name: copy.doneHeading })).toBeInTheDocument();
    expect(screen.getByText(fill(copy.doneRequest, { number: 'DUN-HOST-9' }))).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: copy.doneApp })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.doneHome })).toHaveAttribute('href', 'https://earn.test');
    expect(bookedInput(calls)).toMatchObject({ kind: 'HOST', super_category_id: 's1', email_token: 'email-proof', create_account: false, whatsapp_token: null });
    expect(calls.unexpected).toEqual([]);
  });

  it("opens a freelancer's booking on the survey their kind asks, and checks each section's required answers", async () => {
    const calls = api({ EarnRoleSurvey: () => ok({ activeSurveyFor: SURVEY }) });
    renderBooking('FREELANCER');
    expect(screen.getByRole('status')).toHaveTextContent(copy.loading);

    expect(await screen.findByRole('heading', { name: 'Your experience' })).toBeInTheDocument();
    expect(screen.getByText('Tell us a little')).toBeInTheDocument();
    expect(progress(1, 4)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.back })).not.toBeInTheDocument();

    click(copy.continue);
    expect(screen.getByRole('alert')).toHaveTextContent(fill(copy.required, { label: 'Have you hosted before?' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    click(copy.continue);
    expect(screen.getByRole('alert')).toHaveTextContent(fill(copy.required, { label: 'Which days suit you?' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sat' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sun' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sat' }));
    expect(screen.getByRole('checkbox', { name: 'Sun' })).toBeChecked();
    click(copy.continue);

    // Section two, with a way back to section one that keeps the answers.
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument();
    click(copy.back);
    expect(await screen.findByRole('radio', { name: 'Yes' })).toBeChecked();
    click(copy.continue);
    await screen.findByRole('heading', { name: 'About you' });
    type(screen.getByLabelText('Instagram handle'), '@asha');
    click(copy.continue);
    expect(screen.getByRole('alert')).toHaveTextContent(fill(copy.required, { label: 'Your idea' }));
    type(screen.getByLabelText(/Your idea/), 'Pottery evenings');
    click(copy.continue);

    expect(await screen.findByRole('heading', { name: copy.slotHeading })).toBeInTheDocument();
    click(copy.back);
    expect(await screen.findByRole('heading', { name: 'Your experience' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Sun' })).toBeChecked();
    expect(calls.calls.find((call) => call.op === 'EarnRoleSurvey')?.variables).toMatchObject({ kind: 'FREELANCER', super_category_id: null });
  });

  it('asks for WhatsApp when the account is switched on, and books without it when switched back off', async () => {
    const calls = api();
    renderBooking();
    await pickCategoryAndSlot();
    await fillDetails(true);
    await proveEmail();

    expect(await screen.findByRole('heading', { name: copy.whatsappHeading })).toBeInTheDocument();
    expect(screen.getByText(fill(copy.whatsappText, { phone: '+91 9876543210' }))).toBeInTheDocument();
    expect(progress(4, 4)).toBeInTheDocument();
    click(copy.back);
    await screen.findByRole('heading', { name: copy.emailHeading });
    click(copy.back);

    // Changing their mind about the account keeps the email proof and books at once.
    expect(await screen.findByLabelText(copy.nameLabel)).toHaveValue('Asha Rao');
    fireEvent.click(screen.getByLabelText(copy.accountSwitch));
    await waitFor(() => expect(screen.getByRole('button', { name: copy.detailsSubmit })).toBeEnabled());
    click(copy.detailsSubmit);
    expect(await screen.findByRole('heading', { name: copy.doneHeading })).toBeInTheDocument();
    expect(bookedInput(calls)).toMatchObject({ create_account: false, email_token: 'email-proof', whatsapp_token: null });
    expect(calls.ops().filter((op) => op === 'RequestEarnMeetingEmailOtp')).toHaveLength(1);
  });

  it('says the email already has an account, and keeps the reason in view when booking is refused', async () => {
    api({
      VerifyEarnMeetingEmailOtp: () => ok({ verifyEarnMeetingEmailOtp: { token: 'email-proof', has_account: true } }),
      BookEarnMeeting: () => refused('Too many bookings', 'RATE_LIMITED'),
    });
    renderBooking();
    await pickCategoryAndSlot();
    await fillDetails(true);
    await proveEmail();

    expect(await screen.findByText(copy.hasAccount)).toBeInTheDocument();
    expect(await screen.findByText('Too many bookings')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: copy.whatsappHeading })).not.toBeInTheDocument();
  });

  it('books with both proofs once the WhatsApp code is in, and points the new account to the app', async () => {
    const calls = api({
      BookEarnMeeting: () => ok({ bookEarnMeeting: { booked_as: 'NEW_ACCOUNT', meeting: { id: 'm1', request_no: null, requested_at: null } } }),
    });
    renderBooking();
    await pickCategoryAndSlot();
    await fillDetails(true);
    await proveEmail();
    await screen.findByRole('heading', { name: copy.whatsappHeading });
    type(await screen.findByLabelText(copy.codeLabel), '654321');
    click(copy.verify);

    expect(await screen.findByRole('heading', { name: copy.doneHeading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.doneApp })).toHaveAttribute('href', 'https://app.test');
    expect(screen.getByText(fill(copy.doneAccount, { email: 'asha@example.com' }))).toBeInTheDocument();
    expect(screen.queryByText(fill(copy.doneRequest, { number: '' }))).not.toBeInTheDocument();
    expect(bookedInput(calls)).toMatchObject({ create_account: true, whatsapp_token: 'wa-proof', age_confirmed: true, accepted_policy_ids: ['p1', 'p2'] });
  });

  it('sends the visitor back to the slot when it was taken meanwhile, keeping every proof', async () => {
    let taken = true;
    const calls = api({
      BookEarnMeeting: () =>
        taken
          ? refused('That slot was just taken', 'CONFLICT')
          : ok({ bookEarnMeeting: { booked_as: 'GUEST', meeting: { id: 'm1', request_no: 'DUN-HOST-9', requested_at: null } } }),
    });
    renderBooking();
    await pickCategoryAndSlot();
    await fillDetails();
    await proveEmail();

    expect(await screen.findByRole('heading', { name: copy.slotHeading })).toBeInTheDocument();
    expect(await screen.findByText('That slot was just taken')).toBeInTheDocument();
    taken = false;
    click(copy.continue);
    expect(await screen.findByRole('heading', { name: copy.doneHeading })).toBeInTheDocument();
    expect(calls.ops().filter((op) => op === 'VerifyEarnMeetingEmailOtp')).toHaveLength(1);
  });

  it('sends the visitor back to the details when the server refuses the email itself', async () => {
    api({ BookEarnMeeting: () => refused('This email already has a call booked', 'CONFLICT', 'email') });
    renderBooking();
    await pickCategoryAndSlot();
    await fillDetails();
    await proveEmail();

    expect(await screen.findByRole('heading', { name: copy.detailsHeading })).toBeInTheDocument();
    expect(await screen.findByText('This email already has a call booked')).toBeInTheDocument();
  });

  it('shows why the survey could not be looked up after a category is picked', async () => {
    api({ EarnRoleSurvey: () => refused('Survey service is down') });
    renderBooking();
    await pickCategory();
    expect(await screen.findByText('Survey service is down')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: copy.categoryHeading })).toBeInTheDocument();
  });
});
