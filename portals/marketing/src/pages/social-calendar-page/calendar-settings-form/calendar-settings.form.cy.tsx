import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { makeCalendarSettings, refusedMock, settingsInputOf } from '../../../../__tests__/mocks/planner.mock';
import { SOCIAL_SUGGESTED_TIMES, type SuggestedTime } from '../../social-accounts-page/planner/queries';

const notify = vi.hoisted(() => vi.fn());
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify }));
// A plain text box stands in for the clock: '09:30' is a time, anything else is a half-typed one.
vi.mock('@mui/x-date-pickers/TimePicker', () => ({
  TimePicker: ({ label, value, onChange, disabled, slotProps }: { label: string; value: Date | null; onChange: (next: Date | null) => void; disabled?: boolean; slotProps: { textField: { helperText?: string } } }) => (
    <label>
      {label}
      <input
        disabled={disabled}
        value={value ? `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}` : ''}
        onChange={(event) => onChange(event.target.value ? new Date(`2026-01-01T${event.target.value}`) : null)}
      />
      {slotProps.textField.helperText}
    </label>
  ),
}));

import { CalendarSettingsForm, calendarSettingsSchema, cleanHashtag, settingsFormValues, settingsInput, type CalendarSettingsFormValues } from '.';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const valid = (over: Partial<CalendarSettingsFormValues> = {}) => ({ ...settingsFormValues(makeCalendarSettings()), ...over });
const problems = (over: Partial<CalendarSettingsFormValues>) =>
  calendarSettingsSchema(t).safeParse(valid(over)).error?.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) ?? [];

beforeEach(() => notify.mockReset());

describe('calendar settings values', () => {
  it('read the saved settings and write them back as the server takes them', () => {
    const settings = makeCalendarSettings({ posting_times: [{ weekday: 7, time: '18:00', platform: 'X' }, { weekday: 1, time: '09:30', platform: null }] });
    expect(settingsInput(settingsFormValues(settings))).toEqual(settingsInputOf(settings));
    expect(settingsFormValues(settings).weekly_goals).toEqual({ INSTAGRAM: '5', FACEBOOK: '', THREADS: '', YOUTUBE: '', LINKEDIN: '', X: '' });
  });

  it('drop blank and repeated parameters, and trim group names', () => {
    const input = settingsInput(valid({ quality_parameters: [{ text: ' Kind ' }, { text: '' }, { text: 'kind' }], hashtag_groups: [{ name: ' Pune ', hashtags: ['Run'] }] }));
    expect(input.quality_parameters).toEqual(['Kind']);
    expect(input.hashtag_groups).toEqual([{ name: 'Pune', hashtags: ['Run'] }]);
  });

  it('keep a hashtag without its sign and spaces', () => {
    expect(cleanHashtag(' #Pod Life ')).toBe('PodLife');
  });
});

describe('calendarSettingsSchema', () => {
  it('takes what is saved', () => {
    expect(problems({})).toEqual([]);
  });

  it('keeps at least one parameter, not too many and none too long', () => {
    expect(problems({ quality_parameters: [] })).toEqual(['quality_parameters: marketing.planner.keepOne']);
    expect(problems({ quality_parameters: [{ text: '  ' }] })).toEqual(['quality_parameters: marketing.planner.keepOne']);
    expect(problems({ quality_parameters: Array.from({ length: 21 }, (_, i) => ({ text: `P${i}` })) })).toEqual(['quality_parameters: marketing.planner.tooManyItems:{"max":20}']);
    expect(problems({ quality_parameters: [{ text: 'x'.repeat(161) }] })).toEqual(['quality_parameters.0.text: marketing.planner.tooLong:{"max":160}']);
  });

  it('asks for a whole target score from 0 to 100', () => {
    for (const score of ['0', '100']) expect(problems({ quality_min_score: score })).toEqual([]);
    for (const score of ['', '-1', '101', '70.5']) expect(problems({ quality_min_score: score })).toEqual(['quality_min_score: marketing.planner.scoreRange']);
  });

  it('holds labels, groups and times to their limits', () => {
    expect(problems({ labels: ['x'.repeat(41)] })).toEqual(['labels.0: marketing.planner.tooLong:{"max":40}']);
    expect(problems({ hashtag_groups: [{ name: ' ', hashtags: [] }] })).toEqual([
      'hashtag_groups.0.name: marketing.planner.nameNeeded',
      'hashtag_groups.0.hashtags: marketing.planner.hashtagsNeeded',
    ]);
    expect(problems({ hashtag_groups: [{ name: 'Pune', hashtags: ['a'] }, { name: ' pune', hashtags: ['b'] }] })).toEqual(['hashtag_groups.1.name: marketing.planner.nameTaken']);
    expect(problems({ posting_times: [{ weekday: '1', time: '', platform: '' }] })).toEqual(['posting_times.0.time: marketing.planner.timeNeeded']);
  });

  it('asks for a whole goal or none', () => {
    const goals = settingsFormValues(makeCalendarSettings()).weekly_goals;
    expect(problems({ weekly_goals: { ...goals, X: '' } })).toEqual([]);
    for (const posts of ['0', '101', '2.5']) expect(problems({ weekly_goals: { ...goals, X: posts } })).toEqual(['weekly_goals.X: marketing.planner.goalRange:{"max":100}']);
  });
});

describe('CalendarSettingsForm', () => {
  const renderForm = (over: Partial<Parameters<typeof CalendarSettingsForm>[0]> = {}, mocks: MockedResponse[] = []) => {
    const onSubmit = vi.fn<Parameters<typeof CalendarSettingsForm>[0]['onSubmit']>().mockResolvedValue(undefined);
    renderWithProviders(<CalendarSettingsForm settings={makeCalendarSettings()} canEdit onSubmit={onSubmit} {...over} />, { mocks });
    return onSubmit;
  };
  const save = () => fireEvent.click(screen.getByTestId('calendar-settings-save'));
  /** Presses Save, and what it was saved as. */
  const saved = async (onSubmit: ReturnType<typeof renderForm>) => {
    await waitFor(() => expect(screen.getByTestId('calendar-settings-save')).toBeEnabled());
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    return onSubmit.mock.calls.at(-1)?.[0];
  };
  const rows = () => screen.getAllByTestId('settings-parameter');

  it('changes a parameter, takes one out, writes a new one and adds a ready-made one', async () => {
    const onSubmit = renderForm();
    expect(screen.getByTestId('calendar-settings-save')).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Parameter 1' }), { target: { value: 'An even stronger hook' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove A clear call to action' }));
    expect(rows()).toHaveLength(1);
    fireEvent.change(screen.getByRole('textbox', { name: 'New parameter' }), { target: { value: ' Our own rule ' } });
    fireEvent.click(screen.getByTestId('settings-parameter-add'));
    expect(screen.getByRole('textbox', { name: 'New parameter' })).toHaveValue('');
    // The hook was reworded, so the ready-made one is offered again.
    const library = within(screen.getByTestId('settings-parameter-library'));
    expect(library.getAllByRole('button').map((chip) => chip.textContent)).toEqual(['A strong hook', 'Warm and local', 'Easy to read']);
    fireEvent.click(library.getByRole('button', { name: 'Easy to read' }));
    expect(library.queryByRole('button', { name: 'Easy to read' })).not.toBeInTheDocument();
    expect(await saved(onSubmit)).toMatchObject({ quality_parameters: ['An even stronger hook', 'Our own rule', 'Easy to read'] });
  });

  it('adds nothing blank or already there, and no more than the limit', () => {
    renderForm();
    const draft = screen.getByRole('textbox', { name: 'New parameter' });
    expect(screen.getByTestId('settings-parameter-add')).toBeDisabled();
    fireEvent.change(draft, { target: { value: ' a STRONG hook' } });
    expect(screen.getByText('This is already in the list.')).toBeInTheDocument();
    expect(screen.getByTestId('settings-parameter-add')).toBeDisabled();
  });

  it('offers nothing more once the list is full', () => {
    renderForm({ settings: makeCalendarSettings({ quality_parameters: Array.from({ length: 20 }, (_, i) => `Rule ${i}`) }) });
    expect(screen.getByRole('textbox', { name: 'New parameter' })).toBeDisabled();
    expect(within(screen.getByTestId('settings-parameter-library')).getByRole('button', { name: 'Easy to read' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps at least one parameter', async () => {
    const onSubmit = renderForm({ settings: makeCalendarSettings({ quality_parameters: ['Only one'], quality_parameter_library: ['Only one'] }) });
    expect(screen.queryByTestId('settings-parameter-library')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Only one' }));
    save();
    expect(await screen.findByText('Keep at least one parameter.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves the target score and the automatic check', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Target score' }), { target: { value: '85' } });
    fireEvent.click(screen.getByLabelText('Check a post each time it is saved'));
    expect(await saved(onSubmit)).toMatchObject({ quality_min_score: 85, quality_auto_check: true });
  });

  it('adds, changes and removes posting times', async () => {
    const onSubmit = renderForm();
    fireEvent.click(screen.getByTestId('settings-time-add'));
    const [, added] = screen.getAllByTestId('settings-time-row');
    fireEvent.change(within(added).getByLabelText('Time'), { target: { value: '18:45' } });
    fireEvent.mouseDown(within(added).getByRole('combobox', { name: 'Day' }));
    fireEvent.click(screen.getByRole('option', { name: 'Friday' }));
    fireEvent.mouseDown(within(added).getByRole('combobox', { name: 'Network' }));
    fireEvent.click(screen.getByRole('option', { name: 'Instagram' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Monday 09:30' }));
    expect(await saved(onSubmit)).toMatchObject({ posting_times: [{ weekday: 5, time: '18:45', platform: 'INSTAGRAM' }] });
  });

  it('asks for a whole time, and says there are none', async () => {
    renderForm({ settings: makeCalendarSettings({ posting_times: [] }) });
    expect(screen.getByText('No posting times yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-time-add'));
    const row = screen.getByTestId('settings-time-row');
    fireEvent.change(within(row).getByLabelText(/Time/), { target: { value: '99:99' } });
    fireEvent.change(within(row).getByLabelText(/Time/), { target: { value: '10:00' } });
    fireEvent.change(within(row).getByLabelText(/Time/), { target: { value: '' } });
    save();
    expect(await screen.findByText(/Pick a time\./)).toBeInTheDocument();
  });

  const bestMock = (times: SuggestedTime[]): MockedResponse => ({
    request: { query: SOCIAL_SUGGESTED_TIMES },
    result: { data: { socialSuggestedTimes: times.map((time) => ({ __typename: 'SocialSuggestedTime', ...time })) } },
  });

  it('adds the times past posts did best at, leaving out the ones already there', async () => {
    const onSubmit = renderForm({}, [
      bestMock([
        { weekday: 1, time: '09:30', average_engagement: 90, posts: 3 },
        { weekday: 6, time: '18:00', average_engagement: 80, posts: 2 },
      ]),
    ]);
    fireEvent.click(screen.getByTestId('settings-best-times'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('1 time added. Save to keep it.', 'info'));
    expect(await saved(onSubmit)).toMatchObject({
      posting_times: [
        { weekday: 1, time: '09:30', platform: null },
        { weekday: 6, time: '18:00', platform: null },
      ],
    });
  });

  it('says when there are too few posts to know, and when the times cannot be read', async () => {
    renderForm({}, [bestMock([]), { ...bestMock([]), result: { data: { socialSuggestedTimes: null } } }, refusedMock(SOCIAL_SUGGESTED_TIMES, {}, 'Not now')]);
    fireEvent.click(screen.getByTestId('settings-best-times'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('There are not enough posts in the last 90 days to see your best times.', 'info'));
    fireEvent.click(screen.getByTestId('settings-best-times'));
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByTestId('settings-best-times'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Not now', 'error'));
    expect(screen.getAllByTestId('settings-time-row')).toHaveLength(1);
  });

  it('keeps labels typed as chips', async () => {
    const onSubmit = renderForm();
    const labels = within(screen.getByTestId('settings-labels')).getByRole('combobox', { name: 'Labels' });
    fireEvent.change(labels, { target: { value: 'Diwali' } });
    fireEvent.keyDown(labels, { key: 'Enter' });
    expect(await saved(onSubmit)).toMatchObject({ labels: ['Event', 'Tips', 'Diwali'] });
  });

  it('adds and removes hashtag groups, and says what a group lacks', async () => {
    const onSubmit = renderForm({ settings: makeCalendarSettings({ hashtag_groups: [] }) });
    expect(screen.getByText('No hashtag groups yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-group-add'));
    save();
    expect(await screen.findByText('Give the group a name.')).toBeInTheDocument();
    expect(screen.getByText('Add at least one hashtag.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Group name' }), { target: { value: 'Pune' } });
    const tags = within(screen.getByTestId('settings-hashtags-0')).getByRole('combobox', { name: 'Hashtags' });
    for (const tag of ['#Pune Life', 'RunClub']) {
      fireEvent.change(tags, { target: { value: tag } });
      fireEvent.keyDown(tags, { key: 'Enter' });
    }
    expect(await saved(onSubmit)).toMatchObject({ hashtag_groups: [{ name: 'Pune', hashtags: ['PuneLife', 'RunClub'] }] });
  });

  it('takes a hashtag group out', async () => {
    const onSubmit = renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Pune' }));
    expect(screen.queryByTestId('settings-hashtag-group')).not.toBeInTheDocument();
    expect((await saved(onSubmit))?.hashtag_groups).toEqual([]);
  });

  it('sets a weekly goal for a network and leaves the others', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'LinkedIn posts a week' }), { target: { value: '3' } });
    expect(await saved(onSubmit)).toMatchObject({
      weekly_goals: [
        { platform: 'INSTAGRAM', posts: 5 },
        { platform: 'LINKEDIN', posts: 3 },
      ],
    });
  });

  it('is read-only for somebody who may not change it', () => {
    renderForm({ canEdit: false });
    expect(screen.getByText('Only a marketing manager can change these settings.')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar-settings-save')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Parameter 1' })).toBeDisabled();
    expect(screen.getByTestId('settings-time-add')).toBeDisabled();
    expect(screen.getByRole('spinbutton', { name: 'Target score' })).toBeDisabled();
  });
});
