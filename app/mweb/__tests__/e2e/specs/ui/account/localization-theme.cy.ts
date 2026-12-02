/// <reference types="cypress" />
import { signInRunMember } from '../../../support/access-steps';
import { openMenu } from '../../../support/menu-steps';
import { openAccount } from '../../../support/profile-steps';

/**
 * Localization & theme, live on staging. The language picker on /account is
 * drawn only when the `language_preference` flag is on AND the server offers
 * two or more locales (LanguageSection.tsx); the colour mode lives in this
 * browser's storage (`mweb_color_mode`, ColorModeContext.tsx) and is switched
 * from the menu signed in, or from the two-segment toggle on every auth screen.
 */

const LANGUAGE_GATE_QUERY = `query E2eLanguageGate {
  publicFeatureFlags { key enabled }
  publicLocales { code }
}`;

type LanguageGate = {
  publicFeatureFlags: Array<{ key: string; enabled: boolean }>;
  publicLocales: Array<{ code: string }>;
};

const MODE_KEY = 'mweb_color_mode';
const THEME_KEY = 'mweb_color_theme';
const storedMode = () => cy.window().its('localStorage').invoke('getItem', MODE_KEY);
const storedTheme = () => cy.window().its('localStorage').invoke('getItem', THEME_KEY);

/** Pick a mode in Sidebar → Appearance and see the control and the stored mode agree. */
function pickMode(mode: 'light' | 'dark'): void {
  cy.byTestId(`appearance-mode-${mode}`).click();
  cy.byTestId(`appearance-mode-${mode}`).should('have.attr', 'aria-pressed', 'true');
  storedMode().should('eq', mode);
}

describe('UI Localization & theme', () => {
  before(() => {
    signInRunMember();
  });

  it('LT-01 the language picker exists on /account only when it can change something', () => {
    cy.gql<LanguageGate>(LANGUAGE_GATE_QUERY, {}, { token: null }).then((gate) => {
      const flagOn = gate.publicFeatureFlags.some((flag) => flag.key === 'language_preference' && flag.enabled);
      const offered = flagOn && gate.publicLocales.length >= 2;
      openAccount();
      cy.byTestId('comm-preference-entry').should('be.visible');
      cy.byTestId('account-language-section').should(offered ? 'be.visible' : 'not.exist');
    });
  });

  it('LT-02 the mode and colour theme from Appearance are kept after a reload', () => {
    openMenu();
    cy.byTestId('sidebar-appearance').should('be.visible');
    pickMode('light');
    cy.byTestId('appearance-theme-ocean').click();
    cy.byTestId('appearance-theme-ocean').should('have.attr', 'aria-checked', 'true');
    storedTheme().should('eq', 'ocean');
    openMenu();
    cy.byTestId('appearance-mode-light').should('have.attr', 'aria-pressed', 'true');
    cy.byTestId('appearance-theme-ocean').should('have.attr', 'aria-checked', 'true');
    // Back to what members open on: Violet, dark.
    cy.byTestId('appearance-theme-reset').click();
    storedTheme().should('eq', 'violet');
    pickMode('dark');
  });

  it('LT-03 the Light and Dark toggle on the sign-in screen keeps the dark choice', () => {
    cy.clearAuth();
    cy.visitApp('/login');
    cy.byTestId('auth-mode-toggle').should('be.visible');
    cy.byTestId('auth-mode-light').should('contain.text', 'Light');
    cy.byTestId('auth-mode-dark').should('contain.text', 'Dark').click();
    cy.byTestId('auth-mode-dark').should('have.attr', 'aria-pressed', 'true');
    cy.byTestId('auth-mode-light').should('have.attr', 'aria-pressed', 'false');
    storedMode().should('eq', 'dark');
    cy.visitApp('/login');
    cy.byTestId('auth-mode-dark').should('have.attr', 'aria-pressed', 'true');
    cy.byTestId('auth-mode-light').click();
    cy.byTestId('auth-mode-light').should('have.attr', 'aria-pressed', 'true');
    storedMode().should('eq', 'light');
  });
});
