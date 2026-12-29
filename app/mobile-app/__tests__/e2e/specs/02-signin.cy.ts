import {
  continueWith,
  expectHome,
  expectLogin,
  fill,
  openAccount,
  openCodeSignIn,
  openPasswordSignIn,
  passwordSignIn,
  tap,
  wrongCode,
} from '../support/flows';
import { runAccount } from '../support/run-account';

/**
 * 02 · Sign in (SI) with the password the account was created with (SIGNUP).
 *
 * Native web: src/screens/LoginScreen (one box, then the password step or the
 * code step).
 *
 * The order of the code scenarios matters: a code that signed somebody in lifts
 * the server's resend wait for that destination, an unused one does not. So
 * each scenario that needs a NEW code follows one that spent the last.
 */
describe('Native · 02 sign in', () => {
  const account = runAccount();
  const password = account.password('SIGNUP');
  const WRONG_PASSWORD = 'That password does not match. Try again or use a code.';
  const nobody = `nobody-${account.stamp}@example.invalid`;

  /** Type a code; the sixth digit signs in, so this waits for that answer. */
  const typeCode = (code: string): void => {
    cy.interceptOperation('MobileLoginWithOtp');
    fill('field-otp', code);
    cy.wait('@MobileLoginWithOtp');
  };

  /** Open the code step and sign in with the code it sent. */
  const signInByCode = (identifier: string, target: { email?: string; phone?: string }): void => {
    cy.lastOtpIssuedAt('LOGIN', target).then((before) => {
      openCodeSignIn(identifier);
      cy.byTestId('code-test').should('not.exist');
      cy.readOtp('LOGIN', target, before).then(typeCode);
    });
    expectHome();
  };

  it('SI-01 signed out, Home sends you to /login with one box, Google and Create account', () => {
    cy.clearAuth();
    cy.visitApp('/');
    expectLogin();
    cy.byTestId('login-screen').should('contain', 'Welcome back');
    cy.byTestId('field-identifier').should('be.visible');
    cy.byTestId('field-password').should('not.exist');
    cy.byTestId('login-continue').should('contain', 'Continue');
    cy.byTestId('google-auth-button').should('be.visible');
    cy.byTestId('go-signup').should('have.text', 'Create account');
  });

  it('SI-02 Continue with an empty box asks for a number or an address', () => {
    cy.clearAuth();
    cy.visitApp('/login');
    tap('login-continue');
    cy.byTestId('identifier-error').should('have.text', 'Enter your mobile number or email');
  });

  it('SI-03 something that is neither is refused', () => {
    cy.clearAuth();
    cy.visitApp('/login');
    fill('field-identifier', 'not-an-email');
    tap('login-continue');
    cy.byTestId('identifier-error').should('have.text', 'Enter a valid email or mobile number');
  });

  it('SI-04 a wrong password is refused, with a code put within reach', () => {
    passwordSignIn(account.email, `${password}-wrong`);
    cy.byTestId('password-error').should('have.text', WRONG_PASSWORD);
    cy.byTestId('login-use-code').should('contain', 'Email me a code');
  });

  it('SI-05 an address with no account goes to signup with the address filled in', () => {
    continueWith(nobody);
    cy.location('pathname').should('eq', '/signup');
    cy.byTestId('field-identifier').filter(':visible').should('have.value', nobody);
  });

  it('SI-06 the email and password land on Home with a token saved', () => {
    passwordSignIn(account.email, password);
    expectHome();
  });

  it('SI-09 Change returns from the password step to the box, as it was', () => {
    openPasswordSignIn(account.email);
    cy.byTestId('auth-chip').should('contain', account.email.toLowerCase());
    tap('auth-chip-change');
    cy.byTestId('login-submit').should('not.exist');
    cy.byTestId('field-identifier').should('have.value', account.email);
  });

  it('SI-11 a code by email signs in on its sixth digit', () => {
    signInByCode(account.email, { email: account.email });
  });

  it('SI-12 a number is sent a WhatsApp code straight away, which signs in the same way', () => {
    signInByCode(account.phone, { phone: account.phone });
  });

  it('SI-13 a wrong code says how many attempts are left', () => {
    cy.lastOtpIssuedAt('LOGIN', { email: account.email }).then((before) => {
      openCodeSignIn(account.email);
      cy.byTestId('code-entry').should(
        'contain',
        `We sent a 6 digit code to ${account.email.toLowerCase()}.`,
      );
      cy.readOtp('LOGIN', { email: account.email }, before).then((code) => {
        typeCode(wrongCode(code));
      });
    });
    cy.byTestId('code-error').should('have.text', 'Incorrect code — 4 attempts left');
  });

  it('SI-15 Send again counts down, and only the newest code signs in', () => {
    cy.lastOtpIssuedAt('LOGIN', { phone: account.phone }).then((before) => {
      openCodeSignIn(account.phone);
      cy.byTestId('login-screen').should('contain', 'OTP sent on WhatsApp');
      cy.readOtp('LOGIN', { phone: account.phone }, before).as('olderCode', { type: 'static' });
    });
    cy.byTestId('code-resend')
      .invoke('text')
      .should('match', /^Resend in \d+:\d{2}$/);
    // The one clock this suite waits on: the server's 30-second resend cooldown.
    cy.byTestId('code-resend', { timeout: 45_000 }).should('have.text', 'Send again');

    cy.lastOtpIssuedAt('LOGIN', { phone: account.phone }).then((older) => {
      cy.interceptOperation('MobileRequestLoginOtp', 'resend');
      cy.byTestId('code-resend').click();
      cy.wait('@resend');
      cy.readOtp('LOGIN', { phone: account.phone }, older).as('newestCode', { type: 'static' });
    });

    cy.get<string>('@olderCode').then(typeCode);
    cy.byTestId('code-error').should('contain', 'Incorrect code');
    cy.get<string>('@newestCode').then(typeCode);
    expectHome();
  });

  it('SI-07 the number and the password sign in from the code step’s password door', () => {
    openPasswordSignIn(account.phone);
    cy.byTestId('auth-chip').should('contain', `+91 ${account.phone}`);
    fill('field-password', password);
    cy.interceptOperation('MobileLogin');
    tap('login-submit');
    cy.wait('@MobileLogin');
    expectHome();
  });

  it('SI-16 Change number on the code step returns to the box, as it was', () => {
    openCodeSignIn(account.phone);
    cy.byTestId('login-change').should('have.text', 'Change number').click();
    cy.byTestId('code-entry').should('not.exist');
    cy.byTestId('field-identifier').should('have.value', account.phone);
  });

  it('SI-17 Logout returns to /login, and /account then sends you there too', () => {
    cy.apiLogin(account.email, password);
    openAccount();
    tap('account-logout');
    expectLogin();

    cy.clearAuth();
    cy.visitApp('/account');
    expectLogin();
  });
});
