import { Fragment, useState, type ReactNode } from 'react';
import { Box, ButtonBase, Collapse, Divider, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { layout } from '@duncit/auth-tokens';
import { SURFACE_SX } from '../../theme';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** A fold the parent owns and remembers (Recent), shown as a word and a chevron. */
export interface StudioGroupFold {
  open: boolean;
  onToggle: () => void;
  /** The word on the heading: "Hide" while open, "Show" while folded. */
  text: string;
  /** What the button does, for screen readers. */
  label: string;
}

interface Props {
  /** The group's key — ids and test ids. */
  id: string;
  /** The heading; `null` for the top row, which is never collapsed. */
  title: string | null;
  /** Each row with its option key. */
  rows: readonly { key: string; node: ReactNode }[];
  fold?: StudioGroupFold;
}

/**
 * One group of the Studio — the twin of a Partner sidebar group: a heading the
 * partner can tap to fold the group away, then its rows in one surface card.
 */
export default function StudioMenuGroup({ id, title, rows, fold }: Readonly<Props>) {
  const [ownOpen, setOwnOpen] = useState(true);
  const open = fold?.open ?? ownOpen;
  const toggle = fold?.onToggle ?? (() => setOwnOpen((value) => !value));
  const panelId = `studio-group-${id}`;
  const card = (
    <Box id={panelId} data-testid={panelId} sx={{ ...SURFACE_SX, overflow: 'hidden', ...RISE_CHILDREN_SX }}>
      {rows.map((row, index) => (
        <Fragment key={row.key}>
          {index > 0 ? <Divider sx={{ mx: 2 }} /> : null}
          {row.node}
        </Fragment>
      ))}
    </Box>
  );
  if (title === null) return <Box>{card}</Box>;
  return (
    <Box component="section">
      <ButtonBase
        onClick={toggle}
        aria-label={fold?.label}
        aria-expanded={open}
        aria-controls={panelId}
        data-testid={`${panelId}-toggle`}
        sx={{ width: '100%', minHeight: layout.touchTargetIos, justifyContent: 'space-between', px: 0.5, mb: 1 }}
      >
        <Typography component="h2" sx={{ fontSize: 13, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
          {title}
        </Typography>
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {fold ? (
            <Typography component="span" sx={{ fontSize: 14, fontWeight: 600, color: 'primary.main' }}>
              {fold.text}
            </Typography>
          ) : null}
          <ExpandMoreIcon
            aria-hidden
            sx={{ color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }}
          />
        </Box>
      </ButtonBase>
      <Collapse in={open} unmountOnExit={false}>
        {card}
      </Collapse>
    </Box>
  );
}
