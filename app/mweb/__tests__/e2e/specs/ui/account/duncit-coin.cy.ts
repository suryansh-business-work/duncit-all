/// <reference types="cypress" />
import { signInRunMember } from '../../../support/access-steps';
import { NO_SUCH_ID, visitAndWait } from '../../../support/ui-apps-3';

/**
 * Duncit Coin transaction details (UI), live on staging, read-only. Every row
 * of /duncit-coin opens /duncit-coin/:txnId, which reads the member's own
 * `myCoinTransactions`, and its "Contact support" opens the create-ticket form
 * already filled in with the transaction. Only the member's own rows can be
 * found: any other id says so and leads back.
 *
 * The run account has earned nothing (see api/apps/duncit-coins.cy.ts), so the
 * row-to-details walk runs only when the ledger holds a row; the server's own
 * answer decides which branch is asserted, never a guess.
 */

const LEDGER = `query E2eUiCoinLedger { myCoinTransactions { id type amount } }`;

interface LedgerRow {
  id: string;
  type: string;
  amount: number;
}

const ledger = () =>
  cy.gql<{ myCoinTransactions: LedgerRow[] }>(LEDGER).then(({ myCoinTransactions }) => myCoinTransactions);

describe('Duncit Coin transaction details', { testIsolation: false }, () => {
  before(() => {
    signInRunMember();
  });

  it('DCT-01 a ledger row opens its details, and Contact support opens a filled-in Payment ticket', () => {
    ledger().then((rows) => {
      visitAndWait('/duncit-coin', 'MyCoinTransactions');
      if (rows.length === 0) {
        cy.byTestId('coin-history-empty').should('be.visible');
        return;
      }
      const [first] = rows;
      const signed = `${first.type === 'CREDIT' ? '+' : '−'}${first.amount}`;
      cy.byTestId(`coin-row-${first.id}`).should('have.attr', 'href', `/duncit-coin/${first.id}`).click();
      cy.location('pathname').should('eq', `/duncit-coin/${first.id}`);
      cy.byTestId('coin-txn-amount').should('have.text', signed);
      cy.byTestId('coin-txn-fact-reference').should('contain.text', first.id);
      cy.byTestId('coin-txn-get-help').click();
      cy.location('pathname').should('eq', '/support/tickets');
      cy.get('input[name="category"]').should('have.value', 'PAYMENT');
      cy.get('input[name="subject"]')
        .invoke('val')
        .should('match', /^Duncit Coin: \S+ /)
        .and('satisfy', (value: string) => value.endsWith(` ${signed}`));
      cy.get('textarea[name="message"]').should('contain.value', `Transaction ID: ${first.id}`);
    });
  });

  it('DCT-02 an id that is not in the member’s ledger shows "We could not find this transaction" and leads back', () => {
    visitAndWait(`/duncit-coin/${NO_SUCH_ID}`, 'MyCoinTransactions');
    cy.byTestId('coin-txn-not-found-title').should('have.text', 'We could not find this transaction');
    cy.byTestId('coin-txn-not-found-hint').should(
      'have.text',
      'It may be older than your recent history, or the link may be out of date.',
    );
    cy.byTestId('coin-txn-details').should('not.exist');
    cy.byTestId('coin-txn-not-found-action').should('have.text', 'Back to Duncit Coin').click();
    cy.location('pathname').should('eq', '/duncit-coin');
    cy.byTestId('duncit-coin-page').should('be.visible');
  });
});
