import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import StudioPageHeader from '../../components/studio/StudioPageHeader';

interface Props {
  title: string;
  hint: string;
  /** Where Back goes: the list this page was opened from. */
  backTo: string;
  backLabel: string;
  testId: string;
  children: ReactNode;
}

/** One Venue Smart thing's own page (a table, a camera): Back to its list, the header, then its tool. */
export default function DetailFrame({ title, hint, backTo, backLabel, testId, children }: Readonly<Props>) {
  return (
    <Stack spacing={2.5} sx={{ width: '100%' }} data-testid={`${testId}-page`}>
      <DuncitButton component={RouterLink} to={backTo} startIcon={<ArrowBackIcon />} sx={{ alignSelf: 'flex-start' }} data-testid={`${testId}-back`}>
        {backLabel}
      </DuncitButton>
      <StudioPageHeader title={title} hint={hint} />
      {children}
    </Stack>
  );
}
