import { useMemo } from 'react';
import { Box, Stack } from '@mui/material';
import TimelineIcon from '@mui/icons-material/Timeline';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import type { CrmLeadEntityType } from '../../api/crm.types';
import { LEAD_KINDS, LEAD_KIND_LABEL_KEY } from '../../lib/leadKinds';
import LeadStagesEditor from './LeadStagesEditor';

const TAB_PREFIX = 'lead-stages';

/**
 * CRM › Leads › Settings › Lead Stages: the stages each lead type moves
 * through, which the lead forms, lead lists, campaign audiences and the CRM
 * Leads Funnel all read. One tab per lead type; the URL's ?selectedtab= names it.
 */
export default function LeadStagesSettingsPage() {
  const { t } = useTranslation();
  const items = useMemo<DuncitTabItem<CrmLeadEntityType>[]>(
    () => LEAD_KINDS.map((type) => ({ value: type, label: t(LEAD_KIND_LABEL_KEY[type]), testId: `stages-tab-${type}` })),
    [t],
  );
  const tabs = useTabParam<CrmLeadEntityType>({ items, fallback: 'VENUE_LEAD' });

  return (
    <Stack spacing={2}>
      <PageHeader
        title={
          <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <TimelineIcon color="primary" aria-hidden />
            <span>{t('crmFunnel.stages.title')}</span>
          </Stack>
        }
        subtitle={t('crmFunnel.stages.subtitle')}
        titleWeight={800}
      />
      <DuncitTabs
        {...tabs}
        idPrefix={TAB_PREFIX}
        searchable={false}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        aria-label={t('crmFunnel.common.typesAria')}
      />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        <LeadStagesEditor key={tabs.value} entityType={tabs.value} />
      </Box>
    </Stack>
  );
}
