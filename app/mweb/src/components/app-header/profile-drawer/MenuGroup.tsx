import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { spacing } from '@duncit/auth-tokens';
import { Box, Divider } from '@mui/material';
import SectionHeader from '../../SectionHeader';
import { SURFACE_SX } from '../../../theme';
import { RISE_CHILDREN_SX } from '../../motion/riseChildren';

/**
 * A grouped list of menu rows: an optional section title, then one surface
 * card with a hairline between rows, inset 16 so it never touches the edges.
 * Absent children (a flag-gated row) simply drop out, divider and all. Native
 * twin: components/Sidebar/SidebarGroup.
 */
export default function MenuGroup({
  title,
  testId,
  children,
  rise = false,
}: Readonly<{ title?: string; testId?: string; children: ReactNode; rise?: boolean }>) {
  const rows = Children.toArray(children).filter(isValidElement);
  const sectionTestId = testId ? `${testId}-header` : undefined;
  return (
    <Box sx={{ px: `${spacing.screen}px`, pb: 1.5 }}>
      {title ? (
        <Box sx={{ mb: 1 }}>
          <SectionHeader title={title} testId={sectionTestId} />
        </Box>
      ) : null}
      <Box data-testid={testId} sx={{ ...SURFACE_SX, overflow: 'hidden', ...(rise && RISE_CHILDREN_SX) }}>
        {rows.map((row, index) => (
          <Fragment key={row.key}>
            {index > 0 ? <Divider sx={{ mx: 2 }} /> : null}
            {row}
          </Fragment>
        ))}
      </Box>
    </Box>
  );
}
