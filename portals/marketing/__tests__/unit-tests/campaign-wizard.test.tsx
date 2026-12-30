import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import { campaignSettingsMock, launchCampaignMock, makeCampaignSettings } from '../mocks';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
// The picker's own sections and popups are MUI's to test; here it is a box that holds a local date.
vi.mock('@mui/x-date-pickers/DateTimePicker', () => ({
  DateTimePicker: ({ label, value, minDateTime, onChange, slotProps }: {
    label: string;
    value: Date | null;
    minDateTime?: Date;
    onChange: (date: Date | null) => void;
    slotProps: { textField: { helperText?: string; error?: boolean } };
  }) => {
    const pad = (part: number) => String(part).padStart(2, '0');
    const local = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    return (
      <label>
        {label}
        <input
          aria-label={label}
          aria-invalid={slotProps.textField.error}
          data-min={minDateTime && local(minDateTime)}
          value={value ? local(value) : ''}
          onChange={(event) => onChange(event.target.value ? new Date(event.target.value) : null)}
        />
        <span>{slotProps.textField.helperText}</span>
      </label>
    );
  },
}));

import CampaignWizard, { type WizardStep } from '../../src/pages/campaigns/wizard/CampaignWizard';
import DetailsStep from '../../src/pages/campaigns/wizard/DetailsStep';
import ReviewStep from '../../src/pages/campaigns/wizard/ReviewStep';
import ScheduleFields from '../../src/pages/campaigns/wizard/ScheduleFields';
import { NOW, type DetailsValues, type ScheduleValues } from '../../src/pages/campaigns/wizard/schema';
import { useCampaignLaunch } from '../../src/pages/campaigns/wizard/useCampaignLaunch';

afterEach(() => {
  vi.clearAllMocks();
});

/* ── The frame ──────────────────────────────────────────────────── */

interface FrameProps {
  /** The steps that cannot be left yet. */
  missing?: string[];
  dirty?: boolean;
  openAll?: boolean;
  busy?: boolean;
  error?: string | null;
  onSubmit?: () => void;
}

function Frame({ missing = [], dirty = false, openAll = false, busy = false, error = null, onSubmit = () => undefined }: Readonly<FrameProps>) {
  const [checked, setChecked] = useState<string[]>([]);
  const step = (key: string, label: string): WizardStep => ({
    key,
    label,
    content: <p>{`${key} content`}</p>,
    check: () => {
      setChecked((now) => [...now, key]);
      return !missing.includes(key);
    },
  });
  return (
    <>
      <CampaignWizard
        title="New campaign"
        subtitle="Emails"
        backTo="/campaigns/email"
        steps={[step('who', 'Who'), step('what', 'What'), step('when', 'When')]}
        openAll={openAll}
        dirty={dirty}
        busy={busy}
        errorMessage={error}
        submitLabel="Send"
        onSubmit={onSubmit}
        renderSecondary={(key) => key === 'what' && <button type="button">Keep it</button>}
      />
      <Link to="/elsewhere?tab=1#top">Another page</Link>
      <Link to="/page?step=what">This page</Link>
      <a href="/elsewhere" target="_blank" rel="noreferrer">
        A new tab
      </a>
      <a href="https://duncit.com/elsewhere">Another site</a>
      {/* eslint-disable-next-line jsx-a11y/anchor-is-valid */}
      <a>Not a link</a>
      <output data-testid="checked">{checked.join(',')}</output>
    </>
  );
}

const renderFrame = (props: FrameProps = {}, entry = '/page') => renderCampaigns(<Frame {...props} />, { entry });
const shown = (key: string) => screen.findByTestId(`campaign-step-${key}`);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('the wizard', () => {
  it('opens on its first step, with nowhere to go back to', async () => {
    renderFrame();
    expect(await shown('who')).toHaveTextContent('who content');
    expect(screen.getByRole('tabpanel', { name: /Who/ })).toHaveTextContent('who content');
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /When/ })).toBeDisabled();
  });

  it('goes on once a step is complete, says where it is in the address and moves to the new heading', async () => {
    renderFrame();
    press('Next');
    expect(await shown('what')).toBeInTheDocument();
    expect(whereabouts()).toBe('/page?step=what');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'What', level: 2 })).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Keep it' })).toBeInTheDocument();
    press('Back');
    expect(await shown('who')).toBeInTheDocument();
  });

  it('stays where something is missing', async () => {
    renderFrame({ missing: ['who'] });
    press('Next');
    await waitFor(() => expect(screen.getByTestId('checked')).toHaveTextContent('who'));
    expect(await shown('who')).toBeInTheDocument();
    expect(whereabouts()).toBe('/page');
  });

  it('opens the steps that were passed from the bar across the top', async () => {
    renderFrame();
    press('Next');
    await shown('what');
    press('Next');
    await shown('when');
    fireEvent.click(screen.getByRole('tab', { name: /Who/ }));
    expect(await shown('who')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /When/ }));
    expect(await shown('when')).toBeInTheDocument();
  });

  it('does not let an address skip steps that were not passed on this visit', async () => {
    renderFrame({}, '/page?step=when');
    expect(await shown('who')).toBeInTheDocument();
  });

  it('takes an address it does not know as the first step', async () => {
    renderFrame({ openAll: true }, '/page?step=nonsense');
    expect(await shown('who')).toBeInTheDocument();
  });

  it('opens a stored campaign on the step its address names', async () => {
    renderFrame({ openAll: true }, '/page?step=when');
    expect(await shown('when')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('checks every step before it finishes, and goes back to the first that is missing something', async () => {
    const onSubmit = vi.fn();
    renderFrame({ openAll: true, missing: ['what'], onSubmit }, '/page?step=when');
    press('Send');
    expect(await shown('what')).toBeInTheDocument();
    expect(screen.getByTestId('checked')).toHaveTextContent('who,what');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('finishes when nothing is missing', async () => {
    const onSubmit = vi.fn();
    renderFrame({ openAll: true, onSubmit }, '/page?step=when');
    press('Send');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('checked')).toHaveTextContent('who,what,when');
  });

  it('says what the last attempt failed with, and does nothing more while it is busy', async () => {
    renderFrame({ openAll: true, busy: true, error: 'The mailbox is full' }, '/page?step=what');
    expect(await screen.findByText('The mailbox is full')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  });
});

describe('leaving the wizard', () => {
  const question = () => screen.findByRole('dialog', { name: 'Leave without saving?' });

  it('goes straight to the list when nothing would be lost', async () => {
    renderFrame();
    press('Back to the campaigns');
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email'));
  });

  it('asks before work is thrown away, and stays when it should', async () => {
    renderFrame({ dirty: true });
    press('Back to the campaigns');
    fireEvent.click(within(await question()).getByRole('button', { name: 'Stay' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(whereabouts()).toBe('/page');
  });

  it('goes once it is told to', async () => {
    renderFrame({ dirty: true });
    press('Back to the campaigns');
    fireEvent.click(within(await question()).getByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email'));
  });

  it('asks before one of the console’s own links takes it away, and then follows that link', async () => {
    renderFrame({ dirty: true });
    fireEvent.click(screen.getByRole('link', { name: 'Another page' }));
    expect(whereabouts()).toBe('/page');
    fireEvent.click(within(await question()).getByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(whereabouts()).toBe('/elsewhere?tab=1'));
  });

  it('lets every other click through', () => {
    renderFrame({ dirty: true });
    const through = (element: Element | Document, init: MouseEventInit = {}) => {
      const click = createEvent.click(element, { button: 0, ...init });
      const spy = vi.spyOn(click, 'stopPropagation');
      fireEvent(element, click);
      return spy.mock.calls.length === 0;
    };
    const link = screen.getByRole('link', { name: 'Another page' });
    expect(through(screen.getByRole('link', { name: 'A new tab' }))).toBe(true);
    expect(through(screen.getByRole('link', { name: 'Another site' }))).toBe(true);
    expect(through(screen.getByText('Not a link'))).toBe(true);
    expect(through(screen.getByText('who content'))).toBe(true);
    expect(through(document)).toBe(true);
    expect(through(link, { ctrlKey: true })).toBe(true);
    expect(through(link, { metaKey: true })).toBe(true);
    expect(through(link, { shiftKey: true })).toBe(true);
    expect(through(link, { button: 1 })).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets a link to the page it is on through', () => {
    globalThis.history.pushState({}, '', '/page');
    renderFrame({ dirty: true });
    fireEvent.click(screen.getByRole('link', { name: 'This page' }));
    expect(whereabouts()).toBe('/page?step=what');
    globalThis.history.pushState({}, '', '/');
  });

  it('has the browser ask before the tab closes, only while something would be lost', () => {
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      globalThis.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const { unmount } = renderFrame({ dirty: true });
    expect(closing()).toBe(true);
    unmount();
    expect(closing()).toBe(false);
    renderFrame();
    expect(closing()).toBe(false);
  });
});

/* ── The shared steps ───────────────────────────────────────────── */

function Details() {
  const { control } = useForm<DetailsValues>({ defaultValues: { name: '', description: 'Because' } });
  const values = useWatch({ control });
  return (
    <>
      <DetailsStep control={control} />
      <output data-testid="values">{JSON.stringify(values)}</output>
    </>
  );
}

describe('the details', () => {
  it('are a name and what it is for', () => {
    renderCampaigns(<Details />);
    fireEvent.change(screen.getByRole('textbox', { name: /Campaign name/ }), { target: { value: 'Diwali offer' } });
    expect(screen.getByTestId('values')).toHaveTextContent('{"name":"Diwali offer","description":"Because"}');
    expect(screen.getByText('What it is for, so others know later. Up to 600 characters.')).toBeInTheDocument();
  });
});

function Schedule({ initial, quiet, error }: Readonly<{ initial?: Partial<ScheduleValues>; quiet?: boolean; error?: string }>) {
  const { control, setError } = useForm<ScheduleValues>({ defaultValues: { ...NOW, ...initial } });
  const values = useWatch({ control });
  return (
    <>
      <ScheduleFields control={control} quiet={quiet} />
      <button type="button" onClick={() => setError('at', { message: error })}>
        Refuse
      </button>
      <output data-testid="values">{JSON.stringify(values)}</output>
    </>
  );
}

const scheduled = () => JSON.parse(screen.getByTestId('values').textContent ?? '{}') as ScheduleValues;

describe('when it goes out', () => {
  it('is now, unless a time or a draft is picked', async () => {
    renderCampaigns(<Schedule />, { mocks: [campaignSettingsMock()] });
    expect(screen.getByRole('radio', { name: 'Send now' })).toBeChecked();
    expect(screen.queryByLabelText('Date and time')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    expect(await screen.findByLabelText('Date and time')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Save as draft' }));
    expect(scheduled().when).toBe('DRAFT');
  });

  it('is picked on the admin’s clock and kept as a moment', async () => {
    renderCampaigns(<Schedule initial={{ when: 'LATER' }} />, { mocks: [campaignSettingsMock()] });
    const box = await screen.findByLabelText('Date and time');
    expect(await screen.findByText('Time zone: Asia/Kolkata')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: '2030-12-12T10:00' } });
    // Ten in the morning in Kolkata, wherever this browser is.
    expect(scheduled().at).toBe('2030-12-12T04:30:00.000Z');
    expect(box).toHaveValue('2030-12-12T10:00');
    fireEvent.change(box, { target: { value: '' } });
    expect(scheduled().at).toBe('');
  });

  it('cannot be a time that has passed, on the admin’s clock', () => {
    vi.useFakeTimers({ now: new Date('2026-11-30T06:00:00.000Z'), toFake: ['Date'] });
    renderCampaigns(<Schedule initial={{ when: 'LATER' }} />, { mocks: [campaignSettingsMock()] });
    expect(screen.getByLabelText('Date and time')).toHaveAttribute('data-min', '2026-11-30T11:30');
    vi.useRealTimers();
  });

  it('says what is wrong with the time', async () => {
    renderCampaigns(<Schedule initial={{ when: 'LATER' }} error="Pick a later one" />, { mocks: [campaignSettingsMock()] });
    press('Refuse');
    expect(await screen.findByText('Pick a later one')).toBeInTheDocument();
    expect(screen.getByLabelText('Date and time')).toHaveAttribute('aria-invalid', 'true');
  });

  it('warns of quiet hours, and can go out inside them', async () => {
    renderCampaigns(<Schedule />, { mocks: [campaignSettingsMock(makeCampaignSettings({ quiet_enabled: true }))] });
    expect(await screen.findByText('Quiet hours are on from 21:00 to 09:00. Messages wait until they end.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Send inside quiet hours too' }));
    expect(scheduled().ignore_quiet).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Save as draft' }));
    expect(screen.queryByText(/Quiet hours are on/)).not.toBeInTheDocument();
  });

  it('has no quiet hours for what does not wait for them', async () => {
    const onRequest = vi.fn();
    renderCampaigns(<Schedule quiet={false} />, { mocks: [campaignSettingsMock(makeCampaignSettings({ quiet_enabled: true }), { onRequest })] });
    await screen.findByRole('radio', { name: 'Send now' });
    expect(onRequest).not.toHaveBeenCalled();
    expect(screen.queryByText(/Quiet hours are on/)).not.toBeInTheDocument();
  });
});

describe('the last look', () => {
  it('lists what was chosen, what it will come to, when it goes and what the channel adds', () => {
    renderCampaigns(
      <ReviewStep rows={[{ label: 'Audience', value: 'Pune regulars' }]} estimates={[{ label: 'People who get it', value: '912' }]} schedule={<p>the schedule</p>}>
        <p>a preview</p>
      </ReviewStep>,
    );
    expect(screen.getByTestId('review-rows')).toHaveTextContent('AudiencePune regulars');
    expect(screen.getByTestId('review-estimates')).toHaveTextContent('912People who get it');
    expect(screen.getByText('the schedule')).toBeInTheDocument();
    expect(screen.getByText('a preview')).toBeInTheDocument();
  });
});

/* ── The end of every wizard ────────────────────────────────────── */

const saveDraft = vi.fn(async () => ({ id: 'c7' }));

interface LauncherProps {
  schedule: Pick<ScheduleValues, 'when' | 'at'>;
  note?: string;
}

function Launcher({ schedule, note }: Readonly<LauncherProps>) {
  const { launch, busy, error } = useCampaignLaunch('EMAIL');
  return (
    <>
      <button type="button" onClick={() => launch({ name: 'Diwali offer', reachable: 912, schedule, note, saveDraft })}>
        Go
      </button>
      <output data-testid="state">{busy ? 'busy' : (error ?? 'idle')}</output>
    </>
  );
}

const renderLauncher = (schedule: LauncherProps['schedule'], mocks: MockedResponse[] = [], note?: string) => renderCampaigns(<Launcher schedule={schedule} note={note} />, { mocks });
const LATER = { when: 'LATER', at: '2030-12-12T04:30:00.000Z' } as const;

describe('sending it', () => {
  it('asks once more, naming how many people get it, then saves, starts and opens it', async () => {
    const onRequest = vi.fn();
    renderLauncher({ when: 'NOW', at: '' }, [launchCampaignMock(undefined, { onRequest })]);
    press('Go');
    const dialog = await screen.findByRole('dialog', { name: 'Send to 912 people?' });
    expect(dialog).toHaveTextContent('“Diwali offer” starts going out now to 912 people.');
    expect(saveDraft).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email/c7'));
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c7', schedule: { when: 'NOW' } });
    expect(toasts.notifySuccess).toHaveBeenCalledWith('The campaign is going out.');
  });

  it('for later says the time, and books it', async () => {
    const onRequest = vi.fn();
    renderLauncher(LATER, [launchCampaignMock(undefined, { onRequest })]);
    await settled();
    press('Go');
    const dialog = await screen.findByRole('dialog', { name: 'Schedule for 912 people?' });
    expect(dialog).toHaveTextContent('goes out on 12 Dec 2030 · 10:00 to 912 people.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c7', schedule: LATER }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Scheduled for 12 Dec 2030 · 10:00.'));
  });

  it.each([
    [{ when: 'NOW', at: '' }, '“Diwali offer” starts going out now to 912 people. It costs about ₹994.'],
    [LATER, '“Diwali offer” goes out on 12 Dec 2030 · 10:00 to 912 people. It costs about ₹994.'],
  ] as const)('says what it costs as well, for a channel that costs something: %j', async (schedule, text) => {
    renderLauncher(schedule, [], 'It costs about ₹994.');
    await settled();
    press('Go');
    expect(await screen.findByRole('dialog')).toHaveTextContent(text);
  });

  it('keeps a draft without asking, and starts nothing', async () => {
    const onRequest = vi.fn();
    renderLauncher({ when: 'DRAFT', at: '' }, [launchCampaignMock(undefined, { onRequest })]);
    press('Go');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email/c7'));
    expect(onRequest).not.toHaveBeenCalled();
  });

  it('does nothing when the answer is no', async () => {
    renderLauncher({ when: 'NOW', at: '' });
    press('Go');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(saveDraft).not.toHaveBeenCalled();
    expect(whereabouts()).toBe('/page');
  });

  it('says why a start was refused, stays, and can be tried again', async () => {
    renderLauncher({ when: 'NOW', at: '' }, [launchCampaignMock(undefined, { failWith: 'Nobody in this audience can be reached by email', times: 1 }), launchCampaignMock()]);
    press('Go');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('Nobody in this audience can be reached by email'));
    expect(whereabouts()).toBe('/page');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    press('Go');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send now' }));
    await waitFor(() => expect(whereabouts()).toBe('/campaigns/email/c7'));
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });
});
