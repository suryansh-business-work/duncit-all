import {
  registerSchema,
  googleSignupSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  requestPasswordChangeSchema,
  changePasswordSchema,
} from '../../auth.validator';

/**
 * Both signup doors ask for the same thing, and the reason is the point of
 * these tests: an account is identified by its number as well as its email, so
 * neither door may create one for a number nobody has answered on. Which door
 * somebody came through cannot decide whether their number was verified.
 */
describe('auth validators — the signup contract', () => {
  /** A payload that satisfies the email door, minus whatever a case removes. */
  const registration = {
    first_name: 'Riya',
    email: 'riya@duncit.com',
    password: 'StrongPass123',
    dob: new Date('1995-01-01'),
    phone_number: '9876543210',
    phone_extension: '+91',
    whatsapp_token: 'wa-proof-token-value',
  };

  it('accepts a verified number and leaves last_name optional', async () => {
    const value = await registerSchema.parseAsync(registration);
    expect(value.first_name).toBe('Riya');
    expect(value.phone_number).toBe('9876543210');
    expect(value.last_name).toBeUndefined();
    // The number is taken as the mobile number too unless the tick box says not.
    expect(value.whatsapp_is_mobile).toBe(true);
  });

  it('accepts an email and password with no number at all', async () => {
    const { phone_number, phone_extension, whatsapp_token, ...emailOnly } = registration;
    const value = await registerSchema.parseAsync(emailOnly);
    expect(value).toMatchObject({ email: 'riya@duncit.com' });
    expect(value.phone_number).toBeUndefined();
  });

  it('accepts a proved number with no email or password', async () => {
    const { email, password, ...phoneOnly } = registration;
    const value = await registerSchema.parseAsync(phoneOnly);
    expect(value).toMatchObject({ phone_number: '9876543210', whatsapp_token: 'wa-proof-token-value' });
    expect(value.email).toBeUndefined();
  });

  it('refuses a signup with no way to reach the person', async () => {
    await expect(registerSchema.parseAsync({ first_name: 'Riya', age_confirmed: true })).rejects.toThrow(
      /email/i
    );
  });

  it('asks for a password whenever the email is the only way in', async () => {
    await expect(
      registerSchema.parseAsync({ first_name: 'Riya', email: 'riya@duncit.com' })
    ).rejects.toThrow(/password/i);
  });

  it('refuses a short password and a malformed email on the phone door too', async () => {
    await expect(registerSchema.parseAsync({ ...registration, password: 'short' })).rejects.toThrow();
    await expect(registerSchema.parseAsync({ ...registration, email: 'not-an-email' })).rejects.toThrow();
  });

  it('still requires first_name, email and password', async () => {
    await expect(
      registerSchema.parseAsync({ email: 'x@duncit.com', password: 'StrongPass123' })
    ).rejects.toThrow();
  });

  // Any part of a number means the whole proved number is owed.
  it('refuses a proof sent without the number it proved', async () => {
    const { phone_number, ...withoutPhone } = registration;
    await expect(registerSchema.parseAsync(withoutPhone)).rejects.toThrow();
  });

  it('refuses a registration whose number was never answered on', async () => {
    const { whatsapp_token, ...unproven } = registration;
    await expect(registerSchema.parseAsync(unproven)).rejects.toThrow(/whatsapp_token/i);
  });

  it('rejects a phone number that is not one', async () => {
    await expect(
      registerSchema.parseAsync({ ...registration, phone_number: 'abc' }),
    ).rejects.toThrow(/invalid phone/i);
  });

  it('takes a number, its proof and a birthday on the Google door', async () => {
    const value = await googleSignupSchema.parseAsync({
      id_token: 'a'.repeat(24),
      phone_number: '9876543210',
      phone_extension: '+91',
      whatsapp_token: 'wa-proof-token-value',
      dob: '2000-04-11',
    });
    expect(value.id_token).toHaveLength(24);
    expect(value.phone_number).toBe('9876543210');
    // A Date, not the exact instant: the bare date is read in the RUNNER's
    // zone, so pinning the timestamp would pass in UTC and fail in IST.
    expect(value.dob).toBeInstanceOf(Date);
    expect((value.dob as Date).getFullYear()).toBe(2000);
  });

  /*
    The birthday is optional on every door (App Store 5.1.1): the shape check
    lets it be left out, and the resolver's age gate asks for the "I confirm
    I'm 18 or older" tick in its place.
  */
  it('lets either door leave the date of birth out', async () => {
    const google = await googleSignupSchema.parseAsync({
      id_token: 'a'.repeat(24),
      phone_number: '9876543210',
      phone_extension: '+91',
      whatsapp_token: 'wa-proof-token-value',
    });
    expect(google.dob).toBeUndefined();
    const { dob, ...withoutDob } = registration;
    expect((await registerSchema.parseAsync(withoutDob)).dob).toBeUndefined();
    expect((await registerSchema.parseAsync({ ...withoutDob, dob: null })).dob).toBeNull();
  });

  it('still refuses a date of birth that is not a past date', async () => {
    await expect(
      registerSchema.parseAsync({ ...registration, dob: new Date(Date.now() + 86_400_000 * 30) }),
    ).rejects.toThrow(/past/i);
    await expect(registerSchema.parseAsync({ ...registration, dob: 'not a date' })).rejects.toThrow();
  });

  it('takes a Google signup on the credential alone, and refuses half a number', async () => {
    // The credential alone is a whole signup; half a number is not.
    await expect(googleSignupSchema.parseAsync({ id_token: 'a'.repeat(24) })).resolves.toMatchObject({
      whatsapp_is_mobile: true,
    });
    await expect(
      googleSignupSchema.parseAsync({ id_token: 'a'.repeat(24), phone_number: '9000000001' })
    ).rejects.toThrow();
    await expect(googleSignupSchema.parseAsync({})).rejects.toThrow();
  });

  it('requestPasswordResetSchema requires a valid email', async () => {
    await expect(
      requestPasswordResetSchema.parseAsync({ email: 'riya@duncit.com' }),
    ).resolves.toMatchObject({ email: 'riya@duncit.com' });
    await expect(requestPasswordResetSchema.parseAsync({ email: 'nope' })).rejects.toThrow();
    await expect(requestPasswordResetSchema.parseAsync({})).rejects.toThrow();
  });

  it('resetPasswordSchema requires email, a 6-digit OTP and an 8+ char password', async () => {
    await expect(
      resetPasswordSchema.parseAsync({
        email: 'riya@duncit.com',
        otp: '123456',
        new_password: 'StrongPass123',
      }),
    ).resolves.toMatchObject({ otp: '123456' });

    await expect(
      resetPasswordSchema.parseAsync({ email: 'riya@duncit.com', otp: '12', new_password: 'StrongPass123' }),
    ).rejects.toThrow(/6 digit/i);

    await expect(
      resetPasswordSchema.parseAsync({ email: 'riya@duncit.com', otp: '123456', new_password: 'short' }),
    ).rejects.toThrow();
  });

  /*
    The current password is optional on purpose, and only here. A Google-signup
    account has none to prove and this flow CREATES its first, so a required
    rule would lock those accounts out of ever setting one. What is NOT optional
    is the check itself: `requestPasswordChangeOtp` compares against the stored
    hash whenever one exists, so an account WITH a password still cannot skip it
    by omitting the field.
  */
  it('requestPasswordChangeSchema takes an 8+ char current_password, or none at all', async () => {
    await expect(
      requestPasswordChangeSchema.parseAsync({ current_password: 'StrongPass123' }),
    ).resolves.toMatchObject({ current_password: 'StrongPass123' });
    await expect(requestPasswordChangeSchema.parseAsync({ current_password: 'short' })).rejects.toThrow();
    await expect(requestPasswordChangeSchema.parseAsync({})).resolves.toBeTruthy();
  });

  it('changePasswordSchema requires a 6-digit OTP and an 8+ char new_password', async () => {
    await expect(
      changePasswordSchema.parseAsync({ otp: '123456', new_password: 'BrandNew123' }),
    ).resolves.toMatchObject({ otp: '123456' });
    await expect(
      changePasswordSchema.parseAsync({ otp: '12', new_password: 'BrandNew123' }),
    ).rejects.toThrow(/6 digit/i);
    await expect(
      changePasswordSchema.parseAsync({ otp: '123456', new_password: 'short' }),
    ).rejects.toThrow();
  });

});
