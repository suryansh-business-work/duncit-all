/**
 * The public operations behind the Earn with Duncit meeting booking. The
 * category, survey and slot reads are the ones the apps' Earn gate sends; the
 * three earnMeeting mutations exist for this page.
 */

export type MeetingKind = 'HOST' | 'VENUE' | 'ECOMM' | 'CLUB_ADMIN' | 'FREELANCER';
export type CategoryLevel = 'SUPER' | 'CATEGORY' | 'SUB';

export interface CategoryOption {
  id: string;
  name: string;
  is_active?: boolean | null;
  sort_order?: number | null;
}

export interface SurveyQuestion {
  qid: string;
  type: 'SECTION' | 'MCQ' | 'TEXT' | 'TEXTAREA';
  label: string;
  help?: string | null;
  required: boolean;
  multi: boolean;
  options: string[];
}

export interface ActiveSurvey {
  id: string;
  title: string;
  questions: SurveyQuestion[];
}

export interface MeetingSlot {
  start_at: string;
  end_at: string;
  available: boolean;
}

export interface SignupPolicy {
  id: string;
  slug: string;
  title: string;
  /** The live wording, HTML from the Legal portal's editor (admin-only authoring). */
  content: string;
}

export interface EmailOtpSent {
  expires_in_minutes: number;
  resend_after_seconds: number;
  expires_at?: string | null;
  sent: boolean;
  test_code: string | null;
}

export interface EmailProof {
  token: string;
  has_account: boolean;
}

export type BookedAs = 'ACCOUNT' | 'NEW_ACCOUNT' | 'GUEST';

export interface Booking {
  booked_as: BookedAs;
  meeting: { id: string; request_no: string | null; requested_at: string | null };
}

export const CATEGORIES = `query EarnRoleCategories($level: CategoryLevel!, $parent_id: ID) {
  categories(filter: { level: $level, parent_id: $parent_id }) { id name is_active sort_order }
}`;

export const ACTIVE_SURVEY_FOR = `query EarnRoleSurvey($kind: SurveyKind!, $super_category_id: ID, $category_id: ID, $sub_category_id: ID) {
  activeSurveyFor(kind: $kind, super_category_id: $super_category_id, category_id: $category_id, sub_category_id: $sub_category_id) {
    id title questions { qid type label help required multi options }
  }
}`;

export const MEETING_SLOTS = `query EarnRoleSlots($kind: SurveyKind) {
  meetingSlots(kind: $kind) { start_at end_at available }
}`;

export const SIGNUP_POLICIES = `query EarnRolePolicies { signupPolicies { id slug title content } }`;

export const REQUEST_EMAIL_OTP = `mutation RequestEarnMeetingEmailOtp($input: EarnMeetingEmailOtpInput!) {
  requestEarnMeetingEmailOtp(input: $input) { expires_in_minutes resend_after_seconds sent test_code }
}`;

export const VERIFY_EMAIL_OTP = `mutation VerifyEarnMeetingEmailOtp($input: EarnMeetingEmailVerifyInput!) {
  verifyEarnMeetingEmailOtp(input: $input) { token has_account }
}`;

export const REQUEST_WHATSAPP_OTP = `mutation EarnRoleWhatsAppOtp($phone_extension: String!, $phone_number: String!, $email: String) {
  requestSignupWhatsAppOtp(phone_extension: $phone_extension, phone_number: $phone_number, email: $email) { ok dev_otp expires_at resend_after_seconds }
}`;

export const VERIFY_WHATSAPP_OTP = `mutation EarnRoleWhatsAppVerify($phone_extension: String!, $phone_number: String!, $otp: String!) {
  verifySignupWhatsAppOtp(phone_extension: $phone_extension, phone_number: $phone_number, otp: $otp) { whatsapp_token }
}`;

/** Why this email or number cannot book this kind of call again. */
export type ContactBlock = 'ACTIVE_REQUEST' | 'IN_PROCESS' | 'ONBOARDED';

export interface ContactCheck {
  email_block: ContactBlock | null;
  phone_block: ContactBlock | null;
}

/** Asked as the Details step is typed; one half per ask, so a keystroke drags nothing else with it. */
export const EARN_CONTACT_CHECK = `query EarnRoleContactCheck($kind: SurveyKind!, $email: String, $phone_extension: String, $phone_number: String) {
  earnMeetingContactCheck(kind: $kind, email: $email, phone_extension: $phone_extension, phone_number: $phone_number) { email_block phone_block }
}`;

export const BOOK_EARN_MEETING =`mutation BookEarnMeeting($input: BookEarnMeetingInput!) {
  bookEarnMeeting(input: $input) { booked_as meeting { id request_no requested_at } }
}`;
