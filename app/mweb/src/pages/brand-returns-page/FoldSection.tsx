import { useState, type ReactNode } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';

interface Props {
  title: string;
  /** Where it stands, read without opening it. */
  summary: string;
  icon: ReactNode;
  /** Open from the start, e.g. when something in it needs attention. */
  defaultOpen?: boolean;
  testId: string;
  children: ReactNode;
}

/** A return detail's folded block: title and standing, opened on a press. Native twin: FoldSection. */
export default function FoldSection({ title, summary, icon, defaultOpen = false, testId, children }: Readonly<Props>) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
      <ButtonBase
        data-testid={testId}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        sx={{ width: '100%', minHeight: 52, py: 1, gap: 1.5, textAlign: 'left', color: 'primary.main' }}
      >
        {icon}
        <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="span" variant="subtitle2" sx={{ display: 'block', color: 'text.primary', fontWeight: 700 }}>
            {title}
          </Typography>
          <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
            {summary}
          </Typography>
        </Box>
        {open ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}
      </ButtonBase>
      {open && (
        <Stack spacing={0.75} sx={{ pb: 1.5 }}>
          {children}
        </Stack>
      )}
    </Box>
  );
}
