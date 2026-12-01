import '../helpers/agGridEnv';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { NotifyHost } from '@duncit/dialogs';
import { WA_OPS_POLL_MS } from '@duncit/utils';
import GroupsTab from '@/pages/tools/whatsapp/browser/groups/GroupsTab';
import { buildGroupColumns } from '@/pages/tools/whatsapp/browser/groups/groupColumns';
import { WA_GROUPS, WA_SYNC_GROUP_MEMBERS } from '@/pages/tools/whatsapp/browser/browser.gql';
import { WA_AI_JOB, WA_CANCEL_AI_TAGGING, WA_START_AI_TAGGING } from '@/components/wa-shared/waOps.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { englishT } from '../helpers/englishT';
import { aiJob, aiJobMock, connectedAccount, groupRow, pageMock, recordingMock, twoAccounts } from './fixtures';

const accounts = [connectedAccount()];

function Host({ connected }: Readonly<{ connected: boolean }>) {
  const refetchRef = useRef<(() => void) | null>(null);
  return (
    <>
      <GroupsTab
        account=""
        accounts={accounts}
        community={null}
        onClearCommunity={vi.fn()}
        onOpenGroup={vi.fn()}
        connected={connected}
        refetchRef={refetchRef}
      />
      <NotifyHost />
    </>
  );
}

const renderGroups = async (mocks: MockedResponse[], connected = true) => {
  const groups = pageMock(WA_GROUPS, 'waGroups', [groupRow()]);
  renderWithApollo(<Host connected={connected} />, [groups.mock, ...mocks]);
  await screen.findByText('Bandra Brunch Club');
  return groups;
};
const tagButton = () => screen.getByRole('button', { name: 'Tag groups with AI' });

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('tagging groups with AI', () => {
  it('starts a job for the group names and follows it', async () => {
    const start = recordingMock(WA_START_AI_TAGGING, { data: { waStartAiTagging: aiJob({ total: 0, processed: 0, tagged: 0 }) } });
    await renderGroups([aiJobMock(null, 1), start.mock, aiJobMock(aiJob())]);
    fireEvent.click(tagButton());
    expect(await screen.findByText('AI is reading group names')).toBeInTheDocument();
    expect(start.seen).toHaveBeenCalledWith({ input: { mode: 'GROUPS' } });
    expect(screen.getByText('10 of 40 read, 7 tagged')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'AI is reading group names' })).toHaveAttribute('aria-valuenow', '25');
    expect(tagButton()).toBeDisabled();
  });

  describe('of a job that ended before it was read', () => {
    const endedMock = () => vi.fn(() => ({ data: { waAiJob: aiJob({ status: 'DONE', processed: 40, tagged: 31 }) } }));

    it('says how many it tagged', async () => {
      const start = recordingMock(WA_START_AI_TAGGING, { data: { waStartAiTagging: aiJob() } });
      await renderGroups([aiJobMock(null, 1), start.mock, { request: { query: WA_AI_JOB }, result: endedMock(), maxUsageCount: 5 }]);
      fireEvent.click(tagButton());
      expect(await screen.findByText('AI tagged 31 rows')).toBeInTheDocument();
    });

    it('claims nothing when the server did not say which job it started', async () => {
      const start = recordingMock(WA_START_AI_TAGGING, { data: null });
      const ended = endedMock();
      await renderGroups([aiJobMock(null, 1), start.mock, { request: { query: WA_AI_JOB }, result: ended, maxUsageCount: 5 }]);
      fireEvent.click(tagButton());
      await waitFor(() => expect(ended).toHaveBeenCalled());
      await waitFor(() => expect(tagButton()).toBeEnabled());
      expect(screen.queryByText('AI tagged 31 rows')).toBeNull();
    });
  });

  it('says it is starting until the total is known', async () => {
    await renderGroups([aiJobMock(aiJob({ mode: 'LEADS', total: 0 }))]);
    expect(await screen.findByText('AI is reading leads')).toBeInTheDocument();
    expect(screen.getByText('Starting')).toBeInTheDocument();
  });

  it('reads the table again and says how many it tagged when it ends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const groups = await renderGroups([aiJobMock(aiJob(), 1), aiJobMock(aiJob({ status: 'DONE', processed: 40, tagged: 31 }))]);
    await screen.findByText('AI is reading group names');
    const before = groups.inputs().length;
    await vi.advanceTimersByTimeAsync(WA_OPS_POLL_MS + 100);
    expect(await screen.findByText('AI tagged 31 rows')).toBeInTheDocument();
    await waitFor(() => expect(groups.inputs().length).toBeGreaterThan(before));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('AI tagged 31 rows')).toBeNull();
  });

  it.each([
    [{ status: 'FAILED', error: 'No AI credit left' }, 'AI tagging stopped: No AI credit left'],
    [{ status: 'FAILED', error: null }, 'AI tagging stopped.'],
    [{ status: 'CANCELLED' }, 'AI tagging was stopped.'],
  ])('says how a job ended: %o', async (over, text) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderGroups([aiJobMock(aiJob(), 1), aiJobMock(aiJob(over))]);
    await screen.findByText('AI is reading group names');
    await vi.advanceTimersByTimeAsync(WA_OPS_POLL_MS + 100);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('keeps quiet about a job that ended before this page opened', async () => {
    const done = vi.fn(() => ({ data: { waAiJob: aiJob({ status: 'DONE', tagged: 31 }) } }));
    await renderGroups([{ request: { query: WA_AI_JOB }, result: done, maxUsageCount: 5 }]);
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(screen.queryByText('AI tagged 31 rows')).toBeNull();
    expect(tagButton()).toBeEnabled();
  });

  it('stops a running job', async () => {
    const cancel = recordingMock(WA_CANCEL_AI_TAGGING, { data: { waCancelAiTagging: aiJob({ status: 'CANCELLED' }) } });
    await renderGroups([aiJobMock(aiJob(), 1), cancel.mock, aiJobMock(aiJob({ status: 'CANCELLED' }))]);
    fireEvent.click(await screen.findByRole('button', { name: 'Stop AI tagging' }));
    expect(await screen.findByText('AI tagging was stopped.')).toBeInTheDocument();
    expect(cancel.seen).toHaveBeenCalledTimes(1);
  });

  it('says why a job could not start', async () => {
    await renderGroups([aiJobMock(null), { request: { query: WA_START_AI_TAGGING, variables: () => true }, error: new Error('AI is switched off') }]);
    fireEvent.click(tagButton());
    expect(await screen.findByText('AI is switched off')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('AI is switched off')).toBeNull());
  });
});

describe('reading a group’s members again', () => {
  // The grid is wider than jsdom's nominal width, so the row's own cell is drawn by itself.
  const drawAction = (options: Partial<Parameters<typeof buildGroupColumns>[1]> = {}) => {
    const onRefresh = vi.fn();
    const columns = buildGroupColumns(englishT(), { accounts, connected: true, busyJid: null, onRefresh, ...options });
    render(<>{columns.find((column) => column.field === 'actions')?.cellRenderer?.(groupRow())}</>);
    return { onRefresh, button: screen.getByRole('button', { name: 'Refresh members of Bandra Brunch Club' }) };
  };

  it('asks for that group', () => {
    const { onRefresh, button } = drawAction();
    fireEvent.click(button);
    expect(onRefresh).toHaveBeenCalledWith(expect.objectContaining({ group_jid: 'g1@g.us' }));
  });

  it('is off without a connection and while a group is being read', () => {
    expect(drawAction({ connected: false }).button).toBeDisabled();
  });

  it('shows which group is being read', () => {
    const { button } = drawAction({ busyJid: 'g1@g.us' });
    expect(button).toBeDisabled();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('says how many members were read and reads the table again', async () => {
    const sync = recordingMock(WA_SYNC_GROUP_MEMBERS, { data: { waSyncGroupMembers: 118 } });
    const groups = await renderGroups([aiJobMock(null), sync.mock]);
    const before = groups.inputs().length;
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh members of Bandra Brunch Club' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('118 members read');
    expect(sync.seen).toHaveBeenCalledWith({ group_jid: 'g1@g.us' });
    await waitFor(() => expect(groups.inputs().length).toBeGreaterThan(before));
  });

  it('claims no member when the server answers without a count', async () => {
    await renderGroups([aiJobMock(null), recordingMock(WA_SYNC_GROUP_MEMBERS, { data: { waSyncGroupMembers: null } }).mock]);
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh members of Bandra Brunch Club' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('0 members read');
  });

  it('says why they could not be read, and can be tried again', async () => {
    await renderGroups([aiJobMock(null), { request: { query: WA_SYNC_GROUP_MEMBERS, variables: () => true }, error: new Error('The session is not ready') }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh members of Bandra Brunch Club' }));
    expect(await screen.findByText('The session is not ready')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh members of Bandra Brunch Club' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('The session is not ready')).toBeNull());
  });
});

describe('buildGroupColumns', () => {
  const columns = buildGroupColumns(englishT(), { accounts: twoAccounts(), connected: true, busyJid: null, onRefresh: vi.fn() });
  const value = (field: string, over: Parameters<typeof groupRow>[0] = {}) => columns.find((column) => column.field === field)?.valueGetter?.(groupRow(over));

  it('shows what AI read from the name, a dash where it read nothing', () => {
    expect(value('ai_city')).toBe('Mumbai');
    expect(value('ai_area')).toBe('—');
    expect(value('ai_tags')).toBe('brunch, weekend');
    expect(value('ai_tags', { ai_tags: [] })).toBe('—');
    expect(value('ai_user_type')).toBe('Resident');
  });

  it('names the accounts that are in a group', () => {
    expect(value('accounts', { accounts: ['919800000002'] })).toBe('Meera (+919800000002)');
    expect(value('accounts', { accounts: [] })).toBe('—');
  });

  it('says yes or no in words, and copes with a nameless group', () => {
    expect(value('is_announce')).toBe('Yes');
    expect(value('is_admin')).toBe('No');
    expect(value('name', { name: '' })).toBe('—');
    expect(value('community_name', { community_name: null })).toBe('—');
  });

  it('sorts and filters only by what the server can', () => {
    expect(columns.filter((column) => column.sortable === false).map((column) => column.field)).toEqual([
      'ai_area', 'ai_user_type', 'ai_tags', 'is_announce', 'is_admin',
    ]);
    expect(columns.filter((column) => column.filterable === false).map((column) => column.field)).toEqual(['synced_at']);
  });
});
