import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import type { WebsiteOccasion, WebsiteOccasionType } from '@duncit/gql-types';
import type { DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import ExperienceCalendar from '../website-experience/calendar/ExperienceCalendar';
import ExperiencePage, { NoAccess } from '../website-experience/ExperiencePage';
import RecordTable from '../website-experience/list/RecordTable';
import LogsTable from '../website-experience/logs/LogsTable';
import type { Permissions } from '../website-experience/useExperience';
import OccasionAnalytics from './analytics/OccasionAnalytics';
import { occasionColumns } from './list/occasion-columns';
import OccasionOverview from './overview/OccasionOverview';
import { WEBSITE_OCCASIONS_TABLE, WEBSITE_OCCASION_TYPES, type OccasionTypesData } from './queries';
import { OCCASION_SYSTEM } from './system';
import OccasionTemplates from './templates/OccasionTemplates';

type Tab = 'overview' | 'all' | 'calendar' | 'templates' | 'analytics' | 'logs';

const tabItems = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'overview', label: t('marketing.websiteExperience.tab.overview') },
  { value: 'all', label: t('marketing.websiteOccasions.tab.all') },
  { value: 'calendar', label: t('marketing.websiteOccasions.tab.calendar') },
  { value: 'templates', label: t('marketing.websiteExperience.tab.templates') },
  { value: 'analytics', label: t('marketing.websiteExperience.tab.analytics') },
  { value: 'logs', label: t('marketing.websiteExperience.tab.logs') },
];

const NO_TYPES: readonly WebsiteOccasionType[] = [];

function AllOccasions({ can }: Readonly<{ can: Permissions['can'] }>) {
  const { t } = useTranslation();
  const { data } = useQuery<OccasionTypesData>(WEBSITE_OCCASION_TYPES);
  const types = data?.websiteOccasionTypes ?? NO_TYPES;
  const columnsOf = useMemo(() => occasionColumns(types), [types]);
  return (
    <RecordTable<WebsiteOccasion>
      system={OCCASION_SYSTEM}
      query={WEBSITE_OCCASIONS_TABLE}
      resultKey="websiteOccasionsTable"
      label={t('marketing.websiteOccasions.tab.all')}
      emptyText={t('marketing.websiteOccasions.list.empty')}
      searchPlaceholder={t('marketing.websiteOccasions.list.search')}
      columnsOf={columnsOf}
      can={can}
    />
  );
}

function panel(tab: Tab, can: Permissions['can']) {
  switch (tab) {
    case 'all':
      return <AllOccasions can={can} />;
    case 'calendar':
      return <ExperienceCalendar system={OCCASION_SYSTEM} />;
    case 'templates':
      return <OccasionTemplates canCreate={can(OCCASION_SYSTEM.permissions.create)} />;
    case 'analytics':
      return can(OCCASION_SYSTEM.permissions.analytics) ? <OccasionAnalytics /> : <NoAccess />;
    case 'logs':
      return <LogsTable system={OCCASION_SYSTEM} />;
    default:
      return <OccasionOverview can={can} />;
  }
}

/** Marketing › Occasions › Website Occasions: what the four Duncit websites wear for a festival. */
export default function WebsiteOccasionsPage() {
  const { t } = useTranslation();
  return (
    <ExperiencePage<Tab>
      system={OCCASION_SYSTEM}
      title={t('marketing.websiteOccasions.title')}
      subtitle={t('marketing.websiteOccasions.subtitle')}
      summary={t('marketing.websiteOccasions.introSummary')}
      steps={[t('marketing.websiteOccasions.introStep1'), t('marketing.websiteOccasions.introStep2'), t('marketing.websiteOccasions.introStep3')]}
      createLabel={t('marketing.websiteOccasions.newTitle')}
      items={tabItems(t)}
      fallback="overview"
      panel={panel}
    />
  );
}
