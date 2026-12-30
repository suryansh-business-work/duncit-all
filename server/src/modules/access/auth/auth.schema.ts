import gql from 'graphql-tag';

export const authTypeDefs = gql`
  type AuthPayload {
    token: String!
    user: User!
  }

  """
  A signup names ONE way to reach the account: an email with a password, or a
  WhatsApp number that answered a code (phone_number, phone_extension and
  whatsapp_token together). Older builds send both, which is still accepted.
  """
  input RegisterInput {
    first_name: String!
    last_name: String
    "Required, with password, when no WhatsApp proof is sent."
    email: String
    """
    The account's phone number — digits only, without the dial code.

    Unique: it is the second way an account is identified, so a number already
    registered fails the signup instead of creating a second person behind the
    same phone.
    """
    phone_number: String
    "The dial code the number belongs to, such as +91. Chosen from a list."
    phone_extension: String
    """
    Whether the WhatsApp number above is ALSO the account's mobile number.

    The form asks for one number, because one number is what most people have.
    Ticked, it is written to the profile phone as well; unticked, the profile
    phone is left blank on purpose — the person has said the two differ, and
    filing the WhatsApp number as their mobile would put a number they never
    gave us on their account. Either way the number is recorded as the WhatsApp
    one, which is what the verification step proves.
    """
    whatsapp_is_mobile: Boolean = true
    """
    The proof that the number above answered, from verifySignupWhatsAppOtp.

    Required whenever a number is sent. Signup does not record a number nobody
    has replied on — that is why the code is asked for before this mutation
    rather than on a screen after it, which anything could leave.
    """
    whatsapp_token: String
    "Required, with email, when no WhatsApp proof is sent."
    password: String
    "Date of birth. Optional — the age tick below is what signup needs; a birthday given here must clear the minimum age."
    dob: String
    """
    The signup form's "I confirm I'm 18 or older" tick (18 being Admin's
    minimum joining age). Required when no date of birth is sent; a birthday,
    when there is one, is checked against the same age instead. Builds that
    predate the tick always send a birthday, so they never need it.
    """
    age_confirmed: Boolean = false
    city: String
    zone: String
    """
    A friend's referral code. Optional, and checked before the account is
    created: a code that does not exist fails the signup rather than quietly
    costing both sides their coins.
    """
    referral_code: String
    """
    Every policy the person ticked in the acceptance dialog.

    Re-verified server-side against \`signupPolicies\` before the account is
    created — the tick boxes shape the form, they cannot stop a hand-rolled
    mutation. A list that does not cover the required set fails the signup.
    """
    accepted_policy_ids: [ID!]
    "Which app they accepted in. Recorded on every acceptance row."
    accepted_policy_surface: PolicyAcceptanceSurface = UNKNOWN
    "The signup form's marketing box. Marketing email and WhatsApp start OFF unless it is ticked (GDPR opt-in)."
    marketing_opt_in: Boolean = false
  }

  input LoginInput {
    """
    Which of the two the password is being proved against. Defaults to EMAIL, so
    every portal and shipped app build that posts a bare email + password keeps
    working untouched.
    """
    channel: PasswordResetChannel = EMAIL
    "Required when channel is EMAIL."
    email: String
    "Required, with the extension, when channel is PHONE."
    phone_extension: String
    phone_number: String
    password: String!
    portal_key: String
  }

  input ResetPasswordInput {
    email: String!
    otp: String!
    new_password: String!
  }

  "Where a forgotten-password code is sent."
  enum PasswordResetChannel {
    EMAIL
    "WhatsApp, on the number the account signed up with or added later."
    PHONE
  }

  """
  Which account is recovering, and where its code should go.

  The fields the chosen channel does not use are ignored rather than required —
  one input rather than two mutations, because everything after this step is the
  same either way.
  """
  input PasswordResetLookupInput {
    channel: PasswordResetChannel!
    "EMAIL only."
    email: String
    "PHONE only — the dial code, e.g. +91."
    phone_extension: String
    "PHONE only — digits, without the dial code."
    phone_number: String
  }

  input VerifyPasswordResetCodeInput {
    channel: PasswordResetChannel!
    email: String
    phone_extension: String
    phone_number: String
    otp: String!
  }

  input CompletePasswordResetInput {
    "The one-shot grant verifyPasswordResetCode handed back."
    reset_token: String!
    new_password: String!
  }

  type PasswordResetRequestResult {
    ok: Boolean!
    """
    False when there is no account with these details, or the account signs in
    with Google and has no password to reset. No code is sent in either case.
    """
    registered: Boolean!
    channel: PasswordResetChannel!
    "ISO instant the code stops working. Null when nothing was sent."
    expires_at: String
    "Seconds to wait before another code can be asked for."
    resend_after_seconds: Int!
    "How long the code lasts, so no screen hard-codes the rule."
    expires_in_minutes: Int!
    """
    Whether a medium actually carried the code out of the building.

    Separate from registered, which only says an account was found. A mailbox
    that receives its codes on another channel, a switched-off template and an
    address every mail server refused are all a real account whose code never
    arrives — and a screen that says to check your email for those leaves the
    person with nothing to do. False means show the failure, not the code box.
    """
    sent: Boolean!
    """
    The code itself, echoed back ONLY while no medium could really carry it.
    Null the moment a real transport handles the send.
    """
    test_code: String
  }

  type PasswordResetVerifyResult {
    ok: Boolean!
    """
    A single-use grant, valid for what is left of the code's own life. It is
    what the last step spends — the code is never sent again.
    """
    reset_token: String!
  }

  """
  Continue with OTP — signing in with a one-time code instead of a password.

  Its own input rather than PasswordResetLookupInput, so a client document
  reads as the door it opens; the fields and the channels are the same ones.
  """
  input RequestLoginOtpInput {
    channel: PasswordResetChannel!
    "EMAIL only."
    email: String
    "PHONE only — the dial code, e.g. +91."
    phone_extension: String
    "PHONE only — digits, without the dial code."
    phone_number: String
  }

  input LoginWithOtpInput {
    channel: PasswordResetChannel!
    email: String
    phone_extension: String
    phone_number: String
    otp: String!
  }

  """
  Step one of setting the account password.

  current_password is OPTIONAL because a Google-signup account has none: there
  is nothing to prove and nothing to change, so that account creates its first
  password with the emailed code alone. An account that already has a password
  must still send the right one — the server decides, because the hash is
  select:false and only it can see whether one exists.
  """
  input RequestPasswordChangeInput {
    current_password: String
  }

  input ChangePasswordInput {
    otp: String!
    new_password: String!
  }

  input GoogleAuthInput {
    id_token: String!
    portal_key: String
  }

  input GoogleSignupInput {
    id_token: String!
    """
    A WhatsApp number, optional: Google already proved an address, so the
    account can be reached without one. When any of the three is sent, all
    three are required, and the proof is checked as on the email door.
    """
    phone_number: String
    "The number's country code, e.g. +91."
    phone_extension: String
    "Whether that number is ALSO the account's mobile number. Same tick box."
    whatsapp_is_mobile: Boolean = true
    "From verifySignupWhatsAppOtp. Spent here, once."
    whatsapp_token: String
    """
    Date of birth. Optional, as on the email door: a Google credential carries
    no birthday, so the client asks for the age tick on the same step as the
    number and offers the birthday beside it.
    """
    dob: String
    """
    The signup form's "I confirm I'm 18 or older" tick (18 being Admin's
    minimum joining age). Required when no date of birth is sent; a birthday,
    when there is one, is checked against the same age instead. Builds that
    predate the tick always send a birthday, so they never need it.
    """
    age_confirmed: Boolean = false
    city: String
    zone: String
    """
    Every policy the person ticked in the acceptance dialog.

    This mutation is new-account-only, so the SAME dialog runs after Google
    returns its id_token and the mutation is only called once everything is
    accepted — no second route, no post-signup screen. Re-verified here too.
    """
    accepted_policy_ids: [ID!]
    "Which app they accepted in. Recorded on every acceptance row."
    accepted_policy_surface: PolicyAcceptanceSurface = UNKNOWN
    "The signup form's marketing box. Marketing email and WhatsApp start OFF unless it is ticked (GDPR opt-in)."
    marketing_opt_in: Boolean = false
  }

  "An Apple id_token, from the iOS app's native sheet or the web flow."
  input AppleAuthInput {
    id_token: String!
    portal_key: String
  }

  """
  The Apple door's signup: the Google door's fields, plus the name.

  Apple never puts the name in its token. It hands it to the client once, on
  the first authorisation, and the client sends it here — or asks for it, when
  Apple had already shared it on an earlier attempt that never became an account.
  """
  input AppleSignupInput {
    id_token: String!
    first_name: String!
    last_name: String
    "Optional, with its code and proof, exactly as on the Google door."
    phone_number: String
    phone_extension: String
    whatsapp_is_mobile: Boolean = true
    whatsapp_token: String
    "Optional, as on the other doors."
    dob: String
    """
    The signup form's "I confirm I'm 18 or older" tick (18 being Admin's
    minimum joining age). Required when no date of birth is sent; a birthday,
    when there is one, is checked against the same age instead. Builds that
    predate the tick always send a birthday, so they never need it.
    """
    age_confirmed: Boolean = false
    city: String
    zone: String
    accepted_policy_ids: [ID!]
    accepted_policy_surface: PolicyAcceptanceSurface = UNKNOWN
    "The signup form's marketing box. Marketing email and WhatsApp start OFF unless it is ticked (GDPR opt-in)."
    marketing_opt_in: Boolean = false
  }

  "The Google account currently linked to a Duncit account."
  type ConnectedGoogleAccount {
    "The Gmail address the user is prompted with. Falls back to the account email for accounts created by Google signup, which predate the stored field."
    google_email: String!
    "ISO timestamp of when the link was granted. Null for Google-signup accounts linked before this was recorded."
    linked_at: String
  }

  "One successful sign-in, shown under Profile > Login activity."
  type LoginActivity {
    id: ID!
    "ISO timestamp of the sign-in."
    signed_in_at: String!
    "How it was made (EMAIL, OTP, GOOGLE or APPLE)."
    provider: String
    ip: String
    "Approximate place from an offline geo-IP lookup — null when unknown."
    city: String
    region: String
    "ISO country code."
    country: String
    browser: String
    os: String
    "MOBILE, TABLET, DESKTOP, BOT or UNKNOWN."
    device_type: String
    "The client it was made on (NATIVE, MWEB, PORTAL…)."
    surface: String
    "The site or console it was made on, e.g. admin.duncit.com."
    origin_host: String
  }

  type LoginActivityHistory {
    "How many days a sign-in is kept before it is removed."
    retention_days: Int!
    entries: [LoginActivity!]!
  }

  """
  What a user can currently sign in with.

  has_password is what makes Google safe to disconnect: an account with no
  password has Google as its ONLY way in, so unlinking would lock the user out.
  """
  type ConnectedAccounts {
    email: String
    has_password: Boolean!
    google: ConnectedGoogleAccount
    "ISO timestamp of the last password change or reset. Null when it was never changed."
    password_changed_at: String
    "ISO timestamp of the last successful sign-in."
    last_login_at: String
    "How that sign-in was made (EMAIL, OTP, GOOGLE or APPLE)."
    last_login_provider: String
    "Whether console sign-ins also ask for a code from an authenticator app."
    two_factor_enabled: Boolean!
    "ISO timestamp the authenticator app was turned on. Null while it is off."
    two_factor_enabled_at: String
    "Recovery codes not yet used. 0 while the authenticator app is off."
    two_factor_recovery_codes_left: Int!
  }

  """
  Setting up an authenticator app: the shared secret, as a QR code to scan and
  as text to type in. Nothing changes about how the account signs in until
  enableTwoFactor proves the app holds it.
  """
  type TwoFactorSetup {
    "Base32 — what an app asks for when the QR code cannot be scanned."
    secret: String!
    otpauth_url: String!
    "A PNG data URL of otpauth_url, ready for an <img>."
    qr_code_data_url: String!
  }

  type TwoFactorEnableResult {
    """
    One-time codes that stand in for the app if the phone is lost. Shown THIS
    ONCE — only their hashes are kept.
    """
    recovery_codes: [String!]!
    accounts: ConnectedAccounts!
  }

  input TwoFactorLoginInput {
    "The challenge_token a console sign-in's TWO_FACTOR_REQUIRED error carried."
    challenge_token: String!
    "Six digits from the authenticator app, or one recovery code."
    code: String!
  }

  type SeedAdminResult {
    created: Boolean!
    emailed: Boolean!
    email: String!
  }

  type OtpRequestResult {
    ok: Boolean!
    dev_otp: String
    "ISO instant the code stops working. Null when no new code was issued."
    expires_at: String
    "Seconds to wait before another code can be requested. Grows with each code asked for in a row."
    resend_after_seconds: Int
    "Password-reset only: false when the email is not a registered account (no OTP is sent)."
    registered: Boolean
  }

  input PortalLoginOtpRequestInput {
    email: String!
    "The console being signed in to. The code only works for this one."
    portal_key: String
  }

  input PortalLoginOtpInput {
    email: String!
    otp: String!
    portal_key: String
  }

  "The federated sign-in doors."
  enum SocialAuthProvider {
    GOOGLE
    APPLE
  }

  input SocialSignupStatusInput {
    provider: SocialAuthProvider!
    id_token: String!
  }

  "What the signup door learns about a provider credential before it asks anything."
  type SocialSignupStatus {
    "A Duncit account already answers to this identity, or to the address it verified."
    exists: Boolean!
    "The address the provider verified — the caller's own, echoed so the client can name it."
    email: String!
  }

  extend type Query {
    """
    Auth-required: what the signed-in account can sign in with.

    Reads the password hash's PRESENCE (it is select:false, so the generic
    user mapper cannot see it) which is why this is its own query rather than a
    field on User.
    """
    myConnectedAccounts: ConnectedAccounts!
    "The signed-in member's own recent sign-ins, newest first (default 50, at most 100)."
    myLoginActivity(limit: Int): LoginActivityHistory!
    """
    Public: is this Google/Apple person already on Duncit?

    Asked by the signup door the moment the provider returns, so an existing
    account is offered "log in" before a WhatsApp code is ever sent — instead
    of signupWithGoogle/signupWithApple refusing it after the code is spent.
    Writes nothing and opens no session. Discloses nothing either: it only
    answers about the identity in a token the caller supplied and the provider
    verified. A hint, not the gate — signup still refuses a taken identity.
    """
    socialSignupStatus(input: SocialSignupStatusInput!): SocialSignupStatus!
  }

  extend type Mutation {
    register(input: RegisterInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    """
    Email a sign-in code for a console.

    Answers the same way whatever happens, on purpose: an account that does not
    exist, one that is not active and one with no role for this portal are all
    reported as sent. Told apart, this mutation would be a directory of who
    works here and what they can reach.
    """
    requestPortalLoginOtp(input: PortalLoginOtpRequestInput!): OtpRequestResult!
    "Trade a correct code for the same session a password would have produced."
    loginWithPortalOtp(input: PortalLoginOtpInput!): AuthPayload!
    """
    Sign in with a Google credential.

    Two refusals carry an "email" extension holding the address Google just
    verified, because both are offers rather than dead ends and the client
    names the account in each: EMAIL_LOGIN_REQUIRED, which offers the link
    below, and GOOGLE_ACCOUNT_NOT_FOUND, which offers signup and carries this
    same id_token — unspent — into signupWithGoogle. Echoing it discloses
    nothing: the caller supplied the token it was read out of.
    """
    loginWithGoogle(input: GoogleAuthInput!): AuthPayload!
    """
    Grant Google sign-in to an existing email/password account, then sign in.

    This is the "allow" half of the consent step loginWithGoogle triggers with
    EMAIL_LOGIN_REQUIRED. Deliberately UNAUTHENTICATED: the caller has just
    proved control of the Google account, and verifyGoogleIdToken refuses a
    token whose email Google has not verified — so a verified address matching
    an account IS the proof. The password is never touched; the account keeps
    both ways in.
    """
    linkGoogleAccount(input: GoogleAuthInput!): AuthPayload!
    signupWithGoogle(input: GoogleSignupInput!): AuthPayload!
    "Auth-required: link a Google account from Profile > Connected Accounts."
    connectGoogleAccount(input: GoogleAuthInput!): ConnectedAccounts!
    """
    Auth-required: unlink the Google account.

    Refused when the account has no password — Google would be the only way in,
    and unlinking it would lock the user out of their own account.
    """
    disconnectGoogleAccount: ConnectedAccounts!
    """
    Sign in with an Apple credential — from the iOS app's native sheet, or the
    web flow mWeb and the Android app use.

    Answers exactly as loginWithGoogle does, with APPLE_ACCOUNT_NOT_FOUND in
    place of GOOGLE_ACCOUNT_NOT_FOUND: that one offers signup and carries this
    same id_token — unspent — into signupWithApple.
    """
    loginWithApple(input: AppleAuthInput!): AuthPayload!
    """
    Grant Apple sign-in to an existing email/password account, then sign in —
    the "allow" half of the consent step loginWithApple triggers with
    EMAIL_LOGIN_REQUIRED. Unauthenticated for the same reason as
    linkGoogleAccount: a verified Apple address matching the account IS the proof.
    """
    linkAppleAccount(input: AppleAuthInput!): AuthPayload!
    signupWithApple(input: AppleSignupInput!): AuthPayload!
    """
    Continue with OTP, step one: send a sign-in code to the chosen channel.

    Answers exactly as the recovery request does — registered: false when no
    account holds these details, and no code is sent then. Unlike recovery, an
    account with no password may still ask: a code proves the mailbox or the
    number, which is as authenticated as that account ever is.
    """
    requestLoginOtp(input: RequestLoginOtpInput!): PasswordResetRequestResult!
    """
    Continue with OTP, step two: trade a correct code for the same session a
    password would have produced. Single-use, expires with the challenge, and a
    wrong code costs an attempt.
    """
    loginWithOtp(input: LoginWithOtpInput!): AuthPayload!
    """
    Step one of forgotten-password recovery: send a code to the chosen channel.

    Replaces requestPasswordResetOtp, which is email-only and stays for app
    builds already on people's phones.
    """
    requestPasswordResetCode(input: PasswordResetLookupInput!): PasswordResetRequestResult!
    """
    Step two: prove the code and get the grant that sets the password.

    Its own step so a wrong code is reported before anybody types a new password
    twice. The code is single-use, expires with the challenge, and a wrong one
    costs an attempt.
    """
    verifyPasswordResetCode(input: VerifyPasswordResetCodeInput!): PasswordResetVerifyResult!
    """
    Step three: spend the grant and set the new password.

    Refuses a password the account already holds, and ends every session opened
    before it — the flow exists because somebody else may hold the old one.
    """
    completePasswordReset(input: CompletePasswordResetInput!): Boolean!
    "Deprecated: email-only step one. Use requestPasswordResetCode."
    requestPasswordResetOtp(email: String!): OtpRequestResult!
    "Deprecated: code + new password in one call. Use completePasswordReset."
    resetPasswordWithOtp(input: ResetPasswordInput!): Boolean!
    "Auth-required: verify the current password (when the account has one) and email a confirmation OTP."
    requestPasswordChangeOtp(input: RequestPasswordChangeInput!): OtpRequestResult!
    "Auth-required: confirm the OTP and set the new password."
    changePasswordWithOtp(input: ChangePasswordInput!): Boolean!
    """
    Auth-required: email a confirmation code before asking to be deleted.

    The code is spent by submitAccountDeletionRequest, which FILES a request
    for the Tech portal rather than deleting anything — see the accountDeletion
    module. Nothing in this module deletes an account any more.
    """
    requestAccountDeletionOtp: OtpRequestResult!
    """
    Auth-required: end every session this account has open, this one included.

    Seals the account the same way a password reset does — every token issued
    before now stops being accepted on any device — so the caller signs in
    again afterwards.
    """
    signOutEverywhere: Boolean!
    """
    Auth-required: start setting up an authenticator app. Refused (CONFLICT)
    while one is already on; asking again replaces an unfinished setup.
    """
    startTwoFactorSetup: TwoFactorSetup!
    "Auth-required: prove the scan with a code from the app, and turn it on."
    enableTwoFactor(code: String!): TwoFactorEnableResult!
    """
    Auth-required: turn the authenticator app off. Needs a current code (or a
    recovery code), so a session left open somewhere cannot remove it.
    """
    disableTwoFactor(code: String!): ConnectedAccounts!
    """
    The second step of a console sign-in.

    A console sign-in (one that names a portal_key) on an account with an
    authenticator app on answers with a TWO_FACTOR_REQUIRED error instead of a
    session; its extensions carry challenge_token and expires_in_seconds. Trade
    them back here with the code for the session the first step held back.
    Five wrong codes lock this step for fifteen minutes (TOO_MANY_REQUESTS); an
    expired challenge is TWO_FACTOR_CHALLENGE_EXPIRED — sign in again.
    """
    completeTwoFactorLogin(input: TwoFactorLoginInput!): AuthPayload!
    seedSuperAdmin: SeedAdminResult!
  }
`;
