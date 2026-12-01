import { Box, Stack, Typography } from '@mui/material';
import type { WebsiteExperienceLog } from '@duncit/gql-types';
import { EM_DASH } from '@duncit/table';
import { CodeBlock, DetailsDrawer, InfoRow } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { LOG_ACTION_LABEL, siteNames, SOURCE_LABEL, STATUS_LABEL, wordOf } from '../copy/words';
import { parseJson } from '../registry';

interface Props {
  log: WebsiteExperienceLog;
  onClose: () => void;
}

type Snapshot = Record<string, unknown>;

/** A value as it was stored: text as it is, anything else as JSON. */
const textOf = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return EM_DASH;
  return typeof value === 'string' ? value : JSON.stringify(value, null, 1);
};

/** What changed, field by field, as it was and as it is. */
function Changes({ before, after }: Readonly<{ before: Snapshot; after: Snapshot }>) {
  const { t } = useTranslation();
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  if (keys.length === 0) return <Typography variant="body2">{t('marketing.websiteExperience.log.nothingChanged')}</Typography>;
  return (
    <Stack spacing={2} component="section" aria-label={t('marketing.websiteExperience.log.changes')}>
      {keys.map((key) => (
        <Box key={key} data-testid={`change-${key}`}>
          <Typography variant="subtitle2" component="h3">
            {key}
          </Typography>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            <InfoRow label={t('marketing.websiteExperience.log.before')} value={<CodeBlock code={textOf(before[key])} />} />
            <InfoRow label={t('marketing.websiteExperience.log.after')} value={<CodeBlock code={textOf(after[key])} />} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

/** One line of the log: who did what, through what, and what it changed. */
export default function LogDrawer({ log, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  return (
    <DetailsDrawer open size="lg" title={wordOf(t, LOG_ACTION_LABEL, log.action)} subtitle={log.entity_name} closeLabel={t('shell.common.close')} onClose={onClose}>
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <InfoRow label={t('marketing.websiteExperience.log.who')} value={log.actor_name || EM_DASH} />
          <InfoRow label={t('marketing.websiteExperience.log.when')} value={formatDateTime(log.created_at)} />
          <InfoRow label={t('marketing.websiteExperience.log.source')} value={t(SOURCE_LABEL[log.source])} />
          <InfoRow label={t('marketing.websiteExperience.websites')} value={siteNames(t, log.sites) || EM_DASH} />
          <InfoRow label={t('shell.common.status')} value={log.status ? t(STATUS_LABEL[log.status]) : EM_DASH} />
          <InfoRow label={t('marketing.websiteExperience.version.number')} value={log.version ?? EM_DASH} />
        </Box>
        <Changes before={parseJson<Snapshot>(log.before_json, {})} after={parseJson<Snapshot>(log.after_json, {})} />
      </Stack>
    </DetailsDrawer>
  );
}
