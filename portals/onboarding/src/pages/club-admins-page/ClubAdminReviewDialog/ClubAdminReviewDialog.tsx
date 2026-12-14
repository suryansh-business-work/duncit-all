import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip, type StatusColorMap } from '@duncit/ui';
import AssignClubsSection from '../AssignClubsSection';
import type { ClubAdminRow } from '../queries';
import { useTranslation } from '@duncit/app-settings';
import ClubAdminInfo from './ClubAdminInfo';
import { commissionText, commissionValue, isCommissionText } from '@duncit/utils';

interface Props {
  active: ClubAdminRow | null;
  notes: string;
  setNotes: (v: string) => void;
  onClose: () => void;
  onApprove: () => void;
  onReject: () => void;
  onSaveCommission: (commissionPct: number | null) => void;
  savingCommission: boolean;
  onAssignClubs: (clubIds: string[]) => void;
  savingClubs: boolean;
  /** Finance → Default Deductions. Undefined until the query resolves — the
   * commission field waits for it rather than seeding a misleading 0. */
  defaultCommissionPct?: number;
}

const STATUS_COLOR: StatusColorMap = {
  DRAFT: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

export default function ClubAdminReviewDialog({
  active,
  notes,
  setNotes,
  onClose,
  onApprove,
  onReject,
  onSaveCommission,
  savingCommission,
  onAssignClubs,
  savingClubs,
  defaultCommissionPct,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [commission, setCommission] = useState('');
  // This Club Admin's own commission; null when they follow Finance → Default Deductions.
  const stored: number | null = active?.commission_pct ?? null;

  // Seed once per Club Admin. Reseeding on every `active` identity change would
  // wipe what the reviewer is typing when the parent merges a saved value back in.
  const seededFor = useRef<string | null>(null);
  useEffect(() => {
    if (!active?.id) {
      seededFor.current = null;
      return;
    }
    if (seededFor.current === active.id) return;
    seededFor.current = active.id;
    setCommission(commissionText(stored));
  }, [active, stored]);

  const commissionValid = isCommissionText(commission);
  // Saving is only offered once the field differs from what is stored.
  const unchanged = commissionValid && commissionValue(commission) === stored;

  if (!active) return null;

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth data-testid="club-admin-review-dialog">
      <DialogTitle>
        <Stack direction="row" spacing={1.5} sx={{
          alignItems: "center"
        }}>
          <span>{t('onboarding.clubAdmins.reviewClubAdmin')}</span>
          <StatusChip status={active.status} colorMap={STATUS_COLOR} />
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            {active.club_admin_no || '—'}
          </Typography>
        </Stack>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2}>
          <ClubAdminInfo active={active} />

          <Divider />

          <Box>
            <Typography
              variant="subtitle2"
              sx={{
                fontWeight: 700,
                mb: 0.5
              }}>
              {t('onboarding.clubAdmins.payCommission2')}
            </Typography>
            <Typography
              variant="caption"
              sx={{
                color: "text.secondary",
                display: 'block',
                mb: 1
              }}>
              {t('onboarding.clubAdmins.payCommissionHint', {
                vars: { pct: defaultCommissionPct ?? '—' },
              })}
            </Typography>
            <Stack direction="row" spacing={1} sx={{
              alignItems: "flex-start"
            }}>
              <TextField
                size="small"
                type="number"
                label={t('onboarding.common.commission')}
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
                placeholder={commissionText(defaultCommissionPct)}
                error={!commissionValid}
                helperText={commissionValid ? undefined : t('onboarding.common.commissionRange')}
                sx={{ width: 200 }}
                slotProps={{
                  input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                  htmlInput: { min: 0, max: 100, step: 1 },
                  inputLabel: { shrink: true }
                }} />
              <DuncitButton
                variant="outlined"
                disabled={!commissionValid || unchanged || savingCommission}
                onClick={() => onSaveCommission(commissionValue(commission))}
                sx={{ mt: 0.5 }}
              >
                {savingCommission ? 'Saving…' : 'Save commission'}
              </DuncitButton>
            </Stack>
          </Box>

          <Divider />

          <AssignClubsSection row={active} saving={savingClubs} onSave={onAssignClubs} />

          <Divider />

          <TextField
            label={t('onboarding.clubAdmins.reviewNotes')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            multiline
            minRows={2}
            fullWidth
            helperText={t('onboarding.clubAdmins.requiredToRejectOptionalWhenApproving')}
            data-testid="club-admin-review-notes"
          />
        </Stack>
      </DialogContent>

      <DialogActions>
        <DuncitButton onClick={onClose} data-testid="club-admin-review-close">{t('shell.common.close')}</DuncitButton>
        <DuncitButton color="error" disabled={!notes.trim()} onClick={onReject} data-testid="club-admin-review-reject">
          Reject
        </DuncitButton>
        <DuncitButton variant="contained" onClick={onApprove}>
          Approve
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
