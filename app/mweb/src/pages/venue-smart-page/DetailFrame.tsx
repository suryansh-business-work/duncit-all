import type { ReactNode } from 'react';
import { Stack } from '@mui/material';
import StudioPageHeader from '../../components/StudioPageHeader';

interface Props {
  title: string;
  /** What the page is for, behind the ⓘ beside the title. */
  info: string;
  /** Where Back goes when the page was opened directly: the list it belongs to. */
  backTo: string;
  /** The page's test-id root: `<id>-page`. */
  testId: string;
  children: ReactNode;
}

/** One Venue Smart thing's own page (a table, a camera): the header, whose Back returns to its list, then its tool. */
export default function DetailFrame({ title, info, backTo, testId, children }: Readonly<Props>) {
  return (
    <Stack data-testid={`${testId}-page`} spacing={2.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }}>
      <StudioPageHeader title={title} info={info} backTo={backTo} />
      {children}
    </Stack>
  );
}
