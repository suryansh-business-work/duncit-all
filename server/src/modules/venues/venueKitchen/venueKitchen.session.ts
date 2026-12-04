import { GraphQLError } from 'graphql';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import {
  KITCHEN_SESSION_ENDED,
  KITCHEN_SESSION_TTL_SECONDS,
  isKitchenRole,
  type VenueKitchenRole,
} from './venueKitchen.constants';
import { VenueKitchenLoginModel } from './venueKitchenLogin.model';

/**
 * A staff screen's session: a signed token naming the login it was opened with
 * and that login's session version.
 *
 * Signed with a key DERIVED from the session secret, never the session secret
 * itself — `decodeAuthUser` would otherwise read a screen's token as a member
 * session, and a kitchen password would open a Duncit account. The token
 * travels as an argument of the board's own two operations, so no other
 * resolver ever sees it.
 */

const PURPOSE = 'venue_kitchen_session';

const sessionSecret = () => `${process.env.JWT_SECRET || 'dev-secret'}:${PURPOSE}`;

/** The screen a valid session opens. */
export interface KitchenScreen {
  loginId: Types.ObjectId;
  venueId: Types.ObjectId;
  role: VenueKitchenRole;
}

interface SessionClaims {
  purpose?: string;
  lid?: string;
  sv?: number;
}

export const sessionEnded = (): never => {
  throw new GraphQLError('This screen has been signed out. Sign in again.', {
    extensions: { code: KITCHEN_SESSION_ENDED },
  });
};

export function signKitchenSession(loginId: Types.ObjectId, sessionVersion: number) {
  const session = jwt.sign({ purpose: PURPOSE, lid: loginId.toHexString(), sv: sessionVersion }, sessionSecret(), {
    expiresIn: KITCHEN_SESSION_TTL_SECONDS,
  });
  return { session, expires_at: new Date(Date.now() + KITCHEN_SESSION_TTL_SECONDS * 1000).toISOString() };
}

function claimsOf(session: string): SessionClaims | null {
  try {
    return jwt.verify(session, sessionSecret()) as SessionClaims;
  } catch {
    return null;
  }
}

/**
 * The screen behind a session, or KITCHEN_SESSION_ENDED. The login is read on
 * every call: that read is what makes a changed password or a removed login
 * sign every screen out on its very next poll.
 */
export async function openKitchenSession(session: unknown): Promise<KitchenScreen> {
  const claims = typeof session === 'string' && session ? claimsOf(session) : null;
  if (claims?.purpose !== PURPOSE || !claims.lid || !Types.ObjectId.isValid(claims.lid)) return sessionEnded();
  const login = await VenueKitchenLoginModel.findById(claims.lid).select('venue_id role session_version').lean();
  if (!login || login.session_version !== claims.sv || !isKitchenRole(login.role)) return sessionEnded();
  return { loginId: login._id, venueId: login.venue_id, role: login.role };
}
