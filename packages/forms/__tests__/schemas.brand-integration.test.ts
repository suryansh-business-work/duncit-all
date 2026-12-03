import { describe, expect, it } from 'vitest';

import {
  CONNECTION_LABEL_MAX,
  PRODUCTION_USER_FIELDS,
  connectionToValues,
  integrationDefaults,
  integrationFields,
  integrationIntro,
  integrationTitle,
  makeConnectionSchema,
  makeIntegrationSchema,
  sandboxFields,
  toConnectionInput,
  toRazorpayInput,
  toShiprocketInput,
  type IntegrationFormValues,
} from '../src/schemas/brand-integration';
import { INTEGRATION_LINKS, courierWebhookUrl, integrationGuide } from '../src/schemas/brand-integration-guide';

/** Messages come back as their keys (with vars appended), so a rule is asserted by WHICH one fired. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

const blank: IntegrationFormValues = integrationDefaults(null);

const issuesOf = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } }, input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}=${issue.message}`);
};

const REQUIRED = 'partners.brandWizard.validation.required';

describe('integration fields', () => {
  it('lists ShipRocket’s user, pickup and webhook inputs, secrets marked', () => {
    const fields = integrationFields(t, 'SHIPROCKET');
    expect(fields.map((f) => f.name)).toEqual(['email', 'password', 'pickup_location', 'webhook_secret']);
    expect(fields.filter((f) => f.secret).map((f) => f.name)).toEqual(['password', 'webhook_secret']);
    expect(fields[0]).toMatchObject({ type: 'email', required: true });
  });

  it('lists Razorpay’s key id, key secret and webhook secret', () => {
    const fields = integrationFields(t, 'RAZORPAY');
    expect(fields.map((f) => f.name)).toEqual(['key_id', 'key_secret', 'webhook_secret']);
    expect(fields[0]).toMatchObject({ required: true, label: 'partners.brandWizard.integration.razorpayKeyId' });
  });

  it('names the standard sandbox address in the sandbox URL hint', () => {
    const fields = sandboxFields(t, 'https://api-sandbox.shiprocket.in');
    expect(fields.map((f) => f.name)).toEqual(['sandbox_api_url', 'sandbox_email', 'sandbox_password']);
    expect(fields[0]?.hint).toContain('https://api-sandbox.shiprocket.in');
    expect(PRODUCTION_USER_FIELDS.has('email')).toBe(true);
    expect(PRODUCTION_USER_FIELDS.has('pickup_location')).toBe(false);
  });

  it('titles and introduces each provider', () => {
    expect(integrationTitle(t, 'SHIPROCKET')).toBe('partners.brandWizard.integration.shiprocketTitle');
    expect(integrationTitle(t, 'RAZORPAY')).toBe('partners.brandWizard.integration.razorpayTitle');
    expect(integrationIntro(t, 'SHIPROCKET')).toBe('partners.brandWizard.integration.shiprocketIntro');
    expect(integrationIntro(t, 'RAZORPAY')).toBe('partners.brandWizard.integration.razorpayIntro');
  });
});

describe('integrationDefaults', () => {
  it('opens blank with nothing saved', () => {
    expect(blank).toEqual({
      email: '',
      password: '',
      pickup_location: '',
      webhook_secret: '',
      key_id: '',
      key_secret: '',
      sandbox: false,
      sandbox_email: '',
      sandbox_password: '',
      sandbox_api_url: '',
    });
  });

  it('fills ShipRocket’s public half and sandbox mode, never a secret', () => {
    const values = integrationDefaults({
      provider: 'SHIPROCKET',
      identifier: 'ops@paws.in',
      pickup_location: 'Home',
      sandbox: true,
      sandbox_identifier: 'test@paws.in',
      sandbox_api_url: 'https://api-sandbox.shiprocket.in',
    });
    expect(values).toMatchObject({ email: 'ops@paws.in', key_id: '', pickup_location: 'Home', sandbox: true, sandbox_email: 'test@paws.in' });
    expect(values.password).toBe('');
    expect(values.sandbox_password).toBe('');
  });

  it('puts Razorpay’s identifier in the key id and never turns sandbox on', () => {
    const values = integrationDefaults({ provider: 'RAZORPAY', identifier: 'rzp_live_1', pickup_location: '', sandbox: true });
    expect(values).toMatchObject({ key_id: 'rzp_live_1', email: '', sandbox: false });
  });
});

describe('makeIntegrationSchema — ShipRocket', () => {
  const schema = makeIntegrationSchema(t, 'SHIPROCKET', false);

  it('needs the API user’s email and password', () => {
    expect(issuesOf(schema, blank)).toEqual([`email=${REQUIRED}`, `password=${REQUIRED}`]);
  });

  it('refuses a malformed email', () => {
    expect(issuesOf(schema, { ...blank, email: 'not-an-email', password: 'x' })).toEqual([
      'email=partners.brandWizard.validation.email',
    ]);
  });

  it('lets a saved password stay blank', () => {
    expect(issuesOf(makeIntegrationSchema(t, 'SHIPROCKET', true), { ...blank, email: 'ops@paws.in' })).toEqual([]);
  });

  it('in sandbox mode checks the sandbox user and address instead of the production one', () => {
    const sandbox = { ...blank, sandbox: true };
    expect(issuesOf(schema, sandbox)).toEqual([`sandbox_email=${REQUIRED}`, `sandbox_password=${REQUIRED}`]);
    expect(
      issuesOf(schema, { ...sandbox, sandbox_email: 'test@paws.in', sandbox_password: 'p', sandbox_api_url: 'http://plain.example' }),
    ).toEqual(['sandbox_api_url=partners.brandWizard.integration.sandboxUrlInvalid']);
    expect(
      issuesOf(schema, { ...sandbox, sandbox_email: 'test@paws.in', sandbox_password: 'p', sandbox_api_url: 'https://api-sandbox.shiprocket.in' }),
    ).toEqual([]);
  });

  it('lets a saved sandbox password stay blank, and a blank sandbox address pass', () => {
    const kept = makeIntegrationSchema(t, 'SHIPROCKET', false, true);
    expect(issuesOf(kept, { ...blank, sandbox: true, sandbox_email: 'test@paws.in' })).toEqual([]);
  });
});

describe('makeIntegrationSchema — Razorpay', () => {
  it('needs the key id and, unless one is saved, the key secret', () => {
    expect(issuesOf(makeIntegrationSchema(t, 'RAZORPAY', false), blank)).toEqual([`key_id=${REQUIRED}`, `key_secret=${REQUIRED}`]);
    expect(issuesOf(makeIntegrationSchema(t, 'RAZORPAY', true), { ...blank, key_id: 'rzp_live_1' })).toEqual([]);
  });
});

describe('saved connections', () => {
  const schema = makeConnectionSchema(t, 'RAZORPAY', true);
  const values = { ...blank, label: 'Main', key_id: 'rzp_live_1' };

  it('needs a name no longer than the server keeps', () => {
    expect(issuesOf(schema, values)).toEqual([]);
    expect(issuesOf(schema, { ...values, label: '   ' })).toEqual(['label=partners.integrations.labelRequired']);
    expect(issuesOf(schema, { ...values, label: 'x'.repeat(CONNECTION_LABEL_MAX + 1) })).toEqual([
      'label=partners.integrations.labelTooLong',
    ]);
  });

  it('opens with the connection’s name and public half, or blank', () => {
    expect(connectionToValues(null)).toEqual({ label: '', ...blank });
    expect(
      connectionToValues({ label: 'Main', status: { provider: 'RAZORPAY', identifier: 'rzp_live_1', pickup_location: '', sandbox: false } }),
    ).toMatchObject({ label: 'Main', key_id: 'rzp_live_1' });
  });

  it('sends the trimmed name with only the provider’s credentials, blank secrets left out', () => {
    expect(toConnectionInput('RAZORPAY', { ...values, label: ' Main ' })).toEqual({
      label: 'Main',
      razorpay: { key_id: 'rzp_live_1', key_secret: undefined, webhook_secret: undefined },
    });
    const ship = { ...blank, label: 'Ship', email: 'ops@paws.in', password: 'pw', sandbox_api_url: '' };
    expect(toConnectionInput('SHIPROCKET', ship)).toEqual({ label: 'Ship', shiprocket: toShiprocketInput(ship) });
  });
});

describe('provider inputs', () => {
  it('keeps typed secrets and omits blank ones', () => {
    expect(toShiprocketInput({ ...blank, email: 'ops@paws.in', password: 'pw', webhook_secret: '', sandbox_password: 'sp' })).toEqual({
      email: 'ops@paws.in',
      password: 'pw',
      pickup_location: '',
      webhook_secret: undefined,
      sandbox: false,
      sandbox_email: '',
      sandbox_password: 'sp',
      sandbox_api_url: '',
    });
    expect(toRazorpayInput({ ...blank, key_id: 'k', key_secret: 's', webhook_secret: 'w' })).toEqual({
      key_id: 'k',
      key_secret: 's',
      webhook_secret: 'w',
    });
  });
});

describe('integration guide', () => {
  it('walks ShipRocket in five steps with its three vendor links', () => {
    const guide = integrationGuide(t, 'SHIPROCKET');
    expect(guide.steps).toHaveLength(5);
    expect(guide.links.map((link) => link.href)).toEqual([
      INTEGRATION_LINKS.SHIPROCKET.openApi,
      INTEGRATION_LINKS.SHIPROCKET.signup,
      INTEGRATION_LINKS.SHIPROCKET.docs,
    ]);
  });

  it('walks Razorpay in four steps with its three vendor links', () => {
    const guide = integrationGuide(t, 'RAZORPAY');
    expect(guide.steps).toEqual([
      'partners.brandWizard.integration.razorpayStep1',
      'partners.brandWizard.integration.razorpayStep2',
      'partners.brandWizard.integration.razorpayStep3',
      'partners.brandWizard.integration.razorpayStep4',
    ]);
    expect(guide.links.map((link) => link.key)).toEqual(['openApi', 'signup', 'docs']);
  });

  it('builds the courier webhook on the API origin', () => {
    expect(courierWebhookUrl('https://api.example.com')).toBe('https://api.example.com/webhooks/courier-updates');
  });
});
