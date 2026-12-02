import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { entityAuditService } from '@modules/platform/entityAudit/entityAudit.service';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { badInput, fail, managedVenue, objectId, text } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { isEmailAddress } from '@utils/email';
import {
  KITCHEN_LOG,
  KITCHEN_PASSWORD_MAX,
  KITCHEN_PASSWORD_MIN,
  KITCHEN_SIGN_IN_REFUSED,
  VENUE_KITCHEN_ROLES,
  isKitchenRole,
  type VenueKitchenRole,
} from './venueKitchen.constants';
import { signKitchenSession } from './venueKitchen.session';
import { VenueKitchenLoginModel, type IVenueKitchenLogin } from './venueKitchenLogin.model';

/**
 * The owner's side of the staff screens (who may sign each role in) and the
 * screen's own sign-in. Managing needs the venue's owner or a Venues console
 * editor (`managedVenue`); signing in needs only the role's e-mail and
 * password, which is the point — the cook at the TV has no Duncit account.
 */

export interface SetKitchenLoginInput {
  venue_id: string;
  role: string;
  email: string;
  password: string;
}

export interface KitchenSignInInput {
  venue_id: string;
  role: string;
  email: string;
  password: string;
}

/**
 * Compared against when a venue has no login for the role, so a missing login
 * costs the same bcrypt time as a wrong password and the two cannot be told
 * apart by timing. A hash of a random value nobody holds.
 */
const NO_LOGIN_HASH = bcrypt.hashSync(new Types.ObjectId().toHexString(), 10);

const DUPLICATE_KEY = 11000;

const toLoginPub = (role: VenueKitchenRole, login?: Pick<IVenueKitchenLogin, 'email' | 'last_sign_in_at'> | null) => ({
  role,
  email: login?.email ?? '',
  configured: Boolean(login),
  last_sign_in_at: login?.last_sign_in_at ? login.last_sign_in_at.toISOString() : null,
});

const roleOf = (value: unknown): VenueKitchenRole => (isKitchenRole(value) ? value : badInput('Choose a valid screen'));

const wrongCredentials = (): never => fail(KITCHEN_SIGN_IN_REFUSED, 'That e-mail or password is not right');

/** What the venue's change log records for a role: the e-mail and when its password was set — never the password. */
const auditValue = (login: Pick<IVenueKitchenLogin, 'email' | 'updated_at'> | null) =>
  login ? `${login.email} (password set ${login.updated_at.toISOString()})` : '';

async function recordLoginChange(
  venueId: Types.ObjectId,
  role: VenueKitchenRole,
  before: Pick<IVenueKitchenLogin, 'email' | 'updated_at'> | null,
  after: Pick<IVenueKitchenLogin, 'email' | 'updated_at'> | null
) {
  const venue = await VenueModel.findById(venueId).select('venue_name owner_user_id').lean();
  const record = (login: typeof before) => ({
    venue_name: venue?.venue_name ?? '',
    owner_user_id: venue?.owner_user_id ?? null,
    kitchen_screens: { [role]: auditValue(login) },
  });
  await entityAuditService.record({ entityType: 'VENUE', entityId: venueId.toHexString(), before: record(before), after: record(after) });
}

function checkedPassword(value: unknown): string {
  const password = typeof value === 'string' ? value : '';
  if (password.length < KITCHEN_PASSWORD_MIN) badInput(`Use at least ${KITCHEN_PASSWORD_MIN} characters for the password`);
  if (password.length > KITCHEN_PASSWORD_MAX) badInput(`Use at most ${KITCHEN_PASSWORD_MAX} characters for the password`);
  return password;
}

function checkedEmail(value: unknown): string {
  const email = text(value).toLowerCase();
  if (!isEmailAddress(email)) badInput('Enter a valid e-mail address');
  return email;
}

export const venueKitchenService = {
  /** The venue's four role logins, in the order the owner's card lists them. */
  async logins(userId: string, isAdmin: boolean, venueId: string) {
    const venue = await managedVenue(userId, isAdmin, venueId);
    const rows = await VenueKitchenLoginModel.find({ venue_id: venue._id }).select('role email last_sign_in_at').lean();
    const byRole = new Map(rows.map((row) => [row.role, row]));
    return VENUE_KITCHEN_ROLES.map((role) => toLoginPub(role, byRole.get(role)));
  },

  /**
   * Set or change one role's e-mail and password. Bumping the session version
   * in the same write signs every screen of the role out — whoever held the
   * old password is out on their next poll.
   */
  async setLogin(userId: string, isAdmin: boolean, input: SetKitchenLoginInput) {
    const venue = await managedVenue(userId, isAdmin, input.venue_id);
    const role = roleOf(input.role);
    const email = checkedEmail(input.email);
    const password_hash = await bcrypt.hash(checkedPassword(input.password), 10);
    const actor = Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null;
    const before = await VenueKitchenLoginModel.findOne({ venue_id: venue._id, role }).select('email updated_at').lean();
    const write = () =>
      VenueKitchenLoginModel.findOneAndUpdate(
        { venue_id: venue._id, role },
        {
          $set: { email, password_hash, updated_by: actor },
          $inc: { session_version: 1 },
          $setOnInsert: { created_by: actor, last_sign_in_at: null },
        },
        { upsert: true, new: true }
      );
    // Two saves of a role's FIRST login can race to insert; the unique index refuses
    // the second, which then finds the row the first made and updates it.
    const saved = await write().catch((error: { code?: number }) => {
      if (error?.code === DUPLICATE_KEY) return write();
      throw error;
    });
    if (!saved) return fail('CONFLICT', 'The login could not be saved — try again');
    logs.server.info(KITCHEN_LOG, 'set-login', { venueId: venue._id.toHexString(), role, by: userId, isAdmin });
    await recordLoginChange(venue._id, role, before, saved);
    return toLoginPub(role, saved);
  },

  /** Take one role's login away. Deleting the row ends every session it opened. */
  async removeLogin(userId: string, isAdmin: boolean, venueId: string, roleValue: string) {
    const venue = await managedVenue(userId, isAdmin, venueId);
    const role = roleOf(roleValue);
    const removed = await VenueKitchenLoginModel.findOneAndDelete({ venue_id: venue._id, role }).select('email updated_at').lean();
    if (removed) {
      logs.server.info(KITCHEN_LOG, 'remove-login', { venueId: venue._id.toHexString(), role, by: userId, isAdmin });
      await recordLoginChange(venue._id, role, removed, null);
    }
    return toLoginPub(role, null);
  },

  /** Public: the venue and role a screen link names — null for a venue that does not exist. */
  async screen(venueId: string, roleValue: string) {
    const role = roleOf(roleValue);
    if (!Types.ObjectId.isValid(venueId)) return null;
    const venue = await VenueModel.findById(venueId).select('venue_name').lean();
    if (!venue) return null;
    const ready = Boolean(await VenueKitchenLoginModel.exists({ venue_id: venue._id, role }));
    return { venue_id: venue._id.toHexString(), venue_name: venue.venue_name ?? '', role, ready };
  },

  /**
   * Public: sign a screen in. One answer for an unknown venue, a role with no
   * login, a wrong e-mail and a wrong password, after the same bcrypt work in
   * every case. Rate-limited by the "Venue staff screen sign-in" rule.
   */
  async signIn(input: KitchenSignInInput) {
    const role = roleOf(input.role);
    const venueId = objectId(input.venue_id, 'Invalid venue id');
    const email = text(input.email).toLowerCase();
    const password = typeof input.password === 'string' ? input.password : '';
    const login = await VenueKitchenLoginModel.findOne({ venue_id: venueId, role }).select('+password_hash email session_version');
    const matches = await bcrypt.compare(password, login?.password_hash ?? NO_LOGIN_HASH);
    if (!login || !matches || login.email !== email) return wrongCredentials();
    await VenueKitchenLoginModel.updateOne({ _id: login._id }, { $set: { last_sign_in_at: new Date() } });
    const venue = await VenueModel.findById(venueId).select('venue_name').lean();
    logs.server.info(KITCHEN_LOG, 'sign-in', { venueId: venueId.toHexString(), role });
    return { ...signKitchenSession(login._id, login.session_version), venue_name: venue?.venue_name ?? '', role };
  },
};
