import { UserModel } from '@modules/access/user/user.model';
import { escapedSearchRegex } from '@utils/table-query';
import { windowOf } from '@modules/crm/marketing/analytics/marketingAnalytics.window';
import { STAFF_LEARNING_PORTALS, staffPortalsFor } from './tutorial.audience';
import { groupVideos, loadCatalog } from './learningCatalog';
import { PERSON_FIELDS, knownPortal, rolesWatching, toPerson, type PersonDoc } from './learningPeople';
import { buildLine, loadLineDocs, summarise } from './learningLines';
import { progressByUser, progressRows, userDays, videoSums, type DayRow, type ProgressRow } from './learningStats';
import { hoursOf, pct, studyDays, videoStatus, type ProgressMap } from './learningFigures';
import { currentStreak } from './learningStreak';
import { clampPaging } from './tutorial.mappers';
import { TEAM_MAX_PAGE_SIZE, TEAM_PAGE_SIZE } from './learning.constants';

export interface TeamArgs {
  portal?: string | null;
  from: string;
  to: string;
  search?: string | null;
  page?: number | null;
  page_size?: number | null;
}

/** The staff who may watch the portal's videos (any staff portal when none is named), by name; a search matches name or email. */
function teamFilter(portal: string | null, search: string | null | undefined) {
  const term = search?.trim();
  const re = term ? escapedSearchRegex(term) : null;
  return {
    'metadata.role_keys': { $in: rolesWatching(portal ? [portal] : STAFF_LEARNING_PORTALS) },
    'metadata.status': 'ACTIVE',
    'metadata.deleted_at': null,
    ...(re ? { $or: [{ 'profile.first_name': re }, { 'profile.last_name': re }, { 'auth.email': re }] } : {}),
  };
}

/**
 * The whole team's learning over a period for a manager: one row per staff
 * member, paged by name. Each person is measured on the videos they may watch.
 */
export async function learningTeamOverview(args: TeamArgs) {
  const win = windowOf({ from: args.from, to: args.to });
  const portal = knownPortal(args.portal);
  const { page, pageSize: size, skip } = clampPaging(args.page, args.page_size, TEAM_PAGE_SIZE, TEAM_MAX_PAGE_SIZE);
  const filter = teamFilter(portal, args.search);
  const [total, docs] = await Promise.all([
    UserModel.countDocuments(filter),
    UserModel.find(filter)
      .sort({ 'profile.first_name': 1, 'profile.last_name': 1, _id: 1 })
      .skip(skip)
      .limit(size)
      .select(PERSON_FIELDS)
      .lean<PersonDoc[]>(),
  ]);
  const people = docs.map(toPerson);
  if (people.length === 0) return { rows: [], total, page, page_size: size, has_more: false };

  const ids = people.map((person) => person.oid);
  const scope = portal ? [portal] : null;
  const catalog = await loadCatalog(portal ? [portal] : STAFF_LEARNING_PORTALS);
  const [dayMaps, sums, progress] = await Promise.all([
    userDays(ids, scope),
    videoSums(ids, win.from, win.to, scope),
    progressRows(ids, catalog.map((row) => row.id)),
  ]);
  const videos = groupVideos(catalog);
  const countsOf = new Map(videos.flatMap((video) => video.rows.map((row) => [row.id, video.counts] as const)));
  const docsById = await loadLineDocs(sums);
  const progressOf = progressByUser(progress);
  const windowDays = new Set(win.days);

  const rows = people.map((person) => {
    const mine = dayMaps.get(person.id) ?? new Map<string, DayRow>();
    const own = progressOf.get(person.id) ?? new Map<string, ProgressRow>();
    const figures: ProgressMap = new Map([...own].map(([id, row]) => [id, { completed: row.completed === true, watched_sec: row.watched_sec ?? 0 }]));
    const visible = new Set<string>(staffPortalsFor(person.roles).filter((key) => !portal || key === portal));
    const theirs = videos.filter((video) => visible.has(video.portal));
    const done = theirs.filter((video) => videoStatus(video, figures).completed).length;
    const lines = sums
      .filter((sum) => sum.user_id === person.id)
      .flatMap((sum) => {
        const doc = docsById.get(sum.tutorial_id);
        return doc ? [buildLine(doc, sum, own.get(sum.tutorial_id), countsOf.get(sum.tutorial_id), win)] : [];
      });
    const study = studyDays(mine);
    const last = [...mine.values()].reduce<Date | null>((at, day) => (at === null || day.last_at > at ? day.last_at : at), null);
    return {
      user_id: person.id,
      name: person.name,
      roles: person.roles,
      videos_completed: done,
      videos_total: theirs.length,
      percent_complete: pct(done, theirs.length),
      hours_watched: hoursOf(win.days.reduce((sum, day) => sum + (mine.get(day)?.played_sec ?? 0), 0)),
      active_days: study.filter((day) => windowDays.has(day)).length,
      streak_days: currentStreak(study, win.to),
      last_active_at: last ? last.toISOString() : null,
      flags: summarise(lines).flags,
    };
  });
  return { rows, total, page, page_size: size, has_more: page * size < total };
}
