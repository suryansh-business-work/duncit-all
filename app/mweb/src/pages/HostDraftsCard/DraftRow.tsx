import { Link as RouterLink } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { draftHoursLeft } from '@duncit/utils';
import { formatDateTime } from '../../utils/dateFormat';
import { STEP_TITLES } from '../create-pod-page/create-pod';
import { useTranslation } from '../../i18n/useTranslation';
import type { DraftRowData } from './drafts';
import SwipeToDelete from '../../components/motion/SwipeToDelete';

interface DraftRowProps {
  draft: DraftRowData;
  /** Inside the 24h deletion window: given a countdown and a warning CTA. */
  expiring: boolean;
  onDelete: (id: string) => void;
}

/** One resumable draft row. The expiring variant adds the countdown and a solid
 * Continue, so the two groups stay visually one list. */
export default function DraftRow({ draft, expiring, onDelete }: Readonly<DraftRowProps>) {
  const { t } = useTranslation();
  const step = Math.min(draft.step ?? 0, STEP_TITLES.length - 1);
  const when = formatDateTime(draft.updated_at);
  const hours = draftHoursLeft(draft);
  const countdown =
    hours > 0
      ? t('mweb.hostManage.draftExpiresInHours', { vars: { hours } })
      : t('mweb.hostManage.draftExpiresWithinHour');

  return (
    <SwipeToDelete testId={`draft-swipe-${draft.id}`} onDelete={() => onDelete(draft.id)}>
      <Stack
        direction="row"
        spacing={1}
        data-testid={expiring ? `draft-expiring-${draft.id}` : `draft-row-${draft.id}`}
        sx={{ alignItems: 'center', px: 2, py: 2 }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600, overflowWrap: 'anywhere' }}>
            {draft.pod_title || t('mweb.hostManage.untitledPod')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            Step {step + 1}/{STEP_TITLES.length} · {STEP_TITLES[step]}
          </Typography>
          {when ? (
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              {when}
            </Typography>
          ) : null}
          {expiring ? (
            <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'warning.main', pt: 0.25 }}>
              {countdown}
            </Typography>
          ) : null}
        </Box>
        <DuncitButton
          component={RouterLink}
          to={`/create-pod/${draft.id}`}
          variant={expiring ? 'contained' : 'outlined'}
          color={expiring ? 'primary' : 'secondary'}
          sx={expiring ? undefined : { bgcolor: 'action.hover', border: 0 }}
        >
          {t('mweb.common.continue')}
        </DuncitButton>
        <DuncitIconButton
          aria-label={t('mweb.common.deleteDraft2')}
          onClick={() => onDelete(draft.id)}
          size="small"
          color="error"
        >
          <DeleteOutlineIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
    </SwipeToDelete>
  );
}
