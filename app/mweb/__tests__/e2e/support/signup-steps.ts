/// <reference types="cypress" />
import { fill, openSignedOut, sendCode } from './account-steps';

/**
 * The one signup screen on /register (`RegisterForm`, then `VerifyWhatsappStep`
 * for a number), by the native twin's test ids.
 */

export const SIGNUP_NAME = 'Riya Duncit';

const SIGNUP_POLICIES_QUERY = `query E2eSignupPolicies {
  signupPolicies { id }
}`;

export const signupSubmit = () => cy.byTestId('signup-submit');

export function openSignup(path = '/register'): void {
  openSignedOut(path);
  cy.byTestId('register-form').should('be.visible');
}

/** The one tick — old enough, and every policy accepted. */
export function tickConsent(): void {
  cy.byTestId('signup-consent').click();
  cy.byTestId('signup-consent').should('be.checked');
}

/** Name, the number or address, a password for an address only, and the tick. */
export function fillSignup(name: string, identifier: string, password = ''): void {
  fill('field-name', name);
  fill('field-identifier', identifier);
  if (password) fill('field-password', password, { log: false });
  tickConsent();
}

/** How many policies gate signup on this server. */
export const signupPolicyCount = () =>
  cy
    .gql<{ signupPolicies: Array<{ id: string }> }>(SIGNUP_POLICIES_QUERY, {}, { token: null })
    .then((data) => data.signupPolicies.length);

/** Google renders its own button once the client id is known. */
export const googleButton = () => cy.byTestId('google-auth-button', { timeout: 30_000 });

const interestChip = (index: number) => cy.byTestIdPrefix('chip-').eq(index);
const findMyCrew = () => cy.byTestId('survey-submit');

/** The interests survey every new account meets: three picks, then Home. */
export function finishInterestSurvey(): void {
  cy.location('pathname').should('eq', '/signup-survey');
  cy.byTestId('survey-screen')
    .should('contain.text', "What's your vibe?")
    .and('contain.text', 'Pick at least 3 interests across categories to find your tribe.');
  findMyCrew().should('be.disabled');
  interestChip(0).click();
  interestChip(1).click();
  findMyCrew().should('be.disabled');
  interestChip(2).click();
  sendCode('SaveInterests', () => {
    findMyCrew().should('be.enabled').click();
  });
  cy.location('pathname').should('eq', '/');
}
