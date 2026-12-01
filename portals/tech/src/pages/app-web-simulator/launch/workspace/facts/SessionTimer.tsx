import { useEffect, useState } from 'react';
import { clock } from '../../../shared/format';
import type { WorkspaceSession } from '../queries';

const SECOND_MS = 1_000;

/** How long the session has been open, or was. */
export default function SessionTimer({ session }: Readonly<{ session: Pick<WorkspaceSession, 'created_at' | 'ended_at' | 'live'> }>) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!session.live) return undefined;
    const timer = setInterval(() => setNow(Date.now()), SECOND_MS);
    return () => clearInterval(timer);
  }, [session.live]);
  const end = session.ended_at ? Date.parse(session.ended_at) : now;
  return <span data-testid="simulator-session-timer">{clock(end - Date.parse(session.created_at))}</span>;
}
