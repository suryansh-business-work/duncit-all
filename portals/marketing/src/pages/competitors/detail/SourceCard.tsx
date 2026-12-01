import { Box, Chip, FormControlLabel, Stack, Switch, Tooltip, Typography } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import HighlightOffIcon from '@mui/icons-material/HighlightOff';
import { DuncitIconButton } from '@duncit/buttons';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { OutLink } from '../bits';
import { CHECK_LABEL, KIND_LABEL, METRIC_LABEL, READ_LABEL, SOURCE_STATUS_COLORS, SOURCE_STATUS_LABEL } from '../copy';
import { useCompetitorFormat, webLink } from '../format';
import { METRIC_KEYS, type Source, type SourceCheck } from '../types';

/** The figures that were measured; what nobody published is left out rather than shown as nothing. */
function Figures({ source }: Readonly<{ source: Source }>) {
  const { t } = useTranslation();
  const { number } = useCompetitorFormat();
  const known = METRIC_KEYS.filter((key) => source.metrics[key] !== null);
  if (known.length === 0) return null;
  return (
    <Box component="dl" sx={{ display: 'grid', gap: 1, m: 0, gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }} data-testid="source-figures">
      {known.map((key) => (
        <Box key={key}>
          <Typography variant="caption" component="dt" sx={{ color: 'text.secondary' }}>
            {t(METRIC_LABEL[key])}
          </Typography>
          <Typography variant="subtitle2" component="dd" sx={{ m: 0 }}>
            {number(source.metrics[key])}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** One website check: the icon repeats what its name says aloud. */
function CheckChip({ check }: Readonly<{ check: SourceCheck }>) {
  const { t } = useTranslation();
  const label = CHECK_LABEL[check.key] ? t(CHECK_LABEL[check.key]) : check.key;
  const spoken = t(check.passed ? 'marketing.competitors.check.passed' : 'marketing.competitors.check.missing', { vars: { name: label } });
  return <Chip size="small" variant="outlined" color={check.passed ? 'success' : 'default'} icon={check.passed ? <CheckCircleOutlineIcon /> : <HighlightOffIcon />} label={label} aria-label={spoken} />;
}

interface Props {
  source: Source;
  busy: boolean;
  onToggle: (source: Source) => void;
  onRemove: (source: Source, name: string) => void;
}

/** One account or link: how it is doing, what was measured there, and how the figures were read. */
export default function SourceCard({ source, busy, onToggle, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const name = source.label || source.profile.name || source.handle || source.url;
  const readAt = source.last_synced_at ? t('marketing.competitors.lastRead', { vars: { time: formatDateTime(source.last_synced_at) } }) : t('marketing.competitors.neverRead');
  const how = source.read_by ? t(READ_LABEL[source.read_by]) : '';
  const removeLabel = t('marketing.competitors.source.removeName', { vars: { name } });
  return (
    <SectionCard
      title={t(KIND_LABEL[source.kind])}
      subtitle={[how, readAt].filter(Boolean).join(' · ')}
      action={<StatusChip status={source.status} colorMap={SOURCE_STATUS_COLORS} label={t(SOURCE_STATUS_LABEL[source.status])} />}
    >
      <Stack spacing={1.5} data-testid="source-card">
        <Typography variant="body2">{webLink(source.url) ? <OutLink url={source.url}>{name}</OutLink> : name}</Typography>
        {source.origin === 'FOUND' && <Chip size="small" variant="outlined" label={t('marketing.competitors.source.found')} sx={{ alignSelf: 'flex-start' }} />}
        {source.message && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {source.message}
          </Typography>
        )}
        <Figures source={source} />
        {source.checks.length > 0 && (
          <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {source.checks.map((check) => (
              <CheckChip key={check.key} check={check} />
            ))}
          </Stack>
        )}
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <FormControlLabel
            control={<Switch size="small" checked={source.is_active} disabled={busy} onChange={() => onToggle(source)} />}
            label={t('marketing.competitors.source.read')}
          />
          <Tooltip title={removeLabel}>
            <span>
              <DuncitIconButton size="small" aria-label={removeLabel} disabled={busy} onClick={() => onRemove(source, name)} data-testid="remove-source">
                <DeleteOutlineIcon fontSize="small" />
              </DuncitIconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>
    </SectionCard>
  );
}
