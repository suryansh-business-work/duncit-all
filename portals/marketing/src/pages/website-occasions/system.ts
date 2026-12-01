import { WEBSITE_OCCASIONS_PATH } from '../website-experience/paths';
import type { ExperienceSystem } from '../website-experience/system';
import {
  ARCHIVE_WEBSITE_OCCASION,
  CREATE_WEBSITE_OCCASION,
  DELETE_WEBSITE_OCCASION_DRAFT,
  DUPLICATE_WEBSITE_OCCASION,
  PAUSE_WEBSITE_OCCASION,
  PUBLISH_WEBSITE_OCCASION,
  RESUME_WEBSITE_OCCASION,
  ROLLBACK_WEBSITE_OCCASION,
  SCHEDULE_WEBSITE_OCCASION,
  SET_WEBSITE_OCCASION_ENABLED,
  UPDATE_WEBSITE_OCCASION,
  VALIDATE_WEBSITE_OCCASION,
  WEBSITE_OCCASION_CALENDAR,
  WEBSITE_OCCASION_LOGS_TABLE,
  WEBSITE_OCCASION_VERSIONS,
} from './queries';

/** Website Occasions, as the pieces both systems share use it. */
export const OCCASION_SYSTEM: ExperienceSystem = {
  kind: 'OCCASION',
  path: WEBSITE_OCCASIONS_PATH,
  id: 'website-occasions',
  folder: '/website-occasions',
  permissions: { view: 'OCCASION_VIEW', create: 'OCCASION_CREATE', edit: 'OCCASION_EDIT', publish: 'OCCASION_PUBLISH', analytics: 'OCCASION_ANALYTICS' },
  documents: {
    create: CREATE_WEBSITE_OCCASION,
    update: UPDATE_WEBSITE_OCCASION,
    duplicate: DUPLICATE_WEBSITE_OCCASION,
    publish: PUBLISH_WEBSITE_OCCASION,
    schedule: SCHEDULE_WEBSITE_OCCASION,
    pause: PAUSE_WEBSITE_OCCASION,
    resume: RESUME_WEBSITE_OCCASION,
    archive: ARCHIVE_WEBSITE_OCCASION,
    rollback: ROLLBACK_WEBSITE_OCCASION,
    remove: DELETE_WEBSITE_OCCASION_DRAFT,
    enable: SET_WEBSITE_OCCASION_ENABLED,
    versions: WEBSITE_OCCASION_VERSIONS,
    validate: VALIDATE_WEBSITE_OCCASION,
    calendar: WEBSITE_OCCASION_CALENDAR,
    logs: WEBSITE_OCCASION_LOGS_TABLE,
  },
  logsKey: 'websiteOccasionLogsTable',
};

/** Where an occasion's own page is, on the website it is on. */
export const OCCASION_PAGE_PREFIX = '/occasion/';
