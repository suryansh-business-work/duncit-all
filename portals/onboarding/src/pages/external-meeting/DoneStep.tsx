import { Avatar, Chip, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { doneSummary, fill } from '@duncit/earn-meeting';
import { useFocusOnMount, type DoneStepProps } from '@duncit/earn-meeting/react';

/** The booking, confirmed: when, the request number to quote, and what to do next. */
export function DoneStep({ booking, slot, email, copy, appUrl, homeUrl }: Readonly<DoneStepProps>) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const { when, withAccount } = doneSummary(booking, slot);

  return (
    <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
      <Avatar sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', width: (theme) => theme.spacing(9), height: (theme) => theme.spacing(9) }} aria-hidden>
        <CheckIcon fontSize="large" />
      </Avatar>
      <Typography ref={headingRef} tabIndex={-1} variant="h5" component="h2" sx={{ fontWeight: 800, outline: 'none' }}>
        {copy.doneHeading}
      </Typography>
      <Typography sx={{ color: 'text.secondary', maxWidth: 'sm' }}>{fill(copy.doneText, { when, email })}</Typography>
      {booking.meeting.request_no ? <Chip color="primary" variant="outlined" label={fill(copy.doneRequest, { number: booking.meeting.request_no })} /> : null}
      {withAccount ? <Typography sx={{ maxWidth: 'sm' }}>{fill(copy.doneAccount, { email })}</Typography> : null}
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center', pt: 2 }}>
        {withAccount ? (
          <DuncitButton variant="contained" href={appUrl} endIcon={<ArrowForwardIcon />}>
            {copy.doneApp}
          </DuncitButton>
        ) : null}
        <DuncitButton variant="outlined" href={homeUrl}>
          {copy.doneHome}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
