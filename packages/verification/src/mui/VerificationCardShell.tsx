import type { ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Chip, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PendingOutlinedIcon from '@mui/icons-material/PendingOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

import {
  isVerificationSettled,
  rejectReasonOf,
  STATUS_META,
  TONE_CHIP_COLOR,
  VERIFICATION_LABEL_KEYS,
  vendorCheckNoteKey,
} from '../labels';
import type { Verification } from '../types';
import { useTranslation } from './i18n';

interface Props {
  item: Verification;
  /** Action control (upload button, address form) shown below the chip. */
  children?: ReactNode;
}

const CAPTION = { display: 'block', mt: 0.5 } as const;

/**
 * One verification row as an accordion: green once it is verified, yellow while
 * it is not. A verified row starts closed — there is nothing left to do in it —
 * and an unverified one starts open, so the step the person still owes is in
 * view. The title and the status chip stay on the header either way.
 */
export default function VerificationCardShell({ item, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const meta = STATUS_META[item.status];
  const settled = isVerificationSettled(item.status);
  const palette = settled ? 'success' : 'warning';
  const reason = rejectReasonOf(item);
  const vendorNote = vendorCheckNoteKey(item);
  const recordName = vendorNote ? item.vendor_check?.registered_name : null;
  const StateIcon = settled ? CheckCircleIcon : PendingOutlinedIcon;
  const id = `verification-${item.type}`;

  return (
    <Accordion
      defaultExpanded={!settled}
      disableGutters
      variant="outlined"
      data-testid={id}
      data-state={settled ? 'verified' : 'unverified'}
      sx={{
        borderRadius: '16px',
        overflow: 'hidden',
        borderColor: `${palette}.main`,
        bgcolor: (theme) => alpha(theme.palette[palette].main, 0.08),
        '&::before': { display: 'none' },
      }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} id={`${id}-header`} aria-controls={`${id}-content`}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
          <StateIcon sx={{ color: `${palette}.main` }} aria-hidden />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700, display: 'block' }}>
              {t(VERIFICATION_LABEL_KEYS[item.type])}
            </Typography>
            <Chip
              size="small"
              label={t(meta.labelKey)}
              color={TONE_CHIP_COLOR[meta.tone]}
              data-testid={`verification-status-${item.type}`}
              sx={{ mt: 0.5, fontWeight: 600 }}
            />
          </Box>
        </Stack>
      </AccordionSummary>
      <AccordionDetails id={`${id}-content`} aria-labelledby={`${id}-header`} sx={{ pt: 0 }}>
        {reason && (
          <Typography variant="caption" data-testid={`${id}-reject-reason`} sx={{ ...CAPTION, color: 'error.main' }}>
            {reason}
          </Typography>
        )}
        {vendorNote && (
          <Typography variant="caption" data-testid={`${id}-vendor-note`} sx={{ ...CAPTION, color: 'text.secondary' }}>
            {t(vendorNote)}
          </Typography>
        )}
        {recordName && (
          <Typography variant="caption" data-testid={`${id}-record-name`} sx={{ ...CAPTION, color: 'text.secondary' }}>
            {t('verification.recordName')}: {recordName}
          </Typography>
        )}
        {children}
      </AccordionDetails>
    </Accordion>
  );
}
