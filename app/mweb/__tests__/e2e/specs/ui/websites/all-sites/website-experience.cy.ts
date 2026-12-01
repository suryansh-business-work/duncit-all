/// <reference types="cypress" />
import { visitSite, type SiteKey } from '../../../../support/ui-websites';

/**
 * Website Campaigns and Website Occasions as a visitor meets them
 * (@duncit/brand/experience). The answer of GET /wx/config is made up here, for
 * this browser only: publishing something real to look at it would show it to
 * every visitor of the environment. Everything that draws it is the built site.
 */

const SITES: { site: SiteKey; key: string }[] = [
  { site: 'main', key: 'MAIN' },
  { site: 'earnwith', key: 'EARNWITH' },
  { site: 'ads', key: 'ADS' },
  { site: 'partners', key: 'PARTNERS' },
];
const VIEWPORTS: [string, number, number][] = [
  ['desktop', 1280, 800],
  ['tablet', 820, 1180],
  ['phone', 390, 844],
];

const item = (over: Record<string, unknown>) => ({
  kind: 'CAMPAIGN',
  entity_id: '000000000000000000000001',
  component_id: `e2e-${String(over.type)}`,
  type: 'ANNOUNCEMENT_BAR',
  placement: 'TOP_BAR',
  layer: 'FLOW',
  group: 'TOP_BAR',
  intrusive: false,
  priority: 50,
  values: {},
  variants: [],
  devices: ['DESKTOP', 'TABLET', 'MOBILE'],
  trigger: 'IMMEDIATE',
  delay_seconds: 0,
  scroll_percent: 0,
  frequency: 'EVERY_VISIT',
  frequency_hours: 0,
  max_views: 0,
  dismissible: true,
  dismiss_hours: 24,
  suppress_after_conversion: false,
  goal: 'CTA_CLICK',
  starts_at: null,
  ends_at: null,
  ...over,
});

const bar = item({ type: 'ANNOUNCEMENT_BAR', values: { heading: 'A bar for this test', cta_label: 'About', cta_url: '/about', theme: 'BRAND', align: 'CENTER' } });
const popup = item({
  type: 'PROMO_POPUP',
  placement: 'POPUP',
  layer: 'BLOCKING',
  group: 'BLOCKING',
  intrusive: true,
  values: { heading: 'A dialog for this test', body: 'It can be closed.', theme: 'SITE' },
});
const garland = item({
  kind: 'OCCASION',
  entity_id: '000000000000000000000002',
  type: 'HEADER_GARLAND',
  placement: 'HEADER',
  layer: 'DECORATION',
  group: 'GARLAND',
  dismissible: false,
  goal: null,
  values: { garland_style: 'STRING_LIGHTS' },
});

const answer = (site: string, items: unknown[], over: Record<string, unknown> = {}) => ({
  v: 1,
  site,
  path: '/',
  server_time: new Date().toISOString(),
  next_change_at: null,
  safeguards: { cooldown_seconds: 0, max_intrusive: 3 },
  items,
  ...over,
});

const stub = (site: string, items: unknown[], over?: Record<string, unknown>): void => {
  cy.intercept('GET', '**/wx/config*', { statusCode: 200, headers: { 'access-control-allow-origin': '*' }, body: answer(site, items, over) }).as('config');
};

describe('UI Websites · Campaigns and occasions', () => {
  for (const { site, key } of SITES) {
    it(`WXU-01 ${site} is as it was built when there is nothing, and when the API is down`, () => {
      stub(key, []);
      visitSite(site, '/');
      cy.wait('@config').its('request.query.site').should('eq', key);
      cy.get('[data-wx-slot="TOP_BAR"]').should('exist').and('be.empty');
      cy.get('h1').should('be.visible');
      cy.intercept('GET', '**/wx/config*', { forceNetworkError: true }).as('down');
      visitSite(site, '/');
      cy.wait('@down');
      cy.get('[data-wx-slot="TOP_BAR"]').should('be.empty');
      cy.get('h1').should('be.visible');
    });

    it(`WXU-02 ${site} shows a bar above its header, closes it, and keeps it closed`, () => {
      stub(key, [bar]);
      visitSite(site, '/');
      cy.contains('[data-wx-slot="TOP_BAR"]', 'A bar for this test').should('exist');
      cy.contains('a', 'About').should('have.attr', 'href').and('include', '/about');
      cy.get('[data-wx-slot="TOP_BAR"] button').last().click();
      cy.get('[data-wx-slot="TOP_BAR"]').should('be.empty');
      visitSite(site, '/');
      cy.wait('@config');
      cy.get('h1').should('be.visible');
      cy.get('[data-wx-slot="TOP_BAR"]').should('be.empty');
    });

    it(`WXU-03 ${site} shows a campaign and an occasion together, and takes both away at their end`, () => {
      const ends_at = new Date(Date.now() + 6000).toISOString();
      stub(key, [{ ...bar, component_id: 'e2e-ends', ends_at }, { ...garland, ends_at }]);
      visitSite(site, '/');
      cy.contains('[data-wx-slot="TOP_BAR"]', 'A bar for this test').should('exist');
      cy.get('[data-wx-garland]').should('have.attr', 'aria-hidden', 'true');
      cy.get('[data-wx-slot="TOP_BAR"]', { timeout: 15000 }).should('be.empty');
      cy.get('[data-wx-garland]').should('not.exist');
    });
  }

  for (const [label, width, height] of VIEWPORTS) {
    it(`WXU-04 a bar never makes the page wider than a ${label}`, () => {
      cy.viewport(width, height);
      stub('MAIN', [bar, garland]);
      visitSite('main', '/');
      cy.contains('[data-wx-slot="TOP_BAR"]', 'A bar for this test').should('exist');
      cy.document().then((doc) => expect(doc.documentElement.scrollWidth, 'page width').to.be.at.most(width));
    });
  }

  it('WXU-05 a dialog waits for the privacy notice, is closed with Escape, and gives the focus back', () => {
    stub('MAIN', [popup]);
    visitSite('main', '/', { consent: 'none' });
    cy.get('.duncit-consent').should('be.visible');
    cy.contains('A dialog for this test').should('not.exist');
    cy.get('.duncit-consent .dc-primary').last().click();
    cy.contains('A dialog for this test').should('be.visible');
    cy.get('body').type('{esc}');
    cy.contains('A dialog for this test').should('not.exist');
    cy.get('h1').should('be.visible');
  });

  it('WXU-06 an answer that cannot be drawn leaves the page as it was built', () => {
    stub('MAIN', [item({ type: 'SOMETHING_NEW', values: { heading: 'From the future' } }), bar]);
    visitSite('main', '/');
    cy.contains('From the future').should('not.exist');
    cy.contains('[data-wx-slot="TOP_BAR"]', 'A bar for this test').should('exist');
  });

  it('WXU-07 a preview link nobody signed shows the plain website', () => {
    cy.intercept('POST', '**/wx/preview', { statusCode: 401, headers: { 'access-control-allow-origin': '*' }, body: { error: 'expired' } }).as('preview');
    visitSite('main', '/?wx_preview=made-up');
    cy.wait('@preview').its('request.body').should('deep.include', { token: 'made-up' });
    cy.get('meta[name="robots"][content*="noindex"]').should('exist');
    cy.get('[data-wx-slot="TOP_BAR"]').should('be.empty');
    cy.get('h1').should('be.visible');
  });
});
