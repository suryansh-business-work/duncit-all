/// <reference types="cypress" />
import {
  continueWith,
  expectNoTestCode,
  expectPasswordRefused,
  fill,
  openSignedOut,
  savedToken,
  sendAndReadCode,
  sendCode,
  signInWithPassword,
  wrongCode,
} from '../support/account-steps';
import { runAccount } from '../support/run-account';

/**
 * 02 — Sign in, live (stage SIGNUP).
 *
 * One box, then a password (an address) or a WhatsApp code (a number). A code
 * for the same destination cannot be re-sent inside 30 seconds, so the code
 * scenarios alternate destinations: a signed-in code is spent, and spending it
 * frees its destination at once.
 */

const otpError = () => cy.byTestId('otp-error');
const loginSubmit = () => cy.byTestId('login-submit');

/** Type the code — the sixth digit submits — and wait for the server's answer. */
function verifyLoginCode(code: string): void {
  sendCode('LoginWithOtp', () => {
    fill('field-otp', code);
  });
}

/** From the password step, ask for a code to the address instead. */
function askForEmailCode(): void {
  cy.byTestId('login-use-code').click();
}

describe('02 Sign in', () => {
  const account = runAccount();
  const password = account.password('SIGNUP');
  const emailTarget = { email: account.email };
  const phoneTarget = { phone: account.phone };
  const nobody = `nobody-${account.stamp}@example.invalid`;

  describe('with a password', () => {
    it('SI-01 signed out, Home redirects to the one sign-in box', () => {
      openSignedOut('/');
      cy.location('pathname').should('eq', '/login');
      cy.byTestId('login-screen').should('exist');
      cy.byTestId('identifier-submit').should('contain.text', 'Continue');
      cy.byTestId('go-signup').should('have.text', 'Create account').and('have.attr', 'href', '/register');
    });

    it('SI-02 an empty box, then an empty password, are each asked for', () => {
      openSignedOut('/login');
      cy.byTestId('identifier-submit').click();
      cy.byTestId('identifier-error').should('have.text', 'Enter your mobile number or email');
      continueWith(account.email);
      loginSubmit().should('contain.text', 'Log in').click();
      cy.byTestId('password-error').should('have.text', 'Min 8 characters');
    });

    it('SI-03 something that is neither an email nor a number is refused', () => {
      openSignedOut('/login');
      continueWith('not-an-email');
      cy.byTestId('identifier-error').should('have.text', 'Enter a valid email or mobile number');
    });

    it('SI-04 a wrong password is refused', () => {
      signInWithPassword(account.email, `${password}-wrong`);
      expectPasswordRefused();
    });

    it('SI-05 an address with no account gets the same refusal', () => {
      signInWithPassword(nobody, password);
      expectPasswordRefused();
    });

    it('SI-06 email and password land on Home with a token saved', () => {
      signInWithPassword(account.email, password);
      cy.location('pathname').should('eq', '/');
      savedToken().should('be.a', 'string').and('not.be.empty');
    });

    it('SI-08 Change goes back to the box with what was typed', () => {
      openSignedOut('/login');
      continueWith(account.email);
      cy.byTestId('identity-change').click();
      cy.byTestId('field-identifier').should('have.value', account.email);
      loginSubmit().should('not.exist');
    });

    it('SI-10 /login?redirect=/account lands on /account after signing in', () => {
      signInWithPassword(account.email, password, '/login?redirect=/account');
      cy.location('pathname').should('eq', '/account');
    });
  });

  describe('with a one-time code', () => {
    it('SI-11 a code by email signs in as soon as it is typed', () => {
      openSignedOut('/login');
      continueWith(account.email);
      sendAndReadCode('LOGIN', emailTarget, 'RequestLoginOtp', askForEmailCode).then((code) => {
        cy.byTestId('login-screen').should(
          'contain.text',
          `We sent a 6 digit code to ${account.email.toLowerCase()}.`,
        );
        expectNoTestCode('otp-test-code');
        verifyLoginCode(code);
      });
      cy.location('pathname').should('eq', '/');
    });

    it('SI-12 a number is sent a WhatsApp code, and it signs in', () => {
      openSignedOut('/login');
      sendAndReadCode('LOGIN', phoneTarget, 'RequestLoginOtp', () => continueWith(account.phone)).then((code) => {
        cy.byTestId('login-screen').should('contain.text', `We sent a 6 digit code to +91 ${account.phone}.`);
        expectNoTestCode('otp-test-code');
        verifyLoginCode(code);
      });
      cy.location('pathname').should('eq', '/');
    });

    it('SI-13 a wrong code is refused, and SI-07 Use password instead signs the number in', () => {
      openSignedOut('/login');
      sendAndReadCode('LOGIN', phoneTarget, 'RequestLoginOtp', () => continueWith(account.phone)).then((code) => {
        verifyLoginCode(wrongCode(code));
      });
      otpError().should('contain.text', 'Incorrect code — 4 attempts left');
      cy.location('pathname').should('eq', '/login/with-otp');
      cy.byTestId('otp-use-password').click();
      cy.byTestId('field-password').type(password, { log: false });
      sendCode('Login', () => {
        loginSubmit().click();
      });
      cy.location('pathname').should('eq', '/');
    });

    it('SI-14 an unknown address is told there is no account, with Create account', () => {
      openSignedOut('/login');
      continueWith(nobody);
      sendCode('RequestLoginOtp', askForEmailCode);
      cy.byTestId('otp-login-error').should('contain.text', 'We couldn’t find an account with these details.');
      cy.byTestId('otp-create-account').should('contain.text', 'Create account');
    });

    it('SI-15 Resend counts down; the newest code works and the older one is refused', () => {
      let olderCode = '';
      let newestCode = '';
      openSignedOut('/login');
      continueWith(account.email);
      sendAndReadCode('LOGIN', emailTarget, 'RequestLoginOtp', askForEmailCode).then((code) => {
        olderCode = code;
      });
      cy.byTestId('otp-resend').should('be.disabled').invoke('text').should('match', /^Resend in \d+s$/);
      // The cooldown is a real 30 seconds; the button says when it is over.
      cy.byTestId('otp-resend', { timeout: 45_000 }).should('have.text', 'Resend code').and('be.enabled');
      sendAndReadCode('LOGIN', emailTarget, 'RequestLoginOtp', () => {
        cy.byTestId('otp-resend').click();
      }).then((code) => {
        newestCode = code;
      });
      cy.then(() => verifyLoginCode(olderCode));
      otpError().should('contain.text', 'Incorrect code');
      cy.then(() => verifyLoginCode(newestCode));
      cy.location('pathname').should('eq', '/');
    });

    it('SI-16 Change on the code step keeps the typed address', () => {
      openSignedOut('/login');
      continueWith(account.email);
      sendCode('RequestLoginOtp', askForEmailCode);
      cy.byTestId('field-otp').should('exist');
      cy.byTestId('otp-change').click();
      cy.byTestId('field-identifier').should('have.value', account.email);
    });
  });

  it('SI-17 Logout returns to /login, and /account then redirects to /login', () => {
    cy.apiLogin(account.email, password);
    cy.visitApp('/account');
    cy.byTestId('account-logout').should('contain.text', 'Logout').click();
    cy.location('pathname').should('eq', '/login');
    savedToken().should('be.null');
    // The browser holds no token now; /account must not open without one.
    cy.clearAuth();
    cy.visitApp('/account');
    cy.location('pathname').should('eq', '/login');
  });
});
