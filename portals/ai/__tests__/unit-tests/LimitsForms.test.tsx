/**
 * The Usage & Limits forms. What matters: each refuses exactly what the API
 * would, and sends the values the API takes.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from './limits-user';
import { AiLimitForm, aiLimitInitial, buildAiLimitSchema, toLimitValues } from '../../src/forms/ai-limit';
import { AiLimitDecisionForm, aiLimitDecisionInitial, buildAiLimitDecisionSchema, toDecisionInput } from '../../src/forms/ai-limit-decision';
import { AiLimitExtraForm, aiLimitExtraDefaults, buildAiLimitExtraSchema } from '../../src/forms/ai-limit-extra';
import { AiLimitSettingsForm, aiLimitSettingsInitial, buildAiLimitSettingsSchema, splitAddresses, toSettingsInput } from '../../src/forms/ai-limit-settings';
import { renderWithProviders } from '../testkit';
import { allowance, request, settings } from './limits-fixtures';

const t = ((key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key)) as never;
interface Parsed {
  success: boolean;
  error?: { issues: Array<{ path: PropertyKey[]; message: string }> };
}
const issues = (result: Parsed) => (result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`));

const pick = async (label: string | RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  await userEvent.click(within(screen.getByRole('listbox')).getByText(option));
};

describe('a limit', () => {
  const schema = buildAiLimitSchema(t);
  const valid = { mode: 'CUSTOM' as const, limit_usd: '12.5', limit_tokens: '', note: '' };

  it('reads the allowance as it stands, without this period’s extra', () => {
    expect(aiLimitInitial(allowance())).toMatchObject({ mode: 'DEFAULT', limit_usd: '5', limit_tokens: '' });
    expect(aiLimitInitial(allowance({ custom: true, limit_usd: 8, bonus_usd: 3, limit_tokens: 1000 }))).toMatchObject({ mode: 'CUSTOM', limit_usd: '5', limit_tokens: '1000' });
    expect(aiLimitInitial(allowance({ custom: true, limit_usd: null }))).toMatchObject({ mode: 'UNLIMITED', limit_usd: '' });
  });

  it('refuses what the API would', () => {
    expect(issues(schema.safeParse(valid))).toEqual([]);
    expect(issues(schema.safeParse({ ...valid, limit_usd: 'five' }))).toEqual(['limit_usd: ai.limits.validation.number']);
    expect(issues(schema.safeParse({ ...valid, limit_usd: '-1' }))).toEqual(['limit_usd: ai.limits.validation.min:{"min":0}']);
    expect(issues(schema.safeParse({ ...valid, limit_usd: '100001' }))).toEqual(['limit_usd: ai.limits.validation.max:{"max":100000}']);
    expect(issues(schema.safeParse({ ...valid, limit_tokens: '1.5' }))).toEqual(['limit_tokens: ai.limits.validation.whole']);
    expect(issues(schema.safeParse({ ...valid, limit_tokens: 'many' }))).toEqual(['limit_tokens: ai.limits.validation.number']);
    expect(issues(schema.safeParse({ ...valid, limit_tokens: '0' }))).toEqual(['limit_tokens: ai.limits.validation.min:{"min":1}']);
    expect(issues(schema.safeParse({ ...valid, note: 'x'.repeat(301) }))).toEqual(['note: ai.limits.validation.noteMax:{"max":300}']);
  });

  it('sends amounts only for a limit of its own', () => {
    expect(toLimitValues({ ...valid, limit_tokens: '500' })).toEqual({ unlimited: false, limit_usd: 12.5, limit_tokens: 500, note: '' });
    expect(toLimitValues({ ...valid, limit_usd: '' })).toEqual({ unlimited: false, limit_usd: null, limit_tokens: null, note: '' });
    expect(toLimitValues({ ...valid, mode: 'DEFAULT' })).toMatchObject({ unlimited: false, limit_usd: null });
    expect(toLimitValues({ ...valid, mode: 'UNLIMITED' })).toMatchObject({ unlimited: true, limit_usd: null });
  });

  it('shows the amounts only when the limit is the person’s own', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <>
        <AiLimitForm formId="f" row={allowance()} onSubmit={onSubmit} />
        <button type="submit" form="f">
          go
        </button>
      </>
    );
    expect(screen.queryByLabelText('Dollars per period')).not.toBeInTheDocument();
    await pick('Limit', 'Own limit');
    const dollars = screen.getByLabelText('Dollars per period');
    await userEvent.clear(dollars);
    await userEvent.type(dollars, '20');
    await userEvent.click(screen.getByText('go'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ unlimited: false, limit_usd: 20, limit_tokens: null, note: '' }));
  });
});

describe('extra for this period', () => {
  it('needs an amount over nothing', () => {
    const schema = buildAiLimitExtraSchema(t);
    expect(issues(schema.safeParse(aiLimitExtraDefaults))).toEqual([]);
    expect(issues(schema.safeParse({ amount: '', note: '' }))[0]).toBe('amount: ai.limits.validation.required');
    expect(issues(schema.safeParse({ amount: 'x', note: '' }))).toEqual(['amount: ai.limits.validation.number']);
    expect(issues(schema.safeParse({ amount: '0', note: '' }))).toEqual(['amount: ai.limits.validation.min:{"min":0.01}']);
    expect(issues(schema.safeParse({ amount: '100001', note: 'y'.repeat(301) }))).toEqual(['amount: ai.limits.validation.max:{"max":100000}', 'note: ai.limits.validation.noteMax:{"max":300}']);
  });

  it('sends the amount as a number', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <>
        <AiLimitExtraForm formId="f" onSubmit={onSubmit} />
        <button type="submit" form="f">
          go
        </button>
      </>
    );
    await userEvent.type(screen.getByLabelText('Note'), 'campaign');
    await userEvent.click(screen.getByText('go'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ amount_usd: 5, note: 'campaign' }));
  });
});

describe('the answer to a request', () => {
  it('starts on giving what was asked for, for this period', () => {
    expect(aiLimitDecisionInitial(request())).toEqual({ answer: 'APPROVE', amount: '10', mode: 'THIS_PERIOD', note: '' });
  });

  it('needs an amount to approve and a reason to decline', () => {
    const schema = buildAiLimitDecisionSchema(t);
    expect(issues(schema.safeParse({ answer: 'APPROVE', amount: '', mode: 'ALWAYS', note: '' }))[0]).toBe('amount: ai.limits.validation.required');
    expect(issues(schema.safeParse({ answer: 'DECLINE', amount: '', mode: 'ALWAYS', note: ' ' }))).toEqual(['note: ai.limits.validation.declineNote']);
    expect(issues(schema.safeParse({ answer: 'DECLINE', amount: '', mode: 'ALWAYS', note: 'x'.repeat(301) }))).toEqual(['note: ai.limits.validation.noteMax:{"max":300}']);
  });

  it('sends an amount and a length only when approving', () => {
    expect(toDecisionInput({ answer: 'APPROVE', amount: '4', mode: 'ALWAYS', note: 'ok' })).toEqual({ approve: true, amount_usd: 4, mode: 'ALWAYS', note: 'ok' });
    expect(toDecisionInput({ answer: 'DECLINE', amount: '4', mode: 'ALWAYS', note: 'no' })).toEqual({ approve: false, amount_usd: null, mode: null, note: 'no' });
  });

  it('hides the amount when declining', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <>
        <AiLimitDecisionForm formId="f" request={request()} onSubmit={onSubmit} />
        <button type="submit" form="f">
          go
        </button>
      </>
    );
    expect(screen.getByLabelText('Give this much (USD)')).toHaveValue('10');
    await pick('Your answer', 'Decline');
    expect(screen.queryByLabelText('Give this much (USD)')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Note to the person'), 'Use the shared account');
    await userEvent.click(screen.getByText('go'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ approve: false, amount_usd: null, mode: null, note: 'Use the shared account' }));
  });
});

describe('the settings', () => {
  const schema = buildAiLimitSettingsSchema(t);
  const valid = aiLimitSettingsInitial(settings());

  it('reads what is saved and sends numbers and a list of addresses', () => {
    expect(valid).toMatchObject({ default_user_usd: '5', default_user_limit_tokens: '', alert_emails: 'ops@duncit.com' });
    expect(aiLimitSettingsInitial(settings({ default_user_limit_tokens: 900 })).default_user_limit_tokens).toBe('900');
    expect(splitAddresses(' a@b.co,  c@d.co\ne@f.co;')).toEqual(['a@b.co', 'c@d.co', 'e@f.co']);
    expect(toSettingsInput({ ...valid, default_user_limit_tokens: '900' })).toMatchObject({ default_user_usd: 5, default_user_limit_tokens: 900, alert_emails: ['ops@duncit.com'] });
    expect(toSettingsInput(valid).default_user_limit_tokens).toBeNull();
  });

  it('refuses what the API would', () => {
    expect(issues(schema.safeParse(valid))).toEqual([]);
    expect(issues(schema.safeParse({ ...valid, default_user_usd: '' }))[0]).toBe('default_user_usd: ai.limits.validation.required');
    expect(issues(schema.safeParse({ ...valid, default_user_usd: 'x' }))).toEqual(['default_user_usd: ai.limits.validation.number']);
    expect(issues(schema.safeParse({ ...valid, default_channel_usd: '-1' }))).toEqual(['default_channel_usd: ai.limits.validation.min:{"min":0}']);
    expect(issues(schema.safeParse({ ...valid, default_channel_usd: '100001' }))).toEqual(['default_channel_usd: ai.limits.validation.max:{"max":100000}']);
    expect(issues(schema.safeParse({ ...valid, default_user_limit_tokens: '1.5' }))).toEqual(['default_user_limit_tokens: ai.limits.validation.whole']);
    expect(issues(schema.safeParse({ ...valid, default_user_limit_tokens: '0' }))).toEqual(['default_user_limit_tokens: ai.limits.validation.min:{"min":1}']);
    expect(issues(schema.safeParse({ ...valid, default_user_limit_tokens: '10000000001' }))).toEqual(['default_user_limit_tokens: ai.limits.validation.max:{"max":10000000000}']);
    expect(issues(schema.safeParse({ ...valid, alert_emails: 'nope' }))).toEqual(['alert_emails: ai.limits.validation.email']);
    const many = Array.from({ length: 21 }, (_, i) => `a${i}@b.co`).join(',');
    expect(issues(schema.safeParse({ ...valid, alert_emails: many }))).toEqual(['alert_emails: ai.limits.validation.emailMax:{"max":20}']);
  });

  it('saves a change, and follows what the server saved', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const features = [{ key: 'moderation.pod', label: 'Pod check', module: 'Moderation' }];
    const { rerender } = renderWithProviders(<AiLimitSettingsForm settings={settings()} features={features} submitting={false} onSubmit={onSubmit} />);
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    expect(screen.getByText('Moderation · Pod check')).toBeInTheDocument();
    const dollars = screen.getByLabelText('Dollars per person');
    await userEvent.clear(dollars);
    await userEvent.type(dollars, '8');
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ default_user_usd: 8, enabled: true, period: 'MONTH' })));
    rerender(<AiLimitSettingsForm settings={settings({ default_user_usd: 9 })} features={features} submitting onSubmit={onSubmit} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
