/// <reference types="cypress" />
import { revokeRunRoles, signInRunMember } from '../../../support/access-steps';
import { asRole, call, expectCallsRefused, expectRead } from '../../../support/api-staff';

/**
 * CRM › WhatsApp Lead Generator (/tools/whatsapp, crm/whatsapp): the gateway
 * connection and the communities, groups, contacts and user leads it has
 * cached — all CRM_RW (SUPER_ADMIN, CRM_MANAGER).
 *
 * Read-only and offline on purpose: waConnection and waAccounts are the STORED
 * status (no gateway call) and never return the API key; the counters and lists read
 * the cache, as do the contact filters, the advanced lead filter, the lists, the
 * bulk sends, the sending limits and the gateway logs. Nothing connects, scans a
 * QR, extracts, sends a message, starts a bulk send or fetches group members —
 * each of those reaches the real WhatsApp gateway and real people.
 *
 * Scenario map: CRM › WhatsApp Lead Generator.
 */

const CONNECTION = call('waConnection', `query E2eWaConnection { waConnection { base_url session_id has_api_key status phone connected_at } }`);
const ACCOUNTS = call('waAccounts', `query E2eWaAccounts { waAccounts { id status phone name is_linked } }`);
const STATS = call('waLeadStats', `query E2eWaStats { waLeadStats { total_leads total_communities total_groups total_contacts } }`);
const page = (field: string) =>
  call(field, `query E2eWa${field} { ${field}(input: { page: 1, page_size: 1 }) { total page_size items { id } } }`);
const LISTS = {
  total_communities: page('waCommunities'),
  total_groups: page('waGroups'),
  total_contacts: page('waContacts'),
  total_leads: page('waUserLeads'),
} as const;
const LEAD_PAGE = (advanced: string) =>
  call('waUserLeads', `query E2eWaLeads { waUserLeads(input: { page: 1, page_size: 5, ${advanced} }) { total items { id stage do_not_campaign tags source_groups { jid name } } } }`);
const COUNT = call('waCountLeads', `query E2eWaCount { waCountLeads(query: { advanced: { match: "ALL", rules: [{ field: "do_not_campaign", op: "is_true" }] } }) }`);
const CONTACTS = call(
  'waContacts',
  `query E2eWaContactFilter { waContacts(input: { page: 1, page_size: 5, filters: [{ field: "number_hidden", op: "is_true" }] }) { total items { phone number_hidden display_name groups { jid name } } } }`,
);
const OPS = {
  facets: call('waLeadFacets', `query E2eWaFacets { waLeadFacets { cities { value count } stages { value count } } }`),
  contactFacets: call('waContactFacets', `query E2eWaContactFacets { waContactFacets { groups { value count } accounts { value label count } } }`),
  lists: call('waLeadLists', `query E2eWaLists { waLeadLists { id name kind leads_count sendable_count } }`),
  broadcasts: call('waBroadcasts', `query E2eWaBroadcasts { waBroadcasts(input: { page: 1, page_size: 1 }) { total items { id status sent total } } }`),
  safety: call('waSafety', `query E2eWaSafety { waSafety { daily_limit hourly_limit min_gap_seconds max_gap_seconds sent_today health reasons } }`),
  logs: call('waGatewayLogs', `query E2eWaLogs { waGatewayLogs(input: { page: 1, page_size: 1 }) { total items { id level code action } } }`),
  logSummary: call('waLogSummary', `query E2eWaLogSummary { waLogSummary { open_errors open_warnings } }`),
} as const;
const WRITES = [
  call('waSendMessage', `mutation E2eWaSend { waSendMessage(input: { phone: "919999999999", kind: "TEXT", text: "e2e" }) { id } }`),
  call('waPauseAllBroadcasts', `mutation E2eWaPause { waPauseAllBroadcasts }`),
  call('waResolveGatewayLogs', `mutation E2eWaResolve { waResolveGatewayLogs(ids: []) }`),
  call('waAddAccount', `mutation E2eWaAdd { waAddAccount { id } }`),
  call('waLogout', `mutation E2eWaLogout { waLogout { id } }`),
  call('waPairingCode', `mutation E2eWaPair { waPairingCode(phone: "919999999999") }`),
];
/** What one account knows: as many people as its facet counts, part of everyone, each naming the account. */
const expectOnlyAccount = (token: string, { value, count }: { value: string; count: number }, everyone: number): void => {
  const own = call('waContacts', `query E2eWaOwn { waContacts(input: { page: 1, page_size: 5, account: "${value}" }) { total items { accounts } } }`);
  expectRead<{ total: number; items: { accounts: string[] }[] }>(token, own).then((list) => {
    expect(list.total, 'matches its facet').to.equal(count);
    expect(list.total, 'part of everyone').to.be.at.most(everyone);
    list.items.forEach((contact) => expect(contact.accounts, 'names the account').to.include(value));
  });
};
const QR = call('waQr', `query E2eWaQr { waQr { status } }`);

describe('API · WhatsApp Lead Generator: the stored connection and the cached counts agree', { testIsolation: false }, () => {
  let memberToken = '';

  before(() => {
    signInRunMember().then((token) => {
      memberToken = token;
    });
  });

  after(() => {
    revokeRunRoles(['CRM_MANAGER', 'CITY_ADMIN']);
  });

  it('CWG-01 CRM_MANAGER reads the stored gateway connection: a known status and whether a key is set', () => {
    asRole('CRM_MANAGER', (token) => {
      expectRead<Record<string, unknown>>(token, CONNECTION).then((connection) => {
        expect(['DISCONNECTED', 'CONNECTING', 'CONNECTED', 'ERROR'], 'status').to.include(connection.status);
        expect(connection.has_api_key, 'key flag').to.be.a('boolean');
      });
    });
  });

  it('CWG-02 each dashboard counter equals the total of the list it summarises', () => {
    asRole('CRM_MANAGER', (token) => {
      expectRead<Record<keyof typeof LISTS, number>>(token, STATS).then((stats) => {
        (Object.keys(LISTS) as Array<keyof typeof LISTS>).forEach((counter) => {
          expectRead<{ total: number; page_size: number; items: unknown[] }>(token, LISTS[counter]).then((list) => {
            expect(list.total, `${counter} matches its list`).to.equal(stats[counter]);
            expect(list.items.length, 'one page').to.be.at.most(list.page_size);
          });
        });
      });
    });
  });

  it('CWG-03 a member and CITY_ADMIN are refused the connection, the QR, the counters and the lists', () => {
    const calls = [CONNECTION, ACCOUNTS, QR, STATS, ...Object.values(LISTS)];
    expectCallsRefused(memberToken, calls);
    asRole('CITY_ADMIN', (token) => expectCallsRefused(token, calls));
  });

  it('CWG-04 an advanced filter counts exactly the leads it lists, and splits the leads in two', () => {
    asRole('CRM_MANAGER', (token) => {
      const rule = (op: string) => `advanced: { match: "ALL", rules: [{ field: "do_not_campaign", op: "${op}" }] }`;
      expectRead<{ total: number; items: { do_not_campaign: boolean }[] }>(token, LEAD_PAGE(rule('is_true'))).then((flagged) => {
        flagged.items.forEach((lead) => expect(lead.do_not_campaign, 'flagged lead').to.equal(true));
        expectRead<number>(token, COUNT).then((count) => expect(count, 'count').to.equal(flagged.total));
        expectRead<{ total: number }>(token, LEAD_PAGE(rule('is_false'))).then((rest) => {
          expectRead<{ total_leads: number }>(token, STATS).then((stats) => {
            expect(flagged.total + rest.total, 'flagged + the rest').to.equal(stats.total_leads);
          });
        });
      });
    });
  });

  it('CWG-05 a contact whose number WhatsApp hides never shows one', () => {
    asRole('CRM_MANAGER', (token) => {
      expectRead<{ items: { phone: string; number_hidden: boolean }[] }>(token, CONTACTS).then((page) => {
        page.items.forEach((contact) => expect([contact.number_hidden, contact.phone], 'hidden contact').to.deep.equal([true, '']));
      });
    });
  });

  it('CWG-06 the sending limits stay inside their ceilings and the health is a known word', () => {
    asRole('CRM_MANAGER', (token) => {
      expectRead<Record<string, number | string>>(token, OPS.safety).then((safety) => {
        expect(safety.daily_limit, 'daily').to.be.within(1, 500);
        expect(safety.hourly_limit, 'hourly').to.be.within(1, 60);
        expect(safety.min_gap_seconds, 'gap').to.be.at.least(20);
        expect(safety.max_gap_seconds, 'gap order').to.be.at.least(Number(safety.min_gap_seconds));
        expect(['OK', 'CAUTION', 'STOP'], 'health').to.include(safety.health);
      });
    });
  });

  it('CWG-08 every account has one id and one number, and showing one account never shows more than all of them', () => {
    asRole('CRM_MANAGER', (token) => {
      expectRead<{ id: string; phone: string | null; is_linked: boolean }[]>(token, ACCOUNTS).then((accounts) => {
        expect(accounts[0].id, 'first account').to.equal('default');
        expect(new Set(accounts.map((account) => account.id)).size, 'one id each').to.equal(accounts.length);
        accounts.forEach((account) => expect(account.is_linked, 'linked has a number').to.equal(account.phone !== null));
      });
      expectRead<{ accounts: { value: string; count: number }[] }>(token, OPS.contactFacets).then(({ accounts }) => {
        expectRead<{ total: number }>(token, LISTS.total_contacts).then((all) => {
          accounts.slice(0, 3).forEach((account) => expectOnlyAccount(token, account, all.total));
        });
      });
    });
  });

  it('CWG-07 a member and CITY_ADMIN are refused the filters, lists, bulk sends, limits, logs and every write', () => {
    const calls = [COUNT, CONTACTS, ...Object.values(OPS), ...WRITES];
    expectCallsRefused(memberToken, calls);
    asRole('CITY_ADMIN', (token) => expectCallsRefused(token, calls));
  });
});
