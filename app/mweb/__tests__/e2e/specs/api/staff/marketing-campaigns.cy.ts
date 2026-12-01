/// <reference types="cypress" />
import { runMarker } from '@duncit/utils';
import { ACCESS_DENIED, expectRefused, revokeRunRoles, signInRunAs, signInRunMember, type Refusal } from '../../../support/access-steps';
import { asRole, call, expectCallsRefused, expectOutsidersRefused, expectRead, expectTableRead, NO_ID } from '../../../support/api-staff';
import { runAccount } from '../../../support/run-account';

/**
 * Marketing › Campaigns (crm/marketing/campaigns): who may read and run which
 * channel, what an audience comes to before anything is sent, and a campaign
 * from its draft to its end. Driven as CITY_ADMIN, the campaign seat a run
 * account may hold.
 *
 * Inert by construction: the audience list matches nobody and is never added
 * to, so no campaign can reach anybody; every campaign stays a draft and is
 * deleted, and what a failed run left is swept in after().
 *
 * Scenario map: Marketing › Campaigns, Email campaigns, Campaign settings.
 */

const CAMPAIGN = 'id channel name description state actions audience { kind list_id } stats { total reachable sent pending }';
const TABLE = `query E2eCampaigns($channels: [CampaignChannel!], $list: ID, $search: String) {
  campaignsTable(channels: $channels, list_id: $list, query: { search: $search, page_size: 20 }) { total rows { ${CAMPAIGN} } }
}`;
const CHECK = `query E2eCampaignCheck($channel: CampaignChannel!, $audience: CampaignAudienceInput!, $devices: [CampaignDevice!]) {
  campaignAudienceCheck(channel: $channel, audience: $audience, devices: $devices) {
    list_id list_name total reachable accounts no_account skips { reason count } push { device count }
  }
}`;
const DASHBOARD = `query E2eCampaignDashboard($from: String!, $to: String!, $channels: [CampaignChannel!]) {
  campaignDashboard(from: $from, to: $to, channels: $channels) {
    currency drafts totals { campaigns sent delivery_rate open_rate } by_channel { channel campaigns }
  }
}`;
const SAVE = `mutation E2eSaveEmailCampaign($input: EmailCampaignInput!) { saveEmailCampaign(input: $input) { ${CAMPAIGN} } }`;
const LAUNCH = `mutation E2eLaunchCampaign($id: ID!, $schedule: CampaignScheduleInput!) {
  launchCampaign(channel: EMAIL, id: $id, schedule: $schedule) { ${CAMPAIGN} }
}`;
const DETAIL = `query E2eCampaignDetail($id: ID!) {
  campaignDetail(channel: EMAIL, id: $id) { campaign { ${CAMPAIGN} } email { subject body body_mode } skips { reason } links { url } }
}`;
const DELETE = `mutation E2eDeleteCampaign($id: ID!) { deleteCampaign(channel: EMAIL, id: $id) }`;
const SETTINGS = call('campaignSettings', `query E2eCampaignSettings { campaignSettings { quiet_enabled quiet_from quiet_to attribution_days app_devices } }`);
const UPDATE_SETTINGS = call(
  'updateCampaignSettings',
  `mutation E2eCampaignSettingsUpdate { updateCampaignSettings(input: { attribution_days: 7 }) { attribution_days } }`
);
const CREATE_LIST = `mutation E2eCampaignList($input: AudienceListInput!) { createAudienceList(input: $input) { id name member_count } }`;
const DELETE_LIST = `mutation E2eCampaignListDelete($id: ID!) { deleteAudienceList(id: $id) }`;
const LISTS = `query E2eCampaignLists($search: String) { audienceListsTable(query: { search: $search, page_size: 20 }) { rows { id name } } }`;

const table = (channel: string) => call('campaignsTable', `query E2eCampaignsGate { campaignsTable(channels: [${channel}], query: { page_size: 1 }) { total } }`);
const WHATSAPP_RATES = call('whatsappRates', `query E2eWhatsappRates { whatsappRates { currency_symbol } }`);
const EVERY_READ = [
  table('EMAIL'),
  table('WHATSAPP'),
  table('NOTIFICATION'),
  table('INSTAGRAM'),
  SETTINGS,
  call('campaignDetail', DETAIL, { id: NO_ID }),
  call('campaignRecipientsTable', `query E2eCampaignPeople($id: ID!) { campaignRecipientsTable(channel: EMAIL, id: $id) { total } }`, { id: NO_ID }),
  WHATSAPP_RATES,
  call('socialCampaignNetworks', `query E2eSocialNetworks { socialCampaignNetworks { channel } }`),
];
const ACTIONS = ['pauseCampaign', 'resumeCampaign', 'cancelCampaign', 'retryCampaign'].map((field) =>
  call(field, `mutation E2eCampaign_${field}($id: ID!) { ${field}(channel: EMAIL, id: $id) { id } }`, { id: NO_ID })
);

const bad = (message: string): Refusal => ({ code: 'BAD_USER_INPUT', message });
const DAY = 24 * 60 * 60 * 1000;
const iso = (daysFromNow: number) => new Date(Date.now() + daysFromNow * DAY).toISOString();

interface Row {
  id: string;
  name: string;
  state: string;
  actions: string[];
  stats: { total: number; reachable: number; sent: number; pending: number };
}

describe('API · Marketing campaigns: who may, what an audience comes to, and a draft that reaches nobody', { testIsolation: false }, () => {
  const marker = (): string => runMarker(runAccount().stamp, 'mweb');
  let member = '';
  let token = '';
  let list = '';

  const draft = (over: Record<string, unknown> = {}) => ({
    name: `${marker()} campaign`,
    description: 'An e2e campaign that reaches nobody',
    audience: { kind: 'LIST', list_id: list },
    schedule: { when: 'DRAFT' },
    ...over,
  });
  const campaigns = () => cy.gql<{ campaignsTable: { rows: Row[] } }>(TABLE, { channels: ['EMAIL'], list }, { token }).then(({ campaignsTable }) => campaignsTable.rows);

  before(() => {
    signInRunMember().then((t) => {
      member = t;
    });
  });

  after(() => {
    const { stamp } = runAccount();
    cy.gql<{ campaignsTable: { rows: Row[] } }>(TABLE, { channels: ['EMAIL'], search: stamp }, { token }).then(({ campaignsTable }) =>
      campaignsTable.rows.filter((row) => row.name.includes(stamp)).forEach((row) => cy.gqlRaw(DELETE, { id: row.id }, { token }))
    );
    cy.gql<{ audienceListsTable: { rows: Array<{ id: string; name: string }> } }>(LISTS, { search: stamp }, { token }).then(({ audienceListsTable }) =>
      audienceListsTable.rows.filter((row) => row.name.includes(stamp)).forEach((row) => cy.gql(DELETE_LIST, { id: row.id }, { token }))
    );
    revokeRunRoles(['CITY_ADMIN']);
  });

  it('MCA-01 signed out, a member and SUPPORT_USER read no campaign and act on none', () => {
    expectOutsidersRefused(member, EVERY_READ);
    asRole('SUPPORT_USER', (t) => expectCallsRefused(t, [...EVERY_READ, ...ACTIONS, UPDATE_SETTINGS]));
  });

  it('MCA-02 COMMUNICATIONS_MANAGER works with WhatsApp campaigns and with no other channel', () => {
    asRole('COMMUNICATIONS_MANAGER', (t) => {
      expectTableRead(t, table('WHATSAPP'));
      expectRead<{ currency_symbol: string }>(t, WHATSAPP_RATES).then((rates) => expect(rates.currency_symbol).to.have.length.above(0));
      expectCallsRefused(t, [table('EMAIL'), table('POPUP'), table('X'), ...ACTIONS, UPDATE_SETTINGS]);
    });
  });

  it('MCA-03 CITY_ADMIN reads the dashboard and the settings, and may not change how campaigns run', () => {
    signInRunAs(['CITY_ADMIN']).then((t) => {
      token = t;
      expectRead<{ attribution_days: number; app_devices: string[] }>(t, SETTINGS).then((settings) => {
        expect(settings.attribution_days).to.be.within(1, 90);
        expect(settings.app_devices.length).to.be.at.least(1);
      });
      cy.gqlRaw(UPDATE_SETTINGS.query, {}, { token: t }).then((body) => expectRefused('updateCampaignSettings', body, ACCESS_DENIED));
      cy.gql<{ campaignDashboard: { totals: { campaigns: number; delivery_rate: number; open_rate: number }; by_channel: Array<{ channel: string; campaigns: number }> } }>(
        DASHBOARD,
        { from: iso(-7), to: iso(0), channels: ['EMAIL', 'WHATSAPP', 'INSTAGRAM'] },
        { token: t }
      ).then(({ campaignDashboard: board }) => {
        const counted = board.by_channel.reduce((sum, row) => sum + row.campaigns, 0);
        expect(board.totals.campaigns, 'the channels add up').to.equal(counted);
        [board.totals.delivery_rate, board.totals.open_rate].forEach((rate) => expect(rate).to.be.within(0, 1));
      });
      cy.gqlRaw(DASHBOARD, { from: iso(-500), to: iso(0) }, { token: t }).then((body) => {
        expect(body.errors?.[0]?.extensions?.code, 'a range too long').to.equal('BAD_USER_INPUT');
      });
    });
  });

  it('MCA-04 an audience that matches nobody comes to nobody on every channel, before anything is sent', () => {
    const input = { name: `${marker()} list`, description: 'e2e', owner: 'E2E run', search: `zq${runAccount().stamp}nobodyzq` };
    cy.gql<{ createAudienceList: { id: string; member_count: number } }>(CREATE_LIST, { input }, { token }).then(({ createAudienceList }) => {
      expect(createAudienceList.member_count).to.equal(0);
      list = createAudienceList.id;
      ['EMAIL', 'WHATSAPP', 'NOTIFICATION'].forEach((channel) => {
        cy.gql<{ campaignAudienceCheck: { list_id: string; total: number; reachable: number; skips: unknown[] } }>(
          CHECK,
          { channel, audience: { kind: 'LIST', list_id: list }, devices: channel === 'NOTIFICATION' ? ['ANDROID'] : null },
          { token }
        ).then(({ campaignAudienceCheck: check }) => {
          expect({ list_id: check.list_id, total: check.total, reachable: check.reachable, skips: check.skips.length }, channel).to.deep.equal({
            list_id: list,
            total: 0,
            reachable: 0,
            skips: 0,
          });
        });
      });
      cy.gqlRaw(CHECK, { channel: 'EMAIL', audience: { kind: 'LIST', list_id: 'no-such-list' } }, { token }).then((body) => {
        expect(body.errors?.[0]?.extensions?.code, 'a list id that is none').to.equal('BAD_USER_INPUT');
      });
    });
  });

  it('MCA-05 a campaign needs a name and an audience, and keeps what was written as a draft', () => {
    cy.gqlRaw(SAVE, { input: draft({ name: 'ab' }) }, { token }).then((body) => {
      expect(body.errors?.[0]?.extensions, 'a name too short').to.include({ code: 'BAD_USER_INPUT', field: 'name' });
    });
    cy.gqlRaw(SAVE, { input: draft({ audience: { kind: 'LIST' } }) }, { token }).then((body) => {
      expect(body.errors?.[0]?.extensions, 'no list picked').to.include({ code: 'BAD_USER_INPUT', field: 'audience' });
    });
    cy.gql<{ saveEmailCampaign: Row }>(SAVE, { input: draft({ subject: 'Hello from e2e', body_mode: 'TEXT', body: 'Read https://duncit.com first.' }) }, { token }).then(
      ({ saveEmailCampaign: saved }) => {
        expect(saved.state).to.equal('DRAFT');
        expect(saved.actions, 'what may be done with a draft').to.include.members(['EDIT', 'LAUNCH', 'DELETE', 'DUPLICATE']);
        cy.gql<{ campaignDetail: { email: { subject: string; body: string; body_mode: string } } }>(DETAIL, { id: saved.id }, { token }).then(({ campaignDetail }) => {
          expect(campaignDetail.email).to.include({ subject: 'Hello from e2e', body: 'Read https://duncit.com first.', body_mode: 'TEXT' });
        });
        campaigns().then((rows) => expect(rows.map((row) => row.id), 'listed under its audience').to.deep.equal([saved.id]));
      }
    );
  });

  it('MCA-06 it cannot start with nobody to reach or with half of it missing, and it is deleted once', () => {
    campaigns().then(([saved]) => {
      cy.gqlRaw(LAUNCH, { id: saved.id, schedule: { when: 'NOW' } }, { token }).then((body) =>
        expectRefused('launchCampaign', body, bad('Nobody in this audience can be reached by email'))
      );
      cy.gqlRaw(LAUNCH, { id: saved.id, schedule: { when: 'LATER', at: iso(-1) } }, { token }).then((body) =>
        expectRefused('launchCampaign', body, bad('That time has passed. Pick a later one, or send it now.'))
      );
      campaigns().then(([still]) => expect(still.state, 'it is still the draft it was').to.equal('DRAFT'));
      cy.gql<{ deleteCampaign: boolean }>(DELETE, { id: saved.id }, { token }).its('deleteCampaign').should('equal', true);
      cy.gqlRaw(DELETE, { id: saved.id }, { token }).then((body) => expectRefused('deleteCampaign', body, { code: 'NOT_FOUND', message: 'Campaign not found' }));
      campaigns().then((rows) => expect(rows).to.deep.equal([]));
    });
  });
});
