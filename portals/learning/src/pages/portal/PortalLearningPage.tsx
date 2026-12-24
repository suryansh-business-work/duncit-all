import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Button, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useRegisterUploadDefaults } from '../../layout/uploadDefaults';
import { portalName } from '../../lib/learning';
import { STAFF_LEARNING_PORTALS } from '../../lib/queries';
import type { StaffLearningPortalsData } from '../../lib/types';
import ColleaguesPanel from '../compare/ColleaguesPanel';
import PortalVideos from './PortalVideos';

type PortalTab = 'videos' | 'compare';
const TAB_PREFIX = 'portal-learning';

/**
 * One console's training (`/p/:portal`): a Videos tab (a section per playlist,
 * each with its own address, progress bar and check marks) and a Compare tab
 * (your progress against your colleagues'). The open tab is in the URL.
 */
export default function PortalLearningPage({ portal }: Readonly<{ portal: string }>) {
  const { t } = useTranslation();
  useRegisterUploadDefaults(portal);
  const portals = useQuery<StaffLearningPortalsData>(STAFF_LEARNING_PORTALS);
  const entry = portals.data?.staffLearningPortals.find((candidate) => candidate.portal === portal);
  const name = portalName(t, entry ?? { portal });
  const items: DuncitTabItem<PortalTab>[] = [
    { value: 'videos', label: t('learning.portal.tabVideos'), testId: 'portal-tab-videos' },
    { value: 'compare', label: t('learning.portal.tabCompare'), testId: 'portal-tab-compare' },
  ];
  const tabs = useTabParam<PortalTab>({ items, fallback: 'videos' });

  return (
    <Stack spacing={2}>
      <Button component={RouterLink} to="/" startIcon={<ArrowBackIcon />} sx={{ alignSelf: 'flex-start' }}>
        {t('learning.portal.back')}
      </Button>
      <PageHeader title={t('learning.portal.title', { vars: { portal: name } })} subtitle={t('learning.portal.subtitle')} />
      <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} searchable={false} variant="scrollable" aria-label={t('learning.portal.tabsLabel')} />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        {tabs.value === 'compare' ? <ColleaguesPanel portal={portal} /> : <PortalVideos portal={portal} name={name} totalSeconds={entry?.total_seconds ?? 0} />}
      </Box>
    </Stack>
  );
}
