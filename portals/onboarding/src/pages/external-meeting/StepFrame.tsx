import { Box, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { useFocusOnMount, type StepFrameProps } from '@duncit/earn-meeting/react';

/**
 * One step of the booking: its heading takes focus when it opens, so a screen
 * reader announces where the visitor now is (WCAG 2.4.3), then the body and the
 * way back.
 */
export function StepFrame({ heading, text, onBack, backLabel, children }: Readonly<StepFrameProps>) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();

  return (
    <Box>
      <Typography ref={headingRef} tabIndex={-1} variant="h5" component="h2" sx={{ fontWeight: 800, outline: 'none' }}>
        {heading}
      </Typography>
      {text ? (
        <Typography sx={{ mt: 1, color: 'text.secondary' }}>{text}</Typography>
      ) : null}
      <Box sx={{ mt: 3 }}>{children}</Box>
      {onBack ? (
        <DuncitButton variant="text" startIcon={<ArrowBackIcon />} onClick={onBack} sx={{ mt: 3 }}>
          {backLabel}
        </DuncitButton>
      ) : null}
    </Box>
  );
}
