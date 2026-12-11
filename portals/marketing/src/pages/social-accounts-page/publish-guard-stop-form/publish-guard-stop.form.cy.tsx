import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../../../../__tests__/testkit';
import type { SocialPublishGuard } from '../publish-guard/publishGuard.queries';
import { PublishGuardStopForm, STOP_REASON_MAX, publishGuardStopSchema } from '.';

vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: string) => `fmt:${d}` }),
}));

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const running: SocialPublishGuard = {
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
const stopped: SocialPublishGuard = { ...running, stopped: true, stop_reason: 'Wrong prices', stopped_by_name: 'Asha K', stopped_at: '2026-12-11T09:00:00.000Z' };

describe('publishGuardStopSchema', () => {
  const schema = publishGuardStopSchema(t);

  it(`needs a reason of 1 to ${STOP_REASON_MAX} characters`, () => {
    expect(schema.safeParse({ reason: 'Audit' }).success).toBe(true);
    expect(schema.safeParse({ reason: 'r'.repeat(STOP_REASON_MAX) }).success).toBe(true);
    expect(schema.safeParse({ reason: '   ' }).error?.issues[0].message).toBe(t('marketing.socialGuard.reasonRequired'));
    expect(schema.safeParse({ reason: 'r'.repeat(STOP_REASON_MAX + 1) }).success).toBe(false);
  });
});

describe('PublishGuardStopForm', () => {
  it('lets a manager stop publishing with a reason, and refuses without one', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<PublishGuardStopForm guard={running} canEdit onSubmit={onSubmit} />);
    expect(screen.getByText(t('marketing.socialGuard.running'))).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('publish-guard-stop'));
    expect(await screen.findByText(t('marketing.socialGuard.reasonRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('publish-guard-reason'), { target: { value: '  Wrong prices in the queue ' } });
    fireEvent.click(screen.getByTestId('publish-guard-stop'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(true, 'Wrong prices in the queue'));
  });

  it('shows anyone else only that publishing runs', () => {
    renderWithProviders(<PublishGuardStopForm guard={running} canEdit={false} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('publish-guard-running')).toHaveTextContent(t('marketing.socialGuard.running'));
    expect(screen.queryByTestId('publish-guard-stop')).not.toBeInTheDocument();
  });

  it('says who stopped publishing, when and why, and lets a manager start it again', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<PublishGuardStopForm guard={stopped} canEdit onSubmit={onSubmit} />);
    expect(screen.getByTestId('publish-guard-stopped')).toHaveTextContent(t('marketing.socialGuard.stoppedBody', { vars: { reason: 'Wrong prices' } }));
    expect(screen.getByText(t('marketing.socialGuard.stoppedBy', { vars: { by: 'Asha K · fmt:2026-12-11T09:00:00.000Z' } }))).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('publish-guard-start'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(false, ''));
  });

  it('leaves out what it does not know of the stop, and gives anyone else no button', () => {
    renderWithProviders(<PublishGuardStopForm guard={{ ...stopped, stopped_by_name: '', stopped_at: null }} canEdit={false} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('publish-guard-stopped')).toHaveTextContent(t('marketing.socialGuard.stoppedBody', { vars: { reason: 'Wrong prices' } }));
    expect(screen.queryByText(/^Stopped by/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('publish-guard-start')).not.toBeInTheDocument();
  });
});
