/**
 * The AI usage panel, the request form and the "limit reached" dialog mWeb and
 * every portal render. Copy is asserted by KEY; what matters is what is shown
 * when, and what is sent.
 */
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { raiseAiLimit, type AiLimitNotice, type MyAiUsageView } from '@duncit/utils';

import { AiLimitDialog, AiLimitHost, AiUsagePanel, AiUsageRequestDialog, AiUsageSection } from '../src';

const t = (key: string, options?: { vars?: Record<string, string | number>; count?: number }) => {
  const count = options?.count === undefined ? '' : `#${options.count}`;
  return options?.vars ? `${key}${count} ${JSON.stringify(options.vars)}` : `${key}${count}`;
};
const formatDateTime = (iso: string) => `at ${iso}`;
const errorText = (error: unknown) => (error instanceof Error ? error.message : '');

const line = (key: string) => ({ key, name: key, calls: 2, total_tokens: 10, cost_usd: 0.5 });
const usage = (over: Partial<MyAiUsageView> = {}): MyAiUsageView => ({
  enabled: true,
  period: 'MONTH',
  resets_at: '2027-01-01',
  limit_usd: 5,
  limit_tokens: null,
  bonus_usd: 0,
  used_usd: 1,
  used_tokens: 100,
  calls: 3,
  percent: 20,
  state: 'OK',
  can_use: true,
  stopped_by: null,
  stopped_name: '',
  by_feature: [line('Ask Duncit')],
  by_app: [line('mWeb')],
  by_device: [],
  subscription_calls: 0,
  pending_request: null,
  requests: [],
  ...over,
});

const notice: AiLimitNotice = { scope: 'USER', reason: 'USD', limit_usd: 5, limit_tokens: null, used_usd: 5, used_tokens: 0, resets_at: '2027-01-01', message: '' };

const fill = async (user: ReturnType<typeof userEvent.setup>, reason = 'Writing the December campaign') => {
  const amount = screen.getByTestId('ai-request-amount');
  await user.clear(amount);
  await user.type(amount, '12');
  await user.type(screen.getByTestId('ai-request-reason'), reason);
};

describe('AiUsagePanel', () => {
  it('shows what is used, the bar, what it went on and the way to ask for more', async () => {
    const onRequest = vi.fn();
    render(<AiUsagePanel t={t} usage={usage()} formatDateTime={formatDateTime} onRequest={onRequest} />);
    expect(screen.getByTestId('ai-usage-headline')).toHaveTextContent('aiLimits.page.used');
    expect(screen.getByTestId('ai-usage-state')).toHaveTextContent('aiLimits.state.OK');
    expect(screen.getByRole('progressbar', { name: 'aiLimits.page.meter {"percent":20}' })).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByText('aiLimits.page.byFeature')).toBeInTheDocument();
    expect(screen.getByText('aiLimits.page.byApp')).toBeInTheDocument();
    // Nothing is known about the device, so no empty card for it.
    expect(screen.queryByText('aiLimits.page.byDevice')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ai-usage-subscription')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ai-usage-requests')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('ai-usage-request'));
    expect(onRequest).toHaveBeenCalledTimes(1);
  });

  it('says a shared budget ran out by name, and that a request already waits', () => {
    const pending = { id: 'r1', requested_usd: 10, reason: 'why', status: 'PENDING' as const, granted_usd: null, decision_note: '', created_at: '2026-12-01' };
    render(
      <AiUsagePanel
        t={t}
        usage={usage({ can_use: false, stopped_by: 'CHANNEL', stopped_name: 'mWeb', pending_request: pending, requests: [pending, { ...pending, id: 'r0', status: 'REJECTED', decision_note: 'Use less' }] })}
        formatDateTime={formatDateTime}
        onRequest={vi.fn()}
      />,
    );
    expect(screen.getByTestId('ai-usage-message')).toHaveTextContent('aiLimits.page.sharedStopped {"name":"mWeb"}');
    expect(screen.getByTestId('ai-usage-pending')).toHaveTextContent('aiLimits.request.pending {"amount":"$10"}');
    expect(screen.queryByTestId('ai-usage-request')).not.toBeInTheDocument();
    expect(screen.getByTestId('ai-usage-requests')).toHaveTextContent('aiLimits.request.status.REJECTED');
    expect(screen.getByText('Use less')).toBeInTheDocument();
  });

  it('keeps the person’s own AI subscription apart, and says when nothing was used', () => {
    render(<AiUsagePanel t={t} usage={usage({ by_feature: [], subscription_calls: 7 })} formatDateTime={formatDateTime} onRequest={vi.fn()} />);
    expect(screen.getByTestId('ai-usage-subscription')).toHaveTextContent('aiLimits.page.subscriptionBody#7');
    expect(screen.getByTestId('ai-usage-empty')).toBeInTheDocument();
  });
});

describe('AiUsageRequestDialog', () => {
  it('sends what was typed and says it was sent', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<AiUsageRequestDialog t={t} onSubmit={onSubmit} onClose={onClose} errorText={errorText} />);
    await fill(user);
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-sent')).toHaveAttribute('role', 'status');
    expect(onSubmit).toHaveBeenCalledWith({ amount_usd: 12, reason: 'Writing the December campaign' });
    await user.click(screen.getByTestId('ai-request-done'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the form and shows why a send failed, then can be sent again', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error('You already have a request')).mockRejectedValueOnce('odd').mockResolvedValueOnce(undefined);
    render(<AiUsageRequestDialog t={t} onSubmit={onSubmit} onClose={vi.fn()} errorText={errorText} />);
    await fill(user);
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('You already have a request');
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByText('aiLimits.request.failed')).toBeInTheDocument();
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-sent')).toBeInTheDocument();
  });

  it('refuses a short reason beside the field and sends nothing', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onClose = vi.fn();
    render(<AiUsageRequestDialog t={t} onSubmit={onSubmit} onClose={onClose} errorText={errorText} />);
    await fill(user, 'short');
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByText('aiLimits.request.reasonMin {"min":"10"}')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('ai-request-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('AiLimitDialog', () => {
  const open = (over: Partial<AiLimitNotice> = {}, onOwnPage = false) => {
    const props = { onSubmit: vi.fn().mockResolvedValue(undefined), onClose: vi.fn(), onSeeUsage: onOwnPage ? undefined : vi.fn() };
    render(<AiLimitDialog t={t} notice={{ ...notice, ...over }} formatDateTime={formatDateTime} errorText={errorText} {...props} />);
    return props;
  };

  it('says what ran out, how much was used and when it starts again', async () => {
    const props = open();
    expect(screen.getByRole('dialog', { name: 'aiLimits.dialog.title' })).toBeInTheDocument();
    expect(screen.getByText('aiLimits.dialog.used {"used":"$5.00","limit":"$5"}')).toBeInTheDocument();
    expect(screen.getByText('aiLimits.dialog.resets {"date":"at 2027-01-01"}')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('ai-limit-usage'));
    expect(props.onSeeUsage).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByTestId('ai-limit-close'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('takes the request right there, with a way back', async () => {
    const user = userEvent.setup();
    const props = open({}, true);
    expect(screen.queryByTestId('ai-limit-usage')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('ai-limit-request'));
    expect(screen.getByRole('dialog', { name: 'aiLimits.request.title' })).toBeInTheDocument();
    await user.click(screen.getByTestId('ai-request-cancel'));
    expect(screen.getByText('aiLimits.dialog.body')).toBeInTheDocument();
    await user.click(screen.getByTestId('ai-limit-request'));
    await fill(user);
    await user.click(screen.getByTestId('ai-request-send'));
    expect(await screen.findByTestId('ai-request-sent')).toBeInTheDocument();
    expect(props.onSubmit).toHaveBeenCalledWith({ amount_usd: 12, reason: 'Writing the December campaign' });
    expect(screen.queryByTestId('ai-limit-request')).not.toBeInTheDocument();
  });

  it('gives no end date for AI an admin switched off', () => {
    open({ reason: 'BLOCKED' });
    expect(screen.getByRole('dialog', { name: 'aiLimits.dialog.blockedTitle' })).toBeInTheDocument();
    expect(screen.queryByText(/aiLimits\.dialog\.resets/)).not.toBeInTheDocument();
  });
});

describe('AiLimitHost', () => {
  const host = (onSeeUsage?: () => void) =>
    render(<AiLimitHost t={t} formatDateTime={formatDateTime} errorText={errorText} onSubmit={vi.fn()} onSeeUsage={onSeeUsage} />);

  it('opens on the event, keeps the first one, and closes', async () => {
    host();
    expect(screen.queryByTestId('ai-limit-dialog')).not.toBeInTheDocument();
    act(() => raiseAiLimit(notice));
    act(() => raiseAiLimit({ ...notice, reason: 'BLOCKED' }));
    expect(screen.getByRole('dialog', { name: 'aiLimits.dialog.title' })).toBeInTheDocument();
    // Nowhere to see the usage from here.
    expect(screen.queryByTestId('ai-limit-usage')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('ai-limit-close'));
    await waitFor(() => expect(screen.queryByTestId('ai-limit-dialog')).not.toBeInTheDocument());
  });

  it('closes on the way to the person’s own usage', async () => {
    const seen = vi.fn();
    host(seen);
    act(() => raiseAiLimit(notice));
    await userEvent.click(screen.getByTestId('ai-limit-usage'));
    expect(seen).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('ai-limit-dialog')).not.toBeInTheDocument());
  });
});

describe('AiUsageSection', () => {
  const section = (over: Partial<Parameters<typeof AiUsageSection>[0]> = {}) => {
    const props = { t, usage: usage(), loading: false, onRetry: vi.fn(), formatDateTime, onSubmit: vi.fn(), errorText, ...over };
    render(<AiUsageSection {...props} />);
    return props;
  };

  it('shows the usage and opens the request for more', async () => {
    section();
    await userEvent.click(screen.getByTestId('ai-usage-request'));
    expect(screen.getByTestId('ai-request-dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('ai-request-cancel'));
    await waitFor(() => expect(screen.queryByTestId('ai-request-dialog')).not.toBeInTheDocument());
  });

  it('waits while it loads', () => {
    section({ usage: undefined, loading: true });
    expect(screen.getByLabelText('aiLimits.page.loading')).toBeInTheDocument();
  });

  it('says when it could not be loaded, and tries again', async () => {
    const props = section({ usage: undefined });
    expect(screen.getByTestId('ai-usage-error')).toHaveTextContent('aiLimits.page.loadFailed');
    await userEvent.click(screen.getByRole('button', { name: 'aiLimits.page.retry' }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });
});
