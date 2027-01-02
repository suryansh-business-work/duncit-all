import {
  assertEveryCategoryGrouped,
  CATEGORY_API_DOCS,
  CATEGORY_DOCS,
  CATEGORY_FIELDS,
  CATEGORY_LABELS,
  CATEGORY_USED_IN,
  ENV_KEY_MAP,
  groupOf,
  maskSecret,
  parseEnvRegistry,
  SECRET_FIELDS,
} from '../../envEntry.fields';
import { ENV_CATEGORIES } from '../../envEntry.model';

describe('maskSecret', () => {
  it('shows nothing for no value', () => {
    expect(maskSecret('')).toBe('');
  });

  it('hides a short value entirely', () => {
    expect(maskSecret('abc')).toBe('••••••');
    expect(maskSecret('abcdef')).toBe('••••••');
  });

  it('keeps the first and last three characters of a longer value', () => {
    expect(maskSecret('abcdefg')).toBe('abc••••••efg');
    expect(maskSecret('sk-live-1234567890')).toBe('sk-••••••890');
  });
});

describe('assertEveryCategoryGrouped', () => {
  it('passes when every category has a group', () => {
    expect(() => assertEveryCategoryGrouped(['EMAIL', 'PEXELS'], () => true)).not.toThrow();
    expect(() => assertEveryCategoryGrouped([], () => false)).not.toThrow();
  });

  it('names every category that no group lists', () => {
    expect(() => assertEveryCategoryGrouped(['EMAIL', 'NEW_ONE', 'ANOTHER'], (c) => c === 'EMAIL')).toThrow(
      'Env categories with no sidebar group: NEW_ONE, ANOTHER. Add them to CATEGORY_GROUPS.'
    );
  });
});

describe('the env registry (env-registry.json)', () => {
  const minimal = (over: Record<string, unknown> = {}) => {
    const field = { name: 'api_key', label: 'API Key', description: 'Why', validation: { type: 'text', required: true }, usedIn: [] };
    const categories = Object.fromEntries(
      ENV_CATEGORIES.map((category) => [category, { label: category, description: 'd', docUrl: 'https://x.test', usedIn: [], fields: [{ ...field, envKey: `${category}_KEY` }] }])
    );
    return { groups: [{ key: 'ALL', label: 'All', description: 'd', categories: [...ENV_CATEGORIES] }], categories, ...over };
  };

  it('reads envFallback only when it is literally true', () => {
    const doc = minimal();
    (doc.categories as any).EMAIL.envFallback = true;
    (doc.categories as any).PEXELS.envFallback = 'yes';
    const parsed = parseEnvRegistry(doc);
    expect(parsed.categories.get('EMAIL')?.envFallback).toBe(true);
    expect(parsed.categories.get('PEXELS')).not.toHaveProperty('envFallback');
  });

  it('marks only the Product Domains keys as falling back to process.env', () => {
    expect(ENV_KEY_MAP.EARNWITH_URL).toEqual({ category: 'PRODUCT_DOMAINS', field: 'earnwith', envFallback: true });
    expect(ENV_KEY_MAP.MEETING_WORKER_SECRET).toEqual({ category: 'MEETING_WORKER', field: 'secret', envFallback: true });
    expect(ENV_KEY_MAP.SMTP_HOST).not.toHaveProperty('envFallback');
  });

  it('reads writeOnly on a secret, and refuses it on a field that is not secret', () => {
    const doc = minimal();
    Object.assign((doc.categories as any).EMAIL.fields[0], { secret: true, writeOnly: true });
    expect(parseEnvRegistry(doc).categories.get('EMAIL')?.fields[0]).toMatchObject({ secret: true, writeOnly: true });
    expect(parseEnvRegistry(minimal()).categories.get('EMAIL')?.fields[0]).not.toHaveProperty('writeOnly');

    const plain = minimal();
    (plain.categories as any).EMAIL.fields[0].writeOnly = true;
    expect(() => parseEnvRegistry(plain)).toThrow('EMAIL.api_key writeOnly needs secret: true');
  });

  it('keeps the Vobiz Auth Token write-only, and Twilio’s token readable as before', () => {
    expect(CATEGORY_FIELDS.VOBIZ.find((f) => f.name === 'auth_token')?.writeOnly).toBe(true);
    expect(CATEGORY_FIELDS.TWILIO.find((f) => f.name === 'auth_token')).not.toHaveProperty('writeOnly');
  });

  it('parses a well-formed document', () => {
    const parsed = parseEnvRegistry(minimal());
    expect(parsed.categories.size).toBe(ENV_CATEGORIES.length);
    expect(parsed.categories.get('EMAIL')?.fields[0]).toEqual({
      name: 'api_key',
      label: 'API Key',
      envKey: 'EMAIL_KEY',
      description: 'Why',
      validation: { type: 'text', required: true },
      usedIn: [],
    });
  });

  it('keeps the app tab a field is shown under, and refuses a blank one', () => {
    const doc = minimal();
    (doc.categories as any).GOOGLE_PLAY.fields[0].tab = 'Duncit CRM';
    const parsed = parseEnvRegistry(doc);
    expect(parsed.categories.get('GOOGLE_PLAY')?.fields[0].tab).toBe('Duncit CRM');
    expect(parsed.categories.get('EMAIL')?.fields[0]).not.toHaveProperty('tab');
    (doc.categories as any).GOOGLE_PLAY.fields[0].tab = ' ';
    expect(() => parseEnvRegistry(doc)).toThrow('GOOGLE_PLAY.api_key needs a non-empty "tab"');
  });

  it('puts each app-specific Play and App Store field under its app tab, the shared ones above the tabs', () => {
    const tabs = (category: 'GOOGLE_PLAY' | 'APP_STORE_CONNECT') =>
      Object.fromEntries(CATEGORY_FIELDS[category].map((field) => [field.name, field.tab ?? null]));
    expect(tabs('GOOGLE_PLAY')).toMatchObject({
      service_account_json: null,
      reports_bucket: null,
      package_name: 'Duncit',
      app_links_sha256: 'Duncit',
      crm_service_account_json: 'Duncit CRM',
      gig_package_name: 'Gig Jobs',
    });
    expect(tabs('APP_STORE_CONNECT')).toMatchObject({
      issuer_id: null,
      private_key: null,
      bundle_id: 'Duncit',
      crm_demo_server_url: 'Duncit CRM',
      club_bundle_id: 'Club Admin Studio',
    });
  });

  it('refuses a document missing a category, naming it', () => {
    const doc = minimal();
    delete (doc.categories as Record<string, unknown>).EMAIL;
    expect(() => parseEnvRegistry(doc)).toThrow('env-registry.json: EMAIL is missing');
  });

  it('refuses a category the model does not know', () => {
    const doc = minimal();
    (doc.categories as Record<string, unknown>).TELEPATHY = (doc.categories as Record<string, unknown>).EMAIL;
    expect(() => parseEnvRegistry(doc)).toThrow('not in ENV_CATEGORIES: TELEPATHY');
  });

  it('refuses a field without a description or with an unknown validation type', () => {
    const noWhy = minimal();
    (noWhy.categories as any).EMAIL.fields[0].description = ' ';
    expect(() => parseEnvRegistry(noWhy)).toThrow('EMAIL.api_key needs a non-empty "description"');
    const badType = minimal();
    (badType.categories as any).EMAIL.fields[0].validation = { type: 'regex' };
    expect(() => parseEnvRegistry(badType)).toThrow('needs validation.type');
  });

  it('refuses an env key mapped twice and a group naming an unknown category', () => {
    const twice = minimal();
    (twice.categories as any).PEXELS.fields[0].envKey = 'EMAIL_KEY';
    expect(() => parseEnvRegistry(twice)).toThrow('map env key EMAIL_KEY twice');
    const group = minimal({ groups: [{ key: 'G', label: 'G', description: 'd', categories: ['NOPE'] }] });
    expect(() => parseEnvRegistry(group)).toThrow('names unknown categories: NOPE');
  });

  it('gives every real field a description, a validation type and its env key mapping', () => {
    for (const category of ENV_CATEGORIES) {
      for (const field of CATEGORY_FIELDS[category]) {
        expect(field.description.trim()).not.toBe('');
        expect(field.validation.type).toBeTruthy();
        // Product Domains and the Meeting Notetaker worker fall back to what the deploy writes.
        const fallback = ['PRODUCT_DOMAINS', 'MEETING_WORKER'].includes(category) ? { envFallback: true } : {};
        if (field.envKey) expect(ENV_KEY_MAP[field.envKey]).toEqual({ category, field: field.name, ...fallback });
      }
    }
  });

  it('keeps every legacy env key and maps the new ones', () => {
    expect(ENV_KEY_MAP.SMTP_HOST).toEqual({ category: 'EMAIL', field: 'host' });
    expect(ENV_KEY_MAP.GOOGLE_MAP_API).toEqual({ category: 'GOOGLE_MAPS', field: 'maps_api_key' });
    // AISENSY_WEBHOOK_SECRET used to point at a field the portal never showed.
    expect(CATEGORY_FIELDS.AISENSY.some((f) => f.name === 'webhook_secret')).toBe(true);
    expect(ENV_KEY_MAP.GOOGLE_PLAY_APP_LINKS_SHA256).toEqual({ category: 'GOOGLE_PLAY', field: 'app_links_sha256' });
    expect(ENV_KEY_MAP.REMOTION_LICENSE_KEY).toEqual({ category: 'REMOTION', field: 'license_key' });
  });

  it('requires the first secret on create, and every piece where one value cannot work alone', () => {
    // A Threads connection needs its App ID beside the secret (7ee6e50a1); a wallet pass cannot be
    // signed without every certificate and key (d82fe22d1). Every other category keeps the one field.
    const everyPiece: Record<string, string[]> = {
      SOCIAL_THREADS: ['app_id', 'app_secret'],
      APPLE_WALLET: ['certificate', 'private_key', 'wwdr_certificate'],
      GOOGLE_WALLET: ['issuer_id', 'service_account_json'],
      // Vobiz authenticates with two headers: the Auth ID alone or the token alone proves nothing.
      VOBIZ: ['auth_id', 'auth_token'],
      // Sandbox KYC signs in with the API key AND the secret to get its access token.
      SANDBOX_KYC: ['api_key', 'api_secret'],
      // Cashfree Secure ID sends the client ID and secret as a pair on every call.
      CASHFREE_KYC: ['client_id', 'client_secret'],
      // Firebase (Android) and APNs (iPhone) are set up separately: either can be saved without the other.
      MOBILE_PUSH: [],
    };
    for (const category of ENV_CATEGORIES) {
      const required = CATEGORY_FIELDS[category].filter((f) => f.validation.required).map((f) => f.name);
      const firstSecret = CATEGORY_FIELDS[category].find((f) => f.secret)?.name;
      const expected = everyPiece[category] ?? (firstSecret ? [firstSecret] : []);
      expect({ category, required }).toEqual({ category, required: expected });
    }
  });

  it('places every category in a sidebar group and derives labels, docs and readers', () => {
    for (const category of ENV_CATEGORIES) {
      expect(groupOf(category).categories).toContain(category);
      expect(CATEGORY_LABELS[category]).toBeTruthy();
      expect(CATEGORY_DOCS[category]).toMatch(/^https:\/\//);
      expect(CATEGORY_USED_IN[category].length).toBeGreaterThan(0);
    }
    expect(CATEGORY_API_DOCS.EMAIL).toBeUndefined();
    expect(SECRET_FIELDS).toEqual(expect.arrayContaining(['password', 'license_key', 'webhook_secret']));
  });
});
