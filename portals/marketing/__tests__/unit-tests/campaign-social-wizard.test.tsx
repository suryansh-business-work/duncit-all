import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled, whereabouts } from '../campaign-testkit';
import {
  IMAGE,
  instagramAccount,
  makeSocialContent,
  makeSocialPost,
  makeSocialSource,
  refusedSaveMock,
  saveSocialCampaignMock,
  socialCampaignMock,
  socialSetupMock,
} from '../mocks/social-campaigns.mock';
import { makePostCampaign } from '../mocks';

vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  MediaListField: (await import('../mocks/media-list-field.mock')).MediaListFieldStub,
}));
// The picker's own sections and popups are MUI's to test; here it is a box that holds what the clock reads.
vi.mock('@mui/x-date-pickers/DateTimePicker', () => ({
  DateTimePicker: ({ label, value, onChange, slotProps }: { label: string; value: Date | null; onChange: (date: Date | null) => void; slotProps: { textField: { helperText?: string } } }) => (
    <>
      <input aria-label={label} value={value ? value.toISOString() : ''} onChange={(event) => onChange(event.target.value ? new Date(event.target.value) : null)} />
      <span>{slotProps.textField.helperText}</span>
    </>
  ),
}));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] | undefined }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.roles && { user_id: 'u1', roles: userCtx.roles } }),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import { CHANNEL_PATH, SOCIAL_CHANNELS, type SocialChannel } from '../../src/pages/campaigns/channels';
import { screensOf } from '../../src/pages/campaigns/registry';
import { SAVE_SOCIAL_CAMPAIGN } from '../../src/pages/campaigns/social/queries';
import { socialWizard } from '../../src/pages/campaigns/social/SocialWizardPage';

const SLOW = { timeout: 5_000 };
const Wizard = socialWizard('INSTAGRAM');
const HOME = '/campaigns/social/instagram';
const AHEAD = '2099-12-05T04:30:00.000Z';

const renderNew = (mocks: MockedResponse[] = [socialSetupMock()], entry = `${HOME}/new`) => renderCampaigns(<Wizard />, { mocks, entry, path: `${HOME}/new` });
const renderEdit = (mocks: MockedResponse[], step = 'review') => renderCampaigns(<Wizard />, { mocks, entry: `${HOME}/s1/edit?step=${step}`, path: `${HOME}/:id/edit` });

const onStep = (step: string) => screen.findByTestId(`campaign-step-${step}`, undefined, SLOW);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (name: RegExp | string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
const account = (name: RegExp) => screen.findByRole('checkbox', { name }, SLOW);
/** Answers the question the last button asks, and waits until it is gone. */
const agree = async (name: string, button: string) => {
  fireEvent.click(within(await screen.findByRole('dialog', { name })).getByRole('button', { name: button }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
};

type Input = Record<string, unknown> & { id?: string; posts: Record<string, unknown>[] };
const inputOf = (saved: ReturnType<typeof vi.fn>, call = 0): Input => (saved.mock.calls[call][0] as { input: Input }).input;

const toDetails = async () => {
  fireEvent.click(await account(/Duncit India/));
  type('Goal', 'More bookings in Pune');
  press('Next');
  await onStep('details');
};

const toPosts = async () => {
  await toDetails();
  type(/Campaign name/, 'Weekend reels');
  press('Next');
  await onStep('posts');
};

const writePost = async (text = 'Join us at https://duncit.com/pods/run') => {
  press('Create post');
  await screen.findByRole('dialog', { name: 'Create post' });
  type(/What do you want to say/, text);
  fireEvent.change(screen.getByLabelText('Image or video (optional)'), { target: { value: IMAGE.url } });
  press('Keep post');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
};

const toReview = async () => {
  await toPosts();
  await writePost();
  press('Next');
  await onStep('review');
};

beforeEach(() => {
  userCtx.roles = ['MARKETING_MANAGER'];
  vi.clearAllMocks();
});

describe('a new campaign of posts', () => {
  it('goes from its accounts to its name to its posts to a last look, and out', async () => {
    const saved = vi.fn();
    renderNew([socialSetupMock(), saveSocialCampaignMock(makePostCampaign({ id: 's9' }), { onRequest: saved })]);
    await toReview();

    const rows = screen.getByTestId('review-rows');
    expect(rows).toHaveTextContent('Campaign nameWeekend reels');
    expect(rows).toHaveTextContent('Description—');
    expect(rows).toHaveTextContent('GoalMore bookings in Pune');
    expect(rows).toHaveTextContent('AccountsDuncit India');
    const estimates = screen.getByTestId('review-estimates');
    expect(estimates).toHaveTextContent('1Posts on all accounts');
    expect(estimates).toHaveTextContent('8,000Followers');
    expect(estimates).toHaveTextContent('1Tracked links');
    const post = within(screen.getByTestId('review-posts')).getByTestId('campaign-post-1');
    expect(post).toHaveTextContent('Ready');
    expect(post).toHaveTextContent('Goes out with the campaign');
    expect(post).toHaveTextContent('Instagram: 38 / 2,200');
    // A post is published at its time: nobody's quiet hours hold it back.
    expect(screen.queryByText(/Quiet hours/)).not.toBeInTheDocument();

    press('Send now');
    await agree('Publish 1 post now?', 'Send now');
    await waitFor(() => expect(whereabouts()).toBe(`${HOME}/s9`));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('The campaign is going out.');
    expect(saved).toHaveBeenCalledTimes(1);
    expect(inputOf(saved)).toEqual({
      channel: 'INSTAGRAM',
      name: 'Weekend reels',
      description: '',
      goal: 'More bookings in Pune',
      account_ids: ['ig1'],
      posts: [{ text: 'Join us at https://duncit.com/pods/run', media: [IMAGE], post_type: 'FEED', first_comment: '', collaborators: [], scheduled_at: null }],
      needs_approval: false,
      schedule: { when: 'NOW' },
    });
  });

  it('is put in the queue for a time, and its posts with it', async () => {
    const saved = vi.fn();
    renderNew([socialSetupMock(), saveSocialCampaignMock(undefined, { onRequest: saved })]);
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    press('Schedule');
    expect(await screen.findByText('Pick a date and time')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2099-12-05T10:00:00' } });
    expect(screen.getByTestId('campaign-post-1')).toHaveTextContent('Goes out 5 Dec 2099 · 10:00');
    press('Schedule');
    const question = await screen.findByRole('dialog', { name: 'Schedule 1 post?' });
    expect(question).toHaveTextContent('“Weekend reels” goes out on Duncit India. The first post goes out on 5 Dec 2099 · 10:00.');
    await agree('Schedule 1 post?', 'Schedule');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Scheduled for 5 Dec 2099 · 10:00.'));
    expect(inputOf(saved).schedule).toEqual({ when: 'LATER', at: AHEAD });
  });

  it('stays where it is when it is not agreed to', async () => {
    const saved = vi.fn();
    renderNew([socialSetupMock(), saveSocialCampaignMock(undefined, { onRequest: saved })]);
    await toReview();
    press('Send now');
    await agree('Publish 1 post now?', 'Go back');
    expect(saved).not.toHaveBeenCalled();
    expect(screen.getByTestId('campaign-step-review')).toBeInTheDocument();
  });

  it('is handed to a reviewer when a manager asks for that', async () => {
    const saved = vi.fn();
    renderNew([socialSetupMock(), saveSocialCampaignMock(undefined, { onRequest: saved })]);
    await toReview();
    expect(screen.getByText('A manager says yes to each post before it goes out.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Needs approval' }));
    press('Send for approval');
    await agree('Send 1 post for approval?', 'Send for approval');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Sent for approval'));
    expect(inputOf(saved)).toMatchObject({ needs_approval: true, schedule: { when: 'NOW' } });
  });

  it('is always handed to a reviewer when an editor writes it', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    const saved = vi.fn();
    renderNew([socialSetupMock(), saveSocialCampaignMock(undefined, { onRequest: saved })]);
    await toReview();
    const approval = screen.getByRole('switch', { name: 'Needs approval' });
    expect(approval).toBeChecked();
    expect(approval).toBeDisabled();
    expect(screen.getByText('A manager says yes to each of your posts before it goes out.')).toBeInTheDocument();
    press('Send for approval');
    await agree('Send 1 post for approval?', 'Send for approval');
    await waitFor(() => expect(inputOf(saved).needs_approval).toBe(true));
  });

  it('is nobody’s to publish alone while it is not known who is writing it', async () => {
    userCtx.roles = undefined;
    renderNew();
    await toReview();
    expect(screen.getByRole('switch', { name: 'Needs approval' })).toBeDisabled();
  });

  it('cannot leave its accounts before one is picked', async () => {
    renderNew();
    await account(/Duncit India/);
    press('Next');
    expect(await screen.findByText('Pick at least one account to post to')).toBeInTheDocument();
    expect(await onStep('accounts')).toBeInTheDocument();
    // Picked, and what was said of it goes.
    fireEvent.click(await account(/Duncit India/));
    expect(screen.queryByText('Pick at least one account to post to')).not.toBeInTheDocument();
  });

  it('can have an account taken out again', async () => {
    renderNew();
    fireEvent.click(await account(/Duncit India/));
    fireEvent.click(await account(/Duncit India/));
    fireEvent.blur(await account(/Duncit India/));
    expect(await screen.findByText('Pick at least one account to post to')).toBeInTheDocument();
  });

  it('cannot leave its posts before there is one, and every one can go out', async () => {
    renderNew();
    await toPosts();
    press('Next');
    expect(await screen.findByText('Write at least one post')).toBeInTheDocument();
    press('Create post');
    await screen.findByRole('dialog', { name: 'Create post' });
    type(/What do you want to say/, 'No picture yet');
    press('Keep post');
    // What was said was said of the posts before this one.
    await waitFor(() => expect(screen.queryByText('Write at least one post')).not.toBeInTheDocument());
    press('Next');
    expect(await screen.findByText('Finish the posts that are not ready first')).toBeInTheDocument();
    expect(await onStep('posts')).toBeInTheDocument();
  });

  it('can be kept half written, as long as it is called something', async () => {
    const saved = vi.fn();
    renderNew([socialSetupMock(), saveSocialCampaignMock(undefined, { onRequest: saved })]);
    await toPosts();
    press('Create post');
    await screen.findByRole('dialog', { name: 'Create post' });
    type(/What do you want to say/, 'No picture yet');
    press('Keep post');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    press('Save as draft');
    await waitFor(() => expect(whereabouts()).toBe(`${HOME}/s9`));
    expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.');
    expect(inputOf(saved)).toMatchObject({ posts: [{ text: 'No picture yet', media: [] }], schedule: { when: 'DRAFT' } });
  });

  it('can be kept from the last look as well', async () => {
    const saved = vi.fn();
    renderNew([socialSetupMock(), saveSocialCampaignMock(undefined, { onRequest: saved })]);
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Save as draft' }));
    press('Save as draft');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Draft saved.'));
    expect(inputOf(saved).schedule).toEqual({ when: 'DRAFT' });
  });

  it('asks before what was written is thrown away', async () => {
    renderNew();
    await toDetails();
    press('Back to the campaigns');
    expect(await screen.findByRole('dialog', { name: 'Leave without saving?' })).toBeInTheDocument();
  });
});

describe('a campaign the server refuses to send out', () => {
  it('is a draft by then: the next try changes that one, and says what it is about where that is', async () => {
    const saved = vi.fn();
    renderNew([
      socialSetupMock(),
      refusedSaveMock('Reconnect Duncit India before posting to it.', { code: 'BAD_USER_INPUT', campaign_id: 's7', field: 'account_ids' }),
      saveSocialCampaignMock(makePostCampaign({ id: 's7' }), { onRequest: saved }),
    ]);
    await toReview();
    press('Send now');
    await agree('Publish 1 post now?', 'Send now');
    expect(await onStep('accounts')).toBeInTheDocument();
    expect(screen.getAllByText('Reconnect Duncit India before posting to it.')).toHaveLength(2);
    // Something is done about it, and it is tried again from the last step.
    press('Next');
    await onStep('details');
    press('Next');
    await onStep('posts');
    press('Next');
    await onStep('review');
    press('Send now');
    await agree('Publish 1 post now?', 'Send now');
    await waitFor(() => expect(whereabouts()).toBe(`${HOME}/s7`));
    expect(inputOf(saved).id).toBe('s7');
  });

  it.each([
    ['name', 'details', 'A name is missing.'],
    ['description', 'details', 'That is too long.'],
    ['goal', 'accounts', 'That goal is too long.'],
    ['posts', 'posts', 'The time of post 1 has passed. Pick a later one, or clear it.'],
  ])('opens the step its %s is on', async (field, step, message) => {
    renderNew([socialSetupMock(), refusedSaveMock(message, { campaign_id: 's7', field })]);
    await toReview();
    press('Send now');
    await agree('Publish 1 post now?', 'Send now');
    expect(await onStep(step)).toBeInTheDocument();
    expect(screen.getAllByText(message)).toHaveLength(2);
  });

  it('stays on the last step for its time', async () => {
    renderNew([socialSetupMock(), refusedSaveMock('That time has gone.', { field: 'schedule' })]);
    await toReview();
    fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2099-12-05T10:00:00' } });
    press('Schedule');
    await agree('Schedule 1 post?', 'Schedule');
    // Under the field, and at the foot of the page.
    expect(await screen.findAllByText('That time has gone.')).toHaveLength(2);
    expect(screen.getByTestId('campaign-step-review')).toBeInTheDocument();
  });

  it.each([
    ['of something this page has no field for', { field: 'channel' }],
    ['of nothing in particular', {}],
  ])('says so at the foot of the page when it is %s', async (_what, extensions) => {
    renderNew([socialSetupMock(), refusedSaveMock('A campaign stays on its network.', extensions)]);
    await toReview();
    press('Send now');
    await agree('Publish 1 post now?', 'Send now');
    expect(await screen.findByText('A campaign stays on its network.')).toBeInTheDocument();
    expect(screen.getByTestId('campaign-step-review')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send now' })).toBeEnabled();
  });

  it('says so when the server answers nothing', async () => {
    renderNew([socialSetupMock(), { request: { query: SAVE_SOCIAL_CAMPAIGN, variables: () => true }, result: { data: null } }]);
    await toPosts();
    press('Save as draft');
    expect(await screen.findByText('The campaign could not be saved.')).toBeInTheDocument();
  });
});

describe('the accounts of a network', () => {
  it('say how many follow each and how it is, and leave out other networks’', async () => {
    renderNew([socialSetupMock([instagramAccount({ avatar_url: 'https://ik.imagekit.io/duncit/a.png' }), instagramAccount({ id: 'ig2', name: 'Duncit Goa', handle: null, followers: 1 }), instagramAccount({ id: 'x1', platform: 'X', name: 'Duncit X' })])]);
    await account(/Duncit India/);
    expect(screen.getByTestId('campaign-account-ig1')).toHaveTextContent('Duncit India@duncit.in · 8,000 followersConnected');
    expect(screen.getByTestId('campaign-account-ig2')).toHaveTextContent('Duncit Goa1 followerConnected');
    expect(screen.queryByText('Duncit X')).not.toBeInTheDocument();
  });

  it('that have expired cannot be picked, and say where to reconnect them', async () => {
    renderNew([socialSetupMock([instagramAccount({ status: 'EXPIRED' })])]);
    expect(await account(/Duncit India/)).toBeDisabled();
    const row = screen.getByTestId('campaign-account-ig1');
    expect(row).toHaveTextContent('Reconnect needed');
    expect(row).toHaveTextContent('Its access has expired, so nothing can be posted to it. Reconnect it, then check again.');
    const link = within(row).getByRole('link', { name: 'Open Social Accounts (opens in a new tab)' });
    expect(link).toHaveAttribute('href', '/settings/social-accounts');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('that could not be read the last time can still be posted to', async () => {
    renderNew([socialSetupMock([instagramAccount({ status: 'ERROR' })])]);
    expect(await account(/Duncit India/)).toBeEnabled();
    expect(screen.getByTestId('campaign-account-ig1')).toHaveTextContent('It could not be read the last time. Posts can still go out.');
  });

  it('that were picked before they expired are taken out or reconnected first', async () => {
    renderEdit([socialSetupMock([instagramAccount({ status: 'EXPIRED' })]), socialCampaignMock()], 'accounts');
    const picked = await account(/Duncit India/);
    expect(picked).toBeChecked();
    expect(picked).toBeEnabled();
    press('Next');
    expect(await screen.findByText('Reconnect or take out the accounts that cannot be posted to')).toBeInTheDocument();
    fireEvent.click(picked);
    expect(await account(/Duncit India/)).toBeDisabled();
  });

  it('that are not connected any more are taken out', async () => {
    renderEdit([socialSetupMock(), socialCampaignMock(makeSocialSource({}, { account_ids: ['ig1', 'old1', 'old2'] }))], 'accounts');
    expect(await screen.findByText('2 accounts of this campaign are not connected any more.', undefined, SLOW)).toBeInTheDocument();
    press('Take out');
    await waitFor(() => expect(screen.queryByText(/not connected any more/)).not.toBeInTheDocument());
    expect(await account(/Duncit India/)).toBeChecked();
  });

  it('can be connected while the campaign is being written', async () => {
    renderNew([socialSetupMock([], { times: 1 }), socialSetupMock()]);
    const none = await screen.findByTestId('campaign-accounts-none');
    expect(none).toHaveTextContent('No account connected yet.Connect Instagram first.');
    expect(within(none).getByRole('link', { name: 'Open Social Accounts (opens in a new tab)' })).toHaveAttribute('href', '/settings/social-accounts');
    press('Next');
    expect(await screen.findByText('Pick at least one account to post to')).toBeInTheDocument();
    press('Check again');
    expect(await account(/Duncit India/)).toBeEnabled();
  });

  it('that cannot be read say so, and nothing is held against the ones that were picked', async () => {
    renderEdit([socialSetupMock([], { failWith: 'Accounts are away' }), socialCampaignMock()], 'accounts');
    expect(await screen.findByText('Accounts are away', undefined, SLOW)).toBeInTheDocument();
    press('Next');
    expect(await onStep('details')).toBeInTheDocument();
  });
});

describe('a stored campaign of posts', () => {
  it('opens as it was written, asked for on its own network', async () => {
    const asked = vi.fn();
    renderEdit([socialSetupMock(), socialCampaignMock(makeSocialSource(), { onRequest: asked })], 'posts');
    expect(await screen.findByRole('heading', { name: 'Edit Weekend reels' }, SLOW)).toBeInTheDocument();
    expect(asked).toHaveBeenCalledWith({ channel: 'INSTAGRAM', id: 's1' });
    expect(screen.getByTestId('campaign-post-1')).toHaveTextContent('Join us at https://duncit.com/pods/run');
  });

  it('saves over itself, and over the posts it has', async () => {
    const saved = vi.fn();
    const posts = [makeSocialPost(), makeSocialPost({ id: 'p2', text: 'Second' })];
    renderEdit([socialSetupMock(), socialCampaignMock(makeSocialSource({}, { posts, plan: posts.map(({ id }) => ({ post_id: id, scheduled_at: null })) })), saveSocialCampaignMock(undefined, { onRequest: saved })], 'posts');
    await screen.findByTestId('campaign-post-2', undefined, SLOW);
    press('Move post 2 up');
    press('Duplicate post 1');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const input = inputOf(saved);
    expect(input.id).toBe('s1');
    expect(input.posts.map(({ id, text }) => [id, text])).toEqual([
      ['p2', 'Second'],
      [undefined, 'Second'],
      ['p1', 'Join us at https://duncit.com/pods/run'],
    ]);
  });

  it('whose posts all have a time of their own is scheduled, and not sent now', async () => {
    const saved = vi.fn();
    const social = makeSocialContent({ plan: [{ post_id: 'p1', scheduled_at: AHEAD }], posts: [makeSocialPost({ scheduled_at: AHEAD })] });
    renderEdit([socialSetupMock(), socialCampaignMock(makeSocialSource({}, social)), saveSocialCampaignMock(undefined, { onRequest: saved })]);
    await onStep('review');
    await screen.findByText('Duncit India', undefined, SLOW);
    press('Schedule');
    await agree('Schedule 1 post?', 'Schedule');
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Scheduled for 5 Dec 2099 · 10:00.'));
    expect(inputOf(saved)).toMatchObject({ schedule: { when: 'NOW' }, posts: [{ id: 'p1', scheduled_at: AHEAD }] });
  });

  it('keeps the time it was booked for', async () => {
    renderEdit([socialSetupMock(), socialCampaignMock(makeSocialSource({ state: 'SCHEDULED', scheduled_at: AHEAD }, { posts: [makeSocialPost({ status: 'SCHEDULED', scheduled_at: AHEAD })] }))]);
    await onStep('review');
    expect(screen.getByRole('radio', { name: 'Schedule' })).toBeChecked();
    expect(screen.getByTestId('campaign-post-1')).toHaveTextContent('Goes out 5 Dec 2099 · 10:00');
  });

  it('goes out on its network, by name, while nobody can say on which accounts', async () => {
    renderEdit([socialSetupMock([], { failWith: 'Accounts are away' }), socialCampaignMock()]);
    await onStep('review');
    expect(screen.getByTestId('review-rows')).toHaveTextContent('Accounts—');
    press('Send now');
    expect(await screen.findByRole('dialog', { name: 'Publish 1 post now?' })).toHaveTextContent('“Weekend reels” goes out now on Instagram.');
  });

  it('cannot be kept without a name', async () => {
    const saved = vi.fn();
    renderEdit([socialSetupMock(), socialCampaignMock(makeSocialSource({ name: 'ab' })), saveSocialCampaignMock(undefined, { onRequest: saved })], 'posts');
    await onStep('posts');
    press('Save as draft');
    expect(await screen.findByText('A draft needs a name.')).toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it('cannot be changed once it has started', async () => {
    renderEdit([socialSetupMock(), socialCampaignMock(makeSocialSource({ state: 'SENDING' }))]);
    await waitFor(() => expect(whereabouts()).toBe(`${HOME}/s1`));
  });

  it('that cannot be read says so', async () => {
    renderEdit([socialSetupMock(), socialCampaignMock(undefined, { failWith: 'Campaign not found' })]);
    expect(await screen.findByText('Campaign not found')).toBeInTheDocument();
  });
});

describe('a copy of another campaign', () => {
  it('is a new one, with new posts at no time of their own', async () => {
    const saved = vi.fn();
    const social = makeSocialContent({ plan: [{ post_id: 'p1', scheduled_at: AHEAD }], posts: [makeSocialPost({ scheduled_at: AHEAD })] });
    renderNew([socialSetupMock(), socialCampaignMock(makeSocialSource({ state: 'SENT' }, social)), saveSocialCampaignMock(undefined, { onRequest: saved })], `${HOME}/new?from=s1`);
    expect(await account(/Duncit India/)).toBeChecked();
    press('Next');
    await onStep('details');
    expect(screen.getByRole('textbox', { name: /Campaign name/ })).toHaveValue('Copy of Weekend reels');
    press('Next');
    await onStep('posts');
    press('Save as draft');
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const input = inputOf(saved);
    expect(input).not.toHaveProperty('id');
    expect(input.posts[0]).not.toHaveProperty('id');
    expect(input.posts[0]).toMatchObject({ scheduled_at: null, text: 'Join us at https://duncit.com/pods/run' });
  });
});

describe('every network', () => {
  it.each<SocialChannel>([...SOCIAL_CHANNELS])('%s has a wizard, a page of its own content, its figures and what to fix', async (channel) => {
    const { Wizard: Registered, Content, Overview, Notice, Earlier } = screensOf(channel);
    expect([Registered, Content, Overview, Notice].every(Boolean)).toBe(true);
    expect(Earlier).toBeUndefined();
    const Page = socialWizard(channel);
    renderCampaigns(<Page />, { mocks: [socialSetupMock([instagramAccount({ platform: channel, provider: channel, name: `Duncit on ${channel}` })])], entry: `${CHANNEL_PATH[channel]}/new` });
    expect(await account(new RegExp(`Duncit on ${channel}`))).toBeEnabled();
    expect(screen.getByRole('heading', { name: 'New campaign' })).toBeInTheDocument();
    await act(settled);
  });

  it('says what it is for', async () => {
    renderNew();
    expect(screen.getByText('Posts on Instagram, with how each one did.')).toBeInTheDocument();
    await settled();
  });
});
