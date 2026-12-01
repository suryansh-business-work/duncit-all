import type { Connection } from './live/useLiveSession';
import type { WorkspaceSession } from './queries';

/** What this person may do in this session now. For showing and hiding; the server decides again. */
export interface Rights {
  /** Their own open session: only its owner drives it. */
  mine: boolean;
  /** Why their hand does nothing on the picture, as a translation key; empty when it works. */
  blocked: string;
  steps: boolean;
  interact: boolean;
  screenshot: boolean;
  close: boolean;
  takeOver: boolean;
  giveBack: boolean;
  signIn: boolean;
  record: boolean;
}

interface Person {
  userId: string;
  can: (permission: string) => boolean;
}

function blockedBy(session: WorkspaceSession, mine: boolean, person: Person, connection: Connection): string {
  if (!session.live) return 'simulator.workspace.blocked.ended';
  if (!mine) return 'simulator.workspace.blocked.notYours';
  if (!person.can('simulator.interact')) return 'simulator.workspace.blocked.noPermission';
  if (session.control === 'AI') return 'simulator.workspace.blocked.ai';
  return connection === 'LIVE' ? '' : 'simulator.workspace.blocked.notConnected';
}

export function rightsOf(session: WorkspaceSession, person: Person, connection: Connection): Rights {
  const { can } = person;
  const mine = session.live && session.owner_id === person.userId;
  const byHand = session.control === 'HUMAN';
  return {
    mine,
    blocked: blockedBy(session, mine, person, connection),
    steps: mine && byHand && can('simulator.automation.execute'),
    interact: mine && can('simulator.interact'),
    screenshot: session.live && can('simulator.interact'),
    close: session.live && can('simulator.launch'),
    takeOver: mine && !byHand && can('simulator.interact'),
    giveBack: mine && byHand && session.mode !== 'MANUAL' && can('simulator.automation.execute'),
    signIn: mine && session.auth_status !== 'AUTHENTICATED' && can('simulator.credentials.use'),
    record: mine && can('simulator.recordings.create'),
  };
}
