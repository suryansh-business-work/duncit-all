import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../../../../__tests__/testkit';
import type { SocialPublishGuard } from '../publish-guard/publishGuard.queries';
import { GUARD_FORM_LIMITS, PublishGuardForm, guardFormValues, publishGuardSchema } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const guard: SocialPublishGuard = {
  stopped: false,
  stop_reason: '',
  stopped_by_name: '',
  stopped_at: null,
  daily_limit: 25,
  min_interval_minutes: 0,
  duplicate_window_days: 14,
  caption_similarity: 90,
  updated_by_name: '',
  updated_at: null,
};

describe('publishGuardSchema', () => {
  const schema = publishGuardSchema(t);
  const valid = guardFormValues(guard);

  it('takes every limit at its bounds, and numbers typed as text', () => {
    for (const [name, { min, max }] of Object.entries(GUARD_FORM_LIMITS)) {
      expect(schema.safeParse({ ...valid, [name]: min }).success).toBe(true);
      expect(schema.safeParse({ ...valid, [name]: String(max) }).success).toBe(true);
    }
  });

  it.each(Object.entries(GUARD_FORM_LIMITS))('refuses %s outside its bounds or with a fraction', (name, { min, max }) => {
    const range = t('marketing.socialSettings.numberRange', { vars: { min, max } });
    expect(schema.safeParse({ ...valid, [name]: min - 1 }).error?.issues[0].message).toBe(range);
    expect(schema.safeParse({ ...valid, [name]: max + 1 }).error?.issues[0].message).toBe(range);
    expect(schema.safeParse({ ...valid, [name]: min + 0.5 }).error?.issues[0].message).toBe(t('marketing.socialSettings.wholeNumber'));
  });
});

describe('PublishGuardForm', () => {
  it('shows the limits as they are and saves what a manager changed', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<PublishGuardForm guard={guard} canEdit onSubmit={onSubmit} />);
    expect(screen.getByTestId('publish-guard-daily_limit')).toHaveValue(25);
    expect(screen.getByTestId('publish-guard-caption_similarity')).toHaveValue(90);
    fireEvent.change(screen.getByTestId('publish-guard-min_interval_minutes'), { target: { value: '30' } });
    fireEvent.click(screen.getByTestId('publish-guard-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ daily_limit: 25, min_interval_minutes: 30, duplicate_window_days: 14, caption_similarity: 90 }));
  });

  it('refuses a limit out of bounds, saying the bounds', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<PublishGuardForm guard={guard} canEdit onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('publish-guard-daily_limit'), { target: { value: '51' } });
    fireEvent.click(screen.getByTestId('publish-guard-save'));
    expect(await screen.findByText(t('marketing.socialSettings.numberRange', { vars: { min: 1, max: 50 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('is read-only, without a save button, for anyone who may not change it', () => {
    renderWithProviders(<PublishGuardForm guard={guard} canEdit={false} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('publish-guard-read-only')).toHaveTextContent(t('marketing.socialGuard.readOnly'));
    expect(screen.getByTestId('publish-guard-daily_limit')).toBeDisabled();
    expect(screen.queryByTestId('publish-guard-save')).not.toBeInTheDocument();
  });
});
