/// <reference types="cypress" />
import { expectNoTestCode, fill, savedToken, sendAndReadCode, sendCode, wrongCode } from '../support/account-steps';
import { minSignupAge } from '../support/dob';
import { openContactChange, openEditProfile, savePhoneNumber } from '../support/profile-steps';
import { runAccount } from '../support/run-account';
import {
  SIGNUP_NAME,
  fillSignup,
  finishInterestSurvey,
  googleButton,
  openSignup,
  signupSubmit,
} from '../support/signup-steps';

/**
 * 01 — Join Duncit, live (stage SIGNUP).
 *
 * The validations come first and never create anything; then the run account is
 * created by email — every later spec signs in with its password — and its
 * WhatsApp and mobile number are added from the profile. Codes are read from the
 * OTP testing API — the screen never shows one.
 */

const REFERRAL_CODE = 'DUN-A1B2C3';

/** One box, one bad value, the sentence under it. */
interface Refusal {
  title: string;
  box: 'name' | 'identifier' | 'password';
  value: string;
  message: string;
}

const REFUSALS: Refusal[] = [
  {
    title: 'SU-03 a name with digits is refused',
    box: 'name',
    value: 'R2D2',
    message: 'Name can use letters, spaces, apostrophes and periods only',
  },
  { title: 'SU-04 a one-letter name is refused', box: 'name', value: 'R', message: 'Name must be at least 2 characters' },
  {
    title: 'SU-05 a WhatsApp number that is too short is refused',
    box: 'identifier',
    value: '12345',
    message: 'Enter a phone number — digits only, 6 to 15',
  },
  {
    title: 'SU-08 an incomplete email is refused',
    box: 'identifier',
    value: 'riya@',
    message: 'Enter a valid email or mobile number',
  },
];

/** Press the button once the policies have arrived and it can be pressed. */
function pressSubmit(): void {
  signupSubmit().should('be.enabled').click();
}

describe('01 Sign up', () => {
  const account = runAccount();
  const phoneTarget = { phone: account.phone };

  describe('the one screen — refusals that create nothing', () => {
    it('SU-01 signed out, /register offers Create account, Google and Log in', () => {
      openSignup();
      signupSubmit().should('contain.text', 'Create account');
      googleButton().should('exist');
      cy.byTestId('signup-screen').should('contain.text', 'Have an account?');
      cy.byTestId('go-login').should('have.text', 'Log in').and('have.attr', 'href', '/login');
    });

    it('SU-02 an empty form asks for the name, the number or email and the tick', () => {
      minSignupAge().then((minAge) => {
        openSignup();
        pressSubmit();
        cy.byTestId('name-message').should('have.text', 'Name is required');
        cy.byTestId('identifier-message').should('have.text', 'Enter your mobile number or email');
        cy.byTestId('register-form').should(
          'contain.text',
          `Confirm you’re ${minAge} or older and accept the policies`,
        );
      });
    });

    REFUSALS.forEach(({ title, box, value, message }) => {
      it(title, () => {
        openSignup();
        cy.byTestId(`field-${box}`).type(value);
        pressSubmit();
        cy.byTestId(`${box}-message`).should('have.text', message);
      });
    });

    it('SU-06 a referral code of the wrong shape is refused', () => {
      openSignup();
      cy.byTestId('signup-have-referral').click();
      cy.byTestId('field-referralCode').type('abc');
      pressSubmit();
      cy.byTestId('referralCode-error').should('have.text', 'Enter a code like DUN-XXXXXX');
    });

    it('SU-07 a referral link arrives with its code filled in', () => {
      openSignup(`/register?ref=${REFERRAL_CODE}`);
      cy.byTestId('field-referralCode').should('have.value', REFERRAL_CODE);
    });

    it('SU-09 an address asks for a password of eight characters', () => {
      openSignup();
      fill('field-name', SIGNUP_NAME);
      fill('field-identifier', account.email);
      fill('field-password', 'short', { log: false });
      pressSubmit();
      cy.byTestId('password-message').should('have.text', 'Min 8 characters');
    });

    it('SU-10 a number asks no password, and offers the code on WhatsApp', () => {
      openSignup();
      cy.byTestId('field-identifier').type(account.phone);
      cy.byTestId('field-password').should('not.exist');
      signupSubmit().should('contain.text', 'Send code on WhatsApp');
    });

    it('SU-11 See all opens the policies, and Close leaves the tick as it was', () => {
      openSignup();
      cy.byTestId('signup-see-policies').click();
      cy.byTestId('policy-sheet').should('be.visible');
      cy.byTestId('policy-sheet-close').click();
      cy.byTestId('policy-sheet').should('not.exist');
      cy.byTestId('signup-consent').should('not.be.checked');
    });

    it('SU-12 a number gets the code step: no test code, a wrong code refused, Edit keeps the answers', () => {
      openSignup();
      fillSignup(SIGNUP_NAME, account.phone);
      sendAndReadCode('WHATSAPP_SIGNUP', phoneTarget, 'RequestSignupWhatsAppOtp', pressSubmit).then((code) => {
        cy.byTestId('signup-screen').should(
          'contain.text',
          `Enter the code we sent to +91 ${account.phone} on WhatsApp.`,
        );
        expectNoTestCode('otp-test-code');
        cy.byTestId('otp-resend').should('be.disabled').invoke('text').should('match', /^Resend in \d+s$/);
        sendCode('VerifySignupWhatsAppOtp', () => {
          fill('field-otp', wrongCode(code));
        });
      });
      cy.byTestId('otp-error').should('contain.text', 'Incorrect code — 4 attempts left');
      cy.byTestId('signup-edit-number').click();
      cy.byTestId('field-name').should('have.value', SIGNUP_NAME);
      cy.byTestId('field-identifier').should('have.value', account.phone);
      savedToken().should('be.null');
    });
  });

  // One page from SU-15 to SU-16: each scenario picks up where the last one left.
  describe('creating the run account', { testIsolation: false }, () => {
    it('SU-15 an email, a password and the tick create the account and ask to verify the address', () => {
      openSignup();
      fillSignup(SIGNUP_NAME, account.email, account.password('SIGNUP'));
      cy.interceptOperation('Register');
      pressSubmit();
      cy.wait('@Register');
      cy.location('pathname').should('eq', '/signup-survey');
      savedToken().should('be.a', 'string').and('not.be.empty');
      cy.byTestId('verify-email-notice').should('contain.text', account.email.toLowerCase());
    });

    it('SU-16 the survey needs three interests, then lands on Home', () => {
      finishInterestSurvey();
    });
  });

  describe('with the account created', () => {
    beforeEach(() => {
      cy.apiLogin(account.email, account.password('SIGNUP'));
    });

    it('SU-17 the WhatsApp number, proved by its code, and the mobile number are added from the profile', () => {
      openEditProfile();
      openContactChange('WHATSAPP');
      fill('field-number', account.phone);
      sendAndReadCode('WHATSAPP_CHANGE', phoneTarget, 'RequestContactPhoneChangeOtp', () => {
        cy.byTestId('contact-change-send').should('be.enabled').click();
      }).then((code) => {
        sendCode('ConfirmContactPhoneChange', () => {
          fill('field-otp', code);
          cy.byTestId('contact-change-verify').should('be.enabled').click();
        });
      });
      cy.byTestId('change-contact-sheet').should('not.exist');
      cy.byTestId('contact-change-WHATSAPP-value').should('contain.text', account.phone);
      savePhoneNumber(account.phone);
      cy.byTestId('contact-change-PHONE-value').should('contain.text', `+91 ${account.phone}`);
    });

    it('SU-20 signed in, /register goes to Home', () => {
      cy.visitApp('/register');
      cy.location('pathname').should('eq', '/');
    });

    it('SU-21 its email is refused and the button stays disabled', () => {
      openSignup();
      cy.byTestId('field-identifier').type(account.email);
      cy.byTestId('identifier-message').should(
        'have.text',
        'This email is already registered. Log in instead, or use a different email.',
      );
      signupSubmit().should('be.disabled');
    });

    it('SU-22 its WhatsApp number is refused the same way', () => {
      openSignup();
      cy.byTestId('field-identifier').type(account.phone);
      cy.byTestId('identifier-message').should(
        'have.text',
        'This number is already registered. Log in instead, or use a different number.',
      );
      signupSubmit().should('be.disabled');
    });
  });
});
