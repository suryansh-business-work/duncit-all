import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled } from '../campaign-testkit';
import { IMAGE, ideasMock, podPostMock, podsMock, reelMock, reelsMock } from '../mocks/social-campaigns.mock';

vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  MediaListField: (await import('../mocks/media-list-field.mock')).MediaListFieldStub,
}));

import type { SocialChannel } from '../../src/pages/campaigns/channels';
import { newPost, type CampaignPostValues } from '../../src/pages/campaigns/social/posts/post-values';
import PostsStep from '../../src/pages/campaigns/social/posts/PostsStep';
import type { ReelSource } from '../../src/pages/campaigns/social/queries';
import type { SocialIdea } from '../../src/pages/social-accounts-page/publish.queries';

const onChange = vi.fn<(posts: CampaignPostValues[]) => void>();

interface Options {
  posts?: CampaignPostValues[];
  channel?: SocialChannel;
  error?: string;
  mocks?: MockedResponse[];
}

/** The step over a list that is kept, as the form keeps it. */
function Host({ posts = [], channel = 'INSTAGRAM', error }: Readonly<Options>) {
  const [value, setValue] = useState(posts);
  return (
    <PostsStep
      channel={channel}
      value={value}
      error={error}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

const renderStep = async ({ mocks = [], ...options }: Options = {}) => {
  renderCampaigns(<Host {...options} />, { mocks });
  await settled();
};

const written = (text: string, over: Partial<CampaignPostValues> = {}) => newPost({ text, media: [IMAGE], ...over });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const texts = () => (onChange.mock.lastCall?.[0] ?? []).map(({ text }) => text);
const status = () => screen.getByTestId('posts-status');
const dialog = (name: string) => screen.findByRole('dialog', { name });
const say = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: /What do you want to say/ }), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a campaign’s posts', () => {
  it('are none to begin with, and say what becomes of their links', async () => {
    await renderStep();
    expect(screen.getByTestId('campaign-posts-none')).toHaveTextContent('No posts yetWrite one, or start from an idea, a reel or a pod.');
    expect(screen.getByText(/Every link in a post becomes a short link of this campaign/)).toBeInTheDocument();
    expect(screen.getByText('Up to 30. Each goes out with the campaign, or at a time of its own.')).toBeInTheDocument();
  });

  it('are written in a dialog, and said to be there', async () => {
    await renderStep();
    press('Create post');
    expect(await dialog('Create post')).toBeInTheDocument();
    say('Join us at https://duncit.com/pods/run');
    press('Keep post');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(texts()).toEqual(['Join us at https://duncit.com/pods/run']);
    expect(status()).toHaveTextContent('Post 1 added.');
    const card = screen.getByTestId('campaign-post-1');
    expect(card).toHaveTextContent('1 tracked link');
    expect(card).toHaveTextContent('Goes out with the campaign');
    // Half a post is kept, and says what it lacks.
    expect(card).toHaveTextContent('Not ready');
    expect(card).toHaveTextContent('Instagram needs an image or video');
  });

  it('show what they are, when they go and what the network will make of them', async () => {
    const own = written('At its own time', { scheduled_at: '2099-12-12T04:30:00.000Z', media: [IMAGE, { ...IMAGE, url: `${IMAGE.url}2` }], collaborators: ['the.park'] });
    const story = written('A story', { post_type: 'STORY' });
    const silent = newPost({ media: [IMAGE] });
    await renderStep({ posts: [own, story, silent] });
    const [first, second, third] = screen.getAllByTestId(/^campaign-post-\d$/);
    expect(first).toHaveTextContent('Post 1');
    expect(first).toHaveTextContent('Ready');
    expect(first).toHaveTextContent('Goes out 12 Dec 2099 · 10:00');
    expect(first).toHaveTextContent('2 media');
    expect(first).toHaveTextContent('Instagram: 15 / 2,200');
    expect(first).toHaveTextContent('Instagram: 1 / 3 collaborators');
    expect(first).not.toHaveTextContent('tracked link');
    expect(second).toHaveTextContent('Story');
    expect(third).toHaveTextContent('—');
  });

  it('say what one was still meant to have, also when it can go out without it', async () => {
    await renderStep({ channel: 'FACEBOOK', posts: [newPost({ text: 'Run with us', reel_project_id: 'r1' }), newPost({ text: 'On its own' })] });
    const [reel, plain] = screen.getAllByTestId(/^campaign-post-\d$/);
    expect(reel).toHaveTextContent('Ready');
    expect(within(reel).getByRole('note')).toHaveTextContent(/^Add the video you exported from Reel Studio$/);
    expect(within(plain).queryByRole('note')).not.toBeInTheDocument();
  });

  it('are changed where they are', async () => {
    await renderStep({ posts: [written('One'), written('Two')] });
    press('Edit post 2');
    expect(await dialog('Edit post 2')).toBeInTheDocument();
    say('Two, again');
    press('Keep post');
    await waitFor(() => expect(texts()).toEqual(['One', 'Two, again']));
    expect(status()).toHaveTextContent('Post 2 changed.');
  });

  it('are left as they were when the dialog is', async () => {
    await renderStep({ posts: [written('One')] });
    press('Edit post 1');
    await dialog('Edit post 1');
    say('Something else');
    press('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('are copied as new posts, at no time of their own', async () => {
    await renderStep({ posts: [written('One', { id: 'p1', scheduled_at: '2099-12-12T04:30:00.000Z' }), written('Two')] });
    press('Duplicate post 1');
    expect(texts()).toEqual(['One', 'One', 'Two']);
    expect(onChange.mock.lastCall?.[0][1]).toMatchObject({ id: '', scheduled_at: '' });
    expect(status()).toHaveTextContent('Copied as post 2. The copy goes out with the campaign.');
  });

  it('are put in order with the keyboard, which stays on the button that moved one', async () => {
    await renderStep({ posts: [written('One'), written('Two'), written('Three')] });
    expect(screen.getByRole('button', { name: 'Move post 1 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move post 3 down' })).toBeDisabled();
    press('Move post 3 up');
    expect(texts()).toEqual(['One', 'Three', 'Two']);
    expect(status()).toHaveTextContent('Moved to place 2 of 3.');
    expect(screen.getByRole('button', { name: 'Move post 2 up' })).toHaveFocus();
    // At the top there is no further up: the other button has it.
    press('Move post 2 up');
    expect(texts()).toEqual(['Three', 'One', 'Two']);
    expect(screen.getByRole('button', { name: 'Move post 1 down' })).toHaveFocus();
    press('Move post 1 down');
    expect(screen.getByRole('button', { name: 'Move post 2 down' })).toHaveFocus();
    press('Move post 2 down');
    expect(texts()).toEqual(['One', 'Two', 'Three']);
    expect(screen.getByRole('button', { name: 'Move post 3 up' })).toHaveFocus();
  });

  it('are removed once that is agreed to', async () => {
    await renderStep({ posts: [written('One'), written('Two')] });
    press('Remove post 1');
    const question = await dialog('Remove post 1?');
    expect(question).toHaveTextContent('What is written in it is lost.');
    fireEvent.click(within(question).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(texts()).toEqual(['Two']));
    expect(status()).toHaveTextContent('Post 1 removed.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create post' })).toHaveFocus());
  });

  it('stay where that is not agreed to', async () => {
    await renderStep({ posts: [written('One')] });
    press('Remove post 1');
    fireEvent.click(within(await dialog('Remove post 1?')).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('are thirty at most', async () => {
    await renderStep({ posts: Array.from({ length: 30 }, (_, index) => written(`Post ${index}`)) });
    expect(status()).toHaveTextContent('A campaign takes at most 30 posts');
    for (const name of ['Create post', 'From an idea', 'From a reel', 'From a pod', 'Duplicate post 1']) expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Edit post 1' })).toBeEnabled();
  });

  it('say what is wrong with them all', async () => {
    await renderStep({ error: 'Write at least one post' });
    expect(screen.getByRole('alert')).toHaveTextContent('Write at least one post');
  });
});

const idea = (over: Partial<SocialIdea> = {}): SocialIdea => ({
  id: 'i1',
  title: 'Run club',
  caption: 'Join us on Sunday',
  hashtags: ['run'],
  platforms: ['X'],
  format: 'TEXT',
  why: null,
  brief: null,
  status: 'NEW',
  created_at: null,
  ...over,
});

describe('a post started from an idea', () => {
  it('opens with what the idea says, the ideas for this network first', async () => {
    const asked = vi.fn();
    const ideas = [idea(), idea({ id: 'i2', title: 'Dog park', caption: 'Bring your dog', platforms: ['INSTAGRAM'] })];
    await renderStep({ mocks: [ideasMock(ideas, { onRequest: asked })] });
    press('From an idea');
    const pick = await dialog('Start from an idea');
    const list = await within(pick).findByRole('list', { name: 'Ideas' });
    const offered = await within(list).findAllByRole('button');
    expect(offered.map((button) => button.textContent)).toEqual(['Dog parkBring your dog', 'Run clubJoin us on Sunday']);
    expect(asked).toHaveBeenCalledWith({ status: 'NEW' });
    fireEvent.click(offered[1]);
    await dialog('Create post');
    expect(screen.getByRole('textbox', { name: /What do you want to say/ })).toHaveValue('Join us on Sunday\n\n#run');
    press('Keep post');
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.lastCall?.[0][0]).toMatchObject({ idea_id: 'i1' });
  });

  it('says where ideas come from when there are none', async () => {
    await renderStep({ mocks: [ideasMock([])] });
    press('From an idea');
    expect(await screen.findByText('No new ideas')).toBeInTheDocument();
    expect(screen.getByText('Generate some in Social Accounts, on the Ideas tab.')).toBeInTheDocument();
    press('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says why the ideas cannot be read', async () => {
    await renderStep({ mocks: [ideasMock([], { failWith: 'No ideas for you' })] });
    press('From an idea');
    expect(await screen.findByText('No ideas for you')).toBeInTheDocument();
  });
});

const reel: ReelSource = { id: 'r1', name: 'Sunday run', variants: [{ platform: 'INSTAGRAM', caption: 'Run with us', hashtags: ['run'] }] };
const REELS = [
  { id: 'r1', name: 'Sunday run', updated_at: '2026-11-20T04:30:00.000Z' },
  { id: 'r2', name: 'Dog park', updated_at: null },
];

describe('a post started from a reel', () => {
  it('opens with what was written for it, and asks for its video', async () => {
    const asked = vi.fn();
    await renderStep({ mocks: [reelsMock(REELS), reelMock(reel, { onRequest: asked })] });
    press('From a reel');
    const pick = await dialog('Start from a reel');
    expect(pick).toHaveTextContent('Export the video in Reel Studio and add it yourself.');
    fireEvent.click(await within(pick).findByRole('button', { name: 'Sunday run 20 Nov 2026 · 10:00' }));
    await dialog('Create post');
    expect(asked).toHaveBeenCalledWith({ id: 'r1' });
    press('Keep post');
    const card = await screen.findByTestId('campaign-post-1');
    expect(card).toHaveTextContent('Run with us');
    expect(card).toHaveTextContent('Reel');
    expect(card).toHaveTextContent('Add the video you exported from Reel Studio');
    expect(onChange.mock.lastCall?.[0][0]).toMatchObject({ reel_project_id: 'r1', post_type: 'REEL' });
  });

  it('says there are no reels, and why they cannot be read', async () => {
    await renderStep({ mocks: [reelsMock([])] });
    press('From a reel');
    expect(await screen.findByText('No reels yet')).toBeInTheDocument();
  });

  it('says why the reels cannot be read', async () => {
    await renderStep({ mocks: [reelsMock([], { failWith: 'Reel Studio is closed' })] });
    press('From a reel');
    expect(await screen.findByText('Reel Studio is closed')).toBeInTheDocument();
  });

  it('that is gone can be picked again', async () => {
    await renderStep({ mocks: [reelsMock(REELS), reelMock(null)] });
    press('From a reel');
    fireEvent.click(await screen.findByRole('button', { name: /^Dog park/ }));
    expect(await screen.findByText('That could not be read. Pick it again, or pick another one.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Dog park/ })).toBeEnabled();
  });
});

const PODS = [
  { id: 'd1', title: 'Dog park Sunday', starts_at: '2026-12-12T04:30:00.000Z', club_name: 'Paws', promo_status: null },
  { id: 'd2', title: 'Run club', starts_at: '2026-12-13T04:30:00.000Z', club_name: 'Runners', promo_status: null },
];
const podPost = { pod_id: 'd1', pod_url: 'https://duncit.com/pods/dog-park', slides: [{ url: 'https://ik.imagekit.io/duncit/cover.png' }], collaborators: ['the.park'], caption: 'Dogs welcome', hashtags: ['dogs'] };

describe('a post started from a pod', () => {
  it('opens with its banners, its caption and the way to it', async () => {
    const asked = vi.fn();
    await renderStep({ mocks: [podsMock(PODS), podPostMock(podPost, { onRequest: asked })] });
    press('From a pod');
    const pick = await dialog('Start from a pod');
    expect(pick).toHaveTextContent('This does not promote the pod.');
    fireEvent.click(await within(pick).findByTestId('pod-candidate-d1'));
    await dialog('Create post');
    expect(asked).toHaveBeenCalledWith({ pod_id: 'd1' });
    expect(screen.getByRole('textbox', { name: /What do you want to say/ })).toHaveValue('Dogs welcome\n\nhttps://duncit.com/pods/dog-park\n\n#dogs');
    expect(screen.getByLabelText('Image or video (optional)')).toHaveValue('https://ik.imagekit.io/duncit/cover.png');
    press('Keep post');
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.lastCall?.[0][0]).toMatchObject({ pod_id: 'd1', collaborators: ['the.park'] });
    expect(screen.getByTestId('campaign-post-1')).toHaveTextContent('1 tracked link');
  });

  it('says why it could not be made, and the next pick is tried', async () => {
    await renderStep({ mocks: [podsMock(PODS), podPostMock(podPost, { failWith: 'The banner maker is busy', when: ({ pod_id }) => pod_id === 'd1' }), podPostMock({ ...podPost, pod_id: 'd2', caption: 'Run with us' })] });
    press('From a pod');
    fireEvent.click(await screen.findByTestId('pod-candidate-d1'));
    expect(await screen.findByText('The banner maker is busy')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pod-candidate-d2'));
    await dialog('Create post');
    expect(screen.getByRole('textbox', { name: /What do you want to say/ })).toHaveValue('Run with us\n\nhttps://duncit.com/pods/dog-park\n\n#dogs');
  });

  it('answers only for the pod picked last', async () => {
    const slow = podPostMock(podPost, { delay: 120, when: ({ pod_id }) => pod_id === 'd1' });
    await renderStep({ mocks: [podsMock(PODS), slow, podPostMock({ ...podPost, pod_id: 'd2', caption: 'Run with us' }, { delay: 10 })] });
    press('From a pod');
    fireEvent.click(await screen.findByTestId('pod-candidate-d1'));
    fireEvent.click(screen.getByTestId('pod-candidate-d2'));
    await dialog('Create post');
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 160)));
    expect(screen.getByRole('textbox', { name: /What do you want to say/ })).toHaveValue('Run with us\n\nhttps://duncit.com/pods/dog-park\n\n#dogs');
  });

  it('is nothing the server answers nothing for', async () => {
    const { request } = podPostMock(podPost);
    await renderStep({ mocks: [podsMock(PODS), { request, result: { data: null } }] });
    press('From a pod');
    fireEvent.click(await screen.findByTestId('pod-candidate-d1'));
    expect(await screen.findByText('That could not be read. Pick it again, or pick another one.')).toBeInTheDocument();
  });

  it('stays closed when it was closed before the answer came', async () => {
    await renderStep({ mocks: [podsMock(PODS), podPostMock(podPost, { delay: 60 })] });
    press('From a pod');
    fireEvent.click(await screen.findByTestId('pod-candidate-d1'));
    press('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
