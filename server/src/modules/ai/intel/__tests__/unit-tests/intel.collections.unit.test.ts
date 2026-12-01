/**
 * Which collections and fields Intel may read: what is protected whatever the
 * settings say, what a connector's mode allows on top, and what a query may
 * never mention. Names come from the real production and Lite databases.
 */
import { assertReadable, assertWritable, chosenCollections, collectionMode, excludedCollections, isPermitted, modeOf, NO_COLLECTIONS, noCollections } from '../../connectors/mongo/mongo.permissions';
import { isSensitiveField, protectedReason, PROTECTED_REASONS, protectedText } from '../../connectors/mongo/mongo.protected';
import { mongoDriver, roundedCount } from '../../connectors/mongo/mongo.connector';

const ENTRY = '64b7f0c2a1b2c3d4e5f60719';
const connector = (config: Record<string, unknown>, env_entry_id = 'staging') => ({ name: 'Staging database', config, env_entry_id });

describe('protectedReason', () => {
  it.each([
    ['SIGN_IN', ['otpchallenges', 'lite_otps', 'e2eonetimecodes', 'loginactivities', 'appsessions', 'truecallerrequests', 'portalsecurityverifications']],
    ['SECRET', ['enventries', 'lite_env_entries', 'envaccessgrants', 'apikeys', 'tableapitokens', 'expopushtokens', 'pushkeys', 'pushsubscriptions', 'iossignings', 'commsproviders', 'partnerintegrations', 'socialaccounts', 'socialpendingconnects', 'waconnections', 'mailautomationaccounts', 'socialwebhookdeliveries', 'mcpauthrequests', 'e2erunsettings']],
    ['PAYMENT', ['payments', 'payment_gateway_refunds', 'payoutevents', 'failedpaymentcases', 'wallets', 'wallettransactions', 'walletwithdrawals', 'sendmoneytransfers', 'giftcards', 'physicalgiftcards']],
    ['STAFF', ['hr_employees', 'hr_compensations', 'hr_payroll_lines', 'employeeexpenses', 'jobapplications', 'interviews']],
    ['IDENTITY', ['userverifications', 'contracts', 'useraddresses']],
    ['PRIVATE', ['podmessages', 'venuechatmessages', 'staffmessages', 'supportchatmessages', 'socialconversations', 'waleadmessages', 'wamessagelogs', 'emaillogs', 'lite_email_logs', 'communicationlogs', 'contactsyncs', 'askduncitmemories', 'usernotifications', 'social_auto_replies']],
    ['SYSTEM', ['system.users', 'intel_messages', 'intel_connectors', 'intel_gmail_accounts', 'datacloneconnections', 'dbbackups', 'entitychangelogs', 'podauditlogs', 'telemetrylogs', 'graphqltraces']],
  ])('%s data is never read', (reason, names) => {
    for (const name of names) expect([name, protectedReason(name)]).toEqual([name, reason]);
  });

  it('is decided by the name alone, however it is written', () => {
    expect(protectedReason('Payments')).toBe('PAYMENT');
    expect(protectedReason('new_bank_accounts')).toBe('PAYMENT');
    expect(protectedReason('partner_api_keys')).toBe('SECRET');
  });

  it('leaves business data readable', () => {
    for (const name of ['pods', 'podmembers', 'podideas', 'clubs', 'venues', 'venueslots', 'venueleads', 'hosts', 'hostleads', 'users', 'locations', 'categories', 'productorders', 'store_products', 'expenses', 'financesettings', 'cointransactions', 'challenges', 'surveys', 'socialposts', 'socialcomments', 'socialaccountsnapshots', 'marketingcampaigns', 'competitors', 'tickets', 'employee_targets', 'lite_events', 'lite_registrations', 'lite_users']) {
      expect([name, protectedReason(name)]).toEqual([name, null]);
    }
  });

  it('has words for every reason', () => {
    for (const reason of PROTECTED_REASONS) expect(protectedText(reason)).toMatch(/always protected$/);
  });
});

describe('isSensitiveField', () => {
  it.each(['password', 'passwordHash', 'code_hash', 'otp', 'email_verification_otp_hash', 'refresh_token', 'webhook_secret', 'apiKey', 'private_key_pem', 'account_number', 'accountNumberSealed', 'ifsc_code', 'upi_id', 'bank_account', 'pan', 'pan_number', 'panNumber', 'aadhar_number', 'aadhaarNo', 'passport_photo_url', 'cvv', 'mpin'])('protects %s', (field) => {
    expect(isSensitiveField(field)).toBe(true);
  });

  it.each(['pincode', 'company', 'shipping_fee', 'hashtags', 'occupied', 'passengers', 'opinion', 'status', 'span', 'email', 'databank', 'created_at'])('leaves %s alone', (field) => {
    expect(isSensitiveField(field)).toBe(false);
  });
});

describe('collection mode', () => {
  it('is what was saved', () => {
    expect(modeOf({ collection_mode: 'AUTO', collections: ['pods'] }, ENTRY)).toBe('AUTO');
    expect(modeOf({ collection_mode: 'CUSTOM', collections: [] }, 'staging')).toBe('CUSTOM');
  });

  it('is automatic for a built-in database saved before modes existed with nothing chosen', () => {
    expect(collectionMode(connector({ collections: [] }))).toBe('AUTO');
    expect(collectionMode(connector({}))).toBe('AUTO');
    expect(modeOf(undefined, 'lite-production')).toBe('AUTO');
  });

  it('keeps the collections an admin had chosen, and never opens a database added from the Tech portal', () => {
    expect(collectionMode(connector({ collections: ['pods'] }))).toBe('CUSTOM');
    expect(collectionMode(connector({ collections: [] }, ENTRY))).toBe('CUSTOM');
    expect(collectionMode(connector({ collection_mode: 'EVERYTHING', collections: [] }, ENTRY))).toBe('CUSTOM');
  });

  it('reads only names from a saved list', () => {
    expect(chosenCollections({ config: { collections: ['pods', 7, null] } })).toEqual(['pods']);
    expect(excludedCollections({ config: { excluded_collections: 'pods' } })).toEqual([]);
  });
});

describe('what a connector may read', () => {
  const auto = connector({ collection_mode: 'AUTO', excluded_collections: ['users'] });
  const custom = connector({ collection_mode: 'CUSTOM', collections: ['pods', 'payments'] });

  it('AUTO: everything that is not protected or left out, including a collection nobody has seen yet', () => {
    expect(isPermitted(auto, 'pods')).toBe(true);
    expect(isPermitted(auto, 'some_new_feature')).toBe(true);
    expect(isPermitted(auto, 'users')).toBe(false);
    expect(isPermitted(auto, 'payments')).toBe(false);
    expect(isPermitted(auto, '')).toBe(false);
  });

  it('CUSTOM: only the chosen ones, and never a protected one even if it was saved', () => {
    expect(isPermitted(custom, 'pods')).toBe(true);
    expect(isPermitted(custom, 'clubs')).toBe(false);
    expect(isPermitted(custom, 'payments')).toBe(false);
  });

  it('says why a collection is refused', () => {
    expect(() => assertReadable(auto, 'pods')).not.toThrow();
    expect(() => assertReadable(auto, 'payments')).toThrow('Collection "payments" cannot be read: payments, wallets and bank data are always protected.');
    expect(() => assertReadable(auto, 'users')).toThrow('Collection "users" is not permitted on Staging database.');
  });

  it('allows changes only on collections chosen by name', () => {
    expect(() => assertWritable(custom, 'pods')).not.toThrow();
    expect(() => assertWritable(auto, 'pods')).toThrow(/allows reading only/);
    expect(() => assertWritable(custom, 'payments')).toThrow(/always protected/);
  });

  it('knows when nothing can be read until an admin chooses', () => {
    expect(noCollections(auto)).toBe(false);
    expect(noCollections(custom)).toBe(false);
    expect(noCollections(connector({ collection_mode: 'CUSTOM', collections: [] }))).toBe(true);
    expect(noCollections(connector({ collection_mode: 'CUSTOM', collections: ['payments'] }))).toBe(true);
    expect(mongoDriver.setup(connector({ collection_mode: 'CUSTOM', collections: [] }))).toBe(NO_COLLECTIONS);
    expect(mongoDriver.setup(auto)).toBe('');
  });
});

describe('roundedCount', () => {
  it('keeps small counts exact and large ones to two digits, so a busy collection is not indexed again all day', () => {
    expect([0, 7, 99, 100, 104, 1234, 1284, 999_999].map(roundedCount)).toEqual([0, 7, 99, 100, 100, 1200, 1300, 1_000_000]);
  });
});
