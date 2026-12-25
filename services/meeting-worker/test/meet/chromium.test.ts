import { describe, expect, it, vi } from 'vitest';
import {
  CHROMIUM_ARGS,
  ChromiumMeetBrowser,
  ChromiumMeetPage,
  browserEnv,
  launchChromium,
  launchOptions,
  probeLogin,
  type Launcher,
} from '../../src/meet/chromium.ts';
import { FakeContext, FakeLocator, FakeTab } from '../helpers/locator.ts';
import { tempDir } from '../helpers/meet.ts';
import { operations } from '../helpers/quiet.ts';

const OPTIONS = { executablePath: '/usr/bin/chromium', profileDir: '/profile', sandbox: true, env: { PATH: '/usr/bin', DISPLAY: ':99', MEETING_WORKER_SECRET: 'secret-secret-secret-secret-secret' } };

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
      url: 'https://meet.google.com/abc-defg-hij',
      tiles: 0,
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
    tab.show('data-participant-id', new FakeLocator(1)).count.mockRejectedValue(new Error('Target closed'));
    expect(await new ChromiumMeetPage(tab).snapshot()).toMatchObject({ text: '', leaveButton: false, nameInput: false, joinButton: false, peopleLabel: null, tiles: 0 });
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

describe('a signed-in join screen', () => {
  it.each(['Join now', 'Switch here', 'Join here too', 'Join anyway', 'Ask to join'])('presses “%s”', async (label) => {
    const tab = new FakeTab();
    const button = tab.show('button', new FakeLocator(1), label);
    const page = new ChromiumMeetPage(tab);
    expect((await page.snapshot()).joinButton).toBe(true);
    expect(await page.askToJoin('Duncit Notetaker')).toBe(true);
    expect(button.click).toHaveBeenCalledTimes(1);
  });

  it.each(['Join the meeting audio', 'Other ways to join', 'Present now'])('leaves “%s” alone', async (label) => {
    const tab = new FakeTab();
    tab.show('button', new FakeLocator(1), label);
    expect(await new ChromiumMeetPage(tab).askToJoin('Duncit Notetaker')).toBe(false);
  });

  it('counts the people tiles and reads the address of the page', async () => {
    const tab = new FakeTab();
    tab.show('data-participant-id', new FakeLocator(3));
    tab.address = 'https://accounts.google.com/v3/signin/identifier';
    expect(await new ChromiumMeetPage(tab).snapshot()).toMatchObject({ tiles: 3, url: 'https://accounts.google.com/v3/signin/identifier' });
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
    const context = new FakeContext();
    const browser = new ChromiumMeetBrowser(context);
    const first = await browser.open('https://meet.google.com/abc-defg-hij');
    const tab = context.tabs[0] as FakeTab;
    expect(tab.goto).toHaveBeenCalledWith('https://meet.google.com/abc-defg-hij', { timeout: 45_000, waitUntil: 'domcontentloaded' });
    expect(first.gone).toBe(false);
    tab.raise('crash');
    expect(first.gone).toBe(true);
    const second = await browser.open('https://meet.google.com/abc-defg-hij');
    (context.tabs[1] as FakeTab).raise('close');
    expect(second.gone).toBe(true);
  });

  it('marks every page lost when its context closes, and closes the browser with it', async () => {
    const context = new FakeContext();
    const browser = new ChromiumMeetBrowser(context);
    const page = await browser.open('https://meet.google.com/abc-defg-hij');
    context.end();
    expect(page.gone).toBe(true);
    await browser.close();
    expect(context.close).toHaveBeenCalled();
  });
});

describe('launchChromium', () => {
  it('starts on the saved profile, with no permission granted so the camera and microphone stay off', async () => {
    const context = new FakeContext();
    const launcher: Launcher = { launchPersistentContext: vi.fn(async () => context) };
    const browser = await launchChromium(OPTIONS, 'notetaker_s1', launcher);
    expect(launcher.launchPersistentContext).toHaveBeenCalledWith('/profile', {
      ...launchOptions(OPTIONS, 'notetaker_s1'),
      permissions: [],
      locale: 'en-US',
      viewport: { width: 1280, height: 720 },
      acceptDownloads: false,
    });
    expect(browser).toBeInstanceOf(ChromiumMeetBrowser);
  });

  it('keeps the sandbox on and never asks to use a camera or microphone', () => {
    expect(launchOptions(OPTIONS, 'sink')).toMatchObject({ chromiumSandbox: true });
    expect(CHROMIUM_ARGS).toEqual(expect.arrayContaining(['--password-store=basic', '--deny-permission-prompts']));
    expect(CHROMIUM_ARGS).not.toContain('--no-sandbox');
  });

  it('uses Playwright’s Chromium by default, and fails when the executable is missing', async () => {
    await expect(launchChromium({ ...OPTIONS, executablePath: '/nonexistent/chromium', profileDir: await tempDir() }, 'sink')).rejects.toThrow();
  });
});

describe('probeLogin', () => {
  it('opens the account page on the saved profile, reads where it landed and closes the browser', async () => {
    const context = new FakeContext();
    context.onTab = (tab) => {
      tab.address = 'https://myaccount.google.com/';
      tab.show('body', new FakeLocator(1, 'Welcome, Notetaker'));
    };
    const launcher: Launcher = { launchPersistentContext: vi.fn(async () => context) };
    expect(await probeLogin(OPTIONS, launcher)).toEqual({ url: 'https://myaccount.google.com/', text: 'Welcome, Notetaker' });
    expect((context.tabs[0] as FakeTab).goto).toHaveBeenCalledWith('https://accounts.google.com/', { timeout: 20_000, waitUntil: 'load' });
    expect(context.close).toHaveBeenCalled();
  });

  it('closes the browser when the page cannot be opened', async () => {
    const context = new FakeContext();
    context.onTab = (tab) => tab.goto.mockRejectedValue(new Error('net::ERR_NAME_NOT_RESOLVED'));
    context.close.mockRejectedValue(new Error('already gone'));
    await expect(probeLogin(OPTIONS, { launchPersistentContext: async () => context })).rejects.toThrow('ERR_NAME_NOT_RESOLVED');
    expect(context.close).toHaveBeenCalled();
  });

  it('does not wait for ever on a browser that will not close', async () => {
    vi.useFakeTimers();
    try {
      const context = new FakeContext();
      context.close.mockImplementation(() => new Promise<undefined>(() => undefined));
      context.onTab = (tab) => tab.show('body', new FakeLocator(1, 'Welcome'));
      const probe = probeLogin(OPTIONS, { launchPersistentContext: async () => context });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await probe).toMatchObject({ text: 'Welcome' });
      expect(operations()).toContain('login.close_failed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads a page whose text cannot be read as empty', async () => {
    const context = new FakeContext();
    context.onTab = (tab) => tab.show('body', new FakeLocator(1)).innerText.mockRejectedValue(new Error('detached'));
    expect((await probeLogin(OPTIONS, { launchPersistentContext: async () => context })).text).toBe('');
  });
});
