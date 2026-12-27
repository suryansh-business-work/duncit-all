import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { Chip, LinearProgress, List, ListItem, ListItemButton, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import {
  venueSetupNoteKey,
  venueSetupRows,
  type VenueSetupProgressView,
  type VenueSetupRow,
  type VenueSetupTarget,
} from '@duncit/utils';

interface Props {
  progress: VenueSetupProgressView;
  /** Opens the page that fills a part. Left out (the Venues console), the list is only read. */
  onOpen?: (target: VenueSetupTarget) => void;
}

function RowContent({ row, opens }: Readonly<{ row: VenueSetupRow; opens: boolean }>) {
  const { t } = useTranslation();
  const fields = row.missingKeys.map((key) => t(key)).join(', ');
  return (
    <>
      <ListItemIcon sx={{ minWidth: 40 }}>
        {row.done ? <CheckCircleIcon color="success" /> : <RadioButtonUncheckedIcon color={row.needed ? 'warning' : 'disabled'} />}
      </ListItemIcon>
      <ListItemText
        primary={t(row.titleKey)}
        secondary={
          row.done
            ? t('venueSettings.progress.done')
            : t('venueSettings.progress.missing', { vars: { fields } })
        }
      />
      {!row.done && (
        <Chip
          size="small"
          variant="outlined"
          color={row.needed ? 'warning' : 'default'}
          label={t(row.needed ? 'venueSettings.progress.neededTag' : 'venueSettings.progress.optionalTag')}
        />
      )}
      {opens && <ChevronRightIcon color="action" />}
    </>
  );
}

/** A venue's setup in one look: how much is done, and each part with what it still lacks. */
export default function VenueSetupProgress({ progress, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const percent = t('venueSettings.progress.percent', { vars: { percent: progress.percent } });
  return (
    <Stack spacing={1.5} data-testid="venue-setup-progress">
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <LinearProgress
          variant="determinate"
          value={progress.percent}
          color={progress.ready ? 'success' : 'warning'}
          aria-label={percent}
          sx={{ flex: 1 }}
        />
        <Typography variant="subtitle2">{percent}</Typography>
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t(venueSetupNoteKey(progress))}
      </Typography>
      <List disablePadding>
        {venueSetupRows(progress).map((row) => (
          <ListItem key={row.key} disablePadding data-testid={`venue-setup-${row.key}`}>
            {onOpen ? (
              <ListItemButton onClick={() => onOpen(row.target)} sx={{ gap: 1, px: 1 }}>
                <RowContent row={row} opens />
              </ListItemButton>
            ) : (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: 1, px: 1, py: 0.5 }}>
                <RowContent row={row} opens={false} />
              </Stack>
            )}
          </ListItem>
        ))}
      </List>
    </Stack>
  );
}
