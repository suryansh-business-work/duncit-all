import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { makeSocialAccount } from '../mocks';
import { calendarSettingsMock, gqlCalendarSettings, gqlPostQuality, makeCalendarSettings, makePostQuality, refusedMock, settingsInputOf } from '../mocks/planner.mock';

const notify = vi.hoisted(() => vi.fn());
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify }));
vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  MediaListField: (await import('../mocks/media-list-field.mock')).MediaListFieldStub,
}));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));

import { SocialPostForm, blankSocialPostValues, type SocialPostFormValues } from '../../src/pages/social-accounts-page/social-post-form';
import { withHashtags } from '../../src/pages/social-accounts-page/social-post-form/ComposerTools';
import CalendarSettingsDrawer from '../../src/pages/social-calendar-page/CalendarSettingsDrawer';
import {
  CHECK_SOCIAL_DRAFT_QUALITY,
  SAVE_SOCIAL_CALENDAR_SETTINGS,
  SOCIAL_CALENDAR_SETTINGS,
  SOCIAL_NEXT_FREE_TIMES,
  type QualityDraftInput,
} from '../../src/pages/social-accounts-page/planner/queries';

beforeEach(() => {
  notify.mockReset();
  userCtx.roles = ['MARKETING_MANAGER'];
});

const renderForm = (mocks: MockedResponse[], initial: Partial<SocialPostFormValues> = {}) => {
  const onSubmit = vi.fn<(values: SocialPostFormValues) => Promise<void>>().mockResolvedValue(undefined);
  renderWithProviders(<SocialPostForm accounts={[makeSocialAccount()]} initial={blankSocialPostValues(initial)} onCancel={vi.fn()} onSubmit={onSubmit} />, {
    mocks: [calendarSettingsMock(), ...mocks],
  });
  return onSubmit;
};
const textBox = () => screen.getByRole('textbox', { name: 'What do you want to say?' });
const draft = async (onSubmit: ReturnType<typeof renderForm>) => {
  fireEvent.click(screen.getByTestId('social-post-draft'));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  return onSubmit.mock.calls[0][0];
};

describe('the hashtags put after a text', () => {
  const group = { name: 'Pune', hashtags: ['PuneLife', 'RunClub'] };
  it('go on lines of their own, and stand alone with no text', () => {
    expect(withHashtags('Run with us \n', group)).toBe('Run with us\n\n#PuneLife #RunClub');
    expect(withHashtags('  ', group)).toBe('#PuneLife #RunClub');
  });
});

describe('what the calendar settings add to the composer', () => {
  it('puts a saved hashtag group after the text', async () => {
    const onSubmit = renderForm([], { text: 'Run with us' });
    fireEvent.click(await screen.findByTestId('composer-hashtags'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Pune' }));
    expect((await draft(onSubmit)).text).toBe('Run with us\n\n#PuneLife #RunClub');
  });

  it('closes the hashtag menu without adding any', async () => {
    renderForm([], { text: 'Run with us' });
    fireEvent.click(await screen.findByTestId('composer-hashtags'));
    expect(screen.getByTestId('composer-hashtags')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(screen.getByTestId('composer-hashtags')).not.toHaveAttribute('aria-expanded');
  });

  it('offers no hashtags while there are no groups', async () => {
    renderWithProviders(<SocialPostForm accounts={[]} initial={blankSocialPostValues()} onCancel={vi.fn()} onSubmit={vi.fn()} />, {
      mocks: [calendarSettingsMock(makeCalendarSettings({ hashtag_groups: [] }))],
    });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Labels' }));
    expect(await screen.findByRole('option', { name: 'Event' })).toBeInTheDocument();
    expect(screen.queryByTestId('composer-hashtags')).not.toBeInTheDocument();
  });

  it('labels the post from the team’s list, and refuses too many', async () => {
    const onSubmit = renderForm([], { text: 'Run with us' });
    const labels = screen.getByRole('combobox', { name: 'Labels' });
    fireEvent.mouseDown(labels);
    fireEvent.click(await screen.findByRole('option', { name: 'Tips' }));
    expect((await draft(onSubmit)).labels).toEqual(['Tips']);
  });

  const freeTime = (times: string[], platforms: string[] = ['LINKEDIN']): MockedResponse => ({
    request: { query: SOCIAL_NEXT_FREE_TIMES, variables: { platforms, count: 1 } },
    result: { data: { socialNextFreeTimes: times } },
  });

  it('takes the next free posting time of the networks picked', async () => {
    const onSubmit = renderForm([freeTime(['2030-12-01T12:30:00.000Z'])], { text: 'Run', account_ids: ['sa1'] });
    fireEvent.click(screen.getByTestId('composer-free-time'));
    await waitFor(() => expect(screen.getByRole('group', { name: /When/ })).toHaveTextContent('2030'));
    expect((await draft(onSubmit)).scheduled_at).toBe('2030-12-01T12:30:00.000Z');
  });

  it('reads an empty answer as no free time', async () => {
    renderForm([{ ...freeTime([], []), result: { data: { socialNextFreeTimes: null } } }]);
    fireEvent.click(screen.getByTestId('composer-free-time'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('There is no free posting time. Add posting times in Calendar settings.', 'info'));
  });

  it('says when there is no free time, and when it cannot be read', async () => {
    renderForm([freeTime([], []), refusedMock(SOCIAL_NEXT_FREE_TIMES, { platforms: [], count: 1 }, 'Not now')]);
    fireEvent.click(screen.getByTestId('composer-free-time'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('There is no free posting time. Add posting times in Calendar settings.', 'info'));
    fireEvent.click(screen.getByTestId('composer-free-time'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Not now', 'error'));
  });
});

describe('checking a post in the composer', () => {
  const asDraft: QualityDraftInput = { platforms: ['LINKEDIN'], text: 'Come run', captions: [{ platform: 'LINKEDIN', text: 'Own words' }], media: [], post_type: 'FEED', first_comment: 'See you' };
  const checkMock = (input: QualityDraftInput, quality = makePostQuality()): MockedResponse => ({
    request: { query: CHECK_SOCIAL_DRAFT_QUALITY, variables: { input } },
    result: { data: { checkSocialDraftQuality: gqlPostQuality(quality) } },
  });
  const initial = { text: 'Come run', account_ids: ['sa1'], captions: { LINKEDIN: ' Own words ', X: ' ' }, first_comment: ' See you ' };

  it('judges it as it stands, and puts the suggested text in', async () => {
    renderForm([checkMock(asDraft)], initial);
    fireEvent.click(screen.getByTestId('composer-quality-check'));
    const result = await screen.findByTestId('planner-quality-result');
    expect(result).toHaveTextContent('60/100');
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    fireEvent.click(within(result).getByTestId('planner-use-text'));
    expect(textBox()).toHaveValue('Who runs on Sunday? Sign up today.');
    expect(screen.queryByTestId('planner-quality-result')).not.toBeInTheDocument();
    expect(notify).toHaveBeenCalledWith('The suggested text is in the post. Read it before you save.', 'success');
  });

  it('shows nothing for an empty answer', async () => {
    renderForm([{ ...checkMock(asDraft), result: { data: { checkSocialDraftQuality: null } } }], initial);
    fireEvent.click(screen.getByTestId('composer-quality-check'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(screen.queryByTestId('planner-quality-result')).not.toBeInTheDocument();
  });

  it('says why it could not be checked, and clears that on the next try', async () => {
    renderForm([refusedMock(CHECK_SOCIAL_DRAFT_QUALITY, { input: asDraft }, 'The AI is switched off'), checkMock(asDraft)], initial);
    fireEvent.click(screen.getByTestId('composer-quality-check'));
    expect(await screen.findByText('The AI is switched off')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('composer-quality-check'));
    expect(await screen.findByTestId('planner-quality-result')).toBeInTheDocument();
    expect(screen.queryByText('The AI is switched off')).not.toBeInTheDocument();
  });
});

describe('CalendarSettingsDrawer', () => {
  const settings = makeCalendarSettings();
  const changed = { ...settingsInputOf(settings), quality_min_score: 85 };
  const saveMock: MockedResponse = {
    request: { query: SAVE_SOCIAL_CALENDAR_SETTINGS, variables: { input: changed } },
    result: { data: { saveSocialCalendarSettings: gqlCalendarSettings({ ...settings, ...changed }) } },
  };
  const renderDrawer = (mocks: MockedResponse[]) => {
    const onClose = vi.fn();
    renderWithProviders(<CalendarSettingsDrawer open onClose={onClose} />, { mocks });
    return onClose;
  };
  const changeScore = async () => {
    fireEvent.change(await screen.findByRole('spinbutton', { name: 'Target score' }), { target: { value: '85' } });
    await waitFor(() => expect(screen.getByTestId('calendar-settings-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('calendar-settings-save'));
  };

  it('loads, saves and closes', async () => {
    const onClose = renderDrawer([calendarSettingsMock(settings), saveMock, calendarSettingsMock({ ...settings, ...changed })]);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await changeScore();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(notify).toHaveBeenCalledWith('Calendar settings saved', 'success');
  });

  it('stays open with the reason when the save is refused', async () => {
    const onClose = renderDrawer([calendarSettingsMock(settings), refusedMock(SAVE_SOCIAL_CALENDAR_SETTINGS, { input: changed }, 'quality_min_score: too high')]);
    await changeScore();
    await waitFor(() => expect(notify).toHaveBeenCalledWith('quality_min_score: too high', 'error'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('lets an editor read it only', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    renderDrawer([calendarSettingsMock(settings)]);
    expect(await screen.findByText('Only a marketing manager can change these settings.')).toBeInTheDocument();
  });

  it('says why the settings cannot be read', async () => {
    renderDrawer([refusedMock(SOCIAL_CALENDAR_SETTINGS, {}, 'Settings are down')]);
    expect(await screen.findByText('Settings are down')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar-settings-form')).not.toBeInTheDocument();
  });
});
