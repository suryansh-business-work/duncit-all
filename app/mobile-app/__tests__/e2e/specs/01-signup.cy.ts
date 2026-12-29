import { APP_TOKEN_KEY, INTRO_KEY } from '../support/commands';
import {
  expectDisabled,
  fill,
  minSignupAge,
  openAccount,
  openContact,
  openEditProfile,
  saveSurvey,
  tap,
  wrongCode,
} from '../support/flows';
import { runAccount } from '../support/run-account';

/**
 * 01 · Signup (SU). The first-visit slider, then validations with values that
 * never create anything, then the WhatsApp code step (left before the right
 * code, because an account with no address could not be purged), then the real
 * walk that creates the run account by email (password stage SIGNUP) and gives
 * it the run's number as its WhatsApp and phone number for the later specs.
 *
 * Native web: src/screens/IntroScreen, src/screens/SignupScreen + src/forms/signup.
 */
describe('Native · 01 signup', () => {
  const account = runAccount();
  const NAME = 'Riya Duncit';
  const DIAL_CODE = '+91';
  let minAge = 0;

  before(() => {
    minSignupAge().then((age) => {
      minAge = age;
    });
  });

  const openSignup = (): void => {
    cy.clearAuth();
    cy.visitApp('/signup');
    cy.byTestId('signup-screen').should('exist');
  };

  const consentChecked = (checked: boolean): void => {
    cy.byTestId('signup-consent').should('have.attr', 'aria-checked', String(checked));
  };

  const errorIs = (name: string, text: string): void => {
    cy.byTestId(`${name}-error`).should('have.text', text);
  };

  describe('the first visit', () => {
    const openIntro = (): void => {
      cy.clearAuth();
      cy.visitApp('/', { firstVisit: true });
      cy.byTestId('intro-screen').should('be.visible');
    };

    const seen = (): void => {
      cy.window().its('localStorage').invoke('getItem', INTRO_KEY).should('eq', '1');
    };

    it('SU-25 a first visit shows three slides, and Get started opens signup', () => {
      openIntro();
      cy.byTestId('intro-card').should('contain', 'Find pods near you');
      cy.byTestId('intro-dot-2').click();
      cy.byTestId('intro-card').should('contain', 'Your ticket, where you want it');
      tap('intro-start');
      cy.location('pathname').should('eq', '/signup');
      seen();
    });

    it('SU-26 Log in leaves the slider for /login', () => {
      openIntro();
      cy.byTestId('intro-login').should('have.text', 'Log in').click();
      cy.location('pathname').should('eq', '/login');
      seen();
    });
  });

  describe('validations', () => {
    beforeEach(openSignup);

    it('SU-01 signed out, /signup is one screen with an unticked consent and Google', () => {
      cy.location('pathname').should('eq', '/signup');
      cy.byTestId('signup-screen').should('contain', 'Join Duncit');
      cy.byTestId('field-name').should('be.visible');
      cy.byTestId('field-identifier').should('be.visible');
      cy.byTestId('field-password').should('not.exist');
      cy.byTestId('field-referralCode').should('not.exist');
      cy.byTestId('dob-open').should('not.exist');
      consentChecked(false);
      cy.byTestId('signup-consent').should('contain', `I’m ${minAge}+ and accept all policies`);
      cy.byTestId('signup-submit').should('contain', 'Create account');
      cy.byTestId('google-auth-button').should('be.visible');
      cy.byTestId('signup-screen').should('contain', 'Have an account?');
      cy.byTestId('go-login').should('have.text', 'Log in');
    });

    it('SU-02 submitting nothing asks for the name, the contact and the tick', () => {
      tap('signup-submit');
      errorIs('name', 'Name is required');
      errorIs('identifier', 'Enter your mobile number or email');
      errorIs('signup-consent', `Confirm you’re ${minAge} or older and accept the policies`);
    });

    it('SU-03 a name with digits is refused', () => {
      fill('field-name', 'R2D2');
      tap('signup-submit');
      errorIs('name', 'Name can use letters, spaces, apostrophes and periods only');
    });

    it('SU-04 a one-letter name is too short', () => {
      fill('field-name', 'R');
      tap('signup-submit');
      errorIs('name', 'Name must be at least 2 characters');
    });

    it('SU-06 a referral code in the wrong shape is refused', () => {
      tap('signup-have-referral');
      fill('field-referralCode', 'abc');
      tap('signup-submit');
      errorIs('referralCode', 'Enter a code like DUN-XXXXXX');
    });

    it('SU-08 a number brings the dial code and asks for no password', () => {
      fill('field-identifier', account.phone);
      cy.byTestId('dial-code').first().should('contain', DIAL_CODE);
      cy.byTestId('identifier-hint').should('have.text', 'We will send a code on WhatsApp');
      cy.byTestId('field-password').should('not.exist');
      cy.byTestId('signup-submit').should('contain', 'Send code on WhatsApp');
    });

    it('SU-09 a five-digit number is refused', () => {
      fill('field-identifier', '12345');
      tap('signup-submit');
      errorIs('identifier', 'Enter a phone number — digits only, 6 to 15');
    });

    it('SU-10 a half-typed email and a short password are refused', () => {
      fill('field-identifier', 'riya@');
      fill('field-password', 'short');
      tap('signup-submit');
      errorIs('identifier', 'Enter a valid email or mobile number');
      errorIs('password', 'Min 8 characters');
    });

    it('SU-13 a filled form with no tick creates nothing', () => {
      fill('field-name', NAME);
      fill('field-identifier', account.email);
      fill('field-password', account.password('SIGNUP'));
      tap('signup-submit');
      errorIs('signup-consent', `Confirm you’re ${minAge} or older and accept the policies`);
      cy.location('pathname').should('eq', '/signup');
      cy.window().its('localStorage').invoke('getItem', APP_TOKEN_KEY).should('be.null');
    });

    it('SU-14 See all lists the policies to read, and ticks nothing', () => {
      tap('signup-see-all');
      cy.byTestId('policy-list-sheet').should('be.visible').and('contain', 'Duncit policies');
      cy.byTestIdPrefix('policy-row-').should('have.length.at.least', 1);
      cy.byTestIdPrefix('policy-row-').first().click();
      cy.byTestId('policy-list-reader').should('exist');
      tap('policy-list-close');
      cy.byTestId('policy-list-sheet').should('not.exist');
      consentChecked(false);
    });
  });

  // One continuous walk: the code step only exists inside the page that reached
  // it, so these scenarios share the page rather than each reloading.
  describe('the WhatsApp code step', { testIsolation: false }, () => {
    let issuedBefore = '';

    it('SU-15 a number gets a WhatsApp code, named on screen, with no test code', () => {
      openSignup();
      fill('field-name', NAME);
      fill('field-identifier', account.phone);
      tap('signup-consent');
      consentChecked(true);
      // The code is sent the moment the step opens, so the baseline comes first.
      cy.lastOtpIssuedAt('WHATSAPP_SIGNUP', { phone: account.phone }).then((issuedAt) => {
        issuedBefore = issuedAt;
      });
      cy.interceptOperation('MobileRequestSignupWhatsAppOtp');
      tap('signup-submit');
      cy.wait('@MobileRequestSignupWhatsAppOtp');
      cy.byTestId('signup-screen').should('contain', 'Almost there');
      cy.byTestId('code-entry')
        .should('contain', 'OTP sent on WhatsApp')
        .and('contain', `Enter the code we sent to ${DIAL_CODE} ${account.phone} on WhatsApp.`);
      cy.byTestId('code-test').should('not.exist');
    });

    it('SU-16 a wrong code, sent on the sixth digit, says how many attempts are left', () => {
      cy.readOtp('WHATSAPP_SIGNUP', { phone: account.phone }, issuedBefore).then((code) => {
        cy.interceptOperation('MobileVerifySignupWhatsAppOtp');
        fill('field-otp', wrongCode(code));
        cy.wait('@MobileVerifySignupWhatsAppOtp');
      });
      errorIs('code', 'Incorrect code — 4 attempts left');
    });

    it('SU-17 Send again counts down and stays shut until another code may go out', () => {
      expectDisabled('code-resend');
      cy.byTestId('code-resend')
        .invoke('text')
        .should('match', /^Resend in \d+:\d{2}$/);
    });

    it('SU-18 Wrong number? Edit returns to the form as it was left', () => {
      tap('signup-edit-number');
      cy.byTestId('field-name').should('have.value', NAME);
      cy.byTestId('field-identifier').should('have.value', account.phone);
      consentChecked(true);
    });

    it('SU-19 the same form with an address and a password creates the account', () => {
      cy.interceptOperation('MobileSignupContactAvailability');
      fill('field-identifier', account.email);
      cy.wait('@MobileSignupContactAvailability');
      cy.byTestId('identifier-hint').should('have.text', 'This email is free to use');
      fill('field-password', account.password('SIGNUP'));
      cy.byTestId('signup-submit').should('contain', 'Create account');
      cy.interceptOperation('MobileRegister');
      tap('signup-submit');
      cy.wait('@MobileRegister');
      cy.byTestId('survey-screen').should('exist');
      cy.location('pathname').should('eq', '/survey');
      cy.byTestId('verify-email-notice').should('contain', account.email.toLowerCase());
      cy.window()
        .its('localStorage')
        .invoke('getItem', APP_TOKEN_KEY)
        .should('be.a', 'string')
        .and('not.be.empty');
    });

    it('SU-20 the survey needs three interests, then lands on Home', () => {
      cy.byTestIdPrefix('chip-').should('have.length.at.least', 3);
      cy.byTestIdPrefix('chip-').eq(0).click();
      cy.byTestIdPrefix('chip-').eq(1).click();
      cy.byTestIdPrefix('chip-').eq(1).should('have.attr', 'aria-checked', 'true');
      expectDisabled('survey-submit');
      cy.byTestId('survey-screen').should(
        'contain',
        'Pick at least 3 interests across categories to find your tribe.',
      );
      cy.byTestIdPrefix('chip-').eq(2).click();
      saveSurvey();
    });
  });

  // 02 signs in by number and 04 expects both rows filled, so the run's number
  // goes on the account here.
  describe('the account’s numbers', () => {
    beforeEach(() => {
      cy.apiLogin(account.email, account.password('SIGNUP'));
      openAccount();
      openEditProfile();
    });

    /** Type the run's number and wait for the check that must not call it taken. */
    const typeRunNumber = (): void => {
      cy.interceptOperation('MobileSignupContactAvailability');
      fill('field-number', account.phone);
      cy.wait('@MobileSignupContactAvailability');
    };

    it('SU-27 the WhatsApp number is added with the code sent to it', () => {
      openContact('WHATSAPP');
      typeRunNumber();
      cy.lastOtpIssuedAt('WHATSAPP_CHANGE', { phone: account.phone }).then((before) => {
        cy.interceptOperation('MobileRequestContactPhoneChangeOtp');
        tap('contact-change-send');
        cy.wait('@MobileRequestContactPhoneChangeOtp');
        cy.readOtp('WHATSAPP_CHANGE', { phone: account.phone }, before).then((code) => {
          fill('field-otp', code);
        });
      });
      cy.interceptOperation('MobileConfirmContactPhoneChange');
      tap('contact-change-verify');
      cy.wait('@MobileConfirmContactPhoneChange');
      cy.byTestId('change-contact-sheet').should('not.exist');
      cy.byTestId('edit-account-dialog').should('contain', account.phone);
    });

    it('SU-28 the same number saves as the phone number, with no code', () => {
      openContact('PHONE');
      typeRunNumber();
      cy.interceptOperation('MobileSetContactPhoneNumber');
      tap('contact-change-send');
      cy.wait('@MobileSetContactPhoneNumber');
      cy.byTestId('change-contact-sheet').should('not.exist');
    });
  });

  describe('the account now exists', () => {
    beforeEach(() => {
      openSignup();
      cy.interceptOperation('MobileSignupContactAvailability');
    });

    it('SU-21 its email is already registered, and the button stays shut', () => {
      fill('field-identifier', account.email);
      cy.wait('@MobileSignupContactAvailability');
      errorIs(
        'identifier',
        'This email is already registered. Log in instead, or use a different email.',
      );
      expectDisabled('signup-submit');
    });

    it('SU-22 its number is already registered', () => {
      fill('field-identifier', account.phone);
      cy.wait('@MobileSignupContactAvailability');
      errorIs(
        'identifier',
        'This number is already registered. Log in instead, or use a different number.',
      );
      expectDisabled('signup-submit');
    });
  });
});
