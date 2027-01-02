import { useState, type ReactNode } from 'react';
import { Box, Collapse, ListItemButton, ListItemIcon, ListItemText, MenuList } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

interface Props {
  title: string;
  hint: string;
  icon: ReactNode;
  testId: string;
  children: ReactNode;
}

/** The rarer actions, behind one row that says what is inside it. */
export default function FoldGroup({ title, hint, icon, testId, children }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  return (
    <Box sx={{ mx: 2, mb: 1.5, border: 1, borderColor: 'divider', borderRadius: 3 }}>
      <ListItemButton
        aria-expanded={open}
        onClick={() => setOpen((shown) => !shown)}
        data-testid={testId}
        sx={{ minHeight: 64, borderRadius: 3 }}
      >
        <ListItemIcon sx={{ minWidth: 36 }}>{icon}</ListItemIcon>
        <ListItemText
          primary={title}
          secondary={hint}
          slotProps={{ secondary: { noWrap: true } }}
        />
        <ExpandMoreIcon sx={{ transform: open ? 'rotate(180deg)' : 'none' }} />
      </ListItemButton>
      <Collapse in={open} unmountOnExit>
        <MenuList disablePadding>{children}</MenuList>
      </Collapse>
    </Box>
  );
}
