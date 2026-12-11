import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../../../../__tests__/testkit';
import type { SocialAccount } from '../queries';
import { ManualTaskForm, isInstagramLink, manualTaskDefaults, manualTaskSchema } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const key = (k: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${k}:${JSON.stringify(options.vars)}` : k);
const messages = (result: ReturnType<ReturnType<typeof manualTaskSchema>['safeParse']>) => (result.success ? '' : result.error.issues.map((issue) => issue.message).join(' | '));

const ig = { id: 'ig1', platform: 'INSTAGRAM', name: 'Duncit IG' } as SocialAccount;
const fb = { id: 'fb1', platform: 'FACEBOOK', name: 'Duncit Page' } as SocialAccount;
const base = { account_id: 'ig1', action: 'ADD_TO_HIGHLIGHT' as const, highlight: 'Workshops', permalink: '', instructions: '' };

describe('isInstagramLink', () => {
  it('takes only an https link on instagram.com', () => {
    expect(isInstagramLink('https://www.instagram.com/stories/duncit/1/')).toBe(true);
    expect(isInstagramLink('https://instagram.com/p/x/')).toBe(true);
    expect(isInstagramLink('http://instagram.com/p/x/')).toBe(false);
    expect(isInstagramLink('https://instagram.com.evil.test/')).toBe(false);
    expect(isInstagramLink('nope')).toBe(false);
  });
});

describe('manualTaskDefaults', () => {
  it('starts on the first Instagram account, or none', () => {
    expect(manualTaskDefaults([fb, ig]).account_id).toBe('ig1');
    expect(manualTaskDefaults([fb]).account_id).toBe('');
  });
});

describe('manualTaskSchema', () => {
  const schema = manualTaskSchema(key);

  it('takes a Highlight task, and an Other task with steps', () => {
    expect(schema.safeParse(base).success).toBe(true);
    expect(schema.safeParse({ ...base, action: 'OTHER', highlight: '', instructions: 'Pin the reel', permalink: 'https://instagram.com/p/x/' }).success).toBe(true);
  });

  it('needs an account, a Highlight for Highlight actions, steps for Other and an Instagram link', () => {
    expect(messages(schema.safeParse({ ...base, account_id: '' }))).toBe('marketing.socialTasks.accountRequired');
    expect(messages(schema.safeParse({ ...base, highlight: ' ' }))).toBe('marketing.socialTasks.highlightRequired');
    expect(messages(schema.safeParse({ ...base, action: 'OTHER', highlight: '' }))).toBe('marketing.socialTasks.instructionsRequired');
    expect(messages(schema.safeParse({ ...base, permalink: 'https://example.com/x' }))).toBe('marketing.socialTasks.permalinkInvalid');
    expect(messages(schema.safeParse({ ...base, highlight: 'h'.repeat(51) }))).toBe('marketing.socialTasks.tooLong:{"max":50}');
  });
});

describe('ManualTaskForm', () => {
  it('sends a Highlight task on the first Instagram account', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<ManualTaskForm accounts={[fb, ig]} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('manual-task-highlight'), { target: { value: 'Workshops' } });
    fireEvent.change(screen.getByTestId('manual-task-permalink'), { target: { value: 'https://www.instagram.com/stories/duncit/1/' } });
    fireEvent.click(screen.getByTestId('manual-task-save'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ account_id: 'ig1', action: 'ADD_TO_HIGHLIGHT', highlight: 'Workshops', permalink: 'https://www.instagram.com/stories/duncit/1/', instructions: '' })
    );
  });

  it('drops the Highlight field for Other and asks for the steps instead', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<ManualTaskForm accounts={[ig]} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: new RegExp(t('marketing.socialTasks.action')) }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: t('marketing.socialTasks.actionOther') }));
    expect(screen.queryByTestId('manual-task-highlight')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('manual-task-save'));
    expect(await screen.findByText(t('marketing.socialTasks.instructionsRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cancels', () => {
    const onCancel = vi.fn();
    renderWithProviders(<ManualTaskForm accounts={[ig]} onSubmit={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: t('shell.common.cancel') }));
    expect(onCancel).toHaveBeenCalled();
  });
});
