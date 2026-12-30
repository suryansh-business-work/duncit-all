/// <reference types="cypress" />
import { openSignedOut, savedToken, sendCode, sessionUser } from '../support/account-steps';
import {
  expectGoogleConfigured,
  handGoogleCredential,
  mintGoogleCredential,
  pressGoogle,
  standInForGoogle,
} from '../support/google-stand-in';
import { runAccount } from '../support/run-account';
import { finishInterestSurvey, signupSubmit, tickConsent } from '../support/signup-steps';

/**
 * 09 — Join and sign in with Google, live. Runs after 08 has purged the
 * password account.
 *
 * A second account, `…-google@…`: Google's popup is stood in for
 * (support/google-stand-in.ts), and everything after it is real — the server's
 * check of the credential, the one consent tick, the interests. No WhatsApp
 * number is asked. GA-03..GA-04 are one signup on one page; GA-05 signs the new
 * account back in. `after()` purges it.
 */

describe('09 Google sign-up and sign-in', () => {
  const account = runAccount();
  const googleEmail = account.address('google');

  /** Signed out on /login with Google stood in and the credential handed over. */
  function openLoginWithGoogle(): void {
    mintGoogleCredential(googleEmail).then((credential) => {
      standInForGoogle();
      openSignedOut('/login');
      handGoogleCredential(credential);
    });
  }

  /** /login › Create account › /register › Google, up to the consent step. */
  function openConsentWithGoogle(): void {
    mintGoogleCredential(googleEmail).then((credential) => {
      standInForGoogle();
      openSignedOut('/login');
      cy.byTestId('go-signup').should('have.text', 'Create account').click();
      cy.location('pathname').should('eq', '/register');
      handGoogleCredential(credential);
    });
    sendCode('SocialSignupStatus', pressGoogle);
    cy.byTestId('social-signup-form').should('be.visible');
    cy.byTestId('identity-chip').should('contain.text', googleEmail.toLowerCase());
  }

  before(() => {
    expectGoogleConfigured();
  });

  after(() => {
    cy.purgeRunAccount();
  });

  it('GA-01 Google on /login with no Duncit account offers to create one, and Not now closes the offer', () => {
    openLoginWithGoogle();
    sendCode('LoginWithGoogle', pressGoogle);
    cy.byTestId('google-signup-invite-title').should('have.text', 'No Duncit account yet');
    cy.byTestId('google-signup-invite').should(
      'contain.text',
      `We could not find a Duncit account for ${googleEmail.toLowerCase()}.`,
    );
    cy.byTestId('google-signup-dismiss').should('have.text', 'Not now').click();
    cy.byTestId('google-signup-invite').should('not.exist');
    cy.location('pathname').should('eq', '/login');
    savedToken().should('be.null');
  });

  it('GA-02 Google on /register without the tick creates nothing', () => {
    openConsentWithGoogle();
    signupSubmit().should('be.enabled').click();
    cy.byTestId('social-signup-form').should('contain.text', 'older and accept the policies');
    cy.byTestId('field-identifier').should('not.exist');
    savedToken().should('be.null');
  });

  // One signup, one page: each scenario picks up the step the last one left.
  describe('creating the Google account', { testIsolation: false }, () => {
    it('GA-03 the tick alone creates the account — no name, no number — and opens the survey', () => {
      openConsentWithGoogle();
      tickConsent();
      cy.interceptOperation('SignupWithGoogle');
      signupSubmit().should('be.enabled').click();
      cy.wait('@SignupWithGoogle');
      cy.location('pathname').should('eq', '/signup-survey');
      cy.byTestId('verify-email-notice').should('not.exist');
      savedToken().should('be.a', 'string').and('not.be.empty').then((token) => {
        sessionUser(String(token)).its('me.email').should('eq', googleEmail.toLowerCase());
      });
    });

    it('GA-04 the survey lands on Home', () => {
      finishInterestSurvey();
    });
  });

  it('GA-05 signed out, Google on /login signs the new account in and lands on Home', () => {
    openLoginWithGoogle();
    sendCode('LoginWithGoogle', pressGoogle);
    cy.location('pathname').should('eq', '/');
    cy.byTestId('google-signup-invite').should('not.exist');
    savedToken().should('be.a', 'string').and('not.be.empty').then((token) => {
      sessionUser(String(token)).its('me.email').should('eq', googleEmail.toLowerCase());
    });
  });
});
