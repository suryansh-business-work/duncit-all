import { useState, type JSX } from 'react';
import { Box, ButtonBase, Divider, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CheckIcon from '@mui/icons-material/Check';
import DashboardIcon from '@mui/icons-material/Dashboard';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import GroupsIcon from '@mui/icons-material/Groups';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { STUDIO_HINT_KEY, autoPodModeCount, type AutoPodActionCounts, type PartnerStudioMode } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import { STUDIO_LABEL_KEY, type StudioMode } from '../../../studio-mode';

const ICONS: Record<PartnerStudioMode, JSX.Element> = {
  HOST: <DashboardIcon />,
  VENUE: <StorefrontIcon />,
  ECOMM: <Inventory2Icon />,
  CLUB: <GroupsIcon />,
};

interface RowProps {
  mode: PartnerStudioMode;
  active: boolean;
  /** Auto Pods waiting on this role. */
  waiting: number;
  onClick: () => void;
}

function StudioRow({ mode, active, waiting, onClick }: Readonly<RowProps>) {
  const { t } = useTranslation();
  return (
    <ButtonBase
      data-testid={`sidebar-studio-${mode}`}
      aria-current={active ? 'true' : undefined}
      onClick={onClick}
      sx={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        px: 2.5,
        py: 1.5,
        textAlign: 'left',
        bgcolor: (theme) => (active ? alpha(theme.palette.primary.main, 0.12) : undefined),
      }}
    >
      <Box
        aria-hidden
        sx={{ width: 44, height: 44, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0, bgcolor: 'action.hover', color: 'accent.main' }}
      >
        {ICONS[mode]}
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography noWrap sx={{ fontSize: 16, fontWeight: 600 }}>
          {t(STUDIO_LABEL_KEY[mode])}
        </Typography>
        <Typography noWrap sx={{ fontSize: 13, color: active ? 'text.primary' : 'text.secondary' }}>
          {t(STUDIO_HINT_KEY[mode])}
        </Typography>
      </Box>
      {waiting > 0 && (
        <Box
          data-testid={`sidebar-studio-${mode}-count`}
          sx={{ minWidth: 20, height: 20, px: 0.75, borderRadius: 2.5, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, bgcolor: 'error.main', color: 'error.contrastText' }}
        >
          {waiting > 9 ? '9+' : waiting}
        </Box>
      )}
      {active && <CheckIcon aria-hidden sx={{ color: 'accent.main' }} />}
    </ButtonBase>
  );
}

interface Props {
  /** `studioSwitchOrder`'s list; at least one. */
  studios: readonly PartnerStudioMode[];
  mode: StudioMode;
  counts: AutoPodActionCounts | null | undefined;
  onOpen: (mode: PartnerStudioMode) => void;
}

/**
 * The studios this account can open, under the profile in the same card: one
 * click jumps into it. Closed, the first one and "Show more"; the one in effect
 * carries the tick. Native twin: Sidebar/SidebarStudioList.
 */
export default function StudioList({ studios, mode, counts, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const shown = open ? studios : studios.slice(0, 1);
  return (
    <Box data-testid="sidebar-studios">
      {shown.map((studio, index) => (
        <Box key={studio}>
          <Divider sx={{ ml: index === 0 ? 0 : 10 }} />
          <StudioRow mode={studio} active={studio === mode} waiting={autoPodModeCount(counts, studio)} onClick={() => onOpen(studio)} />
        </Box>
      ))}
      {studios.length > 1 && (
        <>
          <Divider />
          <ButtonBase
            data-testid="sidebar-studios-toggle"
            aria-expanded={open}
            onClick={() => setOpen((was) => !was)}
            sx={{ width: '100%', minHeight: 48, gap: 1, fontSize: 15, fontWeight: 600, color: 'accent.main' }}
          >
            {open ? t('mweb.studioMode.showLess') : t('mweb.studioMode.showMore', { vars: { count: studios.length - 1 } })}
            {open ? <ExpandLessIcon aria-hidden /> : <ExpandMoreIcon aria-hidden />}
          </ButtonBase>
        </>
      )}
    </Box>
  );
}
