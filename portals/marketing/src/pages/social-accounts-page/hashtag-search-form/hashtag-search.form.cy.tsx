import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../../../../__tests__/testkit';
import type { SocialAccount } from '../queries';
import { AUTO_ACCOUNT, HashtagSearchForm, hashtagOf, hashtagSearchDefaults, hashtagSearchSchema } from '.';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const key = (k: string) => k;
const messages = (result: ReturnType<ReturnType<typeof hashtagSearchSchema>['safeParse']>) => (result.success ? '' : result.error.issues.map((issue) => issue.message).join(' | '));

const account = (over: Partial<SocialAccount>) => ({ id: 'a-1', platform: 'INSTAGRAM', name: 'Duncit Pune', handle: 'duncitpune', ...over }) as SocialAccount;

describe('hashtagOf', () => {
  it('reads a hashtag the way Instagram keys it', () => {
    expect(hashtagOf('  #RunClub ')).toBe('runclub');
    expect(hashtagOf('लखनऊ')).toBe('लखनऊ');
  });
});

describe('hashtagSearchSchema', () => {
  const schema = hashtagSearchSchema(key);

  it('takes one hashtag with or without the #', () => {
    expect(schema.safeParse({ ...hashtagSearchDefaults, hashtag: '#runclub' }).success).toBe(true);
    expect(schema.safeParse({ ...hashtagSearchDefaults, hashtag: 'cafe_2026', edge: 'RECENT', account_id: 'a-1' }).success).toBe(true);
  });

  it('refuses a missing hashtag, and one with spaces, dashes, only digits or past 100 characters', () => {
    expect(messages(schema.safeParse(hashtagSearchDefaults))).toBe('marketing.socialHashtags.hashtagRequired');
    for (const hashtag of ['run club', 'run-club', '2026', '##runclub', 'a'.repeat(101)]) {
      expect(messages(schema.safeParse({ ...hashtagSearchDefaults, hashtag }))).toBe('marketing.socialHashtags.hashtagInvalid');
    }
  });

  it('refuses an edge Instagram does not have', () => {
    expect(schema.safeParse({ ...hashtagSearchDefaults, hashtag: 'runclub', edge: 'ALL' }).success).toBe(false);
  });
});

describe('HashtagSearchForm', () => {
  it('sends the hashtag with top posts through the automatic account by default', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<HashtagSearchForm busy={false} accounts={[]} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('hashtag-input'), { target: { value: '#RunClub' } });
    fireEvent.click(screen.getByTestId('hashtag-search'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ hashtag: '#RunClub', edge: 'TOP', account_id: AUTO_ACCOUNT }));
  });

  it('offers only the Instagram accounts, and sends the picked one and the last 24 hours', async () => {
    const onSubmit = vi.fn();
    const accounts = [account({}), account({ id: 'a-2', name: 'Duncit Lucknow', handle: null }), account({ id: 'f-1', platform: 'FACEBOOK', name: 'Duncit Page' })];
    renderWithProviders(<HashtagSearchForm busy={false} accounts={accounts} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('hashtag-input'), { target: { value: 'runclub' } });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: t('marketing.socialHashtags.edge') }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: t('marketing.socialHashtags.edgeRecent') }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: t('marketing.socialHashtags.account') }));
    const options = within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual([t('marketing.socialHashtags.accountAuto'), 'Duncit Pune (@duncitpune)', 'Duncit Lucknow']);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Duncit Lucknow' }));
    fireEvent.click(screen.getByTestId('hashtag-search'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ hashtag: 'runclub', edge: 'RECENT', account_id: 'a-2' }));
  });

  it('shows the reason and sends nothing for a hashtag that is not one', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<HashtagSearchForm busy={false} accounts={[]} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('hashtag-input'), { target: { value: 'run club' } });
    fireEvent.click(screen.getByTestId('hashtag-search'));
    expect(await screen.findByText(t('marketing.socialHashtags.hashtagInvalid'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('locks the fields while a search runs', () => {
    renderWithProviders(<HashtagSearchForm busy accounts={[]} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('hashtag-input')).toBeDisabled();
  });
});
