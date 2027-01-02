import { useContext, type ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Chip, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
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
import { CardOpenContext, CardSurfaceContext } from './appearance';
import type { Verification } from '../types';
import { useTranslation } from './i18n';

interface Props {
  item: Verification;
  /** Action control (upload button, address form) shown below the chip. */
  children?: ReactNode;
}

const CAPTION = { display: 'block', mt: 0.5 } as const;

const tintedSx = (palette: 'success' | 'warning') => ({
  borderRadius: '16px',
  overflow: 'hidden',
  borderColor: `${palette}.main`,
  bgcolor: (theme: Theme) => alpha(theme.palette[palette].main, 0.08),
  '&::before': { display: 'none' },
});

/**
 * One verification row as an accordion: on a console green once it is verified
 * and yellow while it is not; calm, a plain card with the chip on the right.
 * A verified row starts closed — there is nothing left to do in it — and an
 * unverified one starts open, so the step the person still owes is in view. The title and the status chip stay on the header either way.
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
  const surface = useContext(CardSurfaceContext);
  const calm = surface !== null;
  const startOpen = useContext(CardOpenContext);
  const chip = (
    <Chip
      size="small"
      label={t(meta.labelKey)}
      color={TONE_CHIP_COLOR[meta.tone]}
      data-testid={`verification-status-${item.type}`}
      sx={{ mt: calm ? 0 : 0.5, fontWeight: 600 }}
    />
  );

  return (
    <Accordion
      defaultExpanded={startOpen || !settled}
      disableGutters
      variant="outlined"
      data-testid={id}
      data-state={settled ? 'verified' : 'unverified'}
      sx={calm ? { ...surface, overflow: 'hidden', '&::before': { display: 'none' } } : tintedSx(palette)}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        id={`${id}-header`}
        aria-controls={`${id}-content`}
        sx={calm ? { '& .MuiAccordionSummary-content': { mr: 1 } } : undefined}
      >
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}
        >
          {!calm && <StateIcon sx={{ color: `${palette}.main` }} aria-hidden />}
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              variant={calm ? 'h6' : 'subtitle1'}
              component="span"
              sx={{ fontWeight: 700, display: 'block' }}
            >
              {t(VERIFICATION_LABEL_KEYS[item.type])}
            </Typography>
            {!calm && chip}
          </Box>
          {calm && chip}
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
