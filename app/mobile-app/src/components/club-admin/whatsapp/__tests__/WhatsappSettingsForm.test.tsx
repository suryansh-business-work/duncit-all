import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import type { ClubWaSettingsFormInput } from '@duncit/forms/schemas';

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
const mount = (
  over: Partial<ClubWaSettingsFormInput> = {},
  extra: { busy?: boolean; choices?: typeof choices } = {},
) =>
  renderWithProviders(
    <WhatsappSettingsForm
      initial={initial(over)}
      choices={extra.choices ?? choices}
      busy={extra.busy ?? false}
      onSave={onSave}
    />,
  );
const save = () => fireEvent.press(screen.getByTestId('club-wa-settings-save'));
const savedInput = () => onSave.mock.calls[0]?.[0];

beforeEach(() => {
  onSave.mockReset();
  onSave.mockResolvedValue(undefined);
});

describe('WhatsappSettingsForm', () => {
  it('shows the switches, the provider note, every trigger and the templates', () => {
    mount();
    expect(screen.getByText('directory.clubs.whatsapp.enabled')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.pausedHint')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.providerNote')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.trigger.MEMBER_JOINED')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.trigger.POD_SOLD_OUT')).toBeOnTheScreen();
    expect(screen.getByTestId('field-announcement_template').props.value).toBe('Hello {{name}}');
    expect(screen.getByText('Runners · Lucknow · +9198')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-destination-0-group-k|3@g.us-note')).toHaveTextContent(
      'directory.clubs.whatsapp.cannotPost',
    );
    expect(screen.queryByTestId('club-wa-no-groups')).toBeNull();
  });

  it('saves what the boxes hold, as numbers, through the shared converter', async () => {
    mount();
    fireEvent(screen.getByTestId('club-wa-paused-switch'), 'valueChange', true);
    fireEvent(screen.getByTestId('club-wa-trigger-POD_SOLD_OUT-switch'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('club-wa-destination-0-batch-15'));
    fireEvent.changeText(screen.getByTestId('field-destinations.0.min_interval_minutes'), '30');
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
    fireEvent.changeText(screen.getByTestId('field-destinations.0.min_interval_minutes'), '0');
    save();
    expect(await screen.findByText('directory.clubs.whatsapp.rules.interval')).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('flags a stored batching window the list no longer offers until one is picked', async () => {
    mount({ destinations: [{ ...row('k|1@g.us'), batch_minutes: 7 }] });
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
    expect(screen.getByTestId('club-wa-no-groups')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-add-group')).toBeDisabled();
  });

  it('makes the first group added the primary one', async () => {
    mount({ destinations: [] });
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
    expect(screen.getByTestId('club-wa-add-group')).toBeDisabled();
  });

  it('cannot be saved twice while a save is running', () => {
    mount({}, { busy: true });
    expect(screen.getByTestId('club-wa-settings-save')).toBeDisabled();
  });
});
