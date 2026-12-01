import { WEBSITE_CAMPAIGNS_PATH } from '../website-experience/paths';
import type { ExperienceSystem } from '../website-experience/system';
import {
  ARCHIVE_WEBSITE_CAMPAIGN,
  CREATE_WEBSITE_CAMPAIGN,
  DELETE_WEBSITE_CAMPAIGN_DRAFT,
  DUPLICATE_WEBSITE_CAMPAIGN,
  PAUSE_WEBSITE_CAMPAIGN,
  PUBLISH_WEBSITE_CAMPAIGN,
  RESUME_WEBSITE_CAMPAIGN,
  ROLLBACK_WEBSITE_CAMPAIGN,
  SCHEDULE_WEBSITE_CAMPAIGN,
  UPDATE_WEBSITE_CAMPAIGN,
  VALIDATE_WEBSITE_CAMPAIGN,
  WEBSITE_CAMPAIGN_CALENDAR,
  WEBSITE_CAMPAIGN_LOGS_TABLE,
  WEBSITE_CAMPAIGN_VERSIONS,
} from './queries';

/** Website Campaigns, as the pieces both systems share use it. */
export const CAMPAIGN_SYSTEM: ExperienceSystem = {
  kind: 'CAMPAIGN',
  path: WEBSITE_CAMPAIGNS_PATH,
  id: 'website-campaigns',
  folder: '/website-campaigns',
  permissions: { view: 'CAMPAIGN_VIEW', create: 'CAMPAIGN_CREATE', edit: 'CAMPAIGN_EDIT', publish: 'CAMPAIGN_PUBLISH', analytics: 'CAMPAIGN_ANALYTICS' },
  documents: {
    create: CREATE_WEBSITE_CAMPAIGN,
    update: UPDATE_WEBSITE_CAMPAIGN,
    duplicate: DUPLICATE_WEBSITE_CAMPAIGN,
    publish: PUBLISH_WEBSITE_CAMPAIGN,
    schedule: SCHEDULE_WEBSITE_CAMPAIGN,
    pause: PAUSE_WEBSITE_CAMPAIGN,
    resume: RESUME_WEBSITE_CAMPAIGN,
    archive: ARCHIVE_WEBSITE_CAMPAIGN,
    rollback: ROLLBACK_WEBSITE_CAMPAIGN,
    remove: DELETE_WEBSITE_CAMPAIGN_DRAFT,
    versions: WEBSITE_CAMPAIGN_VERSIONS,
    validate: VALIDATE_WEBSITE_CAMPAIGN,
    calendar: WEBSITE_CAMPAIGN_CALENDAR,
    logs: WEBSITE_CAMPAIGN_LOGS_TABLE,
  },
  logsKey: 'websiteCampaignLogsTable',
};

/** Where a campaign's own page is, on the website it is on. */
export const CAMPAIGN_PAGE_PREFIX = '/campaign/';
