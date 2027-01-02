import type { ReactElement } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import SortByAlphaRoundedIcon from '@mui/icons-material/SortByAlphaRounded';
import SwapVertRoundedIcon from '@mui/icons-material/SwapVertRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import { DuncitButton } from '@duncit/buttons';
import type { OrderingQuick, OrderingReason } from '@duncit/utils';
import ResponsiveDialog from '../ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';
import OrderingIconDisc from './OrderingIconDisc';

const ICONS: Record<OrderingReason['key'], ReactElement> = {
  city: <PlaceOutlinedIcon />,
  soonest: <ScheduleRoundedIcon />,
  latest: <HistoryRoundedIcon />,
  ads: <CampaignOutlinedIcon />,
  week: <EventRoundedIcon />,
  followers: <GroupsOutlinedIcon />,
  tie: <SwapVertRoundedIcon />,
  match: <TuneRoundedIcon />,
  name: <SortByAlphaRoundedIcon />,
};

interface Props {
  quick: OrderingQuick;
  open: boolean;
  onClose: () => void;
  /** Opens the page with every list's rules. */
  onSeeAll: () => void;
}

/** The short answer: up to three reasons, then the way to the full page. */
export default function PodOrderingSheet({ quick, open, onClose, onSeeAll }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog
      testId="pod-ordering-sheet"
      open={open}
      onClose={onClose}
      title={quick.title}
      maxWidth="xs"
      actions={
        <DuncitButton data-testid="pod-ordering-see-all" variant="outlined" fullWidth size="large" onClick={onSeeAll}>
          {t('mweb.podOrdering.quick.seeAll')}
        </DuncitButton>
      }
    >
      <Stack component="ul" spacing={2.5} sx={{ listStyle: 'none', m: 0, p: 0, py: 1 }}>
        {quick.reasons.map((reason) => (
          <Stack component="li" key={reason.key} direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <OrderingIconDisc>{ICONS[reason.key]}</OrderingIconDisc>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" sx={{ fontWeight: 600 }}>
                {reason.title}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {reason.text}
              </Typography>
            </Box>
          </Stack>
        ))}
      </Stack>
    </ResponsiveDialog>
  );
}
