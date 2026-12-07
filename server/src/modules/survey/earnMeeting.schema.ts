import gql from 'graphql-tag';

export const earnMeetingTypeDefs = gql`
  "An Earn with Duncit email code that was issued."
  type EarnMeetingOtpRequest {
    "ISO instant the code stops working."
    expires_at: String!
    resend_after_seconds: Int!
    expires_in_minutes: Int!
    "Whether a provider really carried the code."
    sent: Boolean!
    "The code itself, ONLY while no provider is configured. Null whenever a real send happened."
    test_code: String
  }

  "The one-shot email proof bookEarnMeeting spends."
  type EarnMeetingEmailProof {
    token: String!
    "True when a Duncit account already holds the proved address — the meeting joins that account."
    has_account: Boolean!
  }

  "What a website booking was attached to."
  enum EarnMeetingBookedAs {
    "An account already held the proved email."
    ACCOUNT
    "The visitor switched on account creation; a new account holds the meeting."
    NEW_ACCOUNT
    "No account: a guest meeting, linked to an account at approval."
    GUEST
  }

  type EarnMeetingBooking {
    meeting: OnboardingMeeting!
    booked_as: EarnMeetingBookedAs!
  }

  input EarnMeetingEmailOtpInput {
    name: String!
    email: String!
    "Human check, required only when nobody is signed in. See the captchaChallenge query."
    captcha_token: String
    captcha_answer: String
  }

  input EarnMeetingEmailVerifyInput {
    email: String!
    code: String!
  }

  input BookEarnMeetingInput {
    kind: SurveyKind!
    "The token verifyEarnMeetingEmailOtp returned."
    email_token: String!
    name: String!
    "The WhatsApp number the onboarding team reaches the applicant on."
    phone_extension: String!
    phone_number: String!
    "One of the free meetingSlots start_at instants."
    requested_at: String!
    notes: String
    super_category_id: ID
    category_id: ID
    sub_category_id: ID
    "The activeSurveyFor survey the answers belong to (required when one applies)."
    survey_id: ID
    answers: [SurveyAnswerInput!]
    "Create a Duncit account for this email (off by default). Needs whatsapp_token, age_confirmed and accepted_policy_ids."
    create_account: Boolean
    "From verifySignupWhatsAppOtp — proves the WhatsApp number when create_account is on."
    whatsapp_token: String
    age_confirmed: Boolean
    accepted_policy_ids: [ID!]
    marketing_opt_in: Boolean
  }

  "Why a website visitor cannot book this kind of call again."
  enum EarnMeetingContactBlock {
    "A call is already booked and not yet held."
    ACTIVE_REQUEST
    "The call was held and the onboarding is still being decided or reviewed."
    IN_PROCESS
    "Onboarding for this kind is finished."
    ONBOARDED
  }

  "The Details step's live check. Each half is null when that contact was not asked about or is free to book with."
  type EarnMeetingContactCheck {
    email_block: EarnMeetingContactBlock
    phone_block: EarnMeetingContactBlock
  }

  extend type Query {
    "Public. Asked while the website's Details step is typed: may this email / WhatsApp number book this kind of call? A hint for the form; bookEarnMeeting checks again."
    earnMeetingContactCheck(kind: SurveyKind!, email: String, phone_extension: String, phone_number: String): EarnMeetingContactCheck!
  }

  extend type Mutation {
    "Public, captcha-gated when signed out. Emails a 6-digit code before an Earn with Duncit meeting is booked."
    requestEarnMeetingEmailOtp(input: EarnMeetingEmailOtpInput!): EarnMeetingOtpRequest!
    "Public. Checks the emailed code and returns the proof bookEarnMeeting spends."
    verifyEarnMeetingEmailOtp(input: EarnMeetingEmailVerifyInput!): EarnMeetingEmailProof!
    "Public. Books an onboarding meeting from the Earn with Duncit website — for the account holding the proved email, a new account (create_account), or as a guest."
    bookEarnMeeting(input: BookEarnMeetingInput!): EarnMeetingBooking!
  }
`;
