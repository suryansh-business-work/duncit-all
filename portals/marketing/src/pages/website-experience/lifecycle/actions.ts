import type { Permissions } from '../useExperience';
import type { ExperienceRecord, SystemPermissions } from '../system';
import type { Status } from '../types';

/** Everything that can be done with a record from its list or its own page. */
export const ACTIONS = ['EDIT', 'PUBLISH', 'SCHEDULE', 'PAUSE', 'RESUME', 'ENABLE', 'DISABLE', 'DUPLICATE', 'ARCHIVE', 'DELETE'] as const;
export type Action = (typeof ACTIONS)[number];

/** Edit opens the editor and Schedule asks for dates; the rest is asked about and then done. */
export type AskedAction = Exclude<Action, 'EDIT' | 'SCHEDULE'>;

/** Everything that can have happened to a record. */
export type Outcome = Exclude<Action, 'EDIT'> | 'ROLLBACK' | 'WINNER';

const NEEDS: Readonly<Record<Action, keyof SystemPermissions>> = {
  EDIT: 'edit',
  PUBLISH: 'publish',
  SCHEDULE: 'publish',
  PAUSE: 'publish',
  RESUME: 'publish',
  ENABLE: 'publish',
  DISABLE: 'publish',
  DUPLICATE: 'create',
  ARCHIVE: 'publish',
  DELETE: 'edit',
};

const AHEAD_OR_ON: ReadonlySet<Status> = new Set(['SCHEDULED', 'ACTIVE']);
const TAKES_DATES: ReadonlySet<Status> = new Set(['DRAFT', 'SCHEDULED', 'EXPIRED']);

type Rule = (record: ExperienceRecord) => boolean;

const open: Rule = ({ status }) => status !== 'ARCHIVED';
/** Switched off by hand reads as paused; it is switched on again, and nothing was paused. */
const isOff: Rule = ({ enabled }) => enabled === false;

/** What may follow what. The server decides; this keeps out the buttons that could only be refused. */
const OFFERED: Readonly<Record<Action, Rule>> = {
  EDIT: open,
  PUBLISH: (record) => open(record) && (record.status === 'DRAFT' || record.has_unpublished_changes),
  // An occasion that repeats has more than two dates: those are set in its editor.
  SCHEDULE: ({ status, recurrence = 'NONE' }) => TAKES_DATES.has(status) && recurrence === 'NONE',
  PAUSE: ({ status }) => AHEAD_OR_ON.has(status),
  RESUME: (record) => record.status === 'PAUSED' && !isOff(record),
  ENABLE: (record) => isOff(record) && open(record),
  DISABLE: (record) => record.enabled === true && open(record),
  DUPLICATE: () => true,
  ARCHIVE: (record) => open(record) && (record.status !== 'DRAFT' || record.has_history),
  DELETE: (record) => record.status === 'DRAFT' && !record.has_history,
};

/** What this person may do with this record as it stands. */
export function actionsFor(record: ExperienceRecord, permissions: SystemPermissions, can: Permissions['can']): Action[] {
  return ACTIONS.filter((action) => OFFERED[action](record) && can(permissions[NEEDS[action]]));
}
