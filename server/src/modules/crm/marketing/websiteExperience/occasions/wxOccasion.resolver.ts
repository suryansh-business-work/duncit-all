import type { TableQueryInput } from '@utils/table-query';
import { may, type WxPermission } from '../shared/wx.access';
import type { AnalyticsInput } from '../shared/wx.figures';
import { logTable } from '../shared/wx.log';
import { versionsOf } from '../shared/wx.records';
import type { WxActor } from '../shared/wx.types';
import { calendarDays, versionView } from '../shared/wx.view';
import type { OccasionInput } from './wxOccasion.content';
import { OCCASION_TYPES, type WxOccasionDoc } from './wxOccasion.model';
import { websiteOccasionService as service } from './wxOccasion.service';
import { OCCASION_TEMPLATES } from './wxOccasion.templates';
import { occasionAnalytics, occasionCalendar, occasionOverview, occasionView, templateView } from './wxOccasion.view';

type Versioned = { id: string; expected_version: number };

/** A change answers with the occasion as it is now. */
const change = <A>(permission: WxPermission, run: (args: A, actor: WxActor) => Promise<WxOccasionDoc>) => may(permission, async (args: A, actor) => occasionView(await run(args, actor)));

export const websiteOccasionResolvers = {
  Query: {
    websiteOccasionsTable: may('OCCASION_VIEW', async (a: { query?: TableQueryInput | null }) => {
      const page = await service.table(a.query);
      return { ...page, rows: page.rows.map((row) => occasionView(row)) };
    }),
    websiteOccasion: may('OCCASION_VIEW', async (a: { id: string }) => occasionView(await service.get(a.id))),
    websiteOccasionOverview: may('OCCASION_VIEW', () => occasionOverview()),
    websiteOccasionCalendar: may('OCCASION_VIEW', (a: { from: string; to: string }) => occasionCalendar(...calendarDays(a.from, a.to))),
    websiteOccasionTypes: may('OCCASION_VIEW', () => OCCASION_TYPES),
    websiteOccasionTemplates: may('OCCASION_VIEW', () => Promise.all(OCCASION_TEMPLATES.map(templateView))),
    validateWebsiteOccasion: may('OCCASION_VIEW', (a: { id?: string | null; input?: OccasionInput | null }) => service.validate(a.id, a.input)),
    websiteOccasionAnalytics: may('OCCASION_ANALYTICS', (a: { input?: AnalyticsInput | null }) => occasionAnalytics(a.input)),
    websiteOccasionVersions: may('OCCASION_VIEW', async (a: { id: string }) => {
      const versions = await versionsOf(a.id);
      return Promise.all(versions.map(versionView));
    }),
    websiteOccasionLogsTable: may('OCCASION_VIEW', (a: { query?: TableQueryInput | null }) => logTable('OCCASION', a.query)),
  },
  Mutation: {
    createWebsiteOccasion: change('OCCASION_CREATE', (a: { input: OccasionInput; template?: string | null; client_key?: string | null }, actor) =>
      service.create(a.input, a.template ?? null, a.client_key ?? null, actor)
    ),
    updateWebsiteOccasion: change('OCCASION_EDIT', (a: Versioned & { input: OccasionInput }, actor) => service.update(a.id, a.expected_version, a.input, actor)),
    duplicateWebsiteOccasion: change('OCCASION_CREATE', (a: { id: string; name?: string | null }, actor) => service.duplicate(a.id, a.name ?? null, actor)),
    publishWebsiteOccasion: change('OCCASION_PUBLISH', (a: Versioned & { accept_conflicts?: boolean | null }, actor) =>
      service.publish(a.id, a.expected_version, a.accept_conflicts === true, actor)
    ),
    scheduleWebsiteOccasion: change('OCCASION_PUBLISH', (a: Versioned & { starts_at: string; ends_at: string; accept_conflicts?: boolean | null }, actor) =>
      service.schedule(a.id, a.expected_version, a.starts_at, a.ends_at, a.accept_conflicts === true, actor)
    ),
    setWebsiteOccasionEnabled: change('OCCASION_PUBLISH', (a: Versioned & { enabled: boolean }, actor) => service.setEnabled(a.id, a.expected_version, a.enabled, actor)),
    pauseWebsiteOccasion: change('OCCASION_PUBLISH', (a: Versioned, actor) => service.pause(a.id, a.expected_version, actor)),
    resumeWebsiteOccasion: change('OCCASION_PUBLISH', (a: Versioned, actor) => service.resume(a.id, a.expected_version, actor)),
    archiveWebsiteOccasion: change('OCCASION_PUBLISH', (a: Versioned, actor) => service.archive(a.id, a.expected_version, actor)),
    rollbackWebsiteOccasion: change('OCCASION_PUBLISH', (a: Versioned & { to_version: number }, actor) => service.rollback(a.id, a.expected_version, a.to_version, actor)),
    deleteWebsiteOccasionDraft: may('OCCASION_EDIT', (a: { id: string }, actor) => service.deleteDraft(a.id, actor)),
  },
};
