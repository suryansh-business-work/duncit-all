import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';
import { escapedSearchRegex } from '@utils/table-query';
import { appFormat } from '@utils/app-time';
import { canWatchStaffPortal, staffPortalsFor } from './tutorial.audience';
import { clampPaging, toObjectId } from './tutorial.mappers';
import { requireStaffPortals } from './tutorialStaff.service';
import { dashboardDays } from './learningDashboard.service';
import { groupVideos, loadCatalog } from './learningCatalog';
import { PERSON_FIELDS, knownPortal, loadPerson, rolesWatching, toPerson, type Person, type PersonDoc } from './learningPeople';
import { completedBy, userDays, type DayRow } from './learningStats';
import { hoursOf, mean, median, pct, studyDays } from './learningFigures';
import { currentStreak, shiftDay } from './learningStreak';
import { COLLEAGUE_PAGE_SIZE, COLLEAGUE_MAX_PAGE_SIZE, COLLEAGUE_SCAN_LIMIT, LEARNING_STAFF_ROLES } from './learning.constants';

export interface ColleaguesArgs {
  portal?: string | null;
  days?: number | null;
  search?: string | null;
  page?: number | null;
  page_size?: number | null;
}

interface Row {
  user_id: string;
  name: string;
  email: string | null;
  roles: string[];
  percent_complete: number;
  videos_completed: number;
  videos_total: number;
  hours_watched: number;
  active_days: number;
  streak_days: number;
  last_active_at: string | null;
  is_me: boolean;
  rank: number;
}

/** Best first: the share completed, then the hours; the same share and hours share a rank (1, 2, 2, 4). */
function ranked(rows: Omit<Row, 'rank'>[]): Row[] {
  const sorted = [...rows].sort(
    (a, b) => b.percent_complete - a.percent_complete || b.hours_watched - a.hours_watched || a.name.localeCompare(b.name) || a.user_id.localeCompare(b.user_id)
  );
  const out: Row[] = [];
  sorted.forEach((row, index) => {
    const before = out[index - 1];
    const tied = before && before.percent_complete === row.percent_complete && before.hours_watched === row.hours_watched;
    out.push({ ...row, rank: tied ? before.rank : index + 1 });
  });
  return out;
}

/**
 * How a staff member's learning compares with the colleagues who watch the
 * same portal(s): the share of videos completed, hours, study days, streak.
 * Open to any staff member who may watch the portal; email is shown only to them.
 * Never skip, speed or integrity figures: those stay with the managers.
 */
export async function learningColleagues(viewer: { id: string; roles: readonly string[] }, args: ColleaguesArgs, now = new Date()) {
  const visible = requireStaffPortals(viewer.roles);
  const asked = knownPortal(args.portal);
  if (asked && !canWatchStaffPortal(asked, viewer.roles)) {
    throw new GraphQLError('You do not work in this portal', { extensions: { code: 'FORBIDDEN' } });
  }
  const scope: string[] = asked ? [asked] : visible;
  const days = dashboardDays(args.days);
  const today = appFormat(now, 'yyyy-MM-dd');
  const first = shiftDay(today, 1 - days);
  const { page, pageSize: size, skip } = clampPaging(args.page, args.page_size, COLLEAGUE_PAGE_SIZE, COLLEAGUE_MAX_PAGE_SIZE);

  // The viewer is always in their own team, wherever they sort.
  const [me, others] = await Promise.all([
    loadPerson(viewer.id),
    UserModel.find({ 'metadata.role_keys': { $in: rolesWatching(scope) }, 'metadata.status': 'ACTIVE', 'metadata.deleted_at': null, _id: { $ne: toObjectId(viewer.id, 'user') } })
      .select(PERSON_FIELDS)
      .limit(COLLEAGUE_SCAN_LIMIT)
      .lean<PersonDoc[]>(),
  ]);
  const team: Person[] = [me, ...others.map(toPerson).filter((person) => staffPortalsFor(person.roles).some((key) => scope.includes(key)))];

  const catalog = await loadCatalog(scope);
  const videos = groupVideos(catalog);
  const oids = team.map((person) => person.oid);
  const [dayMaps, completed] = await Promise.all([userDays(oids, scope), completedBy(oids, catalog.map((row) => row.id))]);

  const rows = ranked(
    team.map((person) => {
      const mine = dayMaps.get(person.id) ?? new Map<string, DayRow>();
      const done = completed.get(person.id) ?? new Set<string>();
      const watchable = new Set<string>(staffPortalsFor(person.roles));
      const theirs = videos.filter((video) => watchable.has(video.portal));
      const finished = theirs.filter((video) => video.rows.some((row) => done.has(row.id))).length;
      const study = studyDays(mine);
      const last = [...mine.values()].reduce<Date | null>((at, day) => (at === null || day.last_at > at ? day.last_at : at), null);
      return {
        user_id: person.id,
        name: person.name,
        email: person.email,
        roles: person.roles.filter((role) => LEARNING_STAFF_ROLES.includes(role)),
        percent_complete: pct(finished, theirs.length),
        videos_completed: finished,
        videos_total: theirs.length,
        hours_watched: hoursOf([...mine].filter(([day]) => day >= first && day <= today).reduce((sum, [, day]) => sum + day.played_sec, 0)),
        active_days: study.filter((day) => day >= first && day <= today).length,
        streak_days: currentStreak(study, today),
        last_active_at: last ? last.toISOString() : null,
        is_me: person.id === me.id,
      };
    })
  );

  const term = args.search?.trim();
  const re = term ? escapedSearchRegex(term) : null;
  const listed = re ? rows.filter((row) => re.test(row.name) || (row.email !== null && re.test(row.email))) : rows;
  const [mine] = rows.filter((row) => row.is_me);
  return {
    rows: listed.slice(skip, skip + size),
    total: listed.length,
    page,
    page_size: size,
    has_more: page * size < listed.length,
    me: mine,
    my_rank: mine.rank,
    team_size: rows.length,
    average_percent_complete: mean(rows.map((row) => row.percent_complete)),
    median_percent_complete: median(rows.map((row) => row.percent_complete)),
  };
}
