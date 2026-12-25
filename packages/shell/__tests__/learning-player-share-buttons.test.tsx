/**
 * Share and Copy link: the menu on a desktop, the phone's own share sheet on a
 * touch screen, and what is said when the link does or does not leave.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import LearningShareButtons from '../src/learning-player/LearningShareButtons';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import { setupUser } from './helpers/clipboard';

const h = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (orig) => ({ ...(await orig<typeof import('@duncit/dialogs')>()), notifyError: h.notifyError, notifySuccess: h.notifySuccess }));

const URL_TO_SHARE = 'https://learning.test/watch/vid1';
const writeText = vi.fn();
const open = vi.fn();
const share = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined);
  vi.spyOn(window, 'open').mockImplementation(open);
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'share');
});

const mount = (count?: number) => {
  const onShared = vi.fn();
  render(<LearningShareButtons url={URL_TO_SHARE} title="Onboard a venue" count={count} onShared={onShared} />);
  return { onShared, user: setupUser() };
};
const shareButton = () => screen.getByRole('button', { name: /^Share/ });
const touchScreen = () => {
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: media === '(pointer: coarse)', media, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
};

describe('LearningShareButtons on a desktop', () => {
  it('shows how often it was shared, and copies the address from its own button', async () => {
    const { user, onShared } = mount(7);
    expect(shareButton()).toHaveTextContent('Share 7');

    await user.click(screen.getByRole('button', { name: 'Copy link' }));

    await waitFor(() => expect(h.notifySuccess).toHaveBeenCalledWith('Link copied'));
    expect(writeText).toHaveBeenCalledWith(URL_TO_SHARE);
    expect(onShared).toHaveBeenCalledTimes(1);
  });

  it('sends it on WhatsApp from the menu', async () => {
    const { user, onShared } = mount();
    await user.click(shareButton());
    await user.click(screen.getByRole('menuitem', { name: 'WhatsApp' }));

    expect(open).toHaveBeenCalledWith(`https://wa.me/?text=${encodeURIComponent(`Onboard a venue ${URL_TO_SHARE}`)}`, '_blank', 'noopener,noreferrer');
    expect(onShared).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('copies the link and then opens Slack to paste it', async () => {
    const { user } = mount();
    await user.click(shareButton());
    await user.click(screen.getByRole('menuitem', { name: 'Slack' }));

    await waitFor(() => expect(open).toHaveBeenCalledWith('https://app.slack.com/client', '_blank', 'noopener,noreferrer'));
    expect(writeText).toHaveBeenCalledWith(URL_TO_SHARE);
    expect(h.notifySuccess).toHaveBeenCalledWith('Link copied. Paste it into Slack.');
  });

  it('copies from the menu too', async () => {
    const { user } = mount();
    await user.click(shareButton());
    await user.click(screen.getByRole('menuitem', { name: 'Copy link' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(URL_TO_SHARE));
  });

  it('closes the menu on Escape', async () => {
    const { user } = mount();
    await user.click(shareButton());
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('says the copy failed, opens nothing and counts nothing', async () => {
    writeText.mockRejectedValue(new Error('not focused'));
    const { user, onShared } = mount();
    await user.click(shareButton());
    await user.click(screen.getByRole('menuitem', { name: 'Slack' }));

    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't copy the link."));
    expect(open).not.toHaveBeenCalled();
    expect(onShared).not.toHaveBeenCalled();
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'copyLink', { message: 'clipboard unavailable' });
  });

  it('works without anyone to tell', async () => {
    render(<LearningShareButtons url={URL_TO_SHARE} title="Onboard a venue" />);
    const user = setupUser();
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(h.notifySuccess).toHaveBeenCalledWith('Link copied'));
  });
});

describe('LearningShareButtons on a phone', () => {
  it("hands the link to the phone's share sheet", async () => {
    touchScreen();
    share.mockResolvedValue(undefined);
    const { user, onShared } = mount();
    expect(shareButton()).not.toHaveAttribute('aria-haspopup');

    await user.click(shareButton());

    await waitFor(() => expect(onShared).toHaveBeenCalledTimes(1));
    expect(share).toHaveBeenCalledWith({ title: 'Onboard a venue', url: URL_TO_SHARE });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('says nothing when the sheet is closed by the viewer', async () => {
    touchScreen();
    share.mockRejectedValue(new DOMException('closed', 'AbortError'));
    const { user, onShared } = mount();
    await user.click(shareButton());

    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(h.notifyError).not.toHaveBeenCalled();
    expect(onShared).not.toHaveBeenCalled();
  });

  it('says so when the sheet fails', async () => {
    touchScreen();
    share.mockRejectedValue(new Error('not allowed'));
    const { user } = mount();
    await user.click(shareButton());

    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't share this video."));
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'nativeShare', { message: 'not allowed' });
  });
});
