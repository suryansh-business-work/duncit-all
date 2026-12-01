/// <reference types="cypress" />
import { runMarker } from '@duncit/utils';
import { expectRefused, revokeRunRoles, signInRunMember, type Refusal } from '../../../support/access-steps';
import { asRole, call, expectCallsRefused } from '../../../support/api-staff';
import { runAccount } from '../../../support/run-account';

/**
 * Marketing › Website Campaigns and Website Occasions
 * (crm/marketing/websiteExperience). Drafts only: nothing is published, so no
 * visitor of any website ever sees what this run makes. The drafts are deleted
 * at the end (and swept again in after()).
 *
 * Scenario map: Marketing › Website Campaigns, Marketing › Website Occasions.
 */

const SITES = call('websiteExperienceSites', `query E2eWebsites { websiteExperienceSites { site url placements { placement components } } }`);
const CAMPAIGN = 'id name status version live_version has_unpublished_changes components { id type placement }';
const CREATE = `mutation E2eDraftCampaign($input: WebsiteCampaignInput!, $key: String) { createWebsiteCampaign(input: $input, client_key: $key) { ${CAMPAIGN} } }`;
const UPDATE = `mutation E2eSaveCampaign($id: ID!, $version: Int!, $input: WebsiteCampaignInput!) { updateWebsiteCampaign(id: $id, expected_version: $version, input: $input) { ${CAMPAIGN} } }`;
const VALIDATE = `query E2eCheckCampaign($id: ID) { validateWebsiteCampaign(id: $id) { ok issues { path message } } }`;
const PREVIEW = `query E2ePreview($input: WebsiteExperiencePreviewInput!) { websiteExperiencePreview(input: $input) { url site path config_json } }`;
const DELETE = `mutation E2eDeleteCampaign($id: ID!) { deleteWebsiteCampaignDraft(id: $id) }`;
const MINE = call('websiteCampaignsTable', `query E2eCampaigns { websiteCampaignsTable(query: { search: "e2e", page_size: 100, filters: [{ field: "status", op: eq, value: "DRAFT" }] }) { rows { id name } } }`);
const OCCASION = `mutation E2eDraftOccasion($input: WebsiteOccasionInput!) { createWebsiteOccasion(input: $input) { id status version } }`;
const CHECK_OCCASION = `query E2eCheckOccasion($id: ID) { validateWebsiteOccasion(id: $id) { ok issues { path message } } }`;
const DELETE_OCCASION = `mutation E2eDeleteOccasion($id: ID!) { deleteWebsiteOccasionDraft(id: $id) }`;
const PUBLISH = call('publishWebsiteCampaign', `mutation E2eRefusedPublish { publishWebsiteCampaign(id: "000000000000000000000000", expected_version: 1) { id } }`);
const SWITCH = call('setWebsiteExperienceSwitch', `mutation E2eRefusedSwitch { setWebsiteExperienceSwitch(kind: CAMPAIGN, enabled: false, reason: "e2e refused") { max_intrusive } }`);

interface Campaign {
  id: string;
  name: string;
  status: string;
  version: number;
  live_version: number | null;
  components: Array<{ id: string; type: string; placement: string }>;
}
interface Issue {
  path: string;
  message: string;
}

const bar = (heading: string) => ({ type: 'ANNOUNCEMENT_BAR', values: { heading, cta_label: 'See pods', cta_url: '/about' } });
const server = (): string => new URL(String(Cypress.env('GRAPHQL_URL'))).origin;

describe('API · Website Campaigns and Occasions: drafts stay private, previews are real, outsiders are refused', { testIsolation: false }, () => {
  const name = (): string => `e2e ${runMarker(runAccount().stamp, 'mweb')} website`;
  let memberToken = '';

  before(() => {
    signInRunMember().then((token) => {
      memberToken = token;
    });
  });

  after(() => {
    asRole('CITY_ADMIN', (token) =>
      cy.gql<{ websiteCampaignsTable: { rows: Array<{ id: string; name: string }> } }>(MINE.query, {}, { token }).then(({ websiteCampaignsTable }) =>
        websiteCampaignsTable.rows.filter((row) => row.name.includes(runAccount().stamp)).forEach((row) => cy.gql(DELETE, { id: row.id }, { token })),
      ),
    );
    revokeRunRoles(['CITY_ADMIN', 'ZONAL_ADMIN']);
  });

  it('WX-01 the four websites are registered with their places', () => {
    asRole('CITY_ADMIN', (token) =>
      cy.gql<{ websiteExperienceSites: Array<{ site: string; url: string; placements: Array<{ placement: string; components: string[] }> }> }>(SITES.query, {}, { token }).then(({ websiteExperienceSites: sites }) => {
        expect(sites.map((one) => one.site)).to.have.members(['MAIN', 'EARNWITH', 'ADS', 'PARTNERS']);
        for (const site of sites) {
          expect(site.url, site.site).to.match(/^https?:\/\//);
          const top = site.placements.find((one) => one.placement === 'TOP_BAR');
          expect(top?.components, `${site.site} top bar`).to.include.members(['ANNOUNCEMENT_BAR', 'GREETING_STRIP']);
        }
      }),
    );
  });

  it('WX-02 a campaign draft is saved, checked, previewed and deleted, and no visitor sees it', () => {
    asRole('CITY_ADMIN', (token) => {
      const key = `e2e-${runAccount().stamp}`;
      const input = { name: name(), sites: ['MAIN'], components: [bar('')] };
      cy.gql<{ createWebsiteCampaign: Campaign }>(CREATE, { input, key }, { token }).then(({ createWebsiteCampaign: draft }) => {
        expect(draft.status).to.equal('DRAFT');
        cy.gql<{ createWebsiteCampaign: Campaign }>(CREATE, { input, key }, { token }).its('createWebsiteCampaign.id').should('equal', draft.id);
        cy.gql<{ validateWebsiteCampaign: { ok: boolean; issues: Issue[] } }>(VALIDATE, { id: draft.id }, { token }).then(({ validateWebsiteCampaign: check }) => {
          expect(check.ok).to.equal(false);
          expect(check.issues.map((issue) => issue.path)).to.include('components[0].values.heading');
        });
        const components = [{ ...bar(`Heading ${runAccount().stamp}`), id: draft.components[0].id }];
        cy.gql<{ updateWebsiteCampaign: Campaign }>(UPDATE, { id: draft.id, version: draft.version, input: { components } }, { token }).then(({ updateWebsiteCampaign: saved }) => {
          expect(saved.version).to.equal(draft.version + 1);
          expect(saved.live_version, 'never published').to.be.null;
        });
        cy.gqlRaw(UPDATE, { id: draft.id, version: draft.version, input: { name: `${name()} again` } }, { token }).then((body) => {
          expect(body.errors?.[0]?.extensions?.code).to.equal('VERSION_CONFLICT');
        });
        cy.gql<{ websiteExperiencePreview: { url: string; config_json: string } }>(PREVIEW, { input: { site: 'MAIN', campaign_ids: [draft.id], include_active: false } }, { token }).then(({ websiteExperiencePreview: preview }) => {
          expect(preview.url).to.contain('wx_preview=');
          expect(preview.config_json).to.contain(`Heading ${runAccount().stamp}`);
        });
        cy.request(`${server()}/wx/config?site=MAIN&path=/`).then((answer) => {
          expect(answer.body).to.include({ v: 1, site: 'MAIN', path: '/' });
          expect(JSON.stringify(answer.body), 'what visitors are sent').to.not.contain(runAccount().stamp);
        });
        cy.gql<{ deleteWebsiteCampaignDraft: boolean }>(DELETE, { id: draft.id }, { token }).its('deleteWebsiteCampaignDraft').should('equal', true);
      });
    });
  });

  it('WX-03 markup, another company’s link and a place a component cannot go are refused before anything is saved', () => {
    const bad = (message: string): Refusal => ({ code: 'BAD_USER_INPUT', message });
    asRole('CITY_ADMIN', (token) => {
      const create = (component: Record<string, unknown>) => cy.gqlRaw(CREATE, { input: { name: name(), sites: ['MAIN'], components: [component] } }, { token });
      create(bar('<b>Hi</b>')).then((body) => expectRefused('createWebsiteCampaign', body, bad('components[0].values.heading: Plain text only: no HTML.')));
      create({ ...bar('Hi'), placement: 'FOOTER' }).then((body) => expectRefused('createWebsiteCampaign', body, bad('components[0].placement: ANNOUNCEMENT_BAR goes in TOP_BAR.')));
      create({ type: 'ANNOUNCEMENT_BAR', values: { heading: 'Hi', cta_label: 'Go', cta_url: 'https://example.com' } }).then((body) =>
        expect(body.errors?.[0]?.message).to.contain('Links to example.com are not allowed here'),
      );
    });
  });

  it('WX-04 an occasion whose date moves cannot simply repeat', () => {
    asRole('CITY_ADMIN', (token) => {
      const day = 24 * 60 * 60 * 1000;
      const input = {
        name: name(),
        occasion_type: 'DIWALI',
        sites: ['MAIN'],
        recurrence: 'ANNUAL',
        starts_at: new Date(Date.now() + 10 * day).toISOString(),
        ends_at: new Date(Date.now() + 12 * day).toISOString(),
        components: [{ type: 'GREETING_STRIP', values: { heading: 'Happy Diwali', shapes: ['DIYA'] } }],
      };
      cy.gql<{ createWebsiteOccasion: { id: string; status: string } }>(OCCASION, { input }, { token }).then(({ createWebsiteOccasion: draft }) => {
        expect(draft.status).to.equal('DRAFT');
        cy.gql<{ validateWebsiteOccasion: { ok: boolean; issues: Issue[] } }>(CHECK_OCCASION, { id: draft.id }, { token }).then(({ validateWebsiteOccasion: check }) => {
          expect(check.ok).to.equal(false);
          expect(check.issues.map((issue) => issue.path)).to.deep.equal(['recurrence']);
        });
        cy.gql<{ deleteWebsiteOccasionDraft: boolean }>(DELETE_OCCASION, { id: draft.id }, { token }).its('deleteWebsiteOccasionDraft').should('equal', true);
      });
    });
  });

  it('WX-05 a member and ZONAL_ADMIN read, make and publish nothing; a city admin does not hold the emergency switch', () => {
    const calls = [SITES, MINE, PUBLISH, SWITCH, call('createWebsiteCampaign', `mutation E2eRefusedCampaign { createWebsiteCampaign(input: { name: "e2e refused" }) { id } }`)];
    expectCallsRefused(memberToken, calls);
    asRole('ZONAL_ADMIN', (token) => expectCallsRefused(token, calls));
    asRole('CITY_ADMIN', (token) => expectCallsRefused(token, [SWITCH]));
  });
});
