import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BrowserSession } from '../../src/browser/session.ts';
import type { FakePage } from '../helpers/browser.ts';
import { openSession } from '../helpers/sessions.ts';

const PODS = 'https://app.duncit.test/pods';
const RETRIES = 100;
const RETRY_MS = 50;

afterEach(() => {
  vi.useRealTimers();
});

/** A page that is asked whether its guard runs, and answers when the test says so. */
function askedLater(page: FakePage): PromiseWithResolvers<boolean>[] {
  const questions: PromiseWithResolvers<boolean>[] = [];
  page.evaluate.mockImplementation(() => {
    const question = Promise.withResolvers<boolean>();
    questions.push(question);
    return question.promise;
  });
  return questions;
}

const heardBy = (session: BrowserSession): boolean[] => {
  const heard: boolean[] = [];
  session.onGuard((ok) => heard.push(ok));
  return heard;
};

describe('the privacy guard', () => {
  it('lets the picture out only once the page has said it is running', async () => {
    const { session, browser } = await openSession();
    const { page } = browser;
    page.paint('home');
    const questions = askedLater(page);
    const heard = heardBy(session);
    page.navigate(PODS);
    expect(session.guarded).toBe(false);
    page.paint('not yet masked');
    expect(session.capture.latest?.toString()).toBe('home');
    questions[0]?.resolve(true);
    await vi.waitFor(() => expect(session.guarded).toBe(true));
    page.paint('masked');
    expect(session.capture.latest?.toString()).toBe('masked');
    expect(heard).toEqual([false, true]);
  });

  it('asks the page about the guard’s own flag, and nothing but true is a yes', async () => {
    const { session, browser } = await openSession();
    vi.useFakeTimers();
    browser.page.guard = 'true' as unknown as boolean;
    browser.page.navigate(PODS);
    await vi.advanceTimersByTimeAsync(RETRY_MS * 3);
    expect(session.guarded).toBe(false);
    browser.page.guard = true;
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(session.guarded).toBe(true);
  });

  it('is asked again while the page is still loading', async () => {
    const { session, browser } = await openSession();
    vi.useFakeTimers();
    browser.page.evaluate.mockRejectedValueOnce(new Error('Execution context was destroyed')).mockResolvedValueOnce(false);
    const before = browser.page.evaluate.mock.calls.length;
    browser.page.navigate(PODS);
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(session.guarded).toBe(false);
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(session.guarded).toBe(true);
    expect(browser.page.evaluate.mock.calls.length - before).toBe(3);
  });

  it('that never answers keeps the picture held, and is not asked for ever', async () => {
    const { session, browser } = await openSession();
    vi.useFakeTimers();
    browser.page.guard = false;
    const before = browser.page.evaluate.mock.calls.length;
    browser.page.navigate(PODS);
    await vi.advanceTimersByTimeAsync(RETRIES * RETRY_MS * 2);
    expect(browser.page.evaluate.mock.calls.length - before).toBe(RETRIES);
    expect(session.guarded).toBe(false);
    expect(session.capture.isHeld).toBe(true);
    browser.page.guard = true;
    browser.page.navigate(`${PODS}/42`);
    await vi.advanceTimersByTimeAsync(0);
    expect(session.guarded).toBe(true);
  });

  it('answers for the newest navigation only', async () => {
    const { session, browser } = await openSession();
    const { page } = browser;
    const questions = askedLater(page);
    page.navigate(PODS);
    page.navigate(`${PODS}/42`);
    expect(questions).toHaveLength(2);
    questions[0]?.resolve(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(session.guarded).toBe(false);
    questions[1]?.resolve(true);
    await vi.waitFor(() => expect(session.guarded).toBe(true));
  });

  it('stops asking about a navigation once there is a newer one', async () => {
    const { session, browser } = await openSession();
    vi.useFakeTimers();
    const { page } = browser;
    page.guard = false;
    page.navigate(PODS);
    await vi.advanceTimersByTimeAsync(RETRY_MS - 1);
    page.guard = true;
    page.navigate(`${PODS}/42`);
    await vi.advanceTimersByTimeAsync(0);
    const asked = page.evaluate.mock.calls.length;
    await vi.advanceTimersByTimeAsync(RETRY_MS * 4);
    expect(page.evaluate.mock.calls.length).toBe(asked);
    expect(session.guarded).toBe(true);
  });

  it('says nothing for a page that closed while it was asked', async () => {
    const { session, browser } = await openSession();
    const { page } = browser;
    const questions = askedLater(page);
    page.navigate(PODS);
    page.shut();
    questions[0]?.resolve(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(session.guarded).toBe(false);
  });

  it('is not asked when a frame inside the page moves, or a tab that is not on screen', async () => {
    const { session, browser } = await openSession();
    const first = browser.page;
    const tab = browser.context.openTab();
    await vi.waitFor(() => expect(session.guarded && session.page === (tab as unknown)).toBe(true));
    const heard = heardBy(session);
    const navigated = (): number => session.events.after(0, 100).filter((event) => event.type === 'NAVIGATED').length;
    const before = navigated();
    tab.navigateInner('https://cdn.duncit.test/widget');
    first.navigate(PODS);
    expect(heard).toEqual([]);
    expect(navigated()).toBe(before);
  });

  it('logs where the page went, without its secrets', async () => {
    const { session, browser } = await openSession();
    browser.page.navigate(`${PODS}/42?invite=abc123`);
    expect(session.events.after(0, 100).at(-1)).toMatchObject({ category: 'SESSION', type: 'NAVIGATED', data: { url: 'app.duncit.test/pods/42?invite=…' } });
  });

  it('tells its listeners until they leave', async () => {
    const { session, browser } = await openSession();
    const heard: boolean[] = [];
    const off = session.onGuard((ok) => heard.push(ok));
    browser.page.navigate(PODS);
    off();
    await vi.waitFor(() => expect(session.guarded).toBe(true));
    expect(heard).toEqual([false]);
  });

  it('that a listener fails on does not take the session down, and stays held', async () => {
    const { session, browser } = await openSession();
    const off = session.onGuard(() => {
      throw new Error('listener failed');
    });
    browser.page.navigate(PODS);
    const tab = browser.context.openTab();
    await vi.waitFor(() => expect(session.page).toBe(tab));
    expect(session.guarded).toBe(false);
    expect(session.capture.isHeld).toBe(true);
    off();
    tab.navigate(PODS);
    await vi.waitFor(() => expect(session.guarded).toBe(true));
  });
});
