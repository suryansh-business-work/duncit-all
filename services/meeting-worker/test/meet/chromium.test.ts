import { describe, expect, it, vi } from 'vitest';
import {
  CHROMIUM_ARGS,
  ChromiumMeetBrowser,
  ChromiumMeetPage,
  browserEnv,
  launchChromium,
  launchOptions,
  type Launcher,
} from '../../src/meet/chromium.ts';
import { FakeChromium, FakeLocator, FakeTab } from '../helpers/locator.ts';
import { operations } from '../helpers/quiet.ts';

const OPTIONS = { executablePath: '/usr/bin/chromium', sandbox: true, env: { PATH: '/usr/bin', DISPLAY: ':99', MEETING_WORKER_SECRET: 'secret-secret-secret-secret-secret' } };

describe('the browser it starts', () => {
  it('is headful, in English, plays sound without a click, and gets no secret', () => {
    const options = launchOptions(OPTIONS, 'notetaker_s1');
    expect(options).toMatchObject({ executablePath: '/usr/bin/chromium', headless: false, chromiumSandbox: true, args: [...CHROMIUM_ARGS] });
    expect(options.args).toEqual(expect.arrayContaining(['--lang=en-US', '--autoplay-policy=no-user-gesture-required']));
    expect(options.args).not.toContain('--use-fake-ui-for-media-stream');
    expect(options.env).toEqual({ PATH: '/usr/bin', DISPLAY: ':99', PULSE_SINK: 'notetaker_s1' });
  });

  it('passes on only the variables a browser needs', () => {
    expect(browserEnv({ HOME: '/home/node', XDG_RUNTIME_DIR: '/tmp/run', LANG: '', OTHER: 'x' }, 'sink')).toEqual({
      HOME: '/home/node',
      XDG_RUNTIME_DIR: '/tmp/run',
      PULSE_SINK: 'sink',
    });
  });
});

describe('ChromiumMeetPage.snapshot', () => {
  it('reads the landmarks of a page in the call', async () => {
    const tab = new FakeTab();
    tab.show('body', new FakeLocator(1, 'Meeting details  Leave call'));
    tab.show('Leave call', new FakeLocator(1));
    tab.show('everyone', new FakeLocator(1, '4', 'Show everyone'));
    expect(await new ChromiumMeetPage(tab).snapshot()).toEqual({
      text: 'Meeting details  Leave call',
      leaveButton: true,
      nameInput: false,
      joinButton: false,
      peopleLabel: 'Show everyone 4',
    });
  });

  it('reads the join screen', async () => {
    const tab = new FakeTab();
    tab.show('Your name', new FakeLocator(1));
    tab.show('button', new FakeLocator(1), 'Ask to join');
    const snapshot = await new ChromiumMeetPage(tab).snapshot();
    expect([snapshot.nameInput, snapshot.joinButton, snapshot.leaveButton, snapshot.peopleLabel]).toEqual([true, true, false, null]);
  });

  it('never throws: what it cannot read is empty', async () => {
    const tab = new FakeTab();
    const body = tab.show('body', new FakeLocator(1));
    body.innerText.mockRejectedValue(new Error('Target closed'));
    const leave = tab.show('Leave call', new FakeLocator(1));
    leave.count.mockRejectedValue(new Error('Target closed'));
    const people = tab.show('everyone', new FakeLocator(1));
    people.getAttribute.mockRejectedValue(new Error('Target closed'));
    people.innerText.mockRejectedValue(new Error('Target closed'));
    expect(await new ChromiumMeetPage(tab).snapshot()).toEqual({ text: '', leaveButton: false, nameInput: false, joinButton: false, peopleLabel: null });
  });

  it('keeps the badge alone when the people button has no label, and shortens long text', async () => {
    const tab = new FakeTab();
    tab.show('body', new FakeLocator(1, 'x'.repeat(25_000)));
    tab.show('People', new FakeLocator(1, '3', null));
    const snapshot = await new ChromiumMeetPage(tab).snapshot();
    expect(snapshot.peopleLabel).toBe('3');
    expect(snapshot.text).toHaveLength(20_000);
  });
});

describe('ChromiumMeetPage.prepare', () => {
  it('dismisses the devices prompt and turns the microphone and camera off', async () => {
    const tab = new FakeTab();
    const prompt = tab.show('button', new FakeLocator(1), 'Continue without microphone and camera');
    const mic = tab.show('Turn off microphone', new FakeLocator(1));
    const camera = tab.show('Turn off camera', new FakeLocator(1));
    await new ChromiumMeetPage(tab).prepare();
    for (const control of [prompt, mic, camera]) expect(control.click).toHaveBeenCalledTimes(1);
  });

  it('presses nothing that is not shown, and logs a press that failed', async () => {
    const tab = new FakeTab();
    const mic = tab.show('Turn off microphone', new FakeLocator(1));
    mic.click.mockRejectedValue(new Error('detached'));
    await new ChromiumMeetPage(tab).prepare();
    expect(operations()).toEqual(['meet.click_failed']);
  });
});

describe('ChromiumMeetPage.askToJoin', () => {
  it('types the name and asks to join', async () => {
    const tab = new FakeTab();
    const name = tab.show('Your name', new FakeLocator(1));
    const join = tab.show('button', new FakeLocator(1), 'Ask to join');
    expect(await new ChromiumMeetPage(tab).askToJoin('Duncit Notetaker')).toBe(true);
    expect(name.fill).toHaveBeenCalledWith('Duncit Notetaker', { timeout: 5_000 });
    expect(join.click).toHaveBeenCalled();
  });

  it('presses "Join now" when there is no name to type', async () => {
    const tab = new FakeTab();
    const join = tab.show('button', new FakeLocator(1), 'Join now');
    expect(await new ChromiumMeetPage(tab).askToJoin('Duncit Notetaker')).toBe(true);
    expect(join.click).toHaveBeenCalled();
  });

  it('answers false when there is no join button', async () => {
    const tab = new FakeTab();
    tab.show('Your name', new FakeLocator(1));
    expect(await new ChromiumMeetPage(tab).askToJoin('Duncit Notetaker')).toBe(false);
  });
});

describe('ChromiumMeetPage.sendChat', () => {
  it('types into an open chat and sends with Enter', async () => {
    const tab = new FakeTab();
    const input = tab.show('Send a message', new FakeLocator(1));
    expect(await new ChromiumMeetPage(tab).sendChat('Recording for notes')).toBe(true);
    expect(input.fill).toHaveBeenCalledWith('Recording for notes', { timeout: 5_000 });
    expect(input.press).toHaveBeenCalledWith('Enter', { timeout: 5_000 });
  });

  it('opens the chat first when it is closed', async () => {
    const tab = new FakeTab();
    const input = tab.show('Send a message', new FakeLocator(0));
    const opener = tab.show('Chat with everyone', new FakeLocator(1));
    expect(await new ChromiumMeetPage(tab).sendChat('Recording for notes')).toBe(true);
    expect(opener.click).toHaveBeenCalled();
    expect(input.waitFor).toHaveBeenCalledWith({ state: 'visible', timeout: 5_000 });
    expect(input.press).toHaveBeenCalled();
  });

  it('answers false when the call has no chat', async () => {
    expect(await new ChromiumMeetPage(new FakeTab()).sendChat('Recording for notes')).toBe(false);
  });
});

describe('ChromiumMeetPage.leave and gone', () => {
  it('presses Leave call only when it is there', async () => {
    const tab = new FakeTab();
    await new ChromiumMeetPage(tab).leave();
    const leave = tab.show('Leave call', new FakeLocator(1));
    await new ChromiumMeetPage(tab).leave();
    expect(leave.click).toHaveBeenCalledTimes(1);
  });

  it('is gone once marked lost or closed', () => {
    const tab = new FakeTab();
    const page = new ChromiumMeetPage(tab);
    expect(page.gone).toBe(false);
    tab.closed = true;
    expect(page.gone).toBe(true);
    const other = new ChromiumMeetPage(new FakeTab());
    other.markLost();
    expect(other.gone).toBe(true);
  });
});

describe('ChromiumMeetBrowser', () => {
  it('opens the meeting in a new tab, and knows when the tab crashes or closes', async () => {
    const chromium = new FakeChromium();
    const browser = new ChromiumMeetBrowser(chromium, chromium.context);
    const first = await browser.open('https://meet.google.com/abc-defg-hij');
    const tab = chromium.context.tabs[0] as FakeTab;
    expect(tab.goto).toHaveBeenCalledWith('https://meet.google.com/abc-defg-hij', { timeout: 45_000, waitUntil: 'domcontentloaded' });
    expect(first.gone).toBe(false);
    tab.raise('crash');
    expect(first.gone).toBe(true);
    const second = await browser.open('https://meet.google.com/abc-defg-hij');
    (chromium.context.tabs[1] as FakeTab).raise('close');
    expect(second.gone).toBe(true);
  });

  it('marks every page lost when the browser disconnects, and closes the browser', async () => {
    const chromium = new FakeChromium();
    const browser = new ChromiumMeetBrowser(chromium, chromium.context);
    const page = await browser.open('https://meet.google.com/abc-defg-hij');
    chromium.disconnect();
    expect(page.gone).toBe(true);
    await browser.close();
    expect(chromium.close).toHaveBeenCalled();
  });
});

describe('launchChromium', () => {
  it('starts a browser with no permission granted, so the camera and microphone stay off', async () => {
    const chromium = new FakeChromium();
    const launcher: Launcher = { launch: vi.fn(async () => chromium) };
    const browser = await launchChromium(OPTIONS, 'notetaker_s1', launcher);
    expect(launcher.launch).toHaveBeenCalledWith(launchOptions(OPTIONS, 'notetaker_s1'));
    expect(chromium.newContext).toHaveBeenCalledWith({ permissions: [], locale: 'en-US', viewport: { width: 1280, height: 720 }, acceptDownloads: false });
    expect(browser).toBeInstanceOf(ChromiumMeetBrowser);
  });

  it('closes the browser when its context cannot be made', async () => {
    const chromium = new FakeChromium();
    chromium.newContext.mockRejectedValue(new Error('context failed'));
    chromium.close.mockRejectedValue(new Error('already gone'));
    await expect(launchChromium(OPTIONS, 'sink', { launch: async () => chromium })).rejects.toThrow('context failed');
    expect(chromium.close).toHaveBeenCalled();
  });

  it('uses Playwright’s Chromium by default, and fails when the executable is missing', async () => {
    await expect(launchChromium({ ...OPTIONS, executablePath: '/nonexistent/chromium' }, 'sink')).rejects.toThrow();
  });
});
