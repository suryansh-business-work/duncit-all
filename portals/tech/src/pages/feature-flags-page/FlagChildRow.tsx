import { Box, Chip, IconButton, Stack, Switch, Tooltip, Typography } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useTranslation } from '@duncit/app-settings';
import type { FeatureFlagRow } from './queries';

interface Props {
  flag: FeatureFlagRow;
  /** The group's name, when the flag sits in one (for the "off because" note). */
  groupName?: string;
  onToggle: (flag: FeatureFlagRow) => void;
  onEdit: (flag: FeatureFlagRow) => void;
}

/** One feature: its label, slug and description, with its own switch. */
export default function FlagChildRow({ flag, groupName, onToggle, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  // On by its own switch but held off by its group (or a missing group).
  const heldOff = flag.enabled && !flag.effective_enabled;
  return (
    <Stack
      direction="row"
      spacing={2}
      data-testid={`flag-row-${flag.key}`}
      sx={{ alignItems: 'flex-start', py: 1.5, borderTop: 1, borderColor: 'divider' }}
    >
      <Switch
        size="small"
        checked={flag.enabled}
        onChange={() => onToggle(flag)}
        slotProps={{ input: { 'aria-label': t('tech.featureFlags.switchFlag', { vars: { name: flag.name } }) } }}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" component="h3">
            {flag.name}
          </Typography>
          <Chip
            size="small"
            variant="outlined"
            label={flag.key}
            aria-label={t('shell.a11y.fieldOf', { vars: { field: t('tech.featureFlags.slug'), name: flag.key } })}
            sx={{ fontFamily: 'monospace' }}
          />
          {flag.is_system ? null : <Chip size="small" label={t('tech.featureFlags.custom')} />}
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
          {flag.description || '—'}
        </Typography>
        {heldOff && groupName ? (
          <Typography variant="caption" role="status" sx={{ color: 'warning.main' }}>
            {t('tech.featureFlags.offByGroup', { vars: { group: groupName } })}
          </Typography>
        ) : null}
      </Box>
      <Tooltip title={t('tech.featureFlags.editFlag', { vars: { name: flag.name } })}>
        <IconButton
          size="small"
          onClick={() => onEdit(flag)}
          aria-label={t('tech.featureFlags.editFlag', { vars: { name: flag.name } })}
        >
          <EditOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
