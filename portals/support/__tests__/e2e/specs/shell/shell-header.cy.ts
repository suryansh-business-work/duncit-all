import type { RunAccount } from '../../support/run-account';
import { openSignedIn, runPasswordNow } from '../../support/ui-shell';
import { staffAccount } from '../../support/ui-staff';

/**
 * Portal Shell › Shell header: the search results name each page's
 * section, the phone search opens full screen and closes on a pick, and the colour mode a second console (Legal) keeps is its own.
 */

describe('Portal Shell · Shell header (Support and Legal, run account)', () => {
  let account: RunAccount;

  before(() => {
    account = staffAccount();
  });

  it('SH-01 results show each matching page with its section; nothing matching says so', () => {
    cy.apiPortalLogin('support', account.email, runPasswordNow(account));
    openSignedIn('support', '/');
    cy.byTestId('shell-header-search').click();
    cy.byTestId('global-search-input').type('FAQ');
    cy.byTestId('global-search-option-here:/faqs').should('contain.text', 'App FAQs').and('contain.text', 'FAQs');
    cy.byTestId('global-search-option-here:/partners/faqs').should('contain.text', 'Partner FAQs').and('contain.text', 'FAQs');
    cy.byTestId('global-search-option-here:/faqs/submissions').should('contain.text', 'FAQs');
    cy.byTestId('global-search-option-here:/tickets').should('not.exist');

    cy.byTestId('global-search-input').clear().type('zz-no-page-zz');
    cy.byTestId('global-search-dialog').should('contain.text', 'Nothing found for "zz-no-page-zz"');
  });

  it('SH-02 on a phone the search icon opens a full-screen search with focus in it, and picking a page closes it', () => {
    cy.viewport(390, 844);
    cy.apiPortalLogin('support', account.email, runPasswordNow(account));
    openSignedIn('support', '/');
    cy.byTestId('shell-header-brand').should('be.visible');
    cy.byTestId('shell-header-open-search').click();
    cy.byTestId('global-search-dialog').should('be.visible');
    cy.focused().should('have.attr', 'data-testid', 'global-search-input');

    cy.byTestId('global-search-input').type('Tickets');
    cy.byTestId('global-search-option-here:/tickets').click();
    cy.location('pathname').should('eq', '/tickets');
    cy.byTestId('global-search-dialog').should('not.exist');
    cy.byTestId('shell-header-brand').should('be.visible');
  });

  it('SH-03 Legal keeps its own colour mode under legal_color_mode', () => {
    cy.apiPortalLogin('legal', account.email, runPasswordNow(account));
    openSignedIn('legal', '/');
    cy.window().its('localStorage').invoke('getItem', 'legal_color_mode').should('equal', null);
    cy.byTestId('shell-header-color-mode').click();
    cy.window().its('localStorage').invoke('getItem', 'legal_color_mode').should('eq', 'light');
    cy.window().its('localStorage').invoke('getItem', 'support_color_mode').should('equal', null);
    cy.reload();
    cy.byTestId('shell-header-color-mode').find('[data-testid="DarkModeIcon"]').should('exist');
  });
});
