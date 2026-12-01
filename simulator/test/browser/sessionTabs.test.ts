import { describe, expect, it, vi } from 'vitest';
import type { BrowserSession } from '../../src/browser/session.ts';
import type { FakeBrowser, FakePage } from '../helpers/browser.ts';
import { guardAnswered, openSession } from '../helpers/sessions.ts';
import { specOf } from '../helpers/spec.ts';

const eventsOf = (session: BrowserSession, type: string) => session.events.after(0, 500).filter((event) => event.type === type);

/** The application opens a tab, and the session follows it. */
async function follow(session: BrowserSession, browser: FakeBrowser): Promise<FakePage> {
  const tab = browser.context.openTab();
  await vi.waitFor(() => {
    expect(session.page).toBe(tab);
    expect(tab.screencast.start).toHaveBeenCalled();
  });
  return tab;
}

const tick = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

describe('tabs', () => {
  it('that the application opens are followed', async () => {
    const { session, browser } = await openSession();
    const first = browser.page;
    const tab = await follow(session, browser);
    expect(first.screencast.stop).toHaveBeenCalledOnce();
    expect(eventsOf(session, 'TAB_OPENED').map((event) => event.data)).toEqual([{ tabs: 2 }]);
    expect((await session.info()).tabs.map((info) => info.active)).toEqual([false, true]);
    tab.paint('new tab');
    expect(session.capture.latest?.toString()).toBe('new tab');
  });

  it('are closed at once when the session does not follow them', async () => {
    const { session, browser } = await openSession(specOf({ policy: { follow_tabs: false } }));
    const first = session.page;
    const tab = browser.context.openTab();
    await vi.waitFor(() => expect(tab.close).toHaveBeenCalledOnce());
    expect(session.page).toBe(first);
    expect(eventsOf(session, 'TAB_BLOCKED')).toHaveLength(1);
    expect(eventsOf(session, 'TAB_OPENED')).toEqual([]);
  });

  it('are at most five', async () => {
    const { session, browser } = await openSession();
    for (let count = 2; count <= 5; count += 1) await follow(session, browser);
    const fifth = session.page;
    const sixth = browser.context.openTab();
    await vi.waitFor(() => expect(sixth.close).toHaveBeenCalledOnce());
    expect(session.page).toBe(fifth);
    expect(browser.context.pages()).toHaveLength(5);
    expect(eventsOf(session, 'TAB_BLOCKED')).toHaveLength(1);
  });

  it('that will not close do not take the session down', async () => {
    const { session, browser } = await openSession(specOf({ policy: { follow_tabs: false } }));
    const tab = browser.context.openTab((page) => page.close.mockRejectedValueOnce(new Error('Target closed')));
    await vi.waitFor(() => expect(tab.close).toHaveBeenCalledOnce());
    await tick();
    expect(session.isOpen).toBe(true);
  });

  it('that are announced again change nothing', async () => {
    const { session, browser } = await openSession();
    browser.context.emit('page', session.page);
    await tick();
    expect(eventsOf(session, 'TAB_OPENED')).toEqual([]);
    expect(browser.page.screencast.start).toHaveBeenCalledOnce();
  });

  it('can be chosen by number, and come to the front', async () => {
    const { session, browser } = await openSession();
    const first = browser.page;
    const second = await follow(session, browser);
    await session.switchTab(0);
    expect(session.page).toBe(first);
    expect(first.bringToFront).toHaveBeenCalledOnce();
    expect(second.screencast.stop).toHaveBeenCalledOnce();
    await session.switchTab(0);
    expect(first.screencast.start).toHaveBeenCalledTimes(2);
    expect(first.bringToFront).toHaveBeenCalledTimes(2);
    await expect(session.switchTab(5)).rejects.toMatchObject({ code: 'NO_SUCH_TAB', status: 404 });
  });

  it('that were left and come back to are listened to once', async () => {
    const { session, browser } = await openSession();
    const first = browser.page;
    await follow(session, browser);
    await session.switchTab(0);
    const before = eventsOf(session, 'NAVIGATED').length;
    first.navigate('https://app.duncit.test/pods');
    expect(eventsOf(session, 'NAVIGATED')).toHaveLength(before + 1);
    const dismiss = vi.fn(async () => undefined);
    first.emit('dialog', { type: () => 'alert', dismiss });
    expect(dismiss).toHaveBeenCalledOnce();
    expect(eventsOf(session, 'DIALOG_DISMISSED')).toHaveLength(1);
  });
});

describe('a closed tab', () => {
  it('gives way to the newest one left', async () => {
    const { session, browser } = await openSession();
    const second = await follow(session, browser);
    const third = await follow(session, browser);
    third.shut();
    await vi.waitFor(() => expect(session.page).toBe(second));
    await vi.waitFor(() => expect(second.screencast.start).toHaveBeenCalledTimes(2));
    await guardAnswered(session);
  });

  it('changes nothing when it was not the one on screen', async () => {
    const { session, browser } = await openSession();
    const first = browser.page;
    const second = await follow(session, browser);
    first.shut();
    await tick();
    expect(session.page).toBe(second);
    expect(second.screencast.start).toHaveBeenCalledOnce();
  });

  it('ends the session’s page when it was the last', async () => {
    const { session, browser } = await openSession();
    browser.page.shut();
    await tick();
    expect(session.isOpen).toBe(false);
    expect(() => session.page).toThrow(expect.objectContaining({ code: 'SESSION_CLOSED' }));
  });

  it('is not replaced once the browser is gone', async () => {
    const { session, browser } = await openSession();
    const second = await follow(session, browser);
    browser.crash();
    second.shut();
    await tick();
    expect(session.isOpen).toBe(false);
  });

  it('does not take the session down when the tab left cannot be watched', async () => {
    const { session, browser } = await openSession();
    const first = browser.page;
    const second = await follow(session, browser);
    first.screencast.start.mockRejectedValueOnce(new Error('Target closed'));
    second.shut();
    await vi.waitFor(() => expect(first.screencast.start).toHaveBeenCalledTimes(2));
    await tick();
    expect(session.page).toBe(first);
  });
});

describe('a dialog', () => {
  it('is dismissed, and only its kind is logged', async () => {
    const { session, browser } = await openSession();
    const dismiss = vi.fn(async () => undefined);
    browser.page.emit('dialog', { type: () => 'prompt', message: () => 'Your password, rahul?', dismiss });
    expect(dismiss).toHaveBeenCalledOnce();
    const [event] = eventsOf(session, 'DIALOG_DISMISSED');
    expect(event?.data).toEqual({ kind: 'prompt' });
  });

  it('that is gone already is no trouble', async () => {
    const { session, browser } = await openSession();
    const dismiss = vi.fn(async () => Promise.reject(new Error('No dialog is showing')));
    browser.page.emit('dialog', { type: () => 'alert', dismiss });
    await tick();
    expect(dismiss).toHaveBeenCalledOnce();
    expect(session.isOpen).toBe(true);
  });
});
