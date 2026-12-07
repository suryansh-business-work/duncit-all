import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { fallbackT } from '../../i18n';
import { LIMITS } from '../../labels';
import type { CallbackHook } from '../../types';
import CallbackHookForm from './callback-hook-form';
import { hookValuesFrom, makeCallbackHookSchema } from './callback-hook-form.types';

const EVENTS = ['onboarding.meeting.booked', 'onboarding.meeting.cancelled'];
const ns = 'onboardingIntegrations.hookForm';
const valid = { name: 'Partner hook', url: 'https://hooks.partner.example/duncit', events: ['onboarding.meeting.booked'], enabled: true };
const saved: CallbackHook = {
  id: 'h1',
  name: 'Saved hook',
  url: 'https://saved.example/hook',
  events: ['onboarding.meeting.cancelled'],
  secret_hint: 'a1b2',
  enabled: false,
  last_success_at: null,
  last_failure_at: null,
  updated_at: null,
};

describe('callback hook schema', () => {
  const schema = makeCallbackHookSchema(fallbackT, EVENTS);
  const firstError = (input: unknown) => schema.safeParse(input).error?.issues[0].message;

  it('accepts a named https hook with a known event', () => {
    expect(schema.parse({ ...valid, url: '  https://hooks.partner.example/x  ' }).url).toBe('https://hooks.partner.example/x');
  });

  it.each([['http://hooks.partner.example'], ['hooks.partner.example'], ['https://'], ['https://a b']])('refuses %s as the callback address', (url) => {
    expect(firstError({ ...valid, url })).toBe(fallbackT(`${ns}.urlInvalid`));
  });

  it('needs a name under the limit and at least one known event', () => {
    expect(firstError({ ...valid, name: '' })).toBe(fallbackT(`${ns}.nameRequired`));
    expect(firstError({ ...valid, name: 'x'.repeat(LIMITS.nameMax + 1) })).toBe(fallbackT(`${ns}.nameTooLong`, { vars: { max: LIMITS.nameMax } }));
    expect(firstError({ ...valid, events: [] })).toBe(fallbackT(`${ns}.eventsRequired`));
    expect(firstError({ ...valid, events: ['onboarding.secret.leak'] })).toBe(fallbackT(`${ns}.eventsRequired`));
  });

  it('starts a new hook switched on, and an edit from what is saved', () => {
    expect(hookValuesFrom(null)).toEqual({ name: '', url: '', events: [], enabled: true });
    const values = hookValuesFrom(saved);
    expect(values).toEqual({ name: 'Saved hook', url: 'https://saved.example/hook', events: ['onboarding.meeting.cancelled'], enabled: false });
    // A copy, so editing the form never mutates the cached hook.
    expect(values.events).not.toBe(saved.events);
  });
});

describe('CallbackHookForm', () => {
  it('saves a new hook with its events', async () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    render(<CallbackHookForm hook={null} events={EVENTS} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hook-name'), { target: { value: 'Partner hook' } });
    fireEvent.change(screen.getByTestId('hook-url'), { target: { value: 'https://hooks.partner.example/duncit' } });
    fireEvent.click(screen.getByTestId('hook-event-onboarding.meeting.booked'));
    fireEvent.click(screen.getByTestId('hook-enabled'));
    fireEvent.click(screen.getByTestId('hook-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ ...valid, enabled: false });
  });

  it('shows the missing name and events on their fields for an empty new hook', async () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    render(<CallbackHookForm hook={null} events={EVENTS} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByTestId('hook-submit'));
    expect(await screen.findByText(fallbackT(`${ns}.nameRequired`))).toBeInTheDocument();
    expect(screen.getByText(fallbackT(`${ns}.eventsRequired`))).toBeInTheDocument();
    expect(screen.getByText(fallbackT(`${ns}.urlInvalid`))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('opens an edit with the saved values', () => {
    render(<CallbackHookForm hook={saved} events={EVENTS} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByTestId('hook-name')).toHaveValue('Saved hook');
    expect(screen.getByTestId('hook-event-onboarding.meeting.cancelled')).toBeChecked();
    expect(screen.getByTestId('hook-enabled')).not.toBeChecked();
  });

  it('refuses a plain http address on the field', async () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    const onCancel = vi.fn();
    render(<CallbackHookForm hook={saved} events={EVENTS} onSubmit={onSubmit} onCancel={onCancel} />);
    fireEvent.change(screen.getByTestId('hook-url'), { target: { value: 'http://saved.example/hook' } });
    fireEvent.click(screen.getByTestId('hook-submit'));
    expect(await screen.findByText(fallbackT(`${ns}.urlInvalid`))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(fallbackT('onboardingIntegrations.cancel')));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
