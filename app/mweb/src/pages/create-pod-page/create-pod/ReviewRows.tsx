import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import { DuncitButton } from '@duncit/buttons';
import {
  createPodScreenCopy,
  createPodSendsOffer,
  isOwnVenuePod,
  formatStatementMoney,
  isFreeVenueOfferModel,
  isVenueOfferModel,
  meetingPlatformName,
  venueOfferModelKey,
  type CreatePodScreen,
} from '@duncit/utils';
import { usePricing } from '../../../hooks/usePricing';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import type { CreatePodClub, CreatePodForm, CreatePodVenue } from './create-pod.types';

interface Props {
  form: CreatePodForm;
  clubs: readonly CreatePodClub[];
  venues: readonly CreatePodVenue[];
  onEdit: (screen: CreatePodScreen) => void;
}

interface Row {
  screen: CreatePodScreen;
  icon: ReactNode;
  value: string;
}

/** Review's other answers, one line each with its own way back: the club, where
 * it happens, the venue offer, the ticket and the pod's name. A blank answer
 * draws no line. Native twin: ReviewRows. */
export default function ReviewRows({ form, clubs, venues, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { currency } = usePricing();
  const values = form.watch();
  const virtual = values.pod_mode === 'VIRTUAL';
  const venue = venues.find((entry) => entry.id === values.venue_id);
  const model = values.venue_offer_model;
  const rate = isFreeVenueOfferModel(model) ? '' : formatStatementMoney(Number(values.venue_offer_rate) || 0, currency);
  const offer =
    createPodSendsOffer(values) && isVenueOfferModel(model)
      ? [t(venueOfferModelKey(model)), rate].filter(Boolean).join(' · ')
      : '';
  const amount = Number(values.pod_amount) || 0;
  const ticket = values.pod_type === 'FREE' ? t('mweb.createPod.summaryFree') : formatStatementMoney(amount, currency);
  const physicalPlace = isOwnVenuePod(values)
    ? values.own_venue_name.trim()
    : [venue?.venue_name, values.venue_space_label].filter(Boolean).join(' · ');
  const where = virtual ? meetingPlatformName(values.meeting_platform) : physicalPlace;
  const rows: Row[] = [
    { screen: 'place', icon: <GroupsOutlinedIcon fontSize="small" />, value: clubs.find((club) => club.id === values.club_id)?.club_name ?? '' },
    { screen: 'venue', icon: virtual ? <VideocamOutlinedIcon fontSize="small" /> : <StorefrontOutlinedIcon fontSize="small" />, value: where },
    { screen: 'offer', icon: <HandshakeOutlinedIcon fontSize="small" />, value: offer },
    { screen: 'ticket', icon: <ConfirmationNumberOutlinedIcon fontSize="small" />, value: ticket },
    { screen: 'page', icon: <ArticleOutlinedIcon fontSize="small" />, value: values.pod_title.trim() },
  ];

  return (
    <Stack data-testid="create-pod-review-rows" sx={{ ...SURFACE_SX, px: 1.5, py: 0.5 }}>
      {rows
        .filter((row) => row.value)
        .map((row) => {
          const name = t(createPodScreenCopy(row.screen, values.pod_mode).name);
          return (
            <Stack key={row.screen} direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 52 }}>
              <Box aria-hidden sx={{ color: 'primary.main', display: 'grid', placeItems: 'center', width: 40, flexShrink: 0 }}>
                {row.icon}
              </Box>
              <Stack sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>{name}</Typography>
                <Typography noWrap variant="body2" sx={{ fontWeight: 600 }}>{row.value}</Typography>
              </Stack>
              <DuncitButton
                data-testid={`create-pod-review-edit-${row.screen}`}
                variant="text"
                size="small"
                aria-label={`${t('mweb.createPod.summaryEdit')} ${name}`}
                onClick={() => onEdit(row.screen)}
              >
                {t('mweb.createPod.summaryEdit')}
              </DuncitButton>
            </Stack>
          );
        })}
    </Stack>
  );
}
