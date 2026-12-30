import { E2E_GOOGLE_CREDENTIAL_QUERY } from '@duncit/utils';
import { APP_TOKEN_KEY } from '../support/commands';
import { completeSurvey, expectHome, expectLogin, fill, tap } from '../support/flows';
import { googleStandIn } from '../support/google-stand-in';
import { runAccount } from '../support/run-account';

/**
 * 09 · Google (GA): a second run account, `…-google@…`, joins through Google
 * with nothing but the consent tick, and signs in with Google again. The popup
 * is the stand-in in support/google-stand-in.ts, answering with a credential
 * this server minted for the address (`e2eGoogleCredential`); everything after
 * it is real. The purge in `after()` removes the account.
 *
 * Native web: src/components/GoogleAuthButton, the invite
 * (src/components/GoogleSignupInviteModal) on src/screens/LoginScreen, and the
 * consent step of src/screens/SignupScreen (src/forms/signup/social-signup.form),
 * then ReferralPromptScreen and the survey.
 */

/** Well shaped and owned by nobody, so it is refused after the account exists. */
const UNKNOWN_REFERRAL = 'DUN-000000';

describe('Native · 09 google', () => {
  const account = runAccount();
  const googleEmail = account.address('google');
  let credential = '';

  before(() => {
    cy.staffGql<{ e2eGoogleCredential: string }>(E2E_GOOGLE_CREDENTIAL_QUERY, {
      email: googleEmail,
      given_name: 'Duncit',
      family_name: 'Google',
    }).then((data) => {
      credential = data.e2eGoogleCredential;
    });
  });

  after(() => {
    cy.purgeRunAccount();
  });

  /** A signed-out boot whose Google popup answers with the run's credential. */
  const openWithGoogle = (path: string): void => {
    cy.clearAuth();
    cy.visitApp(path, { onBeforeLoad: googleStandIn(credential) });
  };

  /** Continue with Google, once the button can open its popup. */
  const pressGoogle = (): void => {
    // The login screen stays mounted, hidden, under signup: only the one on show counts.
    const button = '[data-testid="google-auth-button"]:visible';
    cy.get(button, { timeout: 30_000 }).should(($button) => {
      expect(
        $button.attr('aria-disabled'),
        'staging prerequisite: a Google client id (publicClientConfig), so Continue with Google is enabled',
      ).not.to.eq('true');
    });
    cy.get(button).click();
  };

  describe('no account yet', () => {
    it('GA-01 Google on /login for an address with no account offers to create one; Not now closes it', () => {
      openWithGoogle('/login');
      expectLogin();
      cy.interceptOperation('MobileLoginWithGoogle');
      pressGoogle();
      cy.wait('@MobileLoginWithGoogle');
      cy.byTestId('google-signup-invite')
        .should('be.visible')
        .and('contain', googleEmail.toLowerCase());
      cy.byTestId('google-signup-invite-title').should('have.text', 'No Duncit account yet');
      cy.byTestId('google-signup-dismiss').should('contain', 'Not now').click();
      cy.byTestId('google-signup-invite').should('not.exist');
      expectLogin();
      cy.byTestId('login-error').should('not.exist');
    });
  });

  // One continuous signup: the consent step only exists inside the page that
  // reached it, so these scenarios share the page rather than reloading.
  describe('the Google signup', { testIsolation: false }, () => {
    it('GA-02 Create account › Continue with Google asks only for the consent tick', () => {
      openWithGoogle('/login');
      tap('go-signup');
      cy.byTestId('signup-screen').should('exist');
      pressGoogle();
      cy.byTestId('auth-chip')
        .should('contain', googleEmail.toLowerCase())
        .and('contain', 'Google');
      cy.byTestId('signup-consent').should('have.attr', 'aria-checked', 'false');
      cy.get('[data-testid="field-name"]:visible').should('not.exist');
      cy.get('[data-testid="field-identifier"]:visible').should('not.exist');
    });

    it('GA-03 without the tick nothing is created', () => {
      tap('social-signup-submit');
      cy.byTestId('signup-consent-error').should('exist');
      cy.window().its('localStorage').invoke('getItem', APP_TOKEN_KEY).should('be.null');
    });

    it('GA-04 the tick creates the account; a referral code that fails is asked again', () => {
      tap('signup-have-referral');
      fill('field-referralCode', UNKNOWN_REFERRAL);
      tap('signup-consent');
      cy.interceptOperation('MobileSignupWithGoogle');
      tap('social-signup-submit');
      cy.wait('@MobileSignupWithGoogle');
      cy.byTestId('referral-prompt-screen').should('exist');
      cy.window()
        .its('localStorage')
        .invoke('getItem', APP_TOKEN_KEY)
        .should('be.a', 'string')
        .and('not.be.empty');
      cy.byTestId('referral-prompt-skip').should('have.text', 'Skip for now').click();
      cy.byTestId('referral-prompt-screen').should('not.exist');
    });

    it('GA-05 three interests on the survey land on Home', () => {
      completeSurvey();
    });
  });

  describe('the account now exists', () => {
    it('GA-06 signed out, Continue with Google on /login signs straight in', () => {
      openWithGoogle('/login');
      expectLogin();
      cy.interceptOperation('MobileLoginWithGoogle');
      pressGoogle();
      cy.wait('@MobileLoginWithGoogle');
      expectHome();
    });
  });
});
