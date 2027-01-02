import { Box, Chip, Stack, Switch, Typography } from '@mui/material';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import type { WarehouseCardProps } from '@duncit/brand-studio';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import WarehouseRow from './WarehouseRow';

const TARGET_SX = { width: 44, height: 44 } as const;

/**
 * One pickup address: its summary, review and ShipRocket standing (WarehouseRow),
 * what being inactive or unapproved means for the partner, and its actions —
 * active/inactive, primary, edit, delete. Native twin: brand-warehouses/WarehouseCard.
 */
export default function WarehouseCard({ warehouse: w, busy, onEdit, onDelete, onSetDefault, onToggleActive }: Readonly<WarehouseCardProps>) {
  const { t } = useTranslation();
  const name = w.nickname;
  const active = w.is_active !== false;
  const rejected = w.review_status === 'REJECTED';
  let reviewHint: string | null = null;
  if (rejected) reviewHint = t('partners.warehouses.rejectedHint');
  else if (w.review_status !== 'APPROVED') reviewHint = t('partners.warehouses.pendingHint');

  return (
    <Box data-testid={`pickup-card-${w.id}`}>
      <WarehouseRow warehouse={w} />
      <Stack spacing={1} sx={{ px: 2, pb: 1.5 }}>
        {!active && (
          <Box>
            <Chip size="small" variant="outlined" label={t('partners.warehouses.inactive')} data-testid={`pickup-inactive-${w.id}`} />
          </Box>
        )}
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {[w.contact_name, w.phone, w.email].filter(Boolean).join(' · ')}
        </Typography>
        {reviewHint && (
          <Typography variant="caption" sx={{ color: rejected ? 'error.main' : 'text.secondary' }} data-testid={`pickup-review-hint-${w.id}`}>
            {reviewHint}
          </Typography>
        )}
        {!active && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('partners.warehouses.inactiveHint')}
          </Typography>
        )}
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
            <Switch
              checked={active}
              disabled={busy}
              onChange={(_event, next) => onToggleActive(w, next)}
              slotProps={{
                input: { 'aria-label': t(active ? 'partners.warehouses.activeToggleAria' : 'partners.warehouses.inactiveToggleAria', { vars: { name } }) },
              }}
            />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t(active ? 'partners.warehouses.active' : 'partners.warehouses.inactive')}
            </Typography>
          </Stack>
          <Stack direction="row">
            <DuncitIconButton
              color="primary"
              sx={TARGET_SX}
              disabled={busy || w.is_default || !active}
              onClick={() => onSetDefault(w)}
              aria-label={t('partners.warehouses.makePrimaryAria', { vars: { name } })}
            >
              {w.is_default ? <StarRoundedIcon fontSize="small" /> : <StarBorderRoundedIcon fontSize="small" />}
            </DuncitIconButton>
            <DuncitIconButton sx={TARGET_SX} disabled={busy} onClick={() => onEdit(w)} aria-label={t('partners.warehouses.editAria', { vars: { name } })}>
              <EditRoundedIcon fontSize="small" />
            </DuncitIconButton>
            <DuncitIconButton color="error" sx={TARGET_SX} disabled={busy} onClick={() => onDelete(w)} aria-label={t('partners.warehouses.deleteAria', { vars: { name } })}>
              <DeleteOutlineRoundedIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
        </Stack>
      </Stack>
    </Box>
  );
}
