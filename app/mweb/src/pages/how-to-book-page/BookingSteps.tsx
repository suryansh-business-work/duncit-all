import type { ReactElement } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import CelebrationOutlinedIcon from '@mui/icons-material/CelebrationOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import CreditCardRoundedIcon from '@mui/icons-material/CreditCardRounded';
import TouchAppOutlinedIcon from '@mui/icons-material/TouchAppOutlined';
import type { BookingStep } from '@duncit/utils';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

const ICONS: Record<BookingStep['key'], ReactElement> = {
  pick: <TouchAppOutlinedIcon />,
  book: <CreditCardRoundedIcon />,
  ticket: <ConfirmationNumberOutlinedIcon />,
  enjoy: <CelebrationOutlinedIcon />,
};

/** The steps as a line from top to bottom: one icon each, joined by a dashed thread. */
export default function BookingSteps({ steps }: Readonly<{ steps: BookingStep[] }>) {
  return (
    <Stack component="ol" sx={{ listStyle: 'none', m: 0, p: 0, ...RISE_CHILDREN_SX }}>
      {steps.map((step, index) => (
        <Stack component="li" key={step.key} direction="row" spacing={2} useFlexGap sx={{ position: 'relative' }}>
          {index < steps.length - 1 ? (
            <Box
              aria-hidden
              sx={{ position: 'absolute', left: 23, top: 48, bottom: 0, borderLeft: '2px dashed', borderColor: 'divider' }}
            />
          ) : null}
          <Box
            aria-hidden
            sx={{
              width: 48,
              height: 48,
              flexShrink: 0,
              borderRadius: '50%',
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {ICONS[step.key]}
          </Box>
          <Box sx={{ minWidth: 0, pb: 2.75 }}>
            <Typography component="h2" variant="body1" sx={{ fontWeight: 700 }}>
              {step.title}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {step.text}
            </Typography>
          </Box>
        </Stack>
      ))}
    </Stack>
  );
}
