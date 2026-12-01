import './quiet.ts';
import { afterEach, vi } from 'vitest';
import { SessionManager } from '../../src/browser/manager.ts';
import { BrowserSession } from '../../src/browser/session.ts';
import type { SessionSpec } from '../../src/browser/spec.ts';
import { FakeBrowser } from './browser.ts';
import { specOf } from './spec.ts';
import { tempDir } from './files.ts';
import { FakeTools } from './tools.ts';

const open: BrowserSession[] = [];

afterEach(async () => {
  for (const session of open.splice(0)) await session.close('TEST_OVER');
});

/** A real session on a fake browser; its egress proxy is real too, on loopback. Closed when the test ends. */
export async function openSession(spec: SessionSpec = specOf(), browser: FakeBrowser = new FakeBrowser()): Promise<{ session: BrowserSession; browser: FakeBrowser }> {
  const session = await BrowserSession.open(spec, { launch: async () => browser.asBrowser(), allowPrivateNetwork: false });
  open.push(session);
  await guardAnswered(session);
  return { session, browser };
}

/** The privacy guard asked the page, and the page said yes. */
export const guardAnswered = (session: BrowserSession): Promise<void> =>
  vi.waitFor(() => {
    if (!session.guarded) throw new Error('The guard has not answered');
  });

export interface TestManager {
  manager: SessionManager;
  tools: FakeTools;
  browsers: FakeBrowser[];
  workDir: string;
}

/** A real manager whose browsers are fakes. */
export async function startManager(maxSessions = 2): Promise<TestManager> {
  const browsers: FakeBrowser[] = [];
  const tools = new FakeTools();
  const workDir = await tempDir();
  const manager = new SessionManager({
    maxSessions,
    allowPrivateNetwork: false,
    workDir,
    tools,
    launch: async () => {
      const browser = new FakeBrowser();
      browsers.push(browser);
      return browser.asBrowser();
    },
  });
  managers.push(manager);
  return { manager, tools, browsers, workDir };
}

const managers: SessionManager[] = [];

afterEach(async () => {
  for (const manager of managers.splice(0)) await manager.shutdown();
});
