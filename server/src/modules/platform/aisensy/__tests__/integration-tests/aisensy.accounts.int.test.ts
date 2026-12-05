import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { AisensyAccountModel, type AisensyAccountDoc } from '../../aisensy.accounts.model';
import {
  AISENSY_ACCOUNT_LIMIT,
  AISENSY_PROJECT_ID_RE,
  aisensyAccountExists,
  aisensyCredentials,
  DEFAULT_AISENSY_ACCOUNT,
  isDefaultAccount,
  listAisensyAccounts,
  notePhone,
  removeAisensyAccount,
  saveAisensyAccount,
} from '../../aisensy.accounts';

// The Tech-portal values are the only outside input; Mongo and the sealing are real.
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

const env: Record<string, string | undefined> = {};
const PROJECT_ID = '64f1a2b3c4d5e6f7a8b9c0d1';

beforeEach(() => {
  for (const key of Object.keys(env)) delete env[key];
  (getRuntimeEnvValue as jest.MockedFunction<typeof getRuntimeEnvValue>).mockImplementation(async (key: string) => env[key] as string);
});

async function errorOf(promise: Promise<unknown>): Promise<GraphQLError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught
  );
  expect(error).toBeInstanceOf(GraphQLError);
  return error as GraphQLError;
}

async function expectBadInput(promise: Promise<unknown>, message: string): Promise<void> {
  const error = await errorOf(promise);
  expect(error.extensions.code).toBe('BAD_USER_INPUT');
  expect(error.message).toBe(message);
}

const stored = (key: string) => AisensyAccountModel.findOne({ key }).lean<AisensyAccountDoc>();

describe('isDefaultAccount', () => {
  it('takes no key, a blank key and `default` for the main number', () => {
    expect(isDefaultAccount(undefined)).toBe(true);
    expect(isDefaultAccount(null)).toBe(true);
    expect(isDefaultAccount('')).toBe(true);
    expect(isDefaultAccount(DEFAULT_AISENSY_ACCOUNT)).toBe(true);
    expect(isDefaultAccount('sales')).toBe(false);
  });
});

describe('AISENSY_PROJECT_ID_RE', () => {
  it('accepts the 24-hex id only', () => {
    expect(AISENSY_PROJECT_ID_RE.test(PROJECT_ID)).toBe(true);
    expect(AISENSY_PROJECT_ID_RE.test(PROJECT_ID.toUpperCase())).toBe(true);
    expect(AISENSY_PROJECT_ID_RE.test('Duncit Project')).toBe(false);
    expect(AISENSY_PROJECT_ID_RE.test(`${PROJECT_ID}0`)).toBe(false);
  });
});

describe('aisensyCredentials', () => {
  it('reads the main number from Tech › Environment, trimmed', async () => {
    Object.assign(env, { AISENSY_API_KEY: ' api ', AISENSY_PROJECT_ID: ` ${PROJECT_ID} `, AISENSY_PROJECT_API_KEY: 'pk\n' });
    await expect(aisensyCredentials()).resolves.toEqual({ account: 'default', apiKey: 'api', projectId: PROJECT_ID, projectKey: 'pk' });
    await expect(aisensyCredentials('default')).resolves.toEqual(expect.objectContaining({ account: 'default', apiKey: 'api' }));
  });

  it('reads unset Tech-portal values as empty', async () => {
    await expect(aisensyCredentials(null)).resolves.toEqual({ account: 'default', apiKey: '', projectId: '', projectKey: '' });
  });

  it("opens an added number's sealed keys", async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales', project_id: PROJECT_ID, api_key: sealToken('sales-api'), project_api_key: sealToken('sales-pk') });
    await expect(aisensyCredentials('sales')).resolves.toEqual({ account: 'sales', apiKey: 'sales-api', projectId: PROJECT_ID, projectKey: 'sales-pk' });
  });

  it('refuses a number that does not exist', async () => {
    const error = await errorOf(aisensyCredentials('ghost'));
    expect(error.extensions.code).toBe('NOT_FOUND');
    expect(error.message).toBe('That AiSensy number does not exist');
  });
});

describe('listAisensyAccounts', () => {
  it('lists the main number first, then the added ones oldest first, never a key', async () => {
    Object.assign(env, { AISENSY_PROJECT_ID: PROJECT_ID, AISENSY_PROJECT_API_KEY: 'pk' });
    await AisensyAccountModel.create({ key: 'support', label: 'Support', created_at: new Date('2026-11-02T00:00:00.000Z') });
    await AisensyAccountModel.create({
      key: 'sales',
      label: 'Sales',
      phone: '919876543210',
      project_id: PROJECT_ID,
      api_key: sealToken('api'),
      created_at: new Date('2026-11-01T00:00:00.000Z'),
    });

    const list = await listAisensyAccounts();

    expect(list.map((row) => row.key)).toEqual(['default', 'sales', 'support']);
    expect(list[0]).toEqual({
      key: 'default',
      label: 'Main number (Tech portal)',
      phone: '',
      project_id: PROJECT_ID,
      has_api_key: false,
      has_project_key: true,
      is_default: true,
      updated_at: null,
    });
    expect(list[1]).toEqual({
      key: 'sales',
      label: 'Sales',
      phone: '919876543210',
      project_id: PROJECT_ID,
      has_api_key: true,
      has_project_key: false,
      is_default: false,
      updated_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(JSON.stringify(list)).not.toContain('enc:');
  });

  it('shows no update time for a row stored without one', async () => {
    await AisensyAccountModel.collection.insertOne({ key: 'legacy', label: 'Legacy', phone: '', project_id: '', api_key: '', project_api_key: '' });
    const list = await listAisensyAccounts();
    expect(list[1]).toEqual(expect.objectContaining({ key: 'legacy', updated_at: null, has_api_key: false }));
  });
});

describe('aisensyAccountExists', () => {
  it('knows the main number, the added ones, and nothing else', async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales' });
    await expect(aisensyAccountExists('default')).resolves.toBe(true);
    await expect(aisensyAccountExists('')).resolves.toBe(true);
    await expect(aisensyAccountExists('sales')).resolves.toBe(true);
    await expect(aisensyAccountExists('support')).resolves.toBe(false);
  });
});

describe('saveAisensyAccount — create', () => {
  it('adds a number with a key made from its name and seals both keys', async () => {
    const view = await saveAisensyAccount(
      { label: '  Sales Team ', phone: '+919876543210', project_id: PROJECT_ID, project_api_key: ' pk-1 ', api_key: 'api-1' },
      'asha@duncit.com'
    );

    expect(view).toEqual({
      key: expect.stringMatching(/^sales-team-[\da-z]{6}$/),
      label: 'Sales Team',
      phone: '919876543210',
      project_id: PROJECT_ID,
      has_api_key: true,
      has_project_key: true,
      is_default: false,
      updated_at: expect.any(String),
    });
    const row = await stored(view.key);
    expect(row?.api_key.startsWith('enc:')).toBe(true);
    expect(row?.project_api_key.startsWith('enc:')).toBe(true);
    expect(openToken(row?.api_key ?? '')).toBe('api-1');
    expect(openToken(row?.project_api_key ?? '')).toBe('pk-1');
    expect(row).toEqual(expect.objectContaining({ created_by: 'asha@duncit.com', updated_by: 'asha@duncit.com' }));
  });

  it('adds a number with no phone, project or keys', async () => {
    const view = await saveAisensyAccount({ label: 'Support' }, 'asha');
    expect(view).toEqual(expect.objectContaining({ label: 'Support', phone: '', project_id: '', has_api_key: false, has_project_key: false }));
  });

  it('falls back to "number" for a name too short or without letters to make a key from', async () => {
    const short = await saveAisensyAccount({ label: 'A' }, 'asha');
    expect(short.key).toMatch(/^number-[\da-z]{6}$/);
    const symbols = await saveAisensyAccount({ label: '!!!' }, 'asha');
    expect(symbols.key).toMatch(/^number-[\da-z]{6}$/);
  });

  it('keeps the name to 60 characters and the key slug to 30', async () => {
    const view = await saveAisensyAccount({ label: 'x'.repeat(80) }, 'asha');
    expect(view.label).toBe('x'.repeat(60));
    expect(view.key).toMatch(/^x{30}-[\da-z]{6}$/);
  });

  it('refuses a key that is not URL-safe, which only a broken clock could make', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Number.NaN);
    await expectBadInput(saveAisensyAccount({ label: 'Sales' }, 'asha'), 'Give the number a name with letters or digits');
    clock.mockRestore();
    expect(await AisensyAccountModel.countDocuments()).toBe(0);
  });

  it('refuses more numbers than the limit', async () => {
    await AisensyAccountModel.insertMany(Array.from({ length: AISENSY_ACCOUNT_LIMIT }, (_, index) => ({ key: `n${index}-x`, label: `N${index}` })));
    await expectBadInput(saveAisensyAccount({ label: 'One more' }, 'asha'), `Up to ${AISENSY_ACCOUNT_LIMIT} extra AiSensy numbers can be added`);
  });
});

describe('saveAisensyAccount — checks', () => {
  it('refuses to edit the main number here', async () => {
    await expectBadInput(saveAisensyAccount({ key: 'default', label: 'Main' }, 'asha'), 'Change the main number in Tech › Environment › AiSensy');
  });

  it('wants a name', async () => {
    await expectBadInput(saveAisensyAccount({ label: '   ' }, 'asha'), 'Give the number a name');
  });

  it('wants a WhatsApp number with its country code', async () => {
    await expectBadInput(saveAisensyAccount({ label: 'Sales', phone: '12345' }, 'asha'), 'Enter the WhatsApp number as digits with its country code');
    await expectBadInput(saveAisensyAccount({ label: 'Sales', phone: '911234567890' }, 'asha'), 'Enter the WhatsApp number as digits with its country code');
  });

  it('wants the 24-character project id, not the project name', async () => {
    await expectBadInput(
      saveAisensyAccount({ label: 'Sales', project_id: 'Duncit Sales' }, 'asha'),
      'The Project ID is the 24-character id from your AiSensy dashboard URL, not the project name'
    );
    expect(await AisensyAccountModel.countDocuments()).toBe(0);
  });
});

describe('saveAisensyAccount — update', () => {
  it('updates the fields and keeps a stored key the input leaves blank', async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales', api_key: sealToken('old-api'), project_api_key: sealToken('old-pk'), created_by: 'ravi' });

    const view = await saveAisensyAccount({ key: 'sales', label: 'Sales India', phone: '919876543210', api_key: '  ', project_api_key: 'new-pk' }, 'asha');

    expect(view).toEqual(expect.objectContaining({ key: 'sales', label: 'Sales India', phone: '919876543210', has_api_key: true, has_project_key: true }));
    const row = await stored('sales');
    expect(openToken(row?.api_key ?? '')).toBe('old-api');
    expect(openToken(row?.project_api_key ?? '')).toBe('new-pk');
    expect(row).toEqual(expect.objectContaining({ created_by: 'ravi', updated_by: 'asha' }));
  });

  it('refuses to update a number that does not exist', async () => {
    const error = await errorOf(saveAisensyAccount({ key: 'ghost', label: 'Ghost' }, 'asha'));
    expect(error.extensions.code).toBe('NOT_FOUND');
  });

  it('does not count toward the limit', async () => {
    await AisensyAccountModel.insertMany(Array.from({ length: AISENSY_ACCOUNT_LIMIT }, (_, index) => ({ key: `n${index}-x`, label: `N${index}` })));
    await expect(saveAisensyAccount({ key: 'n0-x', label: 'Renamed' }, 'asha')).resolves.toEqual(expect.objectContaining({ label: 'Renamed' }));
  });
});

describe('notePhone', () => {
  it('stores the digits of the number AiSensy reports', async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales' });
    await notePhone('sales', '+91 98765-43210');
    expect((await stored('sales'))?.phone).toBe('919876543210');
  });

  it('stores nothing for the main number or for something that is not a WhatsApp number', async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales', phone: '919811111111' });
    await notePhone('default', '+91 98765 43210');
    await notePhone('sales', 'unknown');
    expect((await stored('sales'))?.phone).toBe('919811111111');
    expect(await AisensyAccountModel.countDocuments()).toBe(1);
  });
});

describe('removeAisensyAccount', () => {
  it('removes an added number', async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales' });
    await expect(removeAisensyAccount('sales')).resolves.toBe(true);
    expect(await stored('sales')).toBeNull();
  });

  it('refuses the main number and a number that does not exist', async () => {
    await expectBadInput(removeAisensyAccount('default'), 'The main number is the Tech portal AiSensy entry and cannot be removed here');
    const error = await errorOf(removeAisensyAccount('ghost'));
    expect(error.extensions.code).toBe('NOT_FOUND');
  });
});
