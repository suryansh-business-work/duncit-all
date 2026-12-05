import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@utils/url';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { logs } from '@observability/log';
import { shortLinkService } from '@modules/crm/marketing/shortLink.service';
import { LiveLinkModel, type ILiveLink, type LiveLinkFilter } from './liveLink.model';
import { liveLinkInputSchema, parseOrRefuse, type LiveFilterInput } from './liveLink.input';
import { assertAttemptsLeft, clearAttempts, issuePass, passOpens, recordWrongAttempt } from './liveLink.access';

/**
 * Share links to the Real-Time Users dashboard: made and revoked from the
 * dashboard's Share dialog, opened at `<admin>/live/<token>` (and its short
 * duncit.com link) by a TV or anyone it was sent to.
 *
 * Who may do what:
 *  - read the dashboard: LIVE_READ_ROLES (City/Zonal Admins see their place only);
 *  - make, list and revoke links: LIVE_SHARE_ROLES, who read the whole platform —
 *    a link always opens platform-wide totals, so a place-bound admin cannot
 *    mint one past their own scope;
 *  - make a PUBLIC (no sign-in, no password) link: SUPER_ADMIN only.
 */

export const LIVE_READ_ROLES: readonly string[] = ['SUPER_ADMIN', 'ANALYTICS_MANAGER', 'CITY_ADMIN', 'ZONAL_ADMIN'];
export const LIVE_SHARE_ROLES: readonly string[] = ['SUPER_ADMIN', 'ANALYTICS_MANAGER'];
export const PUBLIC_LINK_ROLES: readonly string[] = ['SUPER_ADMIN'];

const DAY_MS = 86_400_000;
const VIEW_WRITE_INTERVAL_MS = 60_000;
const lastViewWrite = new Map<string, number>();

export type LiveLinkState = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export const stateOf = (link: Pick<ILiveLink, 'revoked_at' | 'expires_at'>, now = new Date()): LiveLinkState => {
  if (link.revoked_at) return 'REVOKED';
  return link.expires_at.getTime() <= now.getTime() ? 'EXPIRED' : 'ACTIVE';
};

const refuse = (message: string, code: string) => new GraphQLError(message, { extensions: { code } });

async function linkUrl(token: string): Promise<string> {
  const admin = trimTrailingSlash((await getUrlConfigs()).adminUrl);
  return `${admin}/live/${token}`;
}

/** What the maker's console lists — never the password hash. */
async function toPub(link: ILiveLink, now = new Date()) {
  return {
    id: String(link._id),
    label: link.label,
    access: link.access,
    filter: link.filter,
    url: await linkUrl(link.token),
    short_url: link.short_url,
    state: stateOf(link, now),
    expires_at: link.expires_at.toISOString(),
    revoked_at: link.revoked_at?.toISOString() ?? null,
    created_at: link.created_at.toISOString(),
    created_by: String(link.created_by),
    view_count: link.view_count,
    last_viewed_at: link.last_viewed_at?.toISOString() ?? null,
  };
}

/**
 * A duncit.com short link for the long one. Not fatal when it cannot be made
 * (the long link works on its own): the failure is logged and the dialog shows
 * the long link, saying the short one is unavailable.
 */
async function shorten(label: string, url: string, userId: string): Promise<{ code: string | null; url: string | null }> {
  try {
    const short = await shortLinkService.create(
      { label: `Live dashboard: ${label}`.slice(0, 120), destination_url: url, source: 'DIRECT_LINK_SHARE', medium: 'OTHER', medium_other: 'live_dashboard' },
      userId
    );
    return { code: short.code ?? null, url: short.short_url ?? null };
  } catch (error) {
    logs.server.error('liveUsers.link', 'shorten', { error, msg: 'Short link for a live dashboard link could not be made' });
    return { code: null, url: null };
  }
}

const normalFilter = (filter: LiveFilterInput | null | undefined): LiveLinkFilter => ({
  range: filter?.range ?? 'TODAY',
  country: filter?.country || null,
  state: filter?.state || null,
  location_id: filter?.location_id || null,
  platform: filter?.platform ?? null,
});

export const liveLinkService = {
  async create(raw: unknown, user: AuthUser, now = new Date()) {
    const input = parseOrRefuse(liveLinkInputSchema, raw);
    if (input.access === 'PUBLIC' && !hasRole(user, PUBLIC_LINK_ROLES)) {
      throw refuse('Only a Super Admin can make a link that opens without sign-in or password.', 'FORBIDDEN');
    }
    const token = randomBytes(24).toString('base64url');
    const link = await LiveLinkModel.create({
      token,
      label: input.label,
      access: input.access,
      password_hash: input.access === 'PASSWORD' ? await bcrypt.hash(input.password ?? '', 10) : null,
      filter: normalFilter(input.filter),
      expires_at: new Date(now.getTime() + input.expires_in_days * DAY_MS),
      created_by: new Types.ObjectId(user.id),
    });
    const short = await shorten(input.label, await linkUrl(token), user.id);
    if (short.url) {
      link.short_code = short.code;
      link.short_url = short.url;
      await link.save();
    }
    logs.server.info('liveUsers.link', 'create', { link_id: String(link._id), access: link.access, by: user.id, expires_at: link.expires_at });
    return toPub(link, now);
  },

  async list(now = new Date()) {
    const links = await LiveLinkModel.find({}).sort({ created_at: -1 }).limit(100);
    return Promise.all(links.map((link) => toPub(link, now)));
  },

  async revoke(id: string, user: AuthUser, now = new Date()) {
    if (!Types.ObjectId.isValid(id)) throw refuse('No such link.', 'NOT_FOUND');
    const link = await LiveLinkModel.findById(id);
    if (!link) throw refuse('No such link.', 'NOT_FOUND');
    if (!link.revoked_at) {
      link.revoked_at = now;
      link.revoked_by = new Types.ObjectId(user.id);
      await link.save();
      logs.server.info('liveUsers.link', 'revoke', { link_id: id, by: user.id });
    }
    return toPub(link, now);
  },

  /** What a screen needs before it can open a link: how it opens, its name and filters — never any figure. */
  async info(token: string, now = new Date()) {
    const link = await byToken(token);
    return { access: link.access, label: link.label, filter: link.filter, state: stateOf(link, now), expires_at: link.expires_at.toISOString() };
  },

  async unlock(token: string, password: string, address: string, now = new Date()) {
    const link = await byToken(token, true);
    assertActive(link, now);
    if (link.access !== 'PASSWORD') throw refuse('This link does not use a password.', 'BAD_USER_INPUT');
    const id = String(link._id);
    assertAttemptsLeft(id, address, now.getTime());
    const right = await bcrypt.compare(password, link.password_hash ?? '');
    if (!right) {
      recordWrongAttempt(id, address, now.getTime());
      throw refuse('Wrong password.', 'WRONG_PASSWORD');
    }
    clearAttempts(id, address);
    const { pass, expires_at } = issuePass(id, link.password_version, link.expires_at, now);
    return { pass, expires_at: expires_at.toISOString() };
  },

  /**
   * The link a reading is made through, once its access is satisfied — or the
   * reason it is not, as a code the screen acts on: LINK_EXPIRED / LINK_REVOKED,
   * PASSWORD_REQUIRED, UNAUTHENTICATED (sign in), FORBIDDEN (no dashboard role).
   */
  async open(token: string, pass: string | null | undefined, viewer: AuthUser | null, now = new Date()): Promise<ILiveLink> {
    const link = await byToken(token);
    assertActive(link, now);
    if (link.access === 'PASSWORD' && !passOpens(pass, String(link._id), link.password_version)) {
      throw refuse('This link needs its password.', 'PASSWORD_REQUIRED');
    }
    if (link.access === 'SIGNED_IN') {
      if (!viewer) throw refuse('Sign in to open this dashboard.', 'UNAUTHENTICATED');
      if (!hasRole(viewer, LIVE_SHARE_ROLES)) throw refuse('Your role cannot open this dashboard.', 'FORBIDDEN');
    }
    recordView(link, now);
    return link;
  },
};

async function byToken(token: string, withPassword = false): Promise<ILiveLink> {
  const clean = typeof token === 'string' ? token.trim() : '';
  const query = clean && clean.length <= 64 ? LiveLinkModel.findOne({ token: clean }) : null;
  let link: ILiveLink | null = null;
  if (query) link = await (withPassword ? query.select('+password_hash') : query);
  if (!link) throw refuse('This link does not exist.', 'NOT_FOUND');
  return link;
}

function assertActive(link: ILiveLink, now: Date): void {
  const state = stateOf(link, now);
  if (state === 'REVOKED') throw refuse('This link was turned off.', 'LINK_REVOKED');
  if (state === 'EXPIRED') throw refuse('This link has expired.', 'LINK_EXPIRED');
}

/** Count a view at most once a minute per link — a TV refreshing all day is one viewer, not thousands. */
function recordView(link: ILiveLink, now: Date): void {
  const id = String(link._id);
  const last = lastViewWrite.get(id) ?? 0;
  if (now.getTime() - last < VIEW_WRITE_INTERVAL_MS) return;
  lastViewWrite.set(id, now.getTime());
  LiveLinkModel.updateOne({ _id: link._id }, { $inc: { view_count: 1 }, $set: { last_viewed_at: now } })
    .exec()
    .catch((error: unknown) => logs.server.error('liveUsers.link', 'recordView', { error, link_id: id }));
}
