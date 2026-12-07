import { Box, List, ListItemButton, ListItemText } from '@mui/material';
import type { SignupPolicy } from '@duncit/earn-meeting';

interface Props {
  policies: readonly SignupPolicy[];
  activeId: string | null;
  label: string;
  onJump: (id: string) => void;
}

/**
 * The list of policies beside the text: a column on a wide screen, a row above
 * the text on a phone. The one in view is marked as it scrolls by, and a press
 * jumps the text to that policy.
 */
export function PolicyNav({ policies, activeId, label, onJump }: Readonly<Props>) {
  return (
    <Box
      component="nav"
      aria-label={label}
      sx={{
        borderColor: 'divider',
        borderBottom: { xs: 1, md: 0 },
        borderRight: { xs: 0, md: 1 },
        width: { md: '30%' },
        flexShrink: 0,
        overflow: 'auto',
      }}
    >
      <List dense sx={{ display: 'flex', flexDirection: { xs: 'row', md: 'column' }, gap: 0.5, p: 1 }}>
        {policies.map((policy) => {
          const current = policy.id === activeId;
          return (
            <ListItemButton
              key={policy.id}
              selected={current}
              aria-current={current ? 'true' : undefined}
              onClick={() => onJump(policy.id)}
              sx={{ borderRadius: 1, flex: { xs: '0 0 auto', md: 'none' } }}
            >
              <ListItemText primary={policy.title} slotProps={{ primary: { noWrap: true } }} />
            </ListItemButton>
          );
        })}
      </List>
    </Box>
  );
}
