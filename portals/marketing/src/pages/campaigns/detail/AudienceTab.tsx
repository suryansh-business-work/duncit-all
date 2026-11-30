import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Link as RouterLink } from 'react-router';
import { Box, Chip, Link, Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { EmptyState, InfoRow, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { modeLabel } from '../../audiences-page/mode';
import { AUDIENCE_PATHS } from '../../audiences-page/paths';
import { leadTypeLabel } from '../../crm-audience-page/labels';
import { CRM_AUDIENCE_FIELDS } from '../../crm-audience-page/queries';
import { groupSummary } from '../../crm-audience-page/rule-summary';
import type { CrmAudienceField } from '../../crm-audience-page/types';
import { criterionLabel } from '../../target-audience-page/criterion-label';
import { audienceKindLabel, listKindLabel, type T } from '../labels';
import type { CampaignAudienceSnapshot, CampaignDetail } from '../queries';
import SkipReasons from '../shared/SkipReasons';

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' } } as const;

/** A row of chips under a heading, or what it says when there are none. */
function Chips({ title, labels, none }: Readonly<{ title: string; labels: readonly string[]; none: string }>) {
  return (
    <Stack spacing={0.75}>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {labels.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {none}
          </Typography>
        )}
        {labels.map((label) => (
          <Chip key={label} size="small" variant="outlined" label={label} sx={{ maxWidth: '100%', height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 } }} />
        ))}
      </Stack>
    </Stack>
  );
}

/** The filters as they were, in the words the audience pages use: groups of rules for leads, one line each for accounts. */
function filterLabels(t: T, audience: CampaignAudienceSnapshot, fields: ReadonlyMap<string, CrmAudienceField>): string[] {
  const joiner = audience.crm_match === 'ANY' ? t('marketing.crmAudience.or') : t('marketing.crmAudience.and');
  const groups = audience.crm_groups.map((group, index) => `${index > 0 ? `${joiner} ` : ''}${groupSummary(t, group, fields)}`);
  return [...groups, ...audience.filters.map((filter) => criterionLabel(t, filter))];
}

/** Who a campaign was for, as it was when it went out: the list can have changed, or gone, since. */
export default function AudienceTab({ detail }: Readonly<{ detail: CampaignDetail }>) {
  const { t } = useTranslation();
  const { campaign, audience, skips } = detail;
  // A seat that may not use leads is refused the fields; the rules then read by their own names.
  const { data } = useQuery<{ crmAudienceFields: CrmAudienceField[] }>(CRM_AUDIENCE_FIELDS, { skip: audience?.kind !== 'CRM' });
  const fields = useMemo(() => new Map((data?.crmAudienceFields ?? []).map((field) => [field.key, field])), [data]);

  if (!audience) return <EmptyState title={t('marketing.campaigns.audienceTab.none')} body={t('marketing.campaigns.audienceTab.noneText')} data-testid="audience-none" />;

  const name = audience.name || audienceKindLabel(t, campaign.audience.kind);
  const listLink: ReactNode = audience.list_id ? (
    <Link component={RouterLink} to={AUDIENCE_PATHS.list(audience.list_id)}>
      {name}
    </Link>
  ) : (
    name
  );

  return (
    <Stack spacing={2}>
      <SectionCard title={t('marketing.common.audience')} subtitle={t('marketing.campaigns.audienceTab.asItWas')}>
        <Stack spacing={2}>
          <Box sx={FACTS}>
            <InfoRow label={t('marketing.campaigns.audienceTab.name')} value={listLink} />
            <InfoRow label={t('marketing.campaigns.audienceTab.kind')} value={audience.kind ? listKindLabel(t, audience.kind) : audienceKindLabel(t, campaign.audience.kind)} />
            <InfoRow label={t('marketing.audiences.mode.label')} value={audience.mode ? modeLabel(t, audience.mode) : EM_DASH} />
            <InfoRow label={t('marketing.campaigns.audienceTab.search')} value={audience.search || EM_DASH} />
          </Box>
          {audience.lead_types.length > 0 && (
            <Chips title={t('marketing.audiences.leadTypes')} labels={audience.lead_types.map((type) => leadTypeLabel(t, type))} none="" />
          )}
          <Chips title={t('marketing.campaigns.audienceTab.filters')} labels={filterLabels(t, audience, fields)} none={t('marketing.targetAudience.noFiltersEveryone')} />
          <Chips title={t('marketing.campaigns.audience.exclude')} labels={audience.excluded.map((list) => list.name)} none={t('marketing.campaigns.audienceTab.noneExcluded')} />
        </Stack>
      </SectionCard>
      {skips.length > 0 && (
        <SectionCard title={t('marketing.campaigns.column.skipped')}>
          <SkipReasons skips={skips} />
        </SectionCard>
      )}
    </Stack>
  );
}
