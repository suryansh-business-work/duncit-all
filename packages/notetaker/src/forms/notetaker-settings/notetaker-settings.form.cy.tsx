import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en, renderWithProviders } from '../../../__tests__/testkit';
import { rule, settings } from '../../../__tests__/fixtures';
import type { NotetakerSettings } from '../../operations';
import NotetakerSettingsForm from './notetaker-settings.form';
import { NOTETAKER_LANGUAGES } from './notetaker-settings.types';

// Every test mounts the whole settings form (and one mounts twenty rule cards): a shared CI runner needs more than the 5 s default.
vi.setConfig({ testTimeout: 30_000 });

const number = (key: string) => screen.getByRole('spinbutton', { name: new RegExp(en(`notetaker.tech.settings.${key}`).replace(/[()%]/g, '\\$&')) });
const save = () => userEvent.click(screen.getByRole('button', { name: en('notetaker.tech.settings.save') }));
const openTab = (user: ReturnType<typeof userEvent.setup>, source: string) => user.click(screen.getByRole('tab', { name: en(`notetaker.console.title.${source}`) }));
const botName = (source: string) => screen.getByRole('textbox', { name: new RegExp(en('notetaker.tech.settings.botName', { vars: { name: en(`notetaker.console.title.${source}`) } })) });
const pick = async (user: ReturnType<typeof userEvent.setup>, label: string, option: string) => {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(screen.getByRole('option', { name: option }));
};
const show = (over: Partial<NotetakerSettings> = {}, onSubmit = vi.fn()) => {
  renderWithProviders(<NotetakerSettingsForm settings={settings(over)} onSubmit={onSubmit} />);
  return onSubmit;
};
/** The CRM console's first rule card (the CRM tab is open). */
const card = () => screen.getByTestId('notetaker-rule-1-0');
const withRules = (rules: ReturnType<typeof rule>[]): Partial<NotetakerSettings> => {
  const base = settings().sources;
  return { sources: base.map((row) => (row.source === 'CRM' ? { ...row, deliveries: rules } : row)) };
};

describe('NotetakerSettingsForm: engine', () => {
  const box = (key: string) => screen.getByRole('textbox', { name: en(`notetaker.tech.settings.${key}`) });

  it('saves the leave times, the silence line and who hears about the sign-in', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    expect(number('no_show_minutes')).toHaveValue(15);
    expect(number('silence_minutes')).toHaveValue(15);
    expect(box('silence_message')).toHaveValue('Leaving soon.');
    await user.clear(number('silence_minutes'));
    await user.type(number('silence_minutes'), '0');
    await user.type(box('alert_email'), 'ops@duncit.com');
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ no_show_minutes: 15, admission_minutes: 15, silence_minutes: 0, silence_warning_minutes: 1, silence_message: 'Leaving soon.', alert_email: 'ops@duncit.com' });
  });

  it('refuses an alert address that is not one', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    await user.type(box('alert_email'), 'ops');
    await save();
    await waitFor(() => expect(box('alert_email')).toHaveAccessibleDescription(new RegExp(en('notetaker.validation.email'))));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows each limit’s bounds and refuses a value past them', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    const concurrent = number('max_concurrent');
    expect(concurrent).toHaveAccessibleDescription(en('notetaker.validation.number', { vars: { min: 1, max: 4 } }));
    await user.clear(concurrent);
    await user.type(concurrent, '5');
    await save();
    await waitFor(() => expect(concurrent).toHaveAttribute('aria-invalid', 'true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('opens on the engine tab with a tab for every console, and the others stay hidden', () => {
    show();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      en('notetaker.tech.settings.tabEngine'),
      ...['AI', 'CRM', 'ONBOARDING', 'EMPLOYEE'].map((source) => en(`notetaker.console.title.${source}`)),
    ]);
    expect(screen.getByRole('tab', { name: en('notetaker.tech.settings.tabEngine') })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('notetaker-engine-fields')).toBeVisible();
    expect(screen.queryByTestId('notetaker-source-CRM')).not.toBeVisible();
  });

  it('offers every language Whisper is told about, and explains the default', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('combobox', { name: en('notetaker.tech.settings.default_language') }));
    const names = screen.getAllByRole('option').map((option) => option.textContent);
    expect(names).toEqual(NOTETAKER_LANGUAGES.map((code) => en(`notetaker.language.${code}`)));
    expect(names.slice(0, 2)).toEqual(['Auto detect (one language)', 'Auto detect (mixed)']);
    // auto, mixed and the 100 languages Whisper writes down, each once.
    expect(names).toHaveLength(102);
    expect(new Set(NOTETAKER_LANGUAGES).size).toBe(102);
    // Every code has words: none shows as its key.
    expect(names.filter((name) => name?.startsWith('notetaker.'))).toEqual([]);
    expect(screen.getByText(en('notetaker.tech.settings.defaultLanguageHint'))).toBeInTheDocument();
  });
});

describe('NotetakerSettingsForm: a console', () => {
  it('opens a console tab with its switch, bot, languages, chat line and minutes sections as stored', async () => {
    const user = userEvent.setup();
    show();
    await openTab(user, 'CRM');
    const crm = screen.getByTestId('notetaker-source-CRM');
    expect(crm).toBeVisible();
    expect(botName('CRM')).toHaveValue('Duncit CRM Note Taker');
    expect(within(crm).getByRole('switch', { name: en('notetaker.tech.settings.sourceEnabled', { vars: { name: en('notetaker.console.title.CRM') } }) })).toBeChecked();
    expect(within(crm).getByRole('combobox', { name: en('notetaker.tech.settings.language') })).toHaveTextContent(en('notetaker.language.hi'));
    expect(within(crm).getByRole('combobox', { name: en('notetaker.tech.settings.notesLanguage') })).toHaveTextContent(en('notetaker.notesLanguage.hinglish'));
    expect(within(crm).getByRole('textbox', { name: en('notetaker.tech.settings.consentOverride', { vars: { name: en('notetaker.console.title.CRM') } }) })).toHaveValue('Recorded by Duncit CRM.');
    expect(within(crm).getByRole('combobox', { name: en('notetaker.tech.settings.momSections') })).toHaveTextContent(`${en('notetaker.mom.section.summary')}, ${en('notetaker.mom.section.action_items')}`);
  });

  it('asks for a bot name and opens the console that lacks one, from any tab', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    await openTab(user, 'CRM');
    await user.clear(botName('CRM'));
    await user.click(screen.getByRole('tab', { name: en('notetaker.tech.settings.tabEngine') }));
    await save();
    await waitFor(() => expect(screen.getByRole('tab', { name: en('notetaker.console.title.CRM') })).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByTestId('location')).toHaveTextContent('selectedtab=CRM');
    expect(within(screen.getByTestId('notetaker-source-CRM')).getByText(en('notetaker.validation.required'))).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('opens the engine tab when the engine holds the mistake', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    await user.clear(screen.getByRole('textbox', { name: new RegExp(en('notetaker.tech.settings.consent_message')) }));
    await openTab(user, 'AI');
    await save();
    await waitFor(() => expect(screen.getByRole('tab', { name: en('notetaker.tech.settings.tabEngine') })).toHaveAttribute('aria-selected', 'true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps at least one section of the minutes', async () => {
    const user = userEvent.setup();
    const onSubmit = show(withRules([]));
    await openTab(user, 'CRM');
    const sections = screen.getByRole('combobox', { name: en('notetaker.tech.settings.momSections') });
    await user.click(sections);
    await user.click(screen.getByRole('option', { name: en('notetaker.mom.section.summary') }));
    await user.click(screen.getByRole('option', { name: en('notetaker.mom.section.action_items') }));
    await user.keyboard('{Escape}');
    await save();
    expect(await screen.findByText(en('notetaker.validation.sections'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves every console’s settings from the engine tab, nothing lost on the hidden ones', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    await openTab(user, 'CRM');
    await pick(user, en('notetaker.tech.settings.language'), en('notetaker.language.ta'));
    await pick(user, en('notetaker.tech.settings.notesLanguage'), en('notetaker.notesLanguage.en'));
    await user.click(screen.getByRole('tab', { name: en('notetaker.tech.settings.tabEngine') }));
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const input = onSubmit.mock.calls[0][0];
    expect(input.sources[0]).toEqual({
      source: 'AI',
      enabled: true,
      bot_name: 'Duncit AI Note Taker',
      language: '',
      notes_language: 'same',
      consent_message: '',
      mom_sections: expect.arrayContaining(['summary', 'outputs']),
      deliveries: [],
    });
    expect(input.sources[1]).toEqual({
      source: 'CRM',
      enabled: true,
      bot_name: 'Duncit CRM Note Taker',
      language: 'ta',
      notes_language: 'en',
      consent_message: 'Recorded by Duncit CRM.',
      mom_sections: ['summary', 'action_items'],
      deliveries: [
        {
          id: 'rule-1',
          label: 'Sales team email',
          enabled: true,
          channel: 'EMAIL',
          content: 'MOM',
          targets: ['sales@duncit.com'],
          include_owner: true,
          trigger: 'AFTER_REVIEW',
          schedule: 'NOW',
          delay_minutes: 30,
          at_time: '18:00',
          whatsapp_campaign: '',
        },
      ],
    });
    expect(input).toMatchObject({ enabled: true, max_concurrent: 2, default_language: 'mixed', consent_message: 'This meeting is recorded by Duncit.' });
    expect(input).not.toHaveProperty('updated_at');
  });
});

describe('NotetakerSettingsForm: send rules', () => {
  it('says so when a console has no rules, and adds one that is off and goes to nobody', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    await openTab(user, 'AI');
    const empty = () => within(screen.getByTestId('notetaker-rules-0')).queryByText(en('notetaker.tech.settings.deliveriesEmpty'));
    expect(empty()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en('notetaker.tech.settings.addRule') }));
    const added = screen.getByTestId('notetaker-rule-0-0');
    expect(within(added).getByRole('switch', { name: en('notetaker.delivery.enabled') })).not.toBeChecked();
    expect(empty()).not.toBeInTheDocument();
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].sources[0].deliveries).toEqual([
      {
        id: 'rule-1',
        label: '',
        enabled: false,
        channel: 'EMAIL',
        content: 'MOM',
        targets: [],
        include_owner: false,
        trigger: 'AFTER_REVIEW',
        schedule: 'NOW',
        delay_minutes: 30,
        at_time: '18:00',
        whatsapp_campaign: '',
      },
    ]);
  });

  it('gives a new rule an id its console’s other rules do not have', async () => {
    const user = userEvent.setup();
    const onSubmit = show(withRules([rule({ id: 'rule-2', label: 'Second' })]));
    await openTab(user, 'CRM');
    await user.click(screen.getByRole('button', { name: en('notetaker.tech.settings.addRule') }));
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].sources[1].deliveries.map((row: { id: string }) => row.id)).toEqual(['rule-2', 'rule-3']);
  });

  it('removes a rule', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    await openTab(user, 'CRM');
    await user.click(screen.getByRole('button', { name: en('notetaker.delivery.remove', { vars: { n: 1 } }) }));
    expect(screen.queryByTestId('notetaker-rule-1-0')).not.toBeInTheDocument();
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].sources[1].deliveries).toEqual([]);
  });

  it('stops at twenty rules', async () => {
    const user = userEvent.setup();
    show(withRules(Array.from({ length: 20 }, (_, n) => rule({ id: `rule-${n + 1}`, label: `Rule ${n + 1}` }))));
    await openTab(user, 'CRM');
    expect(screen.getByRole('button', { name: en('notetaker.tech.settings.addRule') })).toBeDisabled();
  });

  it('names the rule in its heading as it is typed', async () => {
    const user = userEvent.setup();
    show();
    await openTab(user, 'CRM');
    expect(within(card()).getByRole('heading', { name: en('notetaker.delivery.ruleTitle', { vars: { n: 1, label: 'Sales team email' } }) })).toBeInTheDocument();
    const name = within(card()).getByRole('textbox', { name: en('notetaker.delivery.label') });
    await user.clear(name);
    await user.type(name, 'Founders');
    expect(within(card()).getByRole('heading', { name: en('notetaker.delivery.ruleTitle', { vars: { n: 1, label: 'Founders' } }) })).toBeInTheDocument();
  });

  it('shows what an email rule needs: the owner switch, no campaign', async () => {
    const user = userEvent.setup();
    show();
    await openTab(user, 'CRM');
    expect(within(card()).getByRole('switch', { name: en('notetaker.delivery.includeOwner') })).toBeChecked();
    expect(within(card()).getByRole('textbox', { name: en('notetaker.delivery.targets.email') })).toHaveValue('sales@duncit.com');
    expect(within(card()).queryByRole('textbox', { name: en('notetaker.delivery.campaign') })).not.toBeInTheDocument();
  });

  it('turns a rule into a WhatsApp rule that needs an approved template and number', async () => {
    const user = userEvent.setup();
    const onSubmit = show(withRules([rule({ targets: [], include_owner: false })]));
    await openTab(user, 'CRM');
    await pick(user, en('notetaker.delivery.channel'), en('notetaker.delivery.channelOption.WHATSAPP'));
    expect(within(card()).queryByRole('switch', { name: en('notetaker.delivery.includeOwner') })).not.toBeInTheDocument();
    await user.type(within(card()).getByRole('textbox', { name: en('notetaker.delivery.targets.whatsapp') }), '+91 98765 43210');
    await save();
    expect(await screen.findByText(en('notetaker.validation.campaign'))).toBeInTheDocument();
    await user.type(within(card()).getByRole('textbox', { name: en('notetaker.delivery.campaign') }), 'notetaker_minutes');
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].sources[1].deliveries[0]).toMatchObject({ channel: 'WHATSAPP', targets: ['+91 98765 43210'], whatsapp_campaign: 'notetaker_minutes' });
  });

  it('refuses a recipient that does not suit the channel, and one named twice', async () => {
    const user = userEvent.setup();
    const onSubmit = show(withRules([rule({ targets: ['not-an-email', 'a@duncit.com', 'A@duncit.com'] })]));
    await openTab(user, 'CRM');
    await save();
    const messages = await within(card()).findAllByText(/is not an email address|is listed twice/);
    expect(messages.length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks a Slack rule for channels and an enabled rule for somebody to send to', async () => {
    const user = userEvent.setup();
    const onSubmit = show(withRules([rule({ channel: 'SLACK', targets: [], include_owner: false })]));
    await openTab(user, 'CRM');
    expect(within(card()).getByRole('textbox', { name: en('notetaker.delivery.targets.slack') })).toBeInTheDocument();
    await save();
    expect(await within(card()).findByText(en('notetaker.validation.targets.none'))).toBeInTheDocument();
    await user.type(within(card()).getByRole('textbox', { name: en('notetaker.delivery.targets.slack') }), '#sales-notes');
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].sources[1].deliveries[0].targets).toEqual(['#sales-notes']);
  });

  it('asks for a wait when the rule sends after a wait, a time when it sends at a time, and checks both', async () => {
    const user = userEvent.setup();
    const onSubmit = show();
    await openTab(user, 'CRM');
    expect(within(card()).queryByLabelText(en('notetaker.delivery.delay'))).not.toBeInTheDocument();
    await pick(user, en('notetaker.delivery.schedule'), en('notetaker.delivery.scheduleOption.DELAY'));
    const wait = within(card()).getByRole('spinbutton', { name: en('notetaker.delivery.delay') });
    expect(wait).toHaveAccessibleDescription(en('notetaker.validation.number', { vars: { min: 1, max: 10080 } }));
    await user.clear(wait);
    await user.type(wait, '99999');
    await save();
    await waitFor(() => expect(wait).toHaveAttribute('aria-invalid', 'true'));
    await user.clear(wait);
    await user.type(wait, '45');
    await pick(user, en('notetaker.delivery.schedule'), en('notetaker.delivery.scheduleOption.AT_TIME'));
    expect(within(card()).queryByRole('spinbutton', { name: en('notetaker.delivery.delay') })).not.toBeInTheDocument();
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].sources[1].deliveries[0]).toMatchObject({ schedule: 'AT_TIME', delay_minutes: 45, at_time: '18:00' });
  });

  it('refuses a time of day that is not HH:mm', async () => {
    const user = userEvent.setup();
    const onSubmit = show(withRules([rule({ schedule: 'AT_TIME', at_time: '' })]));
    await openTab(user, 'CRM');
    await save();
    expect(await within(card()).findByText(en('notetaker.validation.atTime'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps Save off while saving', () => {
    renderWithProviders(<NotetakerSettingsForm settings={settings()} submitting onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: en('notetaker.tech.settings.save') })).toBeDisabled();
  });
});
