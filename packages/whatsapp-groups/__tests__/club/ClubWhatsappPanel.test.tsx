import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { renderWithProviders } from '../testkit';
import ClubWhatsappPanel from '../../src/club/ClubWhatsappPanel';
import {
  CLUB_WHATSAPP_GROUP_CHOICES,
  CLUB_WHATSAPP_PREVIEW,
  CLUB_WHATSAPP_SETTINGS,
  CLUB_WHATSAPP_STATUS,
  RETRY_CLUB_WHATSAPP_EVENT,
  SAVE_CLUB_WHATSAPP_SETTINGS,
  SEND_CLUB_WHATSAPP_TEST,
  type WhatsappSettings,
} from '../../src/club/queries';

// The log is a server-paged table with its own test; here it only has to be there.
vi.mock('../../src/club/CommunicationsTable', () => ({ default: () => <div data-testid="club-wa-log" /> }));
// The follower message card has its own suite; here it only has to get the club and the last send.
vi.mock('../../src/club/follower-message', () => ({ FollowerMessageCard: ({ clubId, lastSentAt }: { clubId: string; lastSentAt: string | null }) => <div data-testid="club-wa-message-card">{`${clubId}|${lastSentAt ?? 'never'}`}</div> }));

const clubId = 'c1';
const vars = { clubId };
const triggers = (['MEMBER_JOINED', 'FREE_BOOKING_CONFIRMED', 'PAID_BOOKING_CONFIRMED', 'POD_PUBLISHED', 'POD_SOLD_OUT', 'ATTENDEE_BACKOUT', 'REFUND_PROCESSED', 'POD_CANCELLED', 'POD_RESCHEDULED', 'POD_REMINDER'] as const).map((trigger, index) => ({ trigger, enabled: index < 3 }));

// The fragment the panel reads is matched by type name, so the answers carry it.
const settings = (over: Partial<WhatsappSettings> = {}): WhatsappSettings & { __typename: string } => ({
  __typename: 'ClubWhatsappSettings',
  club_id: clubId,
  enabled: true,
  paused: false,
  group_provider: 'OPENWA',
  individual_provider: 'AISENSY',
  destinations: [{ id: 'd1', account_key: 'default', account_phone: '919800000001', group_jid: '1203@g.us', community_jid: '', group_name: 'Sketchers', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }],
  triggers,
  announcement_template: '🎨 {{club_name}}',
  welcome_template: 'Welcome {{member_names}}',
  follower_update_mode: 'OFF',
  follower_update_every: 5,
  last_follower_message_at: null,
  updated_at: '2026-12-02T10:00:00.000Z',
  ...over,
});

const settingsMock = (value = settings()): MockedResponse => ({ request: { query: CLUB_WHATSAPP_SETTINGS, variables: vars }, result: { data: { clubWhatsappSettings: value } } });
const choicesMock = (rows = [{ account_key: 'default', account_phone: '919800000001', group_jid: '1203@g.us', name: 'Sketchers', community_name: '', members_count: 40, can_post: true }]): MockedResponse => ({
  request: { query: CLUB_WHATSAPP_GROUP_CHOICES, variables: vars },
  result: { data: { clubWhatsappGroupChoices: rows } },
});
const previewMock = (announcement: string | null = '🎨 Lucknow Sketchers\n\n1. Asha'): MockedResponse => ({
  request: { query: CLUB_WHATSAPP_PREVIEW, variables: vars },
  result: { data: { clubWhatsappPreview: { pod_id: announcement ? 'p1' : null, announcement, banner_url: '', welcome: 'Welcome Asha' } } },
  maxUsageCount: 5,
});
const statusMock = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: CLUB_WHATSAPP_STATUS, variables: vars },
  result: { data: { clubWhatsappAutomationStatus: { global_paused: false, pending: 2, suppressed: 1, failed: [], destinations: [{ destination_id: 'd1', group_name: 'Sketchers', account_problem: null, last_sent_at: null, next_eligible_at: null, last_error: '' }], ...over } } },
  maxUsageCount: 5,
});

const render = (mocks: MockedResponse[]) => renderWithProviders(<ClubWhatsappPanel clubId={clubId} />, { mocks });

describe('ClubWhatsappPanel', () => {
  it('shows the settings, the live preview and what is waiting', async () => {
    render([settingsMock(), choicesMock(), previewMock(), statusMock()]);
    expect(await screen.findByTestId('club-wa-settings-form')).toBeInTheDocument();
    expect(await screen.findByTestId('club-wa-preview-announcement')).toHaveTextContent('1. Asha');
    expect(screen.getByTestId('club-wa-preview-welcome')).toHaveTextContent('Welcome Asha');
    expect(await screen.findByText(/2$/)).toBeInTheDocument();
    expect(screen.getByTestId('club-wa-log')).toBeInTheDocument();
    expect(screen.getByTestId('club-wa-message-card')).toHaveTextContent('c1|never');
  });

  it('lets the club tell followers every few bookings, and saves that choice', async () => {
    const save = vi.fn(() => ({ data: { saveClubWhatsappSettings: settings({ follower_update_mode: 'EVERY_N_JOINS', follower_update_every: 3 }) } }));
    render([settingsMock(), choicesMock(), previewMock(), statusMock(), { request: { query: SAVE_CLUB_WHATSAPP_SETTINGS, variables: (vars: { input: { follower_update_mode: string; follower_update_every: number } }) => vars.input.follower_update_mode === 'EVERY_N_JOINS' && vars.input.follower_update_every === 3 }, result: save }]);
    await screen.findByTestId('club-wa-settings-form');
    expect(screen.queryByLabelText('Every how many bookings')).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'When' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Every few bookings' }));
    fireEvent.change(await screen.findByLabelText('Every how many bookings'), { target: { value: '3' } });
    fireEvent.click(screen.getByTestId('club-wa-settings-save'));
    await waitFor(() => expect(save).toHaveBeenCalled());
  });

  it('saves what was changed, and says so', async () => {
    const save = vi.fn(() => ({ data: { saveClubWhatsappSettings: settings({ paused: true }) } }));
    const input = {
      enabled: true,
      paused: false,
      group_provider: 'OPENWA',
      destinations: [{ account_key: 'default', group_jid: '1203@g.us', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }],
      triggers,
      announcement_template: '🎨 {{club_name}}',
      welcome_template: 'Welcome {{member_names}}',
      follower_update_mode: 'OFF',
      follower_update_every: 5,
    };
    render([settingsMock(), choicesMock(), previewMock(), statusMock(), { request: { query: SAVE_CLUB_WHATSAPP_SETTINGS, variables: { clubId, input } }, result: save }]);
    fireEvent.click(await screen.findByTestId('club-wa-settings-save'));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(await screen.findByText('WhatsApp settings saved.')).toBeInTheDocument();
  });

  it('tells a club with no group to pick from where to link one, and offers no test', async () => {
    render([settingsMock(settings({ destinations: [] })), choicesMock([]), previewMock(null), statusMock({ destinations: [] })]);
    expect(await screen.findByText(/No connected account is in a group yet/)).toBeInTheDocument();
    expect(await screen.findByText('This club has no upcoming pod to preview.')).toBeInTheDocument();
    expect(screen.getByTestId('club-wa-send-test')).toBeDisabled();
  });

  it.each([
    ['posted', { data: { sendClubWhatsappTest: { id: 'm1', status: 'SENT', error: '' } } }, 'A test message was posted, marked [Test].'],
    ['refused by the gateway', { data: { sendClubWhatsappTest: { id: 'm1', status: 'FAILED', error: 'OpenWA POST failed (500)' } } }, 'The test could not be sent: OpenWA POST failed (500)'],
    ['refused by the server', { errors: [new GraphQLError('That WhatsApp account is not connected.')] }, 'The test could not be sent: That WhatsApp account is not connected.'],
  ])('says whether the test was %s', async (_what, result, text) => {
    render([settingsMock(), choicesMock(), previewMock(), statusMock(), { request: { query: SEND_CLUB_WHATSAPP_TEST, variables: vars }, result }]);
    const button = await screen.findByTestId('club-wa-send-test');
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('explains a disconnected number and puts a failure back in line', async () => {
    const retry = vi.fn(() => ({ data: { retryClubWhatsappEvent: true } }));
    render([
      settingsMock(),
      choicesMock(),
      previewMock(),
      statusMock({ global_paused: true, failed: [{ id: 'e1', trigger: 'MEMBER_JOINED', reason: 'SEND_FAILED', created_at: '2026-12-02T10:00:00.000Z' }], destinations: [{ destination_id: 'd1', group_name: 'Sketchers', account_problem: 'ACCOUNT_DISCONNECTED', last_sent_at: null, next_eligible_at: null, last_error: '' }] }),
      { request: { query: RETRY_CLUB_WHATSAPP_EVENT, variables: { clubId, eventId: 'e1' } }, result: retry },
    ]);
    expect(await screen.findByText(/The linked number is disconnected/)).toBeInTheDocument();
    expect(screen.getByText(/stopped by an administrator/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(retry).toHaveBeenCalled());
  });

  it('adds and removes groups, refuses two primaries, and shows a failed save', async () => {
    const twoGroups = [
      { account_key: 'default', account_phone: '919800000001', group_jid: '1203@g.us', name: 'Sketchers', community_name: 'Lucknow', members_count: 40, can_post: true },
      { account_key: 'default', account_phone: '919800000001', group_jid: '1204@g.us', name: '', community_name: '', members_count: 9, can_post: false },
    ];
    const input = {
      enabled: true,
      paused: false,
      group_provider: 'OPENWA',
      destinations: [{ account_key: 'default', group_jid: '1203@g.us', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 }],
      triggers,
      announcement_template: '🎨 {{club_name}}',
      welcome_template: 'Welcome {{member_names}}',
      follower_update_mode: 'OFF',
      follower_update_every: 5,
    };
    render([settingsMock(), choicesMock(twoGroups), previewMock(), statusMock({ destinations: [{ destination_id: 'd1', group_name: 'Sketchers', account_problem: null, last_sent_at: '2026-12-02T10:00:00.000Z', next_eligible_at: '2026-12-02T10:10:00.000Z', last_error: 'OpenWA POST failed (500)' }] }), { request: { query: SAVE_CLUB_WHATSAPP_SETTINGS, variables: { clubId, input } }, result: { errors: [new GraphQLError('Only admins can post in this group.')] } }]);
    expect(await screen.findByText('OpenWA POST failed (500)')).toBeInTheDocument();
    const add = await screen.findByRole('button', { name: 'Add group' });
    await waitFor(() => expect(add).toBeEnabled());
    fireEvent.click(add);
    expect(screen.getByTestId('club-wa-destination-1')).toBeInTheDocument();
    // The new row starts unpicked, so saving now names what is missing.
    fireEvent.click(screen.getByTestId('club-wa-settings-save'));
    expect(await screen.findByText('Pick a group.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove group' })[1]);
    expect(screen.queryByTestId('club-wa-destination-1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('club-wa-settings-save'));
    expect(await screen.findByText('Only admins can post in this group.')).toBeInTheDocument();
  });

  it('says why the settings cannot be read, and draws no form', async () => {
    render([
      { request: { query: CLUB_WHATSAPP_SETTINGS, variables: vars }, result: { errors: [new GraphQLError('Not your club.')] } },
      { request: { query: CLUB_WHATSAPP_GROUP_CHOICES, variables: vars }, result: { errors: [new GraphQLError('Not your club.')] } },
      { request: { query: CLUB_WHATSAPP_PREVIEW, variables: vars }, result: { errors: [new GraphQLError('Preview refused.')] } },
      { request: { query: CLUB_WHATSAPP_STATUS, variables: vars }, result: { errors: [new GraphQLError('Status refused.')] } },
    ]);
    expect(await screen.findByText('Not your club.')).toBeInTheDocument();
    expect(await screen.findByText('Preview refused.')).toBeInTheDocument();
    expect(await screen.findByText('Status refused.')).toBeInTheDocument();
    expect(screen.queryByTestId('club-wa-settings-form')).not.toBeInTheDocument();
    // No preview came, so it neither claims there is no pod nor offers one.
    expect(screen.queryByText('This club has no upcoming pod to preview.')).not.toBeInTheDocument();
  });

  it('opens a club that never saved, shows the pod banner, and names a problem code it does not know as it came', async () => {
    render([
      settingsMock(settings({ updated_at: null })),
      choicesMock(),
      { ...previewMock(), result: { data: { clubWhatsappPreview: { pod_id: 'p1', announcement: 'Sunday walk', banner_url: 'https://ik.imagekit.io/duncit/p.jpg', welcome: 'Welcome Asha' } } } },
      statusMock({ destinations: [{ destination_id: 'd1', group_name: 'Sketchers', account_problem: 'SOMETHING_NEW', last_sent_at: null, next_eligible_at: null, last_error: '' }] }),
    ]);
    expect(await screen.findByTestId('club-wa-settings-form')).toBeInTheDocument();
    expect(await screen.findByText('SOMETHING_NEW')).toBeInTheDocument();
    expect(document.querySelector('img[src="https://ik.imagekit.io/duncit/p.jpg"]')).not.toBeNull();
  });

  it('says the test failed when the server answers with nothing', async () => {
    render([settingsMock(), choicesMock(), previewMock(), statusMock(), { request: { query: SEND_CLUB_WHATSAPP_TEST, variables: vars }, result: { data: { sendClubWhatsappTest: null } } }]);
    const button = await screen.findByTestId('club-wa-send-test');
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByText(/^The test could not be sent:/)).toBeInTheDocument();
  });

  it('saves two groups with only the one marked primary as primary', async () => {
    const second = { id: 'd2', account_key: 'default', account_phone: '919800000001', group_jid: '1204@g.us', community_jid: '', group_name: 'Second', primary: false, enabled: true, batch_minutes: 5, min_interval_minutes: 10 };
    const both = settings();
    const save = vi.fn(() => ({ data: { saveClubWhatsappSettings: both } }));
    const destinations = [
      { account_key: 'default', group_jid: '1203@g.us', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 },
      { account_key: 'default', group_jid: '1204@g.us', primary: false, enabled: true, batch_minutes: 5, min_interval_minutes: 10 },
    ];
    const input = { enabled: true, paused: false, group_provider: 'OPENWA', destinations, triggers, announcement_template: '🎨 {{club_name}}', welcome_template: 'Welcome {{member_names}}', follower_update_mode: 'OFF', follower_update_every: 5 };
    render([settingsMock({ ...both, destinations: [...both.destinations, second] }), choicesMock(), previewMock(), statusMock(), { request: { query: SAVE_CLUB_WHATSAPP_SETTINGS, variables: { clubId, input } }, result: save }]);
    fireEvent.click(await screen.findByTestId('club-wa-settings-save'));
    await waitFor(() => expect(save).toHaveBeenCalled());
  });

  it('asks for exactly one primary when a club has two groups', async () => {
    const second = { id: 'd2', account_key: 'default', account_phone: '919800000001', group_jid: '1204@g.us', community_jid: '', group_name: 'Second', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10 };
    const both = settings();
    render([settingsMock({ ...both, destinations: [...both.destinations, second] }), choicesMock(), previewMock(), statusMock()]);
    fireEvent.click(await screen.findByTestId('club-wa-settings-save'));
    expect(await screen.findByText('Mark exactly one group as primary.')).toBeInTheDocument();
  });
});
