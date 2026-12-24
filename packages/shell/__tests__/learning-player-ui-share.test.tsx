/**
 * The Share menu: copy the link (or the link at the second the viewer is at),
 * WhatsApp, and the phone's own share sheet. A share is told to the server only
 * once it has really happened.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupUser } from './helpers/clipboard';
import LearningShareMenu, { type LearningShareMenuProps } from '../src/learning-player/LearningShareMenu';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import { renderWithLearningApollo, type ScriptedAnswer, type SentOperation } from './helpers/learningApollo';

const RECORDED: Record<string, ScriptedAnswer> = {
  RecordLearningShare: { recordTutorialShare: { __typename: 'TutorialActivityResult', tutorial_id: 't1' } },
};
const LINK = 'https://app.test/learnings/t1?list=onboarding';

const writeText = vi.fn();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined);
  vi.spyOn(LEARNING_LOGGER, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (navigator as { share?: unknown }).share;
  window.history.pushState({}, '', '/');
});

function mount(props: Partial<LearningShareMenuProps> = {}, answers: Record<string, ScriptedAnswer> = RECORDED) {
  const sent: SentOperation[] = [];
  renderWithLearningApollo(
    <LearningShareMenu tutorialId="t1" title="Set timings" url="https://app.test/learnings/t1" getPosition={() => 83.7} listSlug="onboarding" {...props} />,
    answers,
    sent,
  );
  return { sent, user: setupUser() };
}

const recorded = (sent: readonly SentOperation[]) => sent.filter((operation) => operation.name === 'RecordLearningShare');
const open = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Share' }));
const item = (name: string) => screen.getByRole('menuitem', { name });

describe('LearningShareMenu - the menu', () => {
  it('opens a menu from its button, with the link, the link at the playhead and WhatsApp', async () => {
    const { user } = mount();
    const button = screen.getByRole('button', { name: 'Share' });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await open(user);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(item('Copy link')).toBeInTheDocument();
    expect(item('Copy link at 1:23')).toBeInTheDocument();
    expect(item('WhatsApp')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'More ways to share' })).not.toBeInTheDocument();
  });

  it.each([
    ['not asked for', undefined],
    ['at the very start', () => 0.9],
  ])('offers no link at a time when the position is %s', async (_when, getPosition) => {
    const { user } = mount({ getPosition });
    await open(user);
    expect(item('Copy link')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Copy link at/ })).not.toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const { user } = mount();
    await open(user);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });
});

describe('LearningShareMenu - copying', () => {
  it('copies the link, says so, closes, and tells the server once', async () => {
    const { user, sent } = mount();
    await open(user);
    await user.click(item('Copy link'));

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(await screen.findByText('Link copied')).toBeInTheDocument();
    await waitFor(() => expect(recorded(sent)).toHaveLength(1));
    expect(recorded(sent)[0]?.variables).toEqual({ tutorial_id: 't1' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('copies the link at the second the viewer is at', async () => {
    const { user, sent } = mount();
    await open(user);
    await user.click(item('Copy link at 1:23'));

    expect(writeText).toHaveBeenCalledWith('https://app.test/learnings/t1?t=83&list=onboarding');
    expect(await screen.findByText('Link copied')).toBeInTheDocument();
    await waitFor(() => expect(recorded(sent)).toHaveLength(1));
  });

  it('takes the link from this page, without its query, when the video has no address of its own', async () => {
    window.history.pushState({}, '', '/learnings/xyz?foo=1&t=5');
    const { user } = mount({ url: undefined, listSlug: undefined });
    await open(user);
    await user.click(item('Copy link'));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/learnings/xyz`);
  });

  it('says it could not copy, and does not tell the server, when the clipboard refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { user, sent } = mount();
    await open(user);
    await user.click(item('Copy link'));

    expect(await screen.findByText("We couldn't copy the link.")).toBeInTheDocument();
    expect(screen.queryByText('Link copied')).not.toBeInTheDocument();
    expect(recorded(sent)).toHaveLength(0);
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'copyLink', { message: 'denied' });
  });

  it('says it could not copy when the browser has no clipboard at all', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const { user, sent } = mount();
    await open(user);
    await user.click(item('Copy link'));

    expect(await screen.findByText("We couldn't copy the link.")).toBeInTheDocument();
    expect(recorded(sent)).toHaveLength(0);
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledTimes(1);
  });

  it('still says the link is copied, and logs, when the server cannot count the share', async () => {
    const { user, sent } = mount({}, { RecordLearningShare: new Error('server said no') });
    await open(user);
    await user.click(item('Copy link'));

    expect(await screen.findByText('Link copied')).toBeInTheDocument();
    await waitFor(() => expect(LEARNING_LOGGER.error).toHaveBeenCalledWith('LearningPage', 'recordShare', { error: expect.anything() }));
    expect(recorded(sent)).toHaveLength(1);
  });

  it('takes the note away when the viewer clicks elsewhere', async () => {
    const { user } = mount();
    await open(user);
    await user.click(item('Copy link'));
    await screen.findByText('Link copied');

    await user.click(document.body);
    await waitFor(() => expect(screen.queryByText('Link copied')).not.toBeInTheDocument());
  });
});

describe('LearningShareMenu - WhatsApp', () => {
  it('opens WhatsApp with the title and the link, and tells the server once', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    const { user, sent } = mount();
    await open(user);
    await user.click(item('WhatsApp'));

    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith(`https://wa.me/?text=${encodeURIComponent(`Set timings ${LINK}`)}`, '_blank', 'noopener,noreferrer');
    await waitFor(() => expect(recorded(sent)).toHaveLength(1));
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe('LearningShareMenu - the phone\'s share sheet', () => {
  const withShare = (share: (data: ShareData) => Promise<void>) => Object.defineProperty(navigator, 'share', { configurable: true, value: share });

  it('offers the share sheet only where the browser has one', async () => {
    withShare(vi.fn().mockResolvedValue(undefined));
    const { user } = mount();
    await open(user);
    expect(item('More ways to share')).toBeInTheDocument();
  });

  it('hands the title and link to the share sheet and tells the server once', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    withShare(share);
    const { user, sent } = mount();
    await open(user);
    await user.click(item('More ways to share'));

    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({ title: 'Set timings', url: LINK });
    await waitFor(() => expect(recorded(sent)).toHaveLength(1));
  });

  it('treats closing the sheet as a choice: no note, no log, no count', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'));
    withShare(share);
    const { user, sent } = mount();
    await open(user);
    await user.click(item('More ways to share'));

    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(screen.queryByText("We couldn't share this video.")).not.toBeInTheDocument();
    expect(LEARNING_LOGGER.warn).not.toHaveBeenCalled();
    expect(recorded(sent)).toHaveLength(0);
  });

  it.each([
    ['an error', new Error('boom'), 'boom'],
    ['another kind of DOMException', new DOMException('not allowed', 'NotAllowedError'), 'not allowed'],
    ['an error that only has the name AbortError', Object.assign(new Error('fake abort'), { name: 'AbortError' }), 'fake abort'],
  ])('says it could not share, and logs, for %s', async (_what, failure, message) => {
    withShare(vi.fn().mockRejectedValue(failure));
    const { user, sent } = mount();
    await open(user);
    await user.click(item('More ways to share'));

    expect(await screen.findByText("We couldn't share this video.")).toBeInTheDocument();
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'nativeShare', { message: expect.stringContaining(message) });
    expect(recorded(sent)).toHaveLength(0);
  });
});
