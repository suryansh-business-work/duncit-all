import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import type { SocialIntelSettings } from '../intelligence/intelligence.queries';
import { intelFormValues, intelInput, intelSettingsSchema, SocialIntelSettingsForm, wordList } from '.';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const messages = (result: ReturnType<ReturnType<typeof intelSettingsSchema>['safeParse']>) => (result.success ? '' : result.error.issues.map((issue) => issue.message).join(' | '));

const settings: SocialIntelSettings = {
  media_sample: 25,
  cache_hours: 12,
  hourly_request_budget: 150,
  anomaly_rate_pct: 20,
  evidence_valid_days: 30,
  booking_domains: ['bookmyshow.com', 'insider.in'],
  event_terms: ['workshop', 'open mic'],
};

describe('social intelligence settings values', () => {
  it('reads word lists trimmed, lower-cased and once each', () => {
    expect(wordList(' BookMyShow.com, insider.in ,bookmyshow.com,, ')).toEqual(['bookmyshow.com', 'insider.in']);
    expect(wordList('')).toEqual([]);
  });

  it('turns the saved settings into the form and back', () => {
    const values = intelFormValues(settings);
    expect(values.booking_domains).toBe('bookmyshow.com, insider.in');
    expect(intelInput({ ...values, event_terms: 'Workshop, play' })).toMatchObject({ booking_domains: ['bookmyshow.com', 'insider.in'], event_terms: ['workshop', 'play'], media_sample: 25 });
  });
});

describe('intelSettingsSchema', () => {
  const schema = intelSettingsSchema(t);
  const valid = () => intelFormValues(settings);

  it('takes the saved settings', () => {
    expect(schema.safeParse(valid()).success).toBe(true);
  });

  it('refuses numbers outside their bounds or not whole', () => {
    expect(messages(schema.safeParse({ ...valid(), media_sample: 4 }))).toBe('marketing.socialIntel.numberRange:{"min":5,"max":100}');
    expect(messages(schema.safeParse({ ...valid(), cache_hours: 169 }))).toBe('marketing.socialIntel.numberRange:{"min":1,"max":168}');
    expect(messages(schema.safeParse({ ...valid(), hourly_request_budget: 9.5 }))).toBe('marketing.socialIntel.wholeNumber');
  });

  it('needs at least one event word, each two to sixty characters', () => {
    expect(messages(schema.safeParse({ ...valid(), event_terms: ' , ' }))).toBe('marketing.socialIntel.listRequired');
    expect(messages(schema.safeParse({ ...valid(), booking_domains: 'x' }))).toBe('marketing.socialIntel.wordLength:{"min":2,"max":60}');
    expect(schema.safeParse({ ...valid(), booking_domains: '' }).success).toBe(true);
  });
});

describe('SocialIntelSettingsForm', () => {
  it('saves the changed settings as the server takes them', async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderWithProviders(<SocialIntelSettingsForm settings={settings} canEdit onSubmit={onSubmit} />);
    expect(screen.getByTestId('social-intel-settings-save')).toBeDisabled();
    fireEvent.change(screen.getByTestId('social-intel-setting-media_sample'), { target: { value: '40' } });
    fireEvent.change(screen.getByTestId('social-intel-setting-event_terms'), { target: { value: 'workshop, Natak' } });
    await waitFor(() => expect(screen.getByTestId('social-intel-settings-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('social-intel-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ media_sample: 40, event_terms: ['workshop', 'natak'], booking_domains: ['bookmyshow.com', 'insider.in'] })));
  });

  it('is read-only for someone who may not change it', () => {
    renderWithProviders(<SocialIntelSettingsForm settings={settings} canEdit={false} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('social-intel-settings-read-only')).toHaveTextContent('Only a marketing manager can change these settings.');
    expect(screen.queryByTestId('social-intel-settings-save')).not.toBeInTheDocument();
    expect(screen.getByTestId('social-intel-setting-cache_hours')).toBeDisabled();
  });
});
