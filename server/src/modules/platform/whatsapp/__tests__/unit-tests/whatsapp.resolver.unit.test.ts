import { waAutomationResolvers } from '../../whatsapp.resolver';
import { whatsappAdminService } from '../../whatsapp.admin';
import { whatsappPreferenceService } from '../../whatsapp.preference.service';
import { whatsappPreferenceLog } from '../../whatsapp.preference.log';
import { deleteTemplate } from '@modules/platform/aisensy/aisensy.project';
import { createCampaignOnce as createCampaign, createTemplateOnce as createTemplate } from '@modules/platform/aisensy/aisensy.createGuard';
import { forgetCatalogue } from '../../delivery/delivery.catalogue';
import { LOGS_READER } from '@middleware/rbac';
import { makeContext } from '@test/harness';

jest.mock('../../whatsapp.admin', () => ({
  whatsappAdminService: {
    scenarios: jest.fn(), logById: jest.fn(), defaultMedia: jest.fn(), setEnabled: jest.fn(), reconcile: jest.fn(),
    provision: jest.fn(), setMedia: jest.fn(), setDefaultMedia: jest.fn(),
  },
}));
jest.mock('../../whatsapp.preference.service', () => ({
  whatsappPreferenceService: { mine: jest.fn(), setMine: jest.fn(), setAllMine: jest.fn(), noteReason: jest.fn() },
}));
jest.mock('../../whatsapp.preference.log', () => ({
  whatsappPreferenceLog: { table: jest.fn(), detail: jest.fn() },
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  deleteTemplate: jest.fn(),
}));
jest.mock('../../delivery/delivery.catalogue', () => ({ forgetCatalogue: jest.fn() }));
jest.mock('@modules/platform/aisensy/aisensy.createGuard', () => ({
  createCampaignOnce: jest.fn(), createTemplateOnce: jest.fn(),
}));

const admin = whatsappAdminService as unknown as Record<string, jest.Mock>;
const prefs = whatsappPreferenceService as unknown as Record<string, jest.Mock>;
const preferenceLog = whatsappPreferenceLog as unknown as Record<string, jest.Mock>;
const Q = waAutomationResolvers.Query as Record<string, (...a: any[]) => any>;
const M = waAutomationResolvers.Mutation as Record<string, (...a: any[]) => any>;
const comms = makeContext({ id: 'c1', roles: ['COMMUNICATIONS_MANAGER'] });
const logsReader = makeContext({ id: 'l1', roles: [LOGS_READER] });
const member = makeContext({ id: 'm1', roles: ['USER'] });
const anonymous = makeContext(null);

beforeEach(() => jest.clearAllMocks());

describe('the Communications console', () => {
  it('reads scenarios and default media, and refuses everyone else', () => {
    Q.whatsappScenarios({}, {}, comms);
    Q.whatsappDefaultMedia({}, {}, comms);
    expect(admin.scenarios).toHaveBeenCalledTimes(1);
    expect(admin.defaultMedia).toHaveBeenCalledTimes(1);
    for (const name of ['whatsappScenarios', 'whatsappDefaultMedia']) {
      expect(() => Q[name]({}, {}, logsReader)).toThrow();
      expect(() => Q[name]({}, {}, member)).toThrow();
    }
  });

  it('opens one message log row for the console and for the Logs console', () => {
    Q.whatsappMessageLog({}, { id: 'r1' }, comms);
    Q.whatsappMessageLog({}, { id: 'r2' }, logsReader);
    expect(admin.logById).toHaveBeenNthCalledWith(1, 'r1');
    expect(admin.logById).toHaveBeenNthCalledWith(2, 'r2');
    expect(() => Q.whatsappMessageLog({}, { id: 'r3' }, member)).toThrow();
  });

  it('switches, reconciles and provisions as the signed-in user', () => {
    M.setWhatsappScenarioEnabled({}, { event_key: 'K', enabled: false }, comms);
    M.reconcileWhatsappScenarios({}, {}, comms);
    M.provisionWhatsappScenario({}, { event_key: 'K' }, comms);
    expect(admin.setEnabled).toHaveBeenCalledWith('K', false, 'c1');
    expect(admin.reconcile).toHaveBeenCalledWith('c1');
    expect(admin.provision).toHaveBeenCalledWith('K', 'c1');
    expect(() => M.setWhatsappScenarioEnabled({}, { event_key: 'K', enabled: true }, member)).toThrow();
    expect(() => M.reconcileWhatsappScenarios({}, {}, member)).toThrow();
    expect(() => M.provisionWhatsappScenario({}, { event_key: 'K' }, member)).toThrow();
  });

  it('sets scenario and default media, an absent filename becoming empty', () => {
    M.setWhatsappScenarioMedia({}, { event_key: 'K', url: 'https://i/x.png', filename: 'x.png' }, comms);
    expect(admin.setMedia).toHaveBeenLastCalledWith('K', 'https://i/x.png', 'x.png', 'c1');
    M.setWhatsappScenarioMedia({}, { event_key: 'K', url: 'https://i/x.png' }, comms);
    expect(admin.setMedia).toHaveBeenLastCalledWith('K', 'https://i/x.png', '', 'c1');
    M.setWhatsappScenarioMedia({}, { event_key: 'K', url: '', filename: null }, comms);
    expect(admin.setMedia).toHaveBeenLastCalledWith('K', '', '', 'c1');
    M.setWhatsappDefaultMedia({}, { kind: 'IMAGE', url: 'https://i/y.png', filename: 'y.png' }, comms);
    expect(admin.setDefaultMedia).toHaveBeenLastCalledWith('IMAGE', 'https://i/y.png', 'y.png', 'c1');
    M.setWhatsappDefaultMedia({}, { kind: 'DOCUMENT', url: '' }, comms);
    expect(admin.setDefaultMedia).toHaveBeenLastCalledWith('DOCUMENT', '', '', 'c1');
    expect(() => M.setWhatsappScenarioMedia({}, { event_key: 'K', url: 'u' }, member)).toThrow();
    expect(() => M.setWhatsappDefaultMedia({}, { kind: 'IMAGE', url: 'u' }, member)).toThrow();
  });
});

describe('AiSensy templates and campaigns', () => {
  const input = { name: 'welcome', category: 'UTILITY', language: 'en', type: 'TEXT', body: 'Hi {{1}}', sample: 'Hi Asha' };

  it('creates a template with the optional header and footer when given, and without when null or absent', () => {
    M.createAisensyTemplate({}, { input: { ...input, header_text: 'Welcome', footer_text: 'Team' } }, comms);
    expect(createTemplate).toHaveBeenLastCalledWith({ ...input, headerText: 'Welcome', footerText: 'Team' });
    M.createAisensyTemplate({}, { input: { ...input, header_text: null, footer_text: null } }, comms);
    expect(createTemplate).toHaveBeenLastCalledWith({ ...input, headerText: undefined, footerText: undefined });
    M.createAisensyTemplate({}, { input }, comms);
    expect(createTemplate).toHaveBeenLastCalledWith({ ...input, headerText: undefined, footerText: undefined });
    expect(() => M.createAisensyTemplate({}, { input }, member)).toThrow();
  });

  it('creates a campaign and deletes a template for the console only', async () => {
    (deleteTemplate as jest.Mock).mockResolvedValue(true);
    M.createAisensyCampaign({}, { input: { template_name: 't', campaign_name: 'c' } }, comms);
    await expect(M.deleteAisensyTemplate({}, { template_id: 'tid' }, comms)).resolves.toBe(true);
    expect(createCampaign).toHaveBeenCalledWith('t', 'c');
    expect(deleteTemplate).toHaveBeenCalledWith('tid');
    expect(() => M.createAisensyCampaign({}, { input: {} }, member)).toThrow();
    await expect(M.deleteAisensyTemplate({}, { template_id: 'x' }, member)).rejects.toThrow();
    expect(deleteTemplate).toHaveBeenCalledTimes(1);
  });

  it('forgets the cached template list only after AiSensy deleted the template', async () => {
    const order: string[] = [];
    (deleteTemplate as jest.Mock).mockImplementation(() => {
      order.push('delete');
      return Promise.resolve(true);
    });
    (forgetCatalogue as jest.Mock).mockImplementation(() => order.push('forget'));
    await M.deleteAisensyTemplate({}, { template_id: 'tid' }, comms);
    expect(order).toEqual(['delete', 'forget']);
  });

  it('keeps the cached template list when AiSensy refuses the delete', async () => {
    (deleteTemplate as jest.Mock).mockRejectedValue(new Error('AiSensy said no'));
    await expect(M.deleteAisensyTemplate({}, { template_id: 'tid' }, comms)).rejects.toThrow('AiSensy said no');
    expect(forgetCatalogue).not.toHaveBeenCalled();
  });

  it('lets a marketing manager make what a WhatsApp campaign needs, and delete nothing', async () => {
    const marketing = makeContext({ id: 'mk1', roles: ['MARKETING_MANAGER'] });
    M.createAisensyTemplate({}, { input }, marketing);
    M.createAisensyCampaign({}, { input: { template_name: 't', campaign_name: 'c' } }, marketing);
    expect(createTemplate).toHaveBeenCalledTimes(1);
    expect(createCampaign).toHaveBeenCalledWith('t', 'c');
    await expect(M.deleteAisensyTemplate({}, { template_id: 'x' }, marketing)).rejects.toThrow();
    expect(() => Q.whatsappScenarios({}, {}, marketing)).toThrow();
  });
});

describe('a person’s own switches', () => {
  it('need only a signed-in account, and act on that account', () => {
    Q.myWhatsappPreference({}, {}, member);
    M.setMyWhatsappPreference({}, { category: 'marketing', enabled: false }, member);
    M.setAllMyWhatsappPreferences({}, { enabled: true }, member);
    M.noteMyWhatsappOptOutReason({}, { reason: 'PRIVACY' }, member);
    expect(prefs.noteReason).toHaveBeenCalledWith('m1', 'PRIVACY');
    expect(prefs.mine).toHaveBeenCalledWith('m1');
    expect(prefs.setMine).toHaveBeenCalledWith('m1', 'marketing', false);
    expect(prefs.setAllMine).toHaveBeenCalledWith('m1', true);
  });

  it('refuse a signed-out caller', () => {
    expect(() => Q.myWhatsappPreference({}, {}, anonymous)).toThrow();
    expect(() => M.setMyWhatsappPreference({}, { category: 'marketing', enabled: false }, anonymous)).toThrow();
    expect(() => M.setAllMyWhatsappPreferences({}, { enabled: true }, anonymous)).toThrow();
    expect(() => M.noteMyWhatsappOptOutReason({}, { reason: 'OTHER' }, anonymous)).toThrow('Not authenticated');
    expect(prefs.mine).not.toHaveBeenCalled();
    expect(prefs.noteReason).not.toHaveBeenCalled();
  });
});

describe('the WhatsApp preference log', () => {
  const query = { page: 2, page_size: 10 };

  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER', 'MARKETING_MANAGER'])('is read by %s', (role) => {
    const ctx = makeContext({ roles: [role] });
    Q.whatsappPreferenceLogsTable({}, { query }, ctx);
    Q.whatsappPreferenceLogDetail({}, { id: 'r1' }, ctx);
    expect(preferenceLog.table).toHaveBeenCalledWith(query);
    expect(preferenceLog.detail).toHaveBeenCalledWith('r1');
  });

  it.each(['USER', 'SUPPORT_USER', 'HOST', 'FINANCE_MANAGER', LOGS_READER])('is refused to %s', (role) => {
    const ctx = makeContext({ roles: [role] });
    expect(() => Q.whatsappPreferenceLogsTable({}, { query }, ctx)).toThrow('Access Denied');
    expect(() => Q.whatsappPreferenceLogDetail({}, { id: 'r1' }, ctx)).toThrow('Access Denied');
    expect(preferenceLog.table).not.toHaveBeenCalled();
    expect(preferenceLog.detail).not.toHaveBeenCalled();
  });

  it('is refused to nobody signed in', () => {
    expect(() => Q.whatsappPreferenceLogsTable({}, { query }, anonymous)).toThrow('Not authenticated');
    expect(() => Q.whatsappPreferenceLogDetail({}, { id: 'r1' }, anonymous)).toThrow('Not authenticated');
  });
});
