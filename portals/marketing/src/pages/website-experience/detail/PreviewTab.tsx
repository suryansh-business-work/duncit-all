import { useMemo } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { componentNames } from '../editor/component-names';
import PreviewPanel from '../preview/PreviewPanel';
import { chosenSites } from '../registry';
import type { ExperienceSystem } from '../system';
import type { ApiComponent, Site } from '../types';
import { useSites } from '../useExperience';

interface Props {
  system: ExperienceSystem;
  record: { id: string; sites: Site[]; components: ApiComponent[] };
  /** Where its own page is, under the website's address. */
  pagePrefix: string;
}

/** The saved record on the websites it is for, before anybody outside sees it. */
export default function PreviewTab({ system, record, pagePrefix }: Readonly<Props>) {
  const { t } = useTranslation();
  const { sites } = useSites();
  const { id, components } = record;
  const onSites = useMemo(() => chosenSites(sites, record.sites), [record.sites, sites]);
  const slug = components.find(({ placement, enabled }) => enabled && placement === 'PAGE')?.values.page_slug;
  const ownPage = slug ? { path: `${pagePrefix}${slug}`, label: t('marketing.websiteExperience.ownPage') } : null;
  return <PreviewPanel kind={system.kind} sites={onSites.length > 0 ? onSites : sites} recordId={id} draft={null} ownPage={ownPage} names={componentNames(components, t)} />;
}
