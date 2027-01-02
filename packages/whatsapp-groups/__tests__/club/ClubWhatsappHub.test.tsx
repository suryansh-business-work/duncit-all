import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PinnedActionProvider } from '@duncit/ui/pinned-action';
import type { MockedResponse } from '@apollo/client/testing';
import type { ClubWaView } from '@duncit/forms/schemas';
import { renderWithProviders } from '../testkit';
import ClubWhatsappPanel from '../../src/club/ClubWhatsappPanel';
import {
  CLUB_WHATSAPP_GROUP_CHOICES,
  CLUB_WHATSAPP_LOG_TOTAL,
  CLUB_WHATSAPP_PREVIEW,
  CLUB_WHATSAPP_SETTINGS,
  CLUB_WHATSAPP_STATUS,
  SAVE_CLUB_WHATSAPP_SETTINGS,
  type WhatsappSettings,
} from '../../src/club/queries';

vi.mock('../../src/club/CommunicationsTable', () => ({ default: () => <div data-testid="club-wa-log" /> }));
vi.mock('../../src/club/follower-message', () => ({ FollowerMessageCard: ({ wide }: { wide?: boolean }) => <div data-testid="club-wa-message-card">{String(wide)}</div> }));

const clubId = 'c1';
const vars = { clubId };
const destination = { id: 'd1', account_key: 'default', account_phone: '919800000001', group_jid: '1203@g.us', community_jid: '', group_name: 'Sketchers', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 };

const settings = (over: Partial<WhatsappSettings> = {}): WhatsappSettings & { __typename: string } => ({
  __typename: 'ClubWhatsappSettings',
  club_id: clubId,
  enabled: true,
  paused: false,
  group_provider: 'OPENWA',
  individual_provider: 'AISENSY',
  destinations: [destination],
  triggers: [
    { trigger: 'MEMBER_JOINED', enabled: true },
    { trigger: 'POD_SOLD_OUT', enabled: false },
  ],
  announcement_template: 'A',
  welcome_template: 'W',
  follower_update_mode: 'OFF',
  follower_update_every: 5,
  last_follower_message_at: null,
  updated_at: '2026-12-02T10:00:00.000Z',
  ...over,
});

const mocks = (value = settings(), total = 12): MockedResponse[] => [
  { request: { query: CLUB_WHATSAPP_SETTINGS, variables: vars }, result: { data: { clubWhatsappSettings: value } } },
  {
    request: { query: CLUB_WHATSAPP_GROUP_CHOICES, variables: vars },
    result: { data: { clubWhatsappGroupChoices: [{ account_key: 'default', account_phone: '919800000001', group_jid: '1203@g.us', name: 'Sketchers', community_name: '', members_count: 40, can_post: true }] } },
  },
  { request: { query: CLUB_WHATSAPP_PREVIEW, variables: vars }, result: { data: { clubWhatsappPreview: { pod_id: 'p1', announcement: 'Sunday walk', banner_url: '', welcome: 'Welcome Asha' } } }, maxUsageCount: 5 },
  {
    request: { query: CLUB_WHATSAPP_STATUS, variables: vars },
    result: { data: { clubWhatsappAutomationStatus: { global_paused: false, pending: 2, suppressed: 1, failed: [{ id: 'e1', trigger: 'MEMBER_JOINED', reason: 'SEND_FAILED', created_at: '2026-12-02T10:00:00.000Z' }], destinations: [{ destination_id: 'd1', group_name: 'Sketchers', account_problem: null, last_sent_at: null, next_eligible_at: null, last_error: '' }] } } },
    maxUsageCount: 5,
  },
  { request: { query: CLUB_WHATSAPP_LOG_TOTAL, variables: { clubId, query: { page: 1, page_size: 1 } } }, result: { data: { clubWhatsappCommunications: { total } } }, maxUsageCount: 5 },
];

const opened = vi.fn();

/** Holds the open page as the mWeb page does, with a way back to the hub. */
function Hub() {
  const [view, setView] = useState<ClubWaView | null>(null);
  const open = (next: ClubWaView | null) => {
    opened(next);
    setView(next);
  };
  return (
    <>
      <button type="button" onClick={() => setView(null)}>
        to-hub
      </button>
      <ClubWhatsappPanel clubId={clubId} nav={{ view, open }} />
    </>
  );
}

const open = (view: string) => fireEvent.click(screen.getByTestId(`club-wa-row-${view}`));
const toHub = () => fireEvent.click(screen.getByRole('button', { name: 'to-hub' }));
const save = () => fireEvent.click(screen.getByTestId('club-wa-settings-save'));

describe('ClubWhatsappPanel as a hub', () => {
  it('sums up each page on its row and shows none of their fields', async () => {
    renderWithProviders(<Hub />, { mocks: mocks() });
    expect(await screen.findByTestId('club-wa-switches')).toBeInTheDocument();
    expect(screen.getByText('1 group · Primary, On')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 on')).toBeInTheDocument();
    expect(screen.getByText('Once a day')).toBeInTheDocument();
    expect(await screen.findByText('Waiting 2 · Held back as repeats 1')).toBeInTheDocument();
    expect(await screen.findByText('12 messages')).toBeInTheDocument();
    expect(screen.queryByTestId('club-wa-destination-0')).not.toBeInTheDocument();
    expect(screen.queryByTestId('club-wa-log')).not.toBeInTheDocument();
  });

  it('opens each settings page on its own fields, with chips for the short choices', async () => {
    renderWithProviders(<Hub />, { mocks: mocks() });
    await screen.findByTestId('club-wa-switches');

    open('groups');
    expect(screen.getByTestId('club-wa-destination-0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '5 min' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '15 min' }));
    expect(screen.getByRole('button', { name: '15 min' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove group' })[1]);
    expect(screen.queryByTestId('club-wa-destination-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('club-wa-switches')).not.toBeInTheDocument();

    toHub();
    open('announce');
    expect(screen.getByLabelText('New club member joined')).toBeChecked();

    toHub();
    open('followers');
    expect(screen.queryByLabelText('Every how many bookings')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Every few bookings' }));
    expect(screen.getByLabelText('Every how many bookings')).toBeInTheDocument();

    toHub();
    open('templates');
    expect(screen.getByLabelText('Pod announcement')).toHaveValue('A');
  });

  it('shows the preview, the status, the update and the log on their own pages', async () => {
    renderWithProviders(<Hub />, { mocks: mocks() });
    await screen.findByTestId('club-wa-switches');

    open('preview');
    expect(await screen.findByTestId('club-wa-preview-announcement')).toHaveTextContent('Sunday walk');
    expect(screen.getByTestId('club-wa-preview-welcome')).toHaveTextContent('Welcome Asha');
    expect(screen.queryByTestId('club-wa-settings-form')).not.toBeInTheDocument();

    toHub();
    open('status');
    expect(await screen.findByTestId('club-wa-pending')).toHaveTextContent('2');
    expect(screen.getByTestId('club-wa-suppressed')).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();

    toHub();
    open('write');
    expect(screen.getByTestId('club-wa-message-card')).toHaveTextContent('true');

    toHub();
    open('log');
    expect(screen.getByTestId('club-wa-log')).toBeInTheDocument();
  });

  it('says on the hub that a save was kept', async () => {
    const save = vi.fn(() => ({ data: { saveClubWhatsappSettings: settings({ updated_at: '2026-12-03T10:00:00.000Z' }) } }));
    renderWithProviders(<Hub />, { mocks: [...mocks(), { request: { query: SAVE_CLUB_WHATSAPP_SETTINGS, variables: () => true }, result: save }] });
    await screen.findByTestId('club-wa-switches');
    expect(screen.queryByText('WhatsApp settings saved.')).not.toBeInTheDocument();
    save.mockClear();

    fireEvent.click(screen.getByTestId('club-wa-settings-save'));
    expect(await screen.findByText('WhatsApp settings saved.')).toBeInTheDocument();
    expect(save).toHaveBeenCalledOnce();
  });

  it('opens the page holding a refused field, and says one message as one', async () => {
    const two = [destination, { ...destination, id: 'd2', group_jid: '1204@g.us' }];
    renderWithProviders(<Hub />, { mocks: mocks(settings({ destinations: two }), 1) });
    await screen.findByTestId('club-wa-switches');
    expect(await screen.findByText('1 message')).toBeInTheDocument();
    opened.mockClear();

    save();
    expect(await screen.findByText('Mark exactly one group as primary.')).toBeInTheDocument();
    expect(opened).toHaveBeenLastCalledWith('groups');
    // Already on that page: it is not opened a second time.
    opened.mockClear();
    save();
    await waitFor(() => expect(screen.getByText('Mark exactly one group as primary.')).toBeInTheDocument());
    expect(opened).not.toHaveBeenCalled();
  });

  it('flags a stored window the chips no longer offer', async () => {
    renderWithProviders(<Hub />, { mocks: mocks(settings({ destinations: [{ ...destination, batch_minutes: 7 }] })) });
    await screen.findByTestId('club-wa-switches');
    save();
    expect(await screen.findByText('Use a value the list offers.')).toBeInTheDocument();
  });

  it('keeps the other doors open, without the update, while the settings cannot be read', async () => {
    renderWithProviders(<Hub />, { mocks: mocks().slice(2) });
    expect(await screen.findByTestId('club-wa-row-log')).toBeInTheDocument();
    expect(screen.queryByTestId('club-wa-row-write')).not.toBeInTheDocument();
    // Which groups are linked is not known either, so no test message can be sent.
    open('preview');
    expect(screen.getByTestId('club-wa-send-test')).toBeDisabled();
  });

  it('pins Save where the host has a bar, and it still submits the form', async () => {
    const Bar = ({ children, testId }: Readonly<{ children: React.ReactNode; testId: string }>) => <div data-testid={testId}>{children}</div>;
    renderWithProviders(
      <PinnedActionProvider bar={Bar}>
        <Hub />
      </PinnedActionProvider>,
      { mocks: mocks() },
    );
    await screen.findByTestId('club-wa-switches');
    const button = within(screen.getByTestId('club-wa-settings-bar')).getByTestId('club-wa-settings-save');
    expect(button).toHaveAttribute('type', 'submit');
    expect(button.closest('form')).toBe(screen.getByTestId('club-wa-settings-form'));
  });
});
