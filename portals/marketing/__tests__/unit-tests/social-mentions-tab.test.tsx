import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import MentionsTab from '../../src/pages/social-accounts-page/mentions/MentionsTab';
import { mentionText } from '../../src/pages/social-accounts-page/mentions/mentionColumns';
import { SOCIAL_MENTIONS, type SocialMention } from '../../src/pages/social-accounts-page/mentions/mentions.queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const mention = (over: Partial<SocialMention> = {}): SocialMention & { __typename: string } => ({
  __typename: 'SocialMention',
  id: 'm-1',
  account_id: 'a-1',
  account_name: 'Duncit Pune',
  platform: 'INSTAGRAM',
  kind: 'CAPTION',
  username: 'meera',
  text: 'Loved the workshop @duncit',
  permalink: 'https://instagram.com/p/x',
  media_type: 'IMAGE',
  mentioned_at: '2026-12-09T10:00:00.000Z',
  read_error: '',
  ...over,
});

const listMock = (rows: SocialMention[]): MockedResponse => ({
  request: { query: SOCIAL_MENTIONS, variables: { limit: 200 } },
  result: { data: { socialMentions: rows } },
});

beforeEach(() => dialogsMock.notify.mockReset());

describe('MentionsTab', () => {
  it('lists who mentioned us, where, what they wrote, and links to it on Instagram', async () => {
    const unread = mention({ id: 'm-2', kind: 'COMMENT', username: '', text: '', permalink: '', read_error: 'no permission' });
    renderWithProviders(<MentionsTab />, { mocks: [listMock([mention(), unread])] });
    expect(await screen.findByText('Loved the workshop @duncit')).toBeInTheDocument();
    expect(screen.getByText('@meera')).toBeInTheDocument();
    expect(screen.getByText(t('marketing.socialMentions.kindCaption'))).toBeInTheDocument();
    expect(screen.getByText(t('marketing.socialMentions.kindComment'))).toBeInTheDocument();
    expect(screen.getByText(t('marketing.socialMentions.unread', { vars: { reason: 'no permission' } }))).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: t('marketing.socialMentions.open') });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://instagram.com/p/x');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
    // Opening it does not also count as a click on the row.
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    links[0].dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });

  it('shows the server’s refusal, and says so when a refresh fails', async () => {
    const refused: MockedResponse = { request: { query: SOCIAL_MENTIONS, variables: { limit: 200 } }, result: { errors: [new GraphQLError('Not allowed')] } };
    renderWithProviders(<MentionsTab />, { mocks: [refused, { ...refused }] });
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mentions-refresh'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Not allowed', 'error'));
  });

  it('reads again on refresh', async () => {
    renderWithProviders(<MentionsTab />, { mocks: [listMock([mention({ text: 'Old one' })]), listMock([mention({ text: 'New one' })])] });
    expect(await screen.findByText('Old one')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mentions-refresh'));
    expect(await screen.findByText('New one')).toBeInTheDocument();
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });
});

describe('mentionText', () => {
  it('is what they wrote, else why it could not be read, else nothing', () => {
    expect(mentionText(t, mention())).toBe('Loved the workshop @duncit');
    expect(mentionText(t, mention({ text: '', read_error: 'gone' }))).toBe(t('marketing.socialMentions.unread', { vars: { reason: 'gone' } }));
    expect(mentionText(t, mention({ text: '', read_error: '' }))).toBe('');
  });
});
