import { Avatar, Box, FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MeetingRoomOutlinedIcon from '@mui/icons-material/MeetingRoomOutlined';
import TableRestaurantOutlinedIcon from '@mui/icons-material/TableRestaurantOutlined';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '@duncit/app-settings';
import { DuncitIconButton } from '@duncit/buttons';
import { SPACE_TABLE, spaceSummary, type VenueSpaceValues } from '@duncit/forms/schemas';

interface Props {
  space: VenueSpaceValues;
  index: number;
  busy: boolean;
  onEdit: () => void;
  /** Left out for a venue's only space: it must keep one. */
  onRemove?: () => void;
  onAi: (next: boolean) => void;
}

/** One space: its photo, name, what it is and how many people — and for a table, the AI switch. */
export default function SpaceRow({ space, index, busy, onEdit, onRemove, onAi }: Readonly<Props>) {
  const { t } = useTranslation();
  const table = space.kind === SPACE_TABLE;
  const vars = { name: space.label };
  return (
    <Box component="li" sx={{ border: 1, borderColor: 'divider', borderRadius: `${radii.md}px`, p: 1.5 }} data-testid={`space-${index}`}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Avatar
          variant="rounded"
          src={space.photo_url || undefined}
          alt={t('partners.venueSpaces.photoOf', { vars })}
          sx={{ width: 48, height: 48 }}
        >
          {table ? <TableRestaurantOutlinedIcon /> : <MeetingRoomOutlinedIcon />}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" component="h3" sx={{ overflowWrap: 'anywhere' }}>
            {space.label}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {spaceSummary(t, space)}
          </Typography>
          {!space.kind && (
            <Typography variant="caption" sx={{ color: 'warning.main' }}>
              {t('partners.venueSpaces.kindMissing')}
            </Typography>
          )}
        </Box>
        <DuncitIconButton aria-label={t('partners.venueSpaces.edit', { vars })} onClick={onEdit} disabled={busy} data-testid={`space-${index}-edit`}>
          <EditOutlinedIcon fontSize="small" />
        </DuncitIconButton>
        {onRemove && (
          <DuncitIconButton
            aria-label={t('partners.venueSpaces.remove', { vars })}
            onClick={onRemove}
            disabled={busy}
            data-testid={`space-${index}-remove`}
          >
            <DeleteOutlineIcon fontSize="small" />
          </DuncitIconButton>
        )}
      </Stack>
      {table && (
        <FormControlLabel
          sx={{ mt: 0.5 }}
          control={
            <Switch
              size="small"
              checked={space.ai_enabled}
              disabled={busy}
              onChange={(event) => onAi(event.target.checked)}
              slotProps={{ input: { 'aria-label': t('partners.venueSpaces.aiFor', { vars }) } }}
            />
          }
          label={<Typography variant="body2">{t('partners.venueSpaces.aiTitle')}</Typography>}
        />
      )}
    </Box>
  );
}
