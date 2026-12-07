import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { fallbackT } from '../../i18n';
import { LIMITS } from '../../labels';
import ApiClientForm from './api-client-form';
import { API_CLIENT_DEFAULTS, makeApiClientSchema } from './api-client-form.types';

const SCOPES = ['onboarding:config:read', 'onboarding:meeting:write'];
const ns = 'onboardingIntegrations.clientForm';
const rateError = fallbackT(`${ns}.rateInvalid`, { vars: { min: LIMITS.rateMin, max: LIMITS.rateMax } });
const valid = { name: 'Partner CRM', scopes: ['onboarding:config:read'], rate_limit_per_minute: 60 };

describe('API client schema', () => {
  const schema = makeApiClientSchema(fallbackT, SCOPES);
  const firstError = (input: unknown) => schema.safeParse(input).error?.issues[0].message;

  it('accepts a named client with a known scope and a whole-number rate, trimming the name', () => {
    expect(schema.parse({ ...valid, name: '  Partner CRM  ' }).name).toBe('Partner CRM');
  });

  it('needs a name, under the limit', () => {
    expect(firstError({ ...valid, name: '   ' })).toBe(fallbackT(`${ns}.nameRequired`));
    expect(firstError({ ...valid, name: 'x'.repeat(LIMITS.nameMax + 1) })).toBe(fallbackT(`${ns}.nameTooLong`, { vars: { max: LIMITS.nameMax } }));
    expect(schema.safeParse({ ...valid, name: 'x'.repeat(LIMITS.nameMax) }).success).toBe(true);
  });

  it('needs at least one scope, and only scopes the server offers', () => {
    expect(firstError({ ...valid, scopes: [] })).toBe(fallbackT(`${ns}.scopesRequired`));
    expect(firstError({ ...valid, scopes: ['admin:everything'] })).toBe(fallbackT(`${ns}.scopesRequired`));
  });

  it.each([[0], [LIMITS.rateMax + 1], [1.5], [Number.NaN]])('refuses a rate of %s', (rate) => {
    expect(firstError({ ...valid, rate_limit_per_minute: rate })).toBe(rateError);
  });

  it('accepts the rate limits at both ends', () => {
    expect(schema.safeParse({ ...valid, rate_limit_per_minute: LIMITS.rateMin }).success).toBe(true);
    expect(schema.safeParse({ ...valid, rate_limit_per_minute: LIMITS.rateMax }).success).toBe(true);
  });

  it('starts empty with the default rate', () => {
    expect(API_CLIENT_DEFAULTS).toEqual({ name: '', scopes: [], rate_limit_per_minute: LIMITS.rateDefault });
  });
});

describe('ApiClientForm', () => {
  const mount = () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    const onCancel = vi.fn();
    render(<ApiClientForm scopes={SCOPES} onSubmit={onSubmit} onCancel={onCancel} />);
    return { onSubmit, onCancel };
  };

  it('creates a client with the name, the scopes ticked and the rate typed', async () => {
    const { onSubmit } = mount();
    fireEvent.change(screen.getByTestId('api-client-name'), { target: { value: 'Partner CRM' } });
    fireEvent.click(screen.getByTestId('api-client-scope-onboarding:meeting:write'));
    fireEvent.click(screen.getByTestId('api-client-scope-onboarding:config:read'));
    fireEvent.click(screen.getByTestId('api-client-scope-onboarding:config:read'));
    fireEvent.change(screen.getByTestId('api-client-rate'), { target: { value: '120' } });
    fireEvent.click(screen.getByTestId('api-client-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ name: 'Partner CRM', scopes: ['onboarding:meeting:write'], rate_limit_per_minute: 120 });
  });

  it('shows every missing field and sends nothing', async () => {
    const { onSubmit } = mount();
    fireEvent.change(screen.getByTestId('api-client-rate'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('api-client-submit'));
    expect(await screen.findByText(fallbackT(`${ns}.nameRequired`))).toBeInTheDocument();
    expect(screen.getByText(fallbackT(`${ns}.scopesRequired`))).toBeInTheDocument();
    expect(screen.getByTestId('api-client-rate')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('api-client-rate')).toHaveValue(null);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cancels without sending', () => {
    const { onSubmit, onCancel } = mount();
    fireEvent.click(screen.getByText(fallbackT('onboardingIntegrations.cancel')));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('labels each scope in words and hints to give only what is needed', () => {
    mount();
    expect(screen.getByLabelText(fallbackT('onboardingIntegrations.scopes.config_read'))).toBeInTheDocument();
    expect(screen.getByText(fallbackT(`${ns}.scopesHint`))).toBeInTheDocument();
  });
});
