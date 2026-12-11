import type { RunAccount } from '../../support/run-account';
import { countOperation, expectNotSent } from '../../support/ui-staff';
import { onboardingAccount, releaseOnboarding, signInOnboarding } from '../../support/ui-onboarding';

/**
 * Onboarding · Settings (/settings): the Onboarding Intro copy and Duncit's
 * website link every applicant sees (the network profiles are kept in
 * Marketing › Social Accounts › Profile Links). They are platform settings, so
 * the spec only reads them and drives the form to its Zod refusal — nothing is saved.
 */

describe('Onboarding · Settings (run account, password CHANGED)', () => {
  let account: RunAccount;

  before(() => {
    account = onboardingAccount();
  });

  after(() => {
    releaseOnboarding(account);
  });

  beforeEach(() => {
    signInOnboarding(account);
  });

  it('OST-01 the website link shows what is stored, the profiles point to Marketing, and Save stays disabled until something changes', () => {
    cy.interceptOperation('OnboardingIntroSettings');
    cy.visitPortal('onboarding', '/settings');
    cy.wait('@OnboardingIntroSettings').then(({ response }) => {
      const handles = response?.body.data.onboardingIntro.social_handles as { website_url: string | null };
      cy.byTestId('social-handle-website_url').find('input').should('have.value', handles.website_url ?? '');
    });
    cy.byTestId('social-profiles-moved').should('contain.text', 'Profile Links');
    cy.byTestId('social-handle-x_url').should('not.exist');
    cy.byTestId('onboarding-intro-save').should('be.disabled');
  });

  it('OST-02 a website link that is not a full https:// address is refused on Save before anything is sent', () => {
    const updates = countOperation('UpdateOnboardingIntroSettings');
    cy.interceptOperation('OnboardingIntroSettings');
    cy.visitPortal('onboarding', '/settings');
    cy.wait('@OnboardingIntroSettings');
    cy.byTestId('social-handle-website_url').find('input').clear().type('duncit.com', { delay: 0 });
    cy.byTestId('onboarding-intro-save').should('be.enabled').click();
    cy.byTestId('social-handle-website_url').should('contain.text', 'Enter a full link starting with https://');
    cy.byTestId('social-handle-website_url').find('input').should('have.attr', 'aria-invalid', 'true');
    expectNotSent(updates, 'UpdateOnboardingIntroSettings');
  });
});
