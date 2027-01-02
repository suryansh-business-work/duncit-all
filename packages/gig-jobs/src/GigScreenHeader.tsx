import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { DuncitRoundButton } from '@duncit/buttons';
import { HelpTip } from '@duncit/ui';

interface Props {
  title: string;
  /** Left out, no back button is drawn (the Partners console has its own chrome). */
  onBack?: () => void;
  backLabel: string;
  /** What the screen is for, behind an ⓘ beside the title. */
  info?: string;
  /** Trailing controls — "My posts", "Edit". */
  action?: ReactNode;
}

/** Every Gig Jobs screen opens with this one strip. Native twin: StackScreen. */
export default function GigScreenHeader({ title, onBack, backLabel, info, action }: Readonly<Props>) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minHeight: 44 }}>
      {onBack && (
        <DuncitRoundButton
          data-testid="gig-back"
          aria-label={backLabel}
          onClick={onBack}
          sx={{ width: 44, height: 44, minWidth: 44, minHeight: 44, bgcolor: 'background.paper', color: 'text.primary' }}
        >
          <ArrowBackRoundedIcon />
        </DuncitRoundButton>
      )}
      <Typography variant="h6" component="h1" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {info && <HelpTip title={info} />}
      <Box sx={{ flex: 1 }} />
      {action}
    </Stack>
  );
}
