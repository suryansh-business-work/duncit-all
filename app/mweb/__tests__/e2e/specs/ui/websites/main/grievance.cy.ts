/// <reference types="cypress" />
import { captchaCopy, grievanceEscalationCopy, grievanceOfficerDetails, grievanceTicketFieldCopy, type CaptchaCopy, type Translator } from '@duncit/i18n';
import { GRIEVANCE_OFFICER_SDL, type PublicGrievanceOfficer } from '@duncit/utils';
import {
  captchaToken,
  CENTER_SCROLL,
  expectNeverSent,
  guardMutation,
  interceptQuery,
  squish,
  visitSite,
  websiteCopy,
  WRONG_CAPTCHA,
} from '../../../../support/ui-websites';

/**
 * duncit.com/grievance (website/main-website/src/pages/grievance.astro +
 * @duncit/brand/widgets/grievance-form): the published Grievance Officer, the
 * steps that follow and the signed-out form. No grievance is ever filed: a
 * missing subject is stopped by the browser (submitGrievance refused
 * at the network as a guard) and a wrong captcha is refused before anything is
 * stored (grievance.resolver.ts requireHuman).
 */

const FORM = 'form[data-cms-widget="grievance-form"]';

function fillGrievance(): void {
  cy.get(`${FORM} input[name="support_ticket_ref"]`).type('TKT-E2E-0001');
  cy.get(`${FORM} input[name="name"]`).type('E2E Visitor');
  cy.get(`${FORM} input[name="email"]`).type('e2e-grievance@example.com');
  cy.get(`${FORM} input[name="phone"]`).type('+919876543210');
  cy.get(`${FORM} input[name="subject"]`).type('E2E check');
  cy.get(`${FORM} textarea[name="description"]`).type('An end-to-end check of the grievance form.');
}

describe('UI duncit.com · Grievance', CENTER_SCROLL, () => {
  let t: Translator['t'];
  let captcha: CaptchaCopy;
  let officer: PublicGrievanceOfficer | null;

  before(() => {
    websiteCopy().then((copy) => {
      t = copy;
      captcha = captchaCopy(copy);
    });
    cy.gql<{ grievanceOfficer: PublicGrievanceOfficer | null }>(GRIEVANCE_OFFICER_SDL, {}, { token: null }).then((data) => {
      officer = data.grievanceOfficer?.name ? data.grievanceOfficer : null;
    });
  });

  it('GRV-01 the officer block lists each filled detail with its label, or says the details are coming', () => {
    visitSite('main', '/grievance');
    cy.contains('main section h2', t('grievance.officerTitle')).parent().as('officer');
    const rows = grievanceOfficerDetails(t, officer).filter((row) => row.value);
    if (rows.length === 0) {
      cy.get('@officer').should('contain.text', t('grievance.officerEmpty'));
    }
    cy.get('@officer').find('dt:visible').should('have.length', rows.length);
    rows.forEach(({ field, label, value }) => {
      cy.get('@officer').find(`[data-legal-field="${field}"] dt`).should('readText', label);
      cy.get('@officer').find(`[data-legal-field="${field}"] dd`).should('readText', value);
    });
  });

  it('GRV-02 the three steps and the note show above the form, and a support ticket is not demanded', () => {
    const ladder = grievanceEscalationCopy(t);
    visitSite('main', '/grievance');
    cy.get('[data-grievance-ladder] h2').should('readText', ladder.title);
    cy.get('[data-grievance-ladder] ol > li').should('have.length', ladder.steps.length);
    ladder.steps.forEach((step, index) => {
      cy.get('[data-grievance-ladder] ol > li').eq(index).invoke('text').then((text) => {
        expect(squish(text)).to.contain(step.title).and.contain(step.body);
      });
    });
    cy.get('[data-grievance-ladder] [role="note"]').should('readText', ladder.warning);
    cy.get(`${FORM} input[name="support_ticket_ref"]`).should('have.attr', 'placeholder', grievanceTicketFieldCopy(t).refPlaceholder).and('not.have.attr', 'required');
  });

  it('GRV-03 an empty subject is stopped by the browser and nothing is filed', () => {
    guardMutation('submitGrievance', 'grievance');
    visitSite('main', '/grievance');
    fillGrievance();
    cy.get(`${FORM} input[name="subject"]`).clear();
    captchaToken(FORM);
    cy.get(`${FORM} input[name="captcha_answer"]`).type('ABCDE');
    cy.get(`${FORM} button`).last().click();
    cy.get(`${FORM} input[name="subject"]`).should(($input) => {
      expect(($input[0] as HTMLInputElement).validity.valueMissing).to.eq(true);
    });
    cy.get('[data-grievance-done]').should('have.class', 'hidden');
    expectNeverSent('grievance');
  });

  it('GRV-04 a wrong captcha answer gets the wrong-code message, the button comes back and no reference is shown', () => {
    visitSite('main', '/grievance');
    fillGrievance();
    captchaToken(FORM);
    cy.get(`${FORM} input[name="captcha_answer"]`).type(WRONG_CAPTCHA);
    interceptQuery('submitGrievance', 'grievance');
    cy.get(`${FORM} button`).last().click();
    cy.wait('@grievance').then(({ response }) => {
      expect(response?.body?.errors?.[0]?.extensions?.code).to.eq('CAPTCHA_WRONG');
      expect(response?.body?.data?.submitGrievance ?? null).to.eq(null);
    });
    cy.get(`${FORM} [data-captcha-error]`).should('readText', captcha.wrong);
    cy.get(`${FORM} button`).last().should('not.be.disabled').and('contain.text', t('grievance.submit'));
    cy.get(FORM).should('not.have.class', 'hidden');
    cy.get('[data-grievance-done]').should('have.class', 'hidden');
  });

  it('GRV-05 a number and email that match nothing say so and show no result', () => {
    const TRACK = 'form[data-cms-widget="grievance-track"]';
    visitSite('main', '/grievance');
    cy.get(`${TRACK} input[name="grievance_no"]`).type('GRV-E2E-NONE');
    cy.get(`${TRACK} input[name="email"]`).type('e2e-grievance@example.com');
    cy.get(`${TRACK} button`).click();
    cy.get(`${TRACK} [data-form-error]`).should('readText', t('grievance.track.notFound'));
    cy.get(`${TRACK} [data-track-result]`).should('have.class', 'hidden');
  });

  it('LGL-01 the legal page publishes the company, the officer and a way to complain', () => {
    visitSite('main', '/legal');
    cy.contains('main h2', t('grievance.company.title')).should('be.visible');
    cy.contains('main h2', t('grievance.officerTitle')).should('be.visible');
    cy.get('main a[href="/grievance"]').should('be.visible');
    cy.get('footer a[href="/legal"]').should('exist');
  });
});
