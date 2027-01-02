import { useState, type ReactNode } from 'react';
import { Text } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { ClubWaSettingsFormInput, ClubWaView } from '@duncit/forms/schemas';

import { WhatsappSettingsForm } from '@/components/club-admin/whatsapp/WhatsappSettingsForm';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) =>
    opts?.vars ? `${key}:${Object.values(opts.vars).join(',')}` : key;
  return { useTranslation: () => ({ t }) };
});

const choices = [
  {
    account_key: 'k',
    account_phone: '9198',
    group_jid: '1@g.us',
    name: 'Runners',
    community_name: 'Lucknow',
    can_post: true,
  },
  {
    account_key: 'k',
    account_phone: '9198',
    group_jid: '2@g.us',
    name: 'Walkers',
    community_name: '',
    can_post: true,
  },
  {
    account_key: 'k',
    account_phone: '9198',
    group_jid: '3@g.us',
    name: 'Announcements',
    community_name: '',
    can_post: false,
  },
];

const row = (group: string, primary = true) => ({
  group,
  primary,
  enabled: true,
  batch_minutes: 5,
  min_interval_minutes: '10',
});

const initial = (over: Partial<ClubWaSettingsFormInput> = {}): ClubWaSettingsFormInput => ({
  enabled: true,
  paused: false,
  destinations: [row('k|1@g.us')],
  triggers: [
    { trigger: 'MEMBER_JOINED', enabled: true },
    { trigger: 'POD_SOLD_OUT', enabled: false },
  ],
  announcement_template: 'Hello {{name}}',
  welcome_template: 'Welcome',
  follower_update_mode: 'OFF',
  follower_update_every: '5',
  ...over,
});

const onSave = jest.fn();

interface HarnessProps {
  values: ClubWaSettingsFormInput;
  busy: boolean;
  groups: typeof choices;
  extra?: ReactNode;
}

/** Holds the open page as the screen does, with a way back to the hub. */
function Harness({ values, busy, groups, extra }: Readonly<HarnessProps>) {
  const [view, setView] = useState<ClubWaView | null>(null);
  return (
    <>
      <Text testID="to-hub" onPress={() => setView(null)}>
        {view ?? 'hub'}
      </Text>
      <Text testID="to-preview" onPress={() => setView('preview')}>
        preview
      </Text>
      <WhatsappSettingsForm
        initial={values}
        choices={groups}
        busy={busy}
        view={view}
        onView={setView}
        extra={extra}
        onSave={onSave}
      />
    </>
  );
}

const mount = (
  over: Partial<ClubWaSettingsFormInput> = {},
  more: { busy?: boolean; choices?: typeof choices; extra?: ReactNode } = {},
) =>
  renderWithProviders(
    <Harness
      values={initial(over)}
      busy={more.busy ?? false}
      groups={more.choices ?? choices}
      extra={more.extra}
    />,
  );
const open = (view: string) => fireEvent.press(screen.getByTestId(`club-wa-row-${view}`));
const toHub = () => fireEvent.press(screen.getByTestId('to-hub'));
const openView = () => screen.getByTestId('to-hub');
const save = () => fireEvent.press(screen.getByTestId('club-wa-settings-save'));
const savedInput = () => onSave.mock.calls[0]?.[0];

beforeEach(() => {
  onSave.mockReset();
  onSave.mockResolvedValue(undefined);
});

describe('WhatsappSettingsForm', () => {
  it('shows the switches, the provider note and a summed-up row for each page', () => {
    mount({}, { extra: <Text testID="hub-extra">more</Text> });
    expect(screen.getByText('directory.clubs.whatsapp.enabled')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.pausedHint')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.providerNote')).toBeOnTheScreen();
    expect(screen.getByTestId('hub-extra')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'directory.clubs.whatsapp.hub.oneGroup · directory.clubs.whatsapp.primary, directory.clubs.whatsapp.groupOn',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.hub.triggerCount:1,2')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.followers.OFF')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'directory.clubs.whatsapp.announcementTemplate · directory.clubs.whatsapp.welcomeTemplate',
      ),
    ).toBeOnTheScreen();
  });

  it('keeps Save on the screen’s pinned bar', () => {
    mount();
    expect(
      within(screen.getByTestId('club-wa-settings-bar')).getByTestId('club-wa-settings-save'),
    ).toBeOnTheScreen();
  });

  it('opens each page on its own fields, without the hub’s', () => {
    mount({}, { extra: <Text testID="hub-extra">more</Text> });
    open('groups');
    expect(screen.queryByTestId('club-wa-enabled')).toBeNull();
    expect(screen.queryByTestId('hub-extra')).toBeNull();
    expect(screen.getByText('directory.clubs.whatsapp.groupsHint')).toBeOnTheScreen();
    expect(screen.getByText('Runners · Lucknow · +9198')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-destination-0-group-k|3@g.us-note')).toHaveTextContent(
      'directory.clubs.whatsapp.cannotPost',
    );
    expect(screen.queryByTestId('club-wa-no-groups')).toBeNull();

    toHub();
    open('announce');
    expect(screen.getByText('directory.clubs.whatsapp.trigger.MEMBER_JOINED')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.trigger.POD_SOLD_OUT')).toBeOnTheScreen();

    toHub();
    open('followers');
    expect(screen.getByText('directory.clubs.whatsapp.followers.hint')).toBeOnTheScreen();

    toHub();
    open('templates');
    expect(screen.getByTestId('field-announcement_template').props.value).toBe('Hello {{name}}');
  });

  it('draws nothing on a page that is not part of the form, and keeps the edits', async () => {
    mount();
    fireEvent(screen.getByTestId('club-wa-paused-switch'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('to-preview'));
    expect(screen.queryByTestId('club-wa-settings-form')).toBeNull();
    toHub();
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(savedInput()).toMatchObject({ paused: true });
  });

  it('opens the page holding a refused field when Save is pressed elsewhere', async () => {
    mount();
    open('templates');
    fireEvent.changeText(screen.getByTestId('field-welcome_template'), 'x'.repeat(1001));
    toHub();
    save();
    expect(await screen.findByTestId('field-welcome_template')).toBeOnTheScreen();
    expect(openView()).toHaveTextContent('templates');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves what the boxes hold, as numbers, through the shared converter', async () => {
    mount();
    fireEvent(screen.getByTestId('club-wa-paused-switch'), 'valueChange', true);
    open('announce');
    fireEvent(screen.getByTestId('club-wa-trigger-POD_SOLD_OUT-switch'), 'valueChange', true);
    toHub();
    open('groups');
    fireEvent.press(screen.getByTestId('club-wa-destination-0-batch-15'));
    fireEvent.changeText(screen.getByTestId('field-destinations.0.min_interval_minutes'), '30');
    toHub();
    open('templates');
    fireEvent.changeText(screen.getByTestId('field-welcome_template'), 'Hi there');
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(savedInput()).toEqual({
      enabled: true,
      paused: true,
      group_provider: 'OPENWA',
      destinations: [
        {
          account_key: 'k',
          group_jid: '1@g.us',
          primary: true,
          enabled: true,
          batch_minutes: 15,
          min_interval_minutes: 30,
        },
      ],
      triggers: [
        { trigger: 'MEMBER_JOINED', enabled: true },
        { trigger: 'POD_SOLD_OUT', enabled: true },
      ],
      announcement_template: 'Hello {{name}}',
      welcome_template: 'Hi there',
      follower_update_mode: 'OFF',
      follower_update_every: 5,
    });
  });

  it('adds a group that must be picked, and will not pick one only admins post in', async () => {
    mount();
    open('groups');
    fireEvent.press(screen.getByTestId('club-wa-add-group'));
    expect(screen.getByTestId('club-wa-destination-1')).toBeOnTheScreen();
    save();
    expect(await screen.findByTestId('club-wa-destination-1-group-error')).toHaveTextContent(
      'directory.clubs.whatsapp.rules.pickGroup',
    );
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('club-wa-destination-1-group-k|3@g.us'));
    save();
    await waitFor(() =>
      expect(screen.getByTestId('club-wa-destination-1-group-error')).toBeOnTheScreen(),
    );
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('club-wa-destination-1-group-k|2@g.us'));
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(savedInput()).toMatchObject({
      destinations: [
        { group_jid: '1@g.us', primary: true },
        { group_jid: '2@g.us', primary: false, batch_minutes: 5, min_interval_minutes: 10 },
      ],
    });
  });

  it('asks for exactly one primary group among several', async () => {
    mount({ destinations: [row('k|1@g.us'), row('k|2@g.us', false)] });
    open('groups');
    fireEvent(screen.getByTestId('club-wa-destination-1-primary-switch'), 'valueChange', true);
    save();
    // The notice's icon glyph is text too once its font loads, so the title is matched on its own.
    expect(
      within(await screen.findByTestId('club-wa-groups-error')).getByText(
        'directory.clubs.whatsapp.rules.onePrimary',
      ),
    ).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('refuses an interval the server would not take', async () => {
    mount();
    open('groups');
    fireEvent.changeText(screen.getByTestId('field-destinations.0.min_interval_minutes'), '0');
    save();
    expect(await screen.findByText('directory.clubs.whatsapp.rules.interval')).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('flags a stored batching window the list no longer offers until one is picked', async () => {
    mount({ destinations: [{ ...row('k|1@g.us'), batch_minutes: 7 }] });
    // Saved from the hub: the page with the refused box opens by itself.
    save();
    expect(await screen.findByTestId('club-wa-destination-0-batch-error')).toHaveTextContent(
      'directory.clubs.whatsapp.rules.interval',
    );
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('club-wa-destination-0-batch-10'));
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(savedInput()).toMatchObject({ destinations: [{ batch_minutes: 10 }] });
  });

  it('removes a group and can switch one off', async () => {
    mount({ destinations: [row('k|1@g.us'), row('k|2@g.us', false)] });
    open('groups');
    fireEvent(screen.getByTestId('club-wa-destination-0-enabled-switch'), 'valueChange', false);
    fireEvent.press(screen.getByTestId('club-wa-destination-1-remove'));
    expect(screen.queryByTestId('club-wa-destination-1')).toBeNull();
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(savedInput()).toMatchObject({
      destinations: [{ group_jid: '1@g.us', enabled: false, primary: true }],
    });
  });

  it('asks how often followers hear only when it is every few bookings, within 2 to 100', async () => {
    mount();
    open('followers');
    expect(screen.queryByTestId('field-follower_update_every')).toBeNull();
    fireEvent.press(screen.getByTestId('club-wa-follower-mode-EVERY_N_JOINS'));
    fireEvent.changeText(screen.getByTestId('field-follower_update_every'), '1');
    save();
    expect(await screen.findByText('directory.clubs.whatsapp.rules.every')).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('field-follower_update_every'), '3');
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(savedInput()).toMatchObject({
      follower_update_mode: 'EVERY_N_JOINS',
      follower_update_every: 3,
    });
  });

  it('says why the server refused the save', async () => {
    onSave.mockRejectedValue(new Error('Group not mapped to this club'));
    mount();
    save();
    expect(await screen.findByTestId('club-wa-settings-error')).toBeOnTheScreen();
    expect(screen.getByText('Group not mapped to this club')).toBeOnTheScreen();
  });

  it('falls back to the generic sentence when the refusal has no words', async () => {
    onSave.mockRejectedValue(new Error(''));
    mount();
    save();
    expect(await screen.findByText('mweb.common.somethingWentWrong')).toBeOnTheScreen();
  });

  it('warns that no account is in a group yet and offers no group to add', () => {
    mount({ destinations: [] }, { choices: [] });
    open('groups');
    expect(screen.getByTestId('club-wa-no-groups')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-add-group')).toBeDisabled();
  });

  it('makes the first group added the primary one', async () => {
    mount({ destinations: [] });
    open('groups');
    fireEvent.press(screen.getByTestId('club-wa-add-group'));
    fireEvent.press(screen.getByTestId('club-wa-destination-0-group-k|2@g.us'));
    expect(screen.getByTestId('club-wa-destination-0-primary-switch').props.value).toBe(true);
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(savedInput()).toMatchObject({
      destinations: [{ group_jid: '2@g.us', primary: true, min_interval_minutes: 10 }],
    });
  });

  it('stops at ten groups', () => {
    const ten = Array.from({ length: 10 }, (_, index) => row(`k|${index}@g.us`, index === 0));
    mount({ destinations: ten });
    open('groups');
    expect(screen.getByTestId('club-wa-add-group')).toBeDisabled();
  });

  it('cannot be saved twice while a save is running', () => {
    mount({}, { busy: true });
    expect(screen.getByTestId('club-wa-settings-save')).toBeDisabled();
  });
});
